// src/services/scheduler.js
import { randomUUID } from 'node:crypto';
import https from 'https';
import { calcNextRun, calculateDailyNextRun, scheduleWithQuietHours } from './reminderSchedule.js';
import Reminder from '../models/Reminder.js';
import User from '../models/User.js';
import { DEFAULT_TIMEZONE } from '../constants/timezones.js';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from '../constants/languages.js';
import { logError } from '../utils/logger.js';
import { cleanupUser } from './cleanupUser.js';
import { isQuietNow, getQuietEndDate } from './quietHours.js';
import { getNextPointerForUser, getNextFavoritePointerForUser } from '../services/pointers.js';
import { processBirthdayGreetings } from './birthdayGreetings.js';
import {
  deliverReminder,
  handleDeliveryError,
  isExpoPushToken,
  getPointerTagForLanguage
} from './reminderDelivery.js';

const TICK_MS = 60 * 1000;
const INACTIVE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const LOCK_TIMEOUT_MS = 2 * 60 * 1000;

export { calcNextRun, calculateDailyNextRun } from './reminderSchedule.js';

let lastCleanupDay = null;
let isSchedulerTickProcessing = false;

const performInactiveUsersCleanup = async (now) => {
  const currentDay = now.toISOString().slice(0, 10);
  if (lastCleanupDay === currentDay) return;
  lastCleanupDay = currentDay;

  const cutoff = new Date(now.getTime() - INACTIVE_DAYS * DAY_MS);
  try {
    const inactiveUsers = await User.find(
      {
        lastActivityAt: { $lt: cutoff },
        pushTokens: { $exists: true, $not: { $size: 0 } }
      },
      { telegramId: 1 }
    ).lean();

    for (const inactiveUser of inactiveUsers) {
      const activeRemindersCount = await Reminder.countDocuments({
        userId: inactiveUser.telegramId,
        isActive: true
      });
      if (activeRemindersCount > 0) {
        continue;
      }
      await cleanupUser(inactiveUser.telegramId).catch((cleanupError) => {
        logError(cleanupError, {
          scope: 'inactiveUserCleanup',
          telegramId: inactiveUser.telegramId
        });
      });
    }
  } catch (error) {
    logError(error, { scope: 'inactiveUserCleanup' });
  }
};

const nextIntervalSlot = (reminder, now) => {
  const due = reminder.nextRunAt;
  const lateness = now.getTime() - due.getTime();
  const tolerance = Math.min(TICK_MS, reminder.intervalMinutes * 30_000);
  return calcNextRun(lateness >= tolerance ? now : due, reminder.intervalMinutes);
};

const deferUndeliverableReminder = (lease, now) =>
  Reminder.updateOne(lease, {
    $set: { lockOwner: null, lockedAt: null, nextRunAt: calcNextRun(now, 5) }
  });

const acquireReminderExecutionLock = async (reminder, now) => {
  const lockExpirationThreshold = new Date(now.getTime() - LOCK_TIMEOUT_MS);
  return Reminder.findOneAndUpdate(
    {
      _id: reminder._id,
      nextRunAt: reminder.nextRunAt,
      isActive: true,
      $or: [{ lockedAt: null }, { lockedAt: { $lt: lockExpirationThreshold } }]
    },
    { $set: { lockedAt: now, lockOwner: randomUUID() } },
    { new: true }
  );
};

let schedulerIntervalIdentifier = null;

export const stopScheduler = () => {
  if (schedulerIntervalIdentifier) {
    clearInterval(schedulerIntervalIdentifier);
    schedulerIntervalIdentifier = null;
  }
};

export const runSchedulerTick = async (bot, now = new Date()) => {
  if (isSchedulerTickProcessing) {
    logError(new Error('Scheduler tick skipped: previous tick is still in progress'), {
      scope: 'schedulerTickOverlap'
    });
    return;
  }

  isSchedulerTickProcessing = true;

  try {
    if (process.env.NODE_ENV === 'production' && process.env.HEALTHCHECKS_URL) {
      https
        .get(process.env.HEALTHCHECKS_URL, (response) => response.resume())
        .on('error', () => {});
    }

    await performInactiveUsersCleanup(now);

    const reminders = await Reminder.find({
      isActive: true,
      nextRunAt: { $lte: now }
    })
      .sort({ nextRunAt: 1 })
      .lean(false)
      .catch((findRemindersError) => {
        logError(findRemindersError, { scope: 'schedulerFindDueReminders' });
        return [];
      });

    const usersCache = new Map();
    const sentThisTick = new Set();

    for (const candidate of reminders) {
      let reminderItem = candidate;
      try {
        if (!reminderItem.text || !reminderItem.intervalMinutes) continue;

        let targetUser = usersCache.get(reminderItem.userId);
        if (!targetUser) {
          targetUser = await User.findOne({ telegramId: reminderItem.userId }).catch(
            (findUserError) => {
              logError(findUserError, {
                scope: 'schedulerFindUser',
                userId: reminderItem.userId
              });
              throw findUserError;
            }
          );
          usersCache.set(reminderItem.userId, targetUser);
        }

        if (isQuietNow(targetUser, now)) {
          const quietEndDate = getQuietEndDate(targetUser, now);
          await Reminder.updateOne(
            {
              _id: reminderItem._id,
              nextRunAt: reminderItem.nextRunAt,
              isActive: true,
              $or: [
                { lockedAt: null },
                { lockedAt: { $lt: new Date(now.getTime() - LOCK_TIMEOUT_MS) } }
              ]
            },
            {
              $set: {
                nextRunAt: quietEndDate,
                quietDeferredFrom: reminderItem.quietDeferredFrom || reminderItem.nextRunAt
              }
            }
          );
          continue;
        }

        if (sentThisTick.has(reminderItem.userId)) {
          continue;
        }

        const lockedReminder = await acquireReminderExecutionLock(reminderItem, now);
        if (!lockedReminder) {
          continue;
        }

        reminderItem = lockedReminder;
        const lease = {
          _id: lockedReminder._id,
          lockOwner: lockedReminder.lockOwner,
          lockedAt: now,
          nextRunAt: lockedReminder.nextRunAt
        };
        if (
          targetUser?.notificationChannel === 'app' &&
          !targetUser.pushTokens?.some(isExpoPushToken)
        ) {
          await deferUndeliverableReminder(lease, now);
          continue;
        }
        const userLanguage = SUPPORTED_LANGUAGES.includes(targetUser?.language)
          ? targetUser.language
          : DEFAULT_LANGUAGE;
        let messageText = reminderItem.text;
        let currentPointer = null;

        if (reminderItem.isFavoritePointer) {
          const favoritePointer = await getNextFavoritePointerForUser(reminderItem.userId).catch(
            (findFavoriteError) => {
              logError(findFavoriteError, {
                scope: 'schedulerFindFavoritePointer',
                userId: reminderItem.userId
              });
              return null;
            }
          );
          if (favoritePointer) {
            currentPointer = favoritePointer;
            messageText = favoritePointer.source
              ? `${favoritePointer.text}\n\n— ${favoritePointer.source}`
              : favoritePointer.text;
          }
        } else if (reminderItem.isRandomPointer) {
          const tagForLanguage = getPointerTagForLanguage(userLanguage);
          const pointer = await getNextPointerForUser(reminderItem.userId, tagForLanguage).catch(
            (findPointerError) => {
              logError(findPointerError, {
                scope: 'schedulerFindPointer',
                userId: reminderItem.userId
              });
              return null;
            }
          );
          if (pointer) {
            currentPointer = pointer;
            messageText = pointer.source ? `${pointer.text}\n\n— ${pointer.source}` : pointer.text;
          }
        }

        try {
          const delivered = await deliverReminder({
            bot,
            reminder: reminderItem,
            user: targetUser,
            userLanguage,
            currentPointer,
            messageText
          });
          if (delivered === false) {
            await deferUndeliverableReminder(lease, now);
            continue;
          }
        } catch (deliveryError) {
          await handleDeliveryError({ error: deliveryError, reminder: reminderItem, lease });
          const retryAfter = Number(deliveryError?.response?.parameters?.retry_after);
          const next =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? { nextRunAt: new Date(now.getTime() + retryAfter * 1000) }
              : {};
          await Reminder.updateOne(lease, { $set: { lockedAt: null, lockOwner: null, ...next } });
          continue;
        }

        sentThisTick.add(reminderItem.userId);

        const regularNext =
          reminderItem.type === 'daily' && reminderItem.targetTime
            ? calculateDailyNextRun(
                reminderItem.targetTime,
                targetUser?.timezone || DEFAULT_TIMEZONE,
                now
              )
            : nextIntervalSlot(reminderItem, now);
        await Reminder.updateOne(lease, {
          $set: {
            lastSentAt: now,
            lockOwner: null,
            lockedAt: null,
            ...scheduleWithQuietHours(targetUser, regularNext)
          }
        });
      } catch (itemError) {
        logError(itemError, { scope: 'reminderItem', reminderId: reminderItem._id });
      }
    }

    try {
      await processBirthdayGreetings({ bot, now, sentThisTick });
    } catch (birthdayError) {
      logError(birthdayError, { scope: 'schedulerBirthdayGreetings' });
    }
  } catch (tickError) {
    logError(tickError, { scope: 'schedulerTick' });
  } finally {
    isSchedulerTickProcessing = false;
  }
};

export const startScheduler = (bot) => {
  schedulerIntervalIdentifier = setInterval(() => {
    void runSchedulerTick(bot);
  }, TICK_MS);
};
