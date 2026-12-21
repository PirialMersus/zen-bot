import { DateTime, IANAZone } from 'luxon';
import User from '../models/User.js';
import { DEFAULT_TIMEZONE } from '../constants/timezones.js';
import { BIRTHDAY_GREETINGS } from '../constants/birthdayGreetings.js';
import { localize } from '../utils/i18n.js';
import { logError } from '../utils/logger.js';
import { isQuietNow, getQuietEndDate } from './quietHours.js';
import { deliverBirthdayGreeting } from './reminderDelivery.js';
import { isValidMonthDay, getRetryAfterMs, getTelegramErrorCode } from './birthdaySync.js';

export const BIRTHDAY_GREETING_COUNT = 8;
export const BIRTHDAY_GREETING_INTERVAL_MINUTES = 120;
export const BIRTHDAY_CONFLICT_DEFERRAL_MS = 5 * 60 * 1000;

const GREETING_INTERVAL_MS = BIRTHDAY_GREETING_INTERVAL_MINUTES * 60 * 1000;
const FAILED_RETRY_MS = GREETING_INTERVAL_MS;
const DEFAULT_BATCH_DEADLINE_MS = 45 * 1000;

const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const isBirthdayOnLocalDate = (monthDay, localDateTime) => {
  if (!isValidMonthDay(monthDay) || !localDateTime?.isValid) return false;
  const localMonthDay = localDateTime.toFormat('MM-dd');
  if (monthDay === localMonthDay) return true;
  // 29 February is observed on 28 February in non-leap years.
  return monthDay === '02-29' && localMonthDay === '02-28' && !isLeapYear(localDateTime.year);
};

const getFirstAllowedDateTime = (normalizedUser, localDateTime) => {
  const atSix = localDateTime.set({ hour: 6, minute: 0, second: 0, millisecond: 0 });
  let firstAllowed;
  if (isQuietNow(normalizedUser, atSix.toJSDate())) {
    firstAllowed = DateTime.fromJSDate(getQuietEndDate(normalizedUser, atSix.toJSDate()), {
      zone: localDateTime.zone
    });
  } else {
    firstAllowed = localDateTime.set({ hour: 8, minute: 0, second: 0, millisecond: 0 });
    if (isQuietNow(normalizedUser, firstAllowed.toJSDate())) {
      firstAllowed = DateTime.fromJSDate(getQuietEndDate(normalizedUser, firstAllowed.toJSDate()), {
        zone: localDateTime.zone
      });
    }
  }
  return firstAllowed;
};

/**
 * Pure schedule decision for one user at one moment. No database access.
 * Returns `{ action: 'send' | 'skip', reason, ... }`; a `send` decision
 * carries the greeting `index`, the local `cycleYear` and the `dueAt` time
 * the greeting became (or becomes) eligible.
 */
export const getBirthdayDecision = (user, now = new Date()) => {
  const monthDay = user?.birthday?.monthDay || null;
  if (!isValidMonthDay(monthDay)) {
    return { action: 'skip', reason: 'no_date' };
  }

  const timezone = user?.timezone || DEFAULT_TIMEZONE;
  if (!IANAZone.isValidZone(timezone)) {
    return { action: 'skip', reason: 'invalid_timezone', monthDay };
  }

  const normalizedUser = { ...user, timezone };
  const localDateTime = DateTime.fromJSDate(now).setZone(timezone);

  if (!isBirthdayOnLocalDate(monthDay, localDateTime)) {
    return { action: 'skip', reason: 'not_birthday', monthDay };
  }

  const cycleYear = localDateTime.year;
  const storedBirthday = user.birthday || {};
  const isCurrentCycle = storedBirthday.cycleYear === cycleYear;
  const index = isCurrentCycle ? (storedBirthday.nextIndex ?? 0) : 0;

  const firstAllowedAt = getFirstAllowedDateTime(normalizedUser, localDateTime).toJSDate();
  const storedNextAllowedAt = storedBirthday.nextAllowedAt
    ? new Date(storedBirthday.nextAllowedAt)
    : null;
  const dueAt =
    index === 0
      ? new Date(Math.max(firstAllowedAt.getTime(), storedNextAllowedAt?.getTime() || 0))
      : storedNextAllowedAt || firstAllowedAt;

  const base = {
    monthDay,
    cycleYear,
    index,
    firstAllowedAt,
    dueAt,
    localDate: localDateTime.toISODate()
  };

  if (index >= BIRTHDAY_GREETING_COUNT) {
    return { action: 'skip', reason: 'done', ...base };
  }

  if (isQuietNow(normalizedUser, now)) {
    return { action: 'skip', reason: 'quiet_hours', ...base };
  }

  if (index === 0 && now.getTime() < firstAllowedAt.getTime()) {
    return { action: 'skip', reason: 'before_first_allowed', ...base };
  }

  if (storedNextAllowedAt && now.getTime() < storedNextAllowedAt.getTime()) {
    return { action: 'skip', reason: 'too_early', ...base };
  }

  return { action: 'send', reason: 'due', ...base };
};

const valueCondition = (field, value) =>
  value === null || value === undefined ? { [field]: null } : { [field]: value };

const buildReservationFilter = (user, snapshot) => ({
  _id: user._id,
  'birthday.monthDay': user.birthday.monthDay,
  ...valueCondition('birthday.cycleYear', snapshot.cycleYear),
  ...valueCondition('birthday.nextIndex', snapshot.nextIndex),
  ...valueCondition('birthday.nextAllowedAt', snapshot.nextAllowedAt)
});

const conditionalBirthdayUpdate = async (filter, setFields) =>
  User.updateOne(filter, { $set: setFields }).catch((updateError) => {
    logError(updateError, { context: 'BIRTHDAY_CONDITIONAL_UPDATE_ERROR' });
    return null;
  });

const getCandidateMonthDays = (now) => {
  const utcNow = DateTime.fromJSDate(now).toUTC();
  const candidates = new Set(
    [-1, 0, 1].map((dayOffset) => utcNow.plus({ days: dayOffset }).toFormat('MM-dd'))
  );
  if (candidates.has('02-28')) {
    candidates.add('02-29');
  }
  return [...candidates];
};

const isPermanentRecipientError = (error) => {
  const errorCode = getTelegramErrorCode(error);
  if (errorCode === 403) return true;
  if (errorCode !== 400) return false;
  const description = `${error?.response?.description || ''} ${error?.message || ''}`;
  return /chat not found|user is deactivated|bot was blocked|bot can't initiate|recipient/i.test(
    description
  );
};

const buildReservationBoundFilter = (reservedUser, reservation) => ({
  _id: reservedUser._id,
  'birthday.monthDay': reservedUser.birthday.monthDay,
  'birthday.cycleYear': reservation.cycleYear,
  'birthday.nextIndex': reservation.nextIndex,
  'birthday.nextAllowedAt': reservation.nextAllowedAt
});

const rollbackReservation = async (reservedUser, reservation, snapshot, retryAt) => {
  await conditionalBirthdayUpdate(buildReservationBoundFilter(reservedUser, reservation), {
    'birthday.cycleYear': snapshot.cycleYear,
    'birthday.nextIndex': snapshot.nextIndex ?? reservation.nextIndex - 1,
    'birthday.nextAllowedAt': retryAt
  });
};

export const processBirthdayGreetings = async ({
  bot,
  now = new Date(),
  sentThisTick,
  deadlineMs = DEFAULT_BATCH_DEADLINE_MS
} = {}) => {
  const stats = { candidates: 0, sent: 0, skipped: 0, deferred: 0, failed: 0, uncertain: 0 };
  const batchStartedAt = Date.now();

  const candidateMonthDays = getCandidateMonthDays(now);
  const candidateCursor = User.find({ 'birthday.monthDay': { $in: candidateMonthDays } })
    .select('telegramId timezone quietHours language notificationChannel pushTokens birthday')
    .lean()
    .cursor();

  for await (const candidateUser of candidateCursor) {
    if (Date.now() - batchStartedAt > deadlineMs) {
      break;
    }
    stats.candidates += 1;

    try {
      if (!candidateUser.telegramId) {
        stats.skipped += 1;
        continue;
      }

      const decision = getBirthdayDecision(candidateUser, now);
      if (decision.action !== 'send') {
        stats.skipped += 1;
        if (decision.reason === 'invalid_timezone') {
          logError(new Error('Invalid user timezone for birthday greetings'), {
            scope: 'birthdayInvalidTimezone',
            telegramId: candidateUser.telegramId
          });
        }
        continue;
      }

      const telegramId = candidateUser.telegramId;
      const wasSentThisTick =
        sentThisTick?.has(telegramId) || sentThisTick?.has(String(telegramId));
      if (
        wasSentThisTick &&
        now.getTime() - decision.dueAt.getTime() < BIRTHDAY_CONFLICT_DEFERRAL_MS
      ) {
        stats.deferred += 1;
        continue;
      }

      const storedBirthday = candidateUser.birthday || {};
      const snapshot = {
        cycleYear: storedBirthday.cycleYear ?? null,
        nextIndex: storedBirthday.nextIndex ?? null,
        nextAllowedAt: storedBirthday.nextAllowedAt ? new Date(storedBirthday.nextAllowedAt) : null
      };
      const reservation = {
        cycleYear: decision.cycleYear,
        nextIndex: decision.index + 1,
        nextAllowedAt: new Date(now.getTime() + GREETING_INTERVAL_MS)
      };

      const reservedUser = await User.findOneAndUpdate(
        buildReservationFilter(candidateUser, snapshot),
        {
          $set: {
            'birthday.cycleYear': reservation.cycleYear,
            'birthday.nextIndex': reservation.nextIndex,
            'birthday.nextAllowedAt': reservation.nextAllowedAt
          }
        },
        { new: true }
      ).lean();

      if (!reservedUser) {
        stats.skipped += 1;
        continue;
      }

      // Re-check at the moment just before sending, not at tick start: the
      // tick time shifted by the real time this batch has already spent
      // processing. This can cross a quiet-hours boundary mid-batch.
      const recheckNow = new Date(now.getTime() + (Date.now() - batchStartedAt));
      const reservedTimezone = reservedUser.timezone || DEFAULT_TIMEZONE;
      const reservedLocalDateTime = IANAZone.isValidZone(reservedTimezone)
        ? DateTime.fromJSDate(recheckNow).setZone(reservedTimezone)
        : null;
      const recheckUser = { ...reservedUser, timezone: reservedTimezone };
      const stillEligible =
        reservedLocalDateTime &&
        isBirthdayOnLocalDate(reservedUser.birthday?.monthDay, reservedLocalDateTime) &&
        !isQuietNow(recheckUser, recheckNow);

      if (!stillEligible) {
        await rollbackReservation(reservedUser, reservation, snapshot, snapshot.nextAllowedAt);
        stats.skipped += 1;
        continue;
      }

      const greetingText = localize(reservedUser.language, BIRTHDAY_GREETINGS[decision.index]);
      const deliveryStartedAt = Date.now();
      let delivered;
      try {
        delivered = await deliverBirthdayGreeting({
          bot,
          user: reservedUser,
          text: greetingText,
          language: reservedUser.language
        });
      } catch (deliveryError) {
        const retryAfterMs = getRetryAfterMs(deliveryError);
        const errorCode = getTelegramErrorCode(deliveryError);
        const isDefiniteRejection =
          errorCode !== null ||
          retryAfterMs !== null ||
          String(deliveryError?.message || '').startsWith('Expo Push API error');

        if (isPermanentRecipientError(deliveryError)) {
          await conditionalBirthdayUpdate(buildReservationBoundFilter(reservedUser, reservation), {
            'birthday.nextIndex': BIRTHDAY_GREETING_COUNT
          });
          stats.failed += 1;
        } else if (isDefiniteRejection) {
          const retryAt = new Date(recheckNow.getTime() + (retryAfterMs ?? FAILED_RETRY_MS));
          await rollbackReservation(reservedUser, reservation, snapshot, retryAt);
          stats.failed += 1;
        } else {
          // The request may have reached Telegram; keep the reservation so a
          // retry cannot duplicate this greeting. One text may be skipped.
          stats.uncertain += 1;
        }
        logError(deliveryError, {
          scope: 'birthdayGreetingDeliveryError',
          telegramId,
          greetingIndex: decision.index
        });
        continue;
      }

      if (delivered === false) {
        const retryAt = new Date(recheckNow.getTime() + FAILED_RETRY_MS);
        await rollbackReservation(reservedUser, reservation, snapshot, retryAt);
        stats.failed += 1;
        continue;
      }

      const successfulAt = new Date(recheckNow.getTime() + (Date.now() - deliveryStartedAt));
      await conditionalBirthdayUpdate(buildReservationBoundFilter(reservedUser, reservation), {
        'birthday.nextAllowedAt': new Date(successfulAt.getTime() + GREETING_INTERVAL_MS)
      });

      sentThisTick?.add(telegramId);
      stats.sent += 1;
    } catch (candidateError) {
      stats.failed += 1;
      logError(candidateError, {
        scope: 'birthdayGreetingCandidateError',
        telegramId: candidateUser.telegramId
      });
    }
  }

  return stats;
};
