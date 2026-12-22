import {
  scheduleWithQuietHours,
  calculateDailyNextRun,
  calcNextRun
} from '../../services/reminderSchedule.js';
import { Markup } from 'telegraf';
import Reminder from '../../models/Reminder.js';
import User from '../../models/User.js';
import { getTexts } from '../../constants/texts.js';
import { getUi } from '../../constants/ui.js';
import { DEFAULT_TIMEZONE } from '../../constants/timezones.js';
import { resolveUserLanguage } from '../../middlewares/activity.js';
import { cancelDeletionTimer } from '../../services/deletionTimers.js';
import { suppressExpectedError } from '../../utils/logger.js';
import {
  formatReminderMessageText,
  getReminderMessageKeyboard,
  buildRemindersListPayload
} from '../../services/remindersFormat.js';

const pageFrom = (ctx, index) => {
  const page = Number(ctx.callbackQuery?.data?.split(':')[index] || 0);
  return Number.isSafeInteger(page) && page > 0 ? page : 0;
};

export const handleReminderListCallback = async (ctx, pageOverride, alreadyAnswered = false) => {
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  if (alreadyAnswered !== true) await ctx.answerCbQuery().catch(suppressExpectedError);

  const [reminders, user] = await Promise.all([
    Reminder.find({ userId: ctx.from.id }).sort({ createdAt: 1, _id: 1 }),
    User.findOne({ telegramId: ctx.from.id })
  ]);

  if (!reminders.length) {
    await ctx.editMessageText(texts.REMINDERS.NONE).catch(async () => {
      await ctx.reply(texts.REMINDERS.NONE).catch(suppressExpectedError);
    });
    return;
  }

  const userTimezone = user?.timezone || DEFAULT_TIMEZONE;
  const { text, keyboard } = buildRemindersListPayload(
    reminders,
    userLanguage,
    userTimezone,
    Number.isSafeInteger(pageOverride) ? pageOverride : pageFrom(ctx, 2)
  );

  await ctx
    .editMessageText(text, {
      parse_mode: 'HTML',
      ...keyboard
    })
    .catch(async () => {
      await ctx
        .reply(text, {
          parse_mode: 'HTML',
          ...keyboard
        })
        .catch(suppressExpectedError);
    });
};

export const handleViewReminder = async (ctx) => {
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);
  const reminderId = ctx.callbackQuery.data.split(':')[2];

  const [reminderItem, allUserReminders, user] = await Promise.all([
    Reminder.findOne({ _id: reminderId, userId: ctx.from.id }),
    Reminder.find({ userId: ctx.from.id }).sort({ createdAt: 1, _id: 1 }),
    User.findOne({ telegramId: ctx.from.id })
  ]);

  if (!reminderItem) {
    await ctx.answerCbQuery(texts.REMINDERS.NOT_FOUND).catch(suppressExpectedError);
    return handleReminderListCallback(ctx, pageFrom(ctx, 3), true);
  }

  await ctx.answerCbQuery().catch(suppressExpectedError);

  const indexNumber =
    allUserReminders.findIndex((item) => String(item._id) === String(reminderItem._id)) + 1;
  const userTimezone = user?.timezone || DEFAULT_TIMEZONE;

  await ctx
    .editMessageText(
      formatReminderMessageText(
        reminderItem,
        indexNumber > 0 ? String(indexNumber) : '1',
        userLanguage,
        userTimezone
      ),
      {
        parse_mode: 'HTML',
        ...getReminderMessageKeyboard(reminderItem, userLanguage, true, pageFrom(ctx, 3))
      }
    )
    .catch(suppressExpectedError);
};

export const handleRequestAction = async (ctx, type) => {
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);
  const reminderIdentifier = ctx.callbackQuery.data.split(':')[1];

  const [reminderItem, user] = await Promise.all([
    Reminder.findOne({ _id: reminderIdentifier, userId: ctx.from.id }),
    User.findOne({ telegramId: ctx.from.id })
  ]);

  if (!reminderItem)
    return ctx.answerCbQuery(texts.REMINDERS.NOT_FOUND).catch(suppressExpectedError);

  if (type === 'pause' || type === 'resume') {
    const userTimezone = user?.timezone || DEFAULT_TIMEZONE;
    const now = new Date();

    if (type === 'pause') {
      reminderItem.isActive = false;
    } else {
      reminderItem.isActive = true;
      if (reminderItem.type === 'daily' && reminderItem.targetTime) {
        reminderItem.nextRunAt = calculateDailyNextRun(reminderItem.targetTime, userTimezone, now);
      } else {
        reminderItem.nextRunAt = calcNextRun(now, reminderItem.intervalMinutes);
      }
    }

    if (type === 'resume')
      Object.assign(reminderItem, scheduleWithQuietHours(user, reminderItem.nextRunAt));
    reminderItem.lockOwner = null;
    reminderItem.lockedAt = null;
    await reminderItem.save();

    const allUserReminders = await Reminder.find({ userId: ctx.from.id }).sort({
      createdAt: 1,
      _id: 1
    });
    const indexNumber =
      allUserReminders.findIndex((item) => String(item._id) === String(reminderItem._id)) + 1;

    await ctx
      .editMessageText(
        formatReminderMessageText(
          reminderItem,
          indexNumber > 0 ? String(indexNumber) : '1',
          userLanguage,
          userTimezone
        ),
        {
          parse_mode: 'HTML',
          ...getReminderMessageKeyboard(reminderItem, userLanguage, true, pageFrom(ctx, 2))
        }
      )
      .catch(suppressExpectedError);

    return ctx.answerCbQuery(texts.REMINDERS.STATUS_UPDATED).catch(suppressExpectedError);
  }

  if (type === 'delete') {
    await ctx
      .editMessageReplyMarkup(
        Markup.inlineKeyboard([
          [
            Markup.button.callback(
              texts.REMINDERS.CONFIRM_DELETE_BUTTON,
              `confirm:delete:${reminderIdentifier}${pageFrom(ctx, 2) ? ':' + pageFrom(ctx, 2) : ''}`
            ),
            Markup.button.callback(
              texts.REMINDERS.CANCEL_DELETE_BUTTON,
              `confirm:cancel:${reminderIdentifier}${pageFrom(ctx, 2) ? ':' + pageFrom(ctx, 2) : ''}`
            )
          ]
        ]).reply_markup
      )
      .catch(suppressExpectedError);

    return ctx.answerCbQuery().catch(suppressExpectedError);
  }
};

export const handleConfirmAction = async (ctx) => {
  const callbackDataString = ctx.callbackQuery.data;

  if (callbackDataString === 'confirm:no') {
    await ctx.answerCbQuery().catch(suppressExpectedError);
    await ctx.deleteMessage().catch(suppressExpectedError);
    return;
  }

  const [, actionType, reminderIdentifier] = callbackDataString.split(':');
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  if (actionType === 'cancel') {
    await ctx.answerCbQuery().catch(suppressExpectedError);
    const reminderItem = await Reminder.findOne({ _id: reminderIdentifier, userId: ctx.from.id });

    if (reminderItem) {
      await ctx
        .editMessageReplyMarkup(
          getReminderMessageKeyboard(reminderItem, userLanguage, true, pageFrom(ctx, 3))
            .reply_markup
        )
        .catch(suppressExpectedError);
    }
    return;
  }

  if (actionType === 'delete') {
    await Reminder.findOneAndDelete({ _id: reminderIdentifier, userId: ctx.from.id });
    await ctx.answerCbQuery(texts.REMINDERS.DELETED).catch(suppressExpectedError);
    return handleReminderListCallback(ctx, pageFrom(ctx, 3), true);
  }
};

export const handleKeepReminder = async (ctx) => {
  const targetChatId = ctx.chat?.id || ctx.callbackQuery?.message?.chat?.id;
  const targetMessageId = ctx.callbackQuery?.message?.message_id;

  cancelDeletionTimer(targetChatId, targetMessageId);

  const userLanguage = await resolveUserLanguage(ctx);
  const ui = getUi(userLanguage);

  await ctx.editMessageReplyMarkup().catch(suppressExpectedError);
  await ctx.answerCbQuery(ui.POINTER_KEEP_TOAST).catch(suppressExpectedError);
};
