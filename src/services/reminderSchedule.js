// src/services/reminderSchedule.js
import { DateTime } from 'luxon';
import Reminder from '../models/Reminder.js';
import { DEFAULT_TIMEZONE } from '../constants/timezones.js';
import { isQuietNow, getQuietEndDate } from './quietHours.js';

export const calcNextRun = (from, minutes) => new Date(from.getTime() + minutes * 60 * 1000);

export const calculateDailyNextRun = (
  targetTime,
  timezone = DEFAULT_TIMEZONE,
  fromDate = new Date()
) => {
  const [targetHours, targetMinutes] = targetTime.split(':').map(Number);
  const nowInTimezone = DateTime.fromJSDate(fromDate).setZone(timezone);
  const clockTime = {
    hour: targetHours,
    minute: targetMinutes,
    second: 0,
    millisecond: 0
  };
  const today = nowInTimezone.set(clockTime);
  return (
    today > nowInTimezone ? today : nowInTimezone.plus({ days: 1 }).set(clockTime)
  ).toJSDate();
};

export const scheduleWithQuietHours = (user, nominal, now = nominal) => {
  const due = new Date(Math.max(nominal.getTime(), now.getTime()));
  return isQuietNow(user, due)
    ? { nextRunAt: getQuietEndDate(user, due), quietDeferredFrom: nominal }
    : { nextRunAt: due, quietDeferredFrom: null };
};

export const rescheduleForPreferences = async (user, timezoneChanged = false, now = new Date()) => {
  const reminders = await Reminder.find({ userId: user.telegramId, isActive: true }).lean();
  for (const reminder of reminders) {
    if (!reminder.nextRunAt) continue;
    const nominal =
      timezoneChanged && reminder.type === 'daily' && reminder.targetTime
        ? calculateDailyNextRun(reminder.targetTime, user.timezone, now)
        : reminder.quietDeferredFrom || reminder.nextRunAt;
    const schedule = scheduleWithQuietHours(user, nominal, now);
    if (
      +schedule.nextRunAt === +reminder.nextRunAt &&
      +schedule.quietDeferredFrom === +(reminder.quietDeferredFrom || null)
    )
      continue;
    await Reminder.updateOne(
      { _id: reminder._id, isActive: true, lockedAt: null, nextRunAt: reminder.nextRunAt },
      { $set: schedule }
    );
  }
};
