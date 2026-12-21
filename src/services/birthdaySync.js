import { DateTime } from 'luxon';
import User from '../models/User.js';
import { logError } from '../utils/logger.js';

export const BIRTHDAY_RECHECK_AFTER_DAYS = 30;
export const BIRTHDAY_CLAIM_MS = 2 * 60 * 1000;
export const BIRTHDAY_ERROR_RETRY_MS = 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export const isValidMonthDay = (monthDay) => {
  if (typeof monthDay !== 'string') return false;
  const match = monthDay.match(/^(\d{2})-(\d{2})$/);
  if (!match) return false;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const parsed = DateTime.fromObject({ year: 2000, month, day }, { zone: 'UTC' });
  return parsed.isValid && parsed.month === month && parsed.day === day;
};

export const formatMonthDay = (day, month) =>
  `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const parseTelegramBirthdate = (birthdate) => {
  if (!birthdate || typeof birthdate !== 'object') return null;
  const { day, month } = birthdate;
  if (!Number.isInteger(day) || !Number.isInteger(month)) return null;
  const monthDay = formatMonthDay(day, month);
  return isValidMonthDay(monthDay) ? monthDay : null;
};

export const getRetryAfterMs = (error) => {
  const retryAfterSeconds =
    error?.response?.parameters?.retry_after ??
    error?.parameters?.retry_after ??
    error?.response?.retry_after ??
    error?.retry_after;
  if (typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds)) {
    return Math.max(0, retryAfterSeconds * 1000);
  }
  return null;
};

export const getTelegramErrorCode = (error) =>
  error?.response?.error_code ?? error?.error_code ?? null;

const buildMatchValueCondition = (field, value) =>
  value === null || value === undefined ? { [field]: null } : { [field]: value };

/**
 * Quietly (re)checks a user's Telegram profile birthday via getChat.
 *
 * A short-lived claim on `birthday.checkAfter` prevents parallel checks of the
 * same profile. The final write is conditional on that claim token and on the
 * source still allowing sync, so a manual entry or deletion that happens
 * while the request is in flight always wins. Only `day`/`month` are taken
 * from Telegram; the year and the raw response are never stored or logged.
 *
 * @returns {Promise<{status:'ok'|'skipped'|'error', monthDay:string|null,
 *   previousMonthDay:string|null, retryAfterMs:number|null, reason?:string}>}
 */
export const syncBirthdayFromTelegram = async ({
  telegram,
  getChat,
  telegramId,
  userId,
  now = new Date()
} = {}) => {
  const chatGetter =
    typeof getChat === 'function'
      ? getChat
      : telegram && typeof telegram.getChat === 'function'
        ? (chatId) => telegram.getChat(chatId)
        : null;

  const identityFilter = userId
    ? { _id: userId }
    : Number.isFinite(Number(telegramId)) && telegramId !== null && telegramId !== undefined
      ? { telegramId: Number(telegramId) }
      : null;

  if (!chatGetter || !identityFilter) {
    return {
      status: 'error',
      monthDay: null,
      previousMonthDay: null,
      retryAfterMs: null,
      reason: 'missing_getter_or_id'
    };
  }

  const claimUntil = new Date(now.getTime() + BIRTHDAY_CLAIM_MS);

  let claimedUser = null;
  try {
    claimedUser = await User.findOneAndUpdate(
      {
        ...identityFilter,
        $and: [
          {
            $or: [
              { 'birthday.source': { $exists: false } },
              { 'birthday.source': null },
              { 'birthday.source': 'telegram' }
            ]
          },
          {
            $or: [
              { 'birthday.checkAfter': { $exists: false } },
              { 'birthday.checkAfter': null },
              { 'birthday.checkAfter': { $lte: now } }
            ]
          }
        ]
      },
      { $set: { 'birthday.checkAfter': claimUntil } },
      { new: true }
    ).lean();
  } catch (claimError) {
    logError(claimError, {
      context: 'BIRTHDAY_SYNC_CLAIM_ERROR',
      telegramId: identityFilter.telegramId
    });
    return {
      status: 'error',
      monthDay: null,
      previousMonthDay: null,
      retryAfterMs: null,
      reason: 'claim_error'
    };
  }

  if (!claimedUser) {
    return {
      status: 'skipped',
      monthDay: null,
      previousMonthDay: null,
      retryAfterMs: null,
      reason: 'not_due_or_manual'
    };
  }

  const previousMonthDay = claimedUser.birthday?.monthDay || null;
  const claimFilter = {
    _id: claimedUser._id,
    'birthday.source': { $nin: ['manual', 'deleted'] },
    ...buildMatchValueCondition('birthday.checkAfter', claimUntil)
  };

  const failWithRetry = async (reason, retryAfterMs, errorForLog) => {
    const isRateLimited = reason === 'rate_limited';
    const retryDelayMs = retryAfterMs ?? BIRTHDAY_ERROR_RETRY_MS;
    const nextCheckAfter = new Date(now.getTime() + retryDelayMs);
    await User.updateOne(claimFilter, {
      $set: { 'birthday.checkAfter': nextCheckAfter }
    }).catch((retryUpdateError) => {
      logError(retryUpdateError, { context: 'BIRTHDAY_SYNC_RETRY_UPDATE_ERROR' });
    });
    if (errorForLog) {
      logError(errorForLog, { context: 'BIRTHDAY_SYNC_ERROR', reason });
    }
    // Only a rate limit pauses a whole traversal (`pauseMs`). For this user
    // the next attempt is still delayed via `checkAfter`, but the caller
    // must move on to the next user immediately.
    const pauseMs = isRateLimited ? retryDelayMs : null;
    return {
      status: 'error',
      monthDay: previousMonthDay,
      previousMonthDay,
      retryAfterMs: pauseMs,
      pauseMs,
      nextAttemptDelayMs: retryDelayMs,
      reason
    };
  };

  let chatFullInfo;
  try {
    chatFullInfo = await chatGetter(claimedUser.telegramId);
  } catch (chatError) {
    const retryAfterMs = getRetryAfterMs(chatError);
    const isRateLimited = getTelegramErrorCode(chatError) === 429 || retryAfterMs !== null;
    return failWithRetry(
      isRateLimited ? 'rate_limited' : 'telegram_error',
      retryAfterMs,
      chatError
    );
  }

  if (!chatFullInfo || typeof chatFullInfo !== 'object') {
    return failWithRetry('invalid_response', null, new Error('Invalid getChat response'));
  }

  const checkedAt = new Date(now.getTime());
  const checkAfter = new Date(checkedAt.getTime() + BIRTHDAY_RECHECK_AFTER_DAYS * DAY_MS);

  if (chatFullInfo.birthdate === undefined || chatFullInfo.birthdate === null) {
    const updated = await User.updateOne(claimFilter, {
      $set: {
        'birthday.monthDay': null,
        'birthday.source': null,
        'birthday.checkedAt': checkedAt,
        'birthday.checkAfter': checkAfter
      }
    }).catch((updateError) => {
      logError(updateError, { context: 'BIRTHDAY_SYNC_NO_DATE_UPDATE_ERROR' });
      return null;
    });

    if (!updated?.modifiedCount && !updated?.matchedCount) {
      return {
        status: 'skipped',
        monthDay: previousMonthDay,
        previousMonthDay,
        retryAfterMs: null,
        reason: 'claim_lost'
      };
    }

    return { status: 'ok', monthDay: null, previousMonthDay, retryAfterMs: null };
  }

  const monthDay = parseTelegramBirthdate(chatFullInfo.birthdate);
  if (!monthDay) {
    return failWithRetry(
      'invalid_birthdate',
      null,
      new Error('Invalid birthdate in getChat response')
    );
  }

  const updated = await User.updateOne(claimFilter, {
    $set: {
      'birthday.monthDay': monthDay,
      'birthday.source': 'telegram',
      'birthday.checkedAt': checkedAt,
      'birthday.checkAfter': checkAfter
    }
  }).catch((updateError) => {
    logError(updateError, { context: 'BIRTHDAY_SYNC_DATE_UPDATE_ERROR' });
    return null;
  });

  if (!updated?.modifiedCount && !updated?.matchedCount) {
    return {
      status: 'skipped',
      monthDay: previousMonthDay,
      previousMonthDay,
      retryAfterMs: null,
      reason: 'claim_lost'
    };
  }

  return { status: 'ok', monthDay, previousMonthDay, retryAfterMs: null };
};

/**
 * Middleware gate (the one-off script uses the atomic claim instead):
 * brand-new records are always checked once; pre-existing users are only
 * re-checked after a previous successful/attempted check set `checkAfter`.
 * Legacy users never checked by anyone are left to the script/manual entry.
 */
export const isBirthdaySyncDue = (user, now = new Date(), isNewUserRecord = false) => {
  const birthday = user?.birthday;
  if (birthday?.source === 'manual' || birthday?.source === 'deleted') return false;
  if (isNewUserRecord) return true;
  if (!birthday?.checkedAt && !birthday?.checkAfter) return false;
  if (!birthday.checkAfter) return true;
  return new Date(birthday.checkAfter).getTime() <= now.getTime();
};
