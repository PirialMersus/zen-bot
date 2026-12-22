import { getUi } from '../constants/ui.js';
import { getButtons } from '../constants/buttons.js';
import { Markup } from 'telegraf';
import Reminder from '../models/Reminder.js';
import User from '../models/User.js';
import { escapeHtml } from '../utils/escapeHtml.js';
import { isAdministratorContext } from '../utils/admin.js';
import { cleanupUser, isBlockedPrivateDelivery } from '../services/cleanupUser.js';
import { getPointerByNumber, isPointerInFavorites } from '../services/pointers.js';
import { buildPointerInlineKeyboard, formatPointerText, handleSearchPointers } from './pointers.js';
import { allKnownNavigationButtons } from '../utils/navigation.js';
import { getTexts } from '../constants/texts.js';
import { resolveUserLanguage } from '../middlewares/activity.js';
import { suppressExpectedError } from '../utils/logger.js';
import { clearConflictingInputModes, hasConflictingBirthdayInput } from '../utils/inputModes.js';
import {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  LOCALIZED_LANGUAGE_NAMES
} from '../constants/languages.js';

export const handleAdminActiveUsers = async (ctx) => {
  if (!isAdministratorContext(ctx)) return;

  const millisecondsInOneDay = 24 * 60 * 60 * 1000;
  const oneDayAgoDate = new Date(Date.now() - millisecondsInOneDay);
  const sevenDaysAgoDate = new Date(Date.now() - 7 * millisecondsInOneDay);

  const [
    usersWithActiveReminders,
    usersWithFavoritePointersCount,
    activeUsersPastDayCount,
    activeUsersPastWeekCount,
    totalUsersCount,
    userCountsByLanguage
  ] = await Promise.all([
    Reminder.distinct('userId', { isActive: true }),
    User.countDocuments({ 'favoritePointers.0': { $exists: true } }),
    User.countDocuments({ lastActivityAt: { $gte: oneDayAgoDate } }),
    User.countDocuments({ lastActivityAt: { $gte: sevenDaysAgoDate } }),
    User.countDocuments(),
    User.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$language', DEFAULT_LANGUAGE] },
          count: { $sum: 1 }
        }
      }
    ])
  ]);

  const activeRemindersUsersCount = usersWithActiveReminders.length;
  const languageStatsMap = new Map(userCountsByLanguage.map((item) => [item._id, item.count]));

  const formattedLanguageBreakdown = SUPPORTED_LANGUAGES.map((langCode) => {
    const languageLabel = LOCALIZED_LANGUAGE_NAMES[langCode] || langCode;
    const count = languageStatsMap.get(langCode) || 0;
    return `• ${languageLabel}: <b>${count}</b>`;
  }).join('\n');

  const responseText = [
    '👥 <b>Статистика пользователей</b>',
    '',
    `• С активными напоминаниями: <b>${activeRemindersUsersCount}</b>`,
    `• С избранным: <b>${usersWithFavoritePointersCount}</b>`,
    `• Активность за 24 часа: <b>${activeUsersPastDayCount}</b>`,
    `• Активность за 7 дней: <b>${activeUsersPastWeekCount}</b>`,
    `• Всего пользователей: <b>${totalUsersCount}</b>`,
    '',
    '📊 <b>Распределение по языкам:</b>',
    formattedLanguageBreakdown
  ].join('\n');

  await ctx.reply(responseText, { parse_mode: 'HTML' });
};

export const handleAdminBroadcastStart = async (ctx) => {
  if (!isAdministratorContext(ctx)) return;

  ctx.session ??= {};
  clearConflictingInputModes(ctx, 'adminBroadcastStep');
  ctx.session.adminBroadcastStep = 'AWAITING_MESSAGE';
  ctx.session.broadcastSourceChatId = null;
  ctx.session.broadcastSourceMessageId = null;

  const promptText = [
    '📢 <b>Режим создания рассылки</b>',
    '',
    'Отправьте сообщение любого формата (текст, фото, видео, голосовое, кружок или аудио).',
    '',
    'К сообщению будет прикреплена кнопка «✍️ Ответить» для обратной связи.'
  ].join('\n');

  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Отмена', 'broadcast:cancel')]])
  });
};

export const handleAdminBroadcastCancel = async (ctx) => {
  if (!isAdministratorContext(ctx)) return;

  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  await ctx.answerCbQuery().catch(suppressExpectedError);

  if (ctx.session) {
    ctx.session.adminBroadcastStep = null;
    ctx.session.broadcastSourceChatId = null;
    ctx.session.broadcastSourceMessageId = null;
  }

  await ctx.editMessageText(texts.ADMIN.CANCEL_BROADCAST).catch(suppressExpectedError);
};

export const handleAdminBroadcastMessage = async (ctx) => {
  if (!isAdministratorContext(ctx)) return false;
  if (ctx.session?.adminBroadcastStep !== 'AWAITING_MESSAGE') return false;
  if (hasConflictingBirthdayInput(ctx)) {
    ctx.session.adminBroadcastStep = null;
    ctx.session.broadcastSourceChatId = null;
    ctx.session.broadcastSourceMessageId = null;
    return false;
  }

  const incomingText = ctx.message?.text;
  if (incomingText) {
    const isNavigationButton = allKnownNavigationButtons.includes(incomingText);

    if (isNavigationButton) {
      ctx.session.adminBroadcastStep = null;
      ctx.session.broadcastSourceChatId = null;
      ctx.session.broadcastSourceMessageId = null;
      return false;
    }
  }

  ctx.session.broadcastSourceChatId = ctx.chat.id;
  ctx.session.broadcastSourceMessageId = ctx.message.message_id;
  ctx.session.adminBroadcastStep = 'AWAITING_CONFIRMATION';

  const previewConfirmationText = [
    '📢 <b>Подтверждение рассылки</b>',
    '',
    'Выше показано сообщение, которое получат все пользователи.',
    'К нему будет добавлена кнопка «✍️ Ответить».',
    '',
    'Отправить сообщение всем пользователям?'
  ].join('\n');

  await ctx.reply(previewConfirmationText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([
      [
        Markup.button.callback('✅ Да, разослать', 'broadcast:confirm'),
        Markup.button.callback('❌ Отмена', 'broadcast:cancel')
      ]
    ])
  });

  return true;
};

export const handleAdminBroadcastConfirm = async (ctx) => {
  if (!isAdministratorContext(ctx)) return;
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  if (ctx.session?.adminBroadcastStep !== 'AWAITING_CONFIRMATION') {
    await ctx.answerCbQuery(texts.ADMIN.BROADCAST_NOT_PENDING).catch(suppressExpectedError);
    return;
  }

  const sourceChatIdentifier = ctx.session.broadcastSourceChatId;
  const sourceMessageIdentifier = ctx.session.broadcastSourceMessageId;

  if (!sourceChatIdentifier || !sourceMessageIdentifier) {
    await ctx.answerCbQuery(texts.ADMIN.SOURCE_MESSAGE_NOT_FOUND).catch(suppressExpectedError);
    return;
  }

  await ctx.answerCbQuery(texts.ADMIN.BROADCAST_STARTING).catch(suppressExpectedError);
  await ctx.editMessageText(texts.ADMIN.BROADCAST_STARTED).catch(suppressExpectedError);

  ctx.session.adminBroadcastStep = null;
  ctx.session.broadcastSourceChatId = null;
  ctx.session.broadcastSourceMessageId = null;

  const allTelegramUsers = await User.find(
    { telegramId: { $exists: true, $ne: null } },
    { telegramId: 1, language: 1 }
  )
    .lean()
    .catch(() => []);

  const totalRecipientsCount = allTelegramUsers.length;
  let successfulDeliveriesCount = 0;
  let failedDeliveriesCount = 0;

  for (const recipientUser of allTelegramUsers) {
    const feedbackInlineKeyboard = Markup.inlineKeyboard([
      [Markup.button.callback(getUi(recipientUser.language).FEEDBACK_REPLY, 'feedback:start')]
    ]);
    let wasMessageDelivered = false;
    for (let deliveryAttempt = 0; deliveryAttempt < 2; deliveryAttempt += 1) {
      try {
        await ctx.telegram.copyMessage(
          recipientUser.telegramId,
          sourceChatIdentifier,
          sourceMessageIdentifier,
          {
            reply_markup: feedbackInlineKeyboard.reply_markup
          }
        );
        successfulDeliveriesCount++;
        wasMessageDelivered = true;
        break;
      } catch (deliveryError) {
        const errorCode = deliveryError?.response?.error_code || deliveryError?.code;
        if (isBlockedPrivateDelivery(deliveryError, recipientUser.telegramId, recipientUser.telegramId)) {
          await cleanupUser(recipientUser.telegramId).catch((cleanupError) => {
            console.error('BROADCAST_CLEANUP_USER_ERROR', cleanupError?.message || cleanupError);
          });
          break;
        }
        if (errorCode === 429 && deliveryAttempt === 0) {
          const retryAfterSeconds = deliveryError?.response?.parameters?.retry_after || 1;
          await new Promise((resolveRetry) => setTimeout(resolveRetry, retryAfterSeconds * 1000));
          continue;
        }
        break;
      }
    }
    if (!wasMessageDelivered) {
      failedDeliveriesCount++;
    }

    await new Promise((resolveTimer) => setTimeout(resolveTimer, 40));
  }

  const broadcastReportText = [
    '📊 <b>Отчет о рассылке</b>',
    '',
    `• Всего пользователей: <b>${totalRecipientsCount}</b>`,
    `• Успешно доставлено: <b>${successfulDeliveriesCount}</b>`,
    `• Ошибок отправки: <b>${failedDeliveriesCount}</b>`
  ].join('\n');

  await ctx.reply(broadcastReportText, { parse_mode: 'HTML' });
};

export const handleFeedbackStart = async (ctx) => {
  ctx.session ??= {};
  clearConflictingInputModes(ctx);

  await ctx.answerCbQuery().catch(suppressExpectedError);

  const language = await resolveUserLanguage(ctx);
  const promptText = getTexts(language).FEEDBACK_PROMPT;
  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback(getButtons(language).CANCEL, 'feedback:cancel')]])
  });
  ctx.session.feedbackAwaiting = true;
};

export const handleFeedbackCancel = async (ctx) => {
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  await ctx.answerCbQuery().catch(suppressExpectedError);

  if (ctx.session) {
    ctx.session.feedbackAwaiting = false;
  }

  await ctx.editMessageText(texts.ADMIN.REPLY_CANCELLED).catch(suppressExpectedError);
};

export const handleFeedbackMessage = async (ctx) => {
  if (!ctx.session?.feedbackAwaiting) return false;
  if (hasConflictingBirthdayInput(ctx)) {
    ctx.session.feedbackAwaiting = false;
    return false;
  }

  const incomingMessageText = ctx.message?.text;
  if (incomingMessageText) {
    const isNavigationButton = allKnownNavigationButtons.includes(incomingMessageText);

    if (isNavigationButton) {
      ctx.session.feedbackAwaiting = false;
      return false;
    }
  }

  const administratorTelegramIdentifier = process.env.CREATOR_ID;
  const admin = await User.findOne({ telegramId: administratorTelegramIdentifier }, { language: 1 }).lean();
  const adminTexts = getTexts(admin?.language);
  const senderFirstName = ctx.from?.first_name || '';
  const senderLastName = ctx.from?.last_name || '';
  const senderFullName =
    [senderFirstName, senderLastName].filter(Boolean).join(' ') || adminTexts.FEEDBACK_USER;
  const senderUsernameString = ctx.from?.username ? `@${ctx.from.username}` : adminTexts.FEEDBACK_NO_USERNAME;
  const senderTelegramIdentifier = ctx.from?.id;

  const adminNotificationHeader = [
    adminTexts.FEEDBACK_HEADER,
    '',
    `${adminTexts.FEEDBACK_FROM}: <b>${escapeHtml(senderFullName)}</b> (${escapeHtml(senderUsernameString)})`,
    `ID: <code>${escapeHtml(senderTelegramIdentifier)}</code>`
  ].join('\n');

  ctx.session.feedbackAwaiting = false;
  const language = await resolveUserLanguage(ctx);
  const texts = getTexts(language);
  try {
    await ctx.telegram.sendMessage(administratorTelegramIdentifier, adminNotificationHeader, { parse_mode: 'HTML' });
    await ctx.telegram.copyMessage(administratorTelegramIdentifier, ctx.chat.id, ctx.message.message_id);
  } catch (error) {
    suppressExpectedError(error);
    await ctx.reply(texts.FEEDBACK_FAILED, Markup.inlineKeyboard([
      [Markup.button.callback(getUi(language).FEEDBACK_REPLY, 'feedback:start')]
    ]));
    return true;
  }
  await ctx.reply(texts.FEEDBACK_SUCCESS);

  return true;
};

export const handleAdminGetPointerByNumber = async (ctx, next) => {
  if (!isAdministratorContext(ctx)) {
    if (typeof next === 'function') {
      return next();
    }
    return false;
  }

  const rawIncomingMessageText = ctx.message?.text || '';
  const trimmedLowerCasedText = rawIncomingMessageText.trim().toLowerCase();

  const isExplicitPointerCommand =
    /^(?:\/p(?:ointer)?(?:_(?:en|ru|uk|es))?|(?:получить\s+)?(?:pointer|указатель|вказівник|puntero))(?:\s+(?:en|ru|uk|es))?(?:\s+\d+|\s*$)/i.test(
      trimmedLowerCasedText
    );
  if (!isExplicitPointerCommand) {
    return false;
  }

  let targetPointerLanguage = 'ru';
  const languageModifierMatch = trimmedLowerCasedText.match(/(?:^|\s|_)(en|ru|uk|es)(?:\s|$)/i);
  if (languageModifierMatch) {
    targetPointerLanguage = languageModifierMatch[1].toLowerCase();
  } else if (
    ctx.state?.userLanguage === 'en' ||
    ctx.state?.userLanguage === 'uk' ||
    ctx.state?.userLanguage === 'es'
  ) {
    targetPointerLanguage = ctx.state.userLanguage;
  }

  let requestedPointerNumber = null;
  const numberDigitsMatch = rawIncomingMessageText.match(/\d+/);
  if (numberDigitsMatch) {
    requestedPointerNumber = parseInt(numberDigitsMatch[0], 10);
  }

  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  if (!requestedPointerNumber) {
    await ctx.reply(texts.ADMIN.SPECIFY_POINTER_NUMBER);
    return true;
  }

  const foundPointerRecord = await getPointerByNumber(
    requestedPointerNumber,
    targetPointerLanguage
  );

  if (!foundPointerRecord) {
    await ctx.reply(texts.ADMIN.POINTER_NOT_FOUND(requestedPointerNumber, targetPointerLanguage));
    return true;
  }

  const formattedPointerMessage = formatPointerText(foundPointerRecord);

  ctx.session ??= {};
  ctx.session.lastPointerText = foundPointerRecord.text;
  ctx.session.lastPointerId = String(foundPointerRecord._id);

  const isFavorite = await isPointerInFavorites(ctx.from?.id, foundPointerRecord._id);

  await ctx.reply(
    formattedPointerMessage,
    buildPointerInlineKeyboard({
      pointerId: foundPointerRecord._id,
      isFavorite,
      mode: 'random',
      language: targetPointerLanguage
    })
  );

  return true;
};

export const handleAdminSearchPointers = async (ctx, next) => {
  if (!isAdministratorContext(ctx)) {
    if (typeof next === 'function') {
      return next();
    }
    return false;
  }

  return handleSearchPointers(ctx);
};
