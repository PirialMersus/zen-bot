// src/services/reminderDelivery.js
import { cleanupUser, isBlockedPrivateDelivery } from './cleanupUser.js';
import { logError, suppressExpectedError } from '../utils/logger.js';
import { isPointerInFavorites } from './pointers.js';
import { buildReminderPointerInlineKeyboard } from '../keyboard/pointers.js';
import { buildAutoDeleteKeepKeyboard } from '../keyboard/reminders.js';
import { registerDeletionTimer } from './deletionTimers.js';
import { escapeHtml } from '../utils/escapeHtml.js';
import { BIRTHDAY_PUSH_TITLES } from '../constants/birthdayGreetings.js';

export const getDeleteAfterSeconds = (reminder) => {
  return reminder.deleteAfterSeconds ?? null;
};

export const getPointerTagForLanguage = (language) => {
  const languageTags = {
    en: 'stillness',
    uk: 'тиша',
    es: 'silencio',
    ru: 'тишина'
  };
  return languageTags[language] || 'тишина';
};

const getPushTitle = (language) => {
  const pushTitles = {
    en: 'Reminder',
    uk: 'Нагадування',
    es: 'Recordatorio',
    ru: 'Напоминание'
  };
  return pushTitles[language] || pushTitles.ru;
};

const getMediaFallbackCaption = (mediaType, language) => {
  const fallbackCaptions = {
    photo: {
      en: '📷 Photo',
      es: '📷 Foto',
      uk: '📷 Фотографія',
      ru: '📷 Фотография'
    },
    video: {
      en: '🎬 Video',
      es: '🎬 Video',
      uk: '🎬 Відео',
      ru: '🎬 Видео'
    }
  };
  return fallbackCaptions[mediaType]?.[language] || fallbackCaptions[mediaType]?.ru || '';
};

export const isExpoPushToken = (token) =>
  typeof token === 'string' && /^(?:Exponent|Expo)PushToken\[[^\]]+\]$/.test(token);

export const sendPushNotification = async (pushTokens, text, soundId, title = 'Напоминание') => {
  const messages = (pushTokens || [])
    .filter(isExpoPushToken)
    .map((token) => ({
      to: token,
      sound: 'default',
      title,
      body: text,
      data: { soundId: soundId || 'default' }
    }));

  if (!messages.length) return false;

  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(messages)
  });

  if (!response.ok) {
    throw new Error(`Expo Push API error: ${response.status}`);
  }

  const body = await response.json();
  const tickets = Array.isArray(body?.data) ? body.data : [];
  if (tickets.some((ticket) => ticket?.status === 'ok')) return true;
  if (
    Array.isArray(body?.errors) ||
    (tickets.length === messages.length && tickets.every((ticket) => ticket?.status === 'error'))
  )
    return false;
  throw new Error('Unknown Expo ticket response');
};

const scheduleMessageDeletion = (bot, chatId, messageId, deleteAfterSeconds) => {
  if (!deleteAfterSeconds || !messageId) return;
  registerDeletionTimer(chatId, messageId, deleteAfterSeconds, async () => {
    await bot.telegram.deleteMessage(chatId, messageId).catch(suppressExpectedError);
  });
};

export const deliverReminder = async ({
  bot,
  reminder,
  user,
  userLanguage,
  currentPointer,
  messageText
}) => {
  const isPointerMessage = Boolean(currentPointer);
  const deleteAfterSeconds = getDeleteAfterSeconds(reminder);

  const useApp = user?.notificationChannel === 'app';
  const pushTitle = getPushTitle(userLanguage);

  if (reminder.photoFileId) {
    const photoCaption = reminder.caption ? escapeHtml(reminder.caption) : '';
    if (useApp) {
      const fallbackCaption = getMediaFallbackCaption('photo', userLanguage);
      return sendPushNotification(
        user.pushTokens,
        reminder.caption || fallbackCaption,
        reminder.soundId,
        pushTitle
      );
    } else {
      const keepKeyboard = deleteAfterSeconds
        ? buildAutoDeleteKeepKeyboard(deleteAfterSeconds, userLanguage)
        : null;
      const sentMessage = await bot.telegram.sendPhoto(reminder.chatId, reminder.photoFileId, {
        ...(photoCaption ? { caption: photoCaption, parse_mode: 'HTML' } : {}),
        ...(keepKeyboard || {})
      });
      scheduleMessageDeletion(bot, reminder.chatId, sentMessage?.message_id, deleteAfterSeconds);
    }
    return true;
  }

  if (reminder.videoFileId) {
    const videoCaption = reminder.caption ? escapeHtml(reminder.caption) : '';
    if (useApp) {
      const fallbackCaption = getMediaFallbackCaption('video', userLanguage);
      return sendPushNotification(
        user.pushTokens,
        reminder.caption || fallbackCaption,
        reminder.soundId,
        pushTitle
      );
    } else {
      const keepKeyboard = deleteAfterSeconds
        ? buildAutoDeleteKeepKeyboard(deleteAfterSeconds, userLanguage)
        : null;
      const sentMessage = await bot.telegram.sendVideo(reminder.chatId, reminder.videoFileId, {
        ...(videoCaption ? { caption: videoCaption, parse_mode: 'HTML' } : {}),
        ...(keepKeyboard || {})
      });
      scheduleMessageDeletion(bot, reminder.chatId, sentMessage?.message_id, deleteAfterSeconds);
    }
    return true;
  }

  if (useApp) {
    return sendPushNotification(user.pushTokens, messageText, reminder.soundId, pushTitle);
  }

  if (isPointerMessage) {
    const isFavorite = await isPointerInFavorites(reminder.userId, currentPointer._id);
    const reminderKeyboard = buildReminderPointerInlineKeyboard({
      pointerId: currentPointer._id,
      isFavorite,
      deleteAfterSeconds,
      language: userLanguage
    });

    const sentMessage = await bot.telegram.sendMessage(reminder.chatId, escapeHtml(messageText), {
      parse_mode: 'HTML',
      ...(reminderKeyboard || {})
    });

    scheduleMessageDeletion(bot, reminder.chatId, sentMessage?.message_id, deleteAfterSeconds);
    return true;
  }

  const keepKeyboard = deleteAfterSeconds
    ? buildAutoDeleteKeepKeyboard(deleteAfterSeconds, userLanguage)
    : null;

  const sentMessage = await bot.telegram.sendMessage(reminder.chatId, escapeHtml(messageText), {
    parse_mode: 'HTML',
    ...(keepKeyboard || {})
  });

  scheduleMessageDeletion(bot, reminder.chatId, sentMessage?.message_id, deleteAfterSeconds);
  return true;
};

/**
 * Sends a single plain-text birthday greeting over the regular transport:
 * the app push channel when selected, Telegram otherwise.
 * Resolves `true` when delivered, `false` when the request definitely did
 * not go out (push returned false). Telegram/API/network failures throw and
 * are classified by the caller.
 */
export const deliverBirthdayGreeting = async ({ bot, user, text, language }) => {
  const useApp = user?.notificationChannel === 'app';

  if (useApp) {
    const title = BIRTHDAY_PUSH_TITLES[language] || BIRTHDAY_PUSH_TITLES.ru;
    const pushResult = await sendPushNotification(user.pushTokens, text, null, title);
    return pushResult !== false;
  }

  await bot.telegram.sendMessage(user.telegramId, text);
  return true;
};

export const handleDeliveryError = async ({ error, reminder, lease }) => {
  const errorCode = error?.response?.error_code;

  logError(error, {
    scope: 'sendMessage',
    code: errorCode,
    reminderId: reminder._id,
    userId: reminder.userId,
    chatId: reminder.chatId
  });

  if (isBlockedPrivateDelivery(error, reminder.userId, reminder.chatId)) {
    await cleanupUser(reminder.userId).catch((cleanupError) => {
      logError(cleanupError, { context: 'DELIVERY_CLEANUP_USER_ERROR', userId: reminder.userId });
    });
  }

  if (errorCode === 400) {
    if (lease) return reminder.constructor.updateOne(lease, { $set: { isActive: false } });
    reminder.isActive = false;
    await reminder.save().catch((databaseSaveError) => {
      logError(databaseSaveError, {
        scope: 'reminderDeliveryDeactivateSave',
        reminderId: reminder._id
      });
    });
  }
};
