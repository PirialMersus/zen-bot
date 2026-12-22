import { DateTime } from 'luxon';

import { DEFAULT_TIMEZONE } from '../constants/timezones.js';

const getUserDateTime = (user, date) =>
  DateTime.fromJSDate(date).setZone(user?.timezone || DEFAULT_TIMEZONE);

export const isQuietNow = (user, date = new Date()) => {
  const quietSettings = user?.quietHours;
  if (!quietSettings || quietSettings.enabled === false) return false;

  const userCurrentDateTime = getUserDateTime(user, date);
  const currentTotalMinutesFromMidnight =
    userCurrentDateTime.hour * 60 + userCurrentDateTime.minute;
  const startTotalMinutesFromMidnight =
    (quietSettings.start ?? 23) * 60 + (quietSettings.startMinute ?? 0);
  const endTotalMinutesFromMidnight =
    (quietSettings.end ?? 8) * 60 + (quietSettings.endMinute ?? 0);

  if (startTotalMinutesFromMidnight === endTotalMinutesFromMidnight) {
    return false;
  }

  if (startTotalMinutesFromMidnight < endTotalMinutesFromMidnight) {
    return (
      currentTotalMinutesFromMidnight >= startTotalMinutesFromMidnight &&
      currentTotalMinutesFromMidnight < endTotalMinutesFromMidnight
    );
  }

  return (
    currentTotalMinutesFromMidnight >= startTotalMinutesFromMidnight ||
    currentTotalMinutesFromMidnight < endTotalMinutesFromMidnight
  );
};

export const getQuietEndDate = (user, date = new Date()) => {
  const quietSettings = user.quietHours;
  const userCurrentDateTime = getUserDateTime(user, date);

  if (!isQuietNow(user, date)) return userCurrentDateTime.toJSDate();

  const targetEndHour = quietSettings.end ?? 8;
  const targetEndMinute = quietSettings.endMinute ?? 0;

  const currentTotalMinutesFromMidnight =
    userCurrentDateTime.hour * 60 + userCurrentDateTime.minute;
  const startTotalMinutesFromMidnight =
    (quietSettings.start ?? 23) * 60 + (quietSettings.startMinute ?? 0);
  const endTotalMinutesFromMidnight = targetEndHour * 60 + targetEndMinute;

  const endsTomorrow =
    startTotalMinutesFromMidnight > endTotalMinutesFromMidnight &&
    currentTotalMinutesFromMidnight >= startTotalMinutesFromMidnight;
  const endDay = endsTomorrow ? userCurrentDateTime.plus({ days: 1 }) : userCurrentDateTime;
  const quietEndDateTime = endDay.set({
    hour: targetEndHour,
    minute: targetEndMinute,
    second: 0,
    millisecond: 0
  });
  return quietEndDateTime.toJSDate();
};
