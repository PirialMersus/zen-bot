import User from '../../models/User.js';
import { settingsKeyboard } from '../../keyboard/settings.js';
import { getTexts } from '../../constants/texts.js';
import { DEFAULT_TIMEZONE } from '../../constants/timezones.js';
import { resolveUserLanguage } from '../../middlewares/activity.js';
import { suppressExpectedError } from '../../utils/logger.js';

export const renderSettings = async (ctx, prefixMessage = '') => {
  if (ctx.session) {
    ctx.session.isSettingBirthday = null;
  }

  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  const user = (await User.findOne({ telegramId: ctx.from.id })) ?? {
    quietHours: { enabled: true, start: 23, end: 8, startMinute: 0, endMinute: 0 },
    timezone: DEFAULT_TIMEZONE,
    language: userLanguage
  };

  const quietSettings = user.quietHours;
  const timezoneValue = user.timezone || DEFAULT_TIMEZONE;

  const localizedSettingsPrompt = `${texts.MENU.SETTINGS}\n\n${texts.SETTINGS.CUSTOMIZE_PROMPT}`;

  let localizedSettingsText = localizedSettingsPrompt;

  if (prefixMessage) {
    localizedSettingsText = `${prefixMessage}\n\n${localizedSettingsPrompt}`;
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(suppressExpectedError);
    await ctx.deleteMessage().catch(suppressExpectedError);
  }

  const isPrivateChat = ctx.chat?.type === 'private';
  const storedMonthDay = user.birthday?.monthDay || null;
  const birthdayMonthDayLabel = storedMonthDay
    ? `${storedMonthDay.slice(3, 5)}.${storedMonthDay.slice(0, 2)}`
    : null;

  await ctx.reply(
    localizedSettingsText,
    settingsKeyboard(quietSettings.enabled, userLanguage, {
      quietHours: quietSettings,
      timezone: timezoneValue,
      showBirthday: isPrivateChat,
      birthdayMonthDay: birthdayMonthDayLabel
    })
  );
};

export const handleSettings = async (ctx) => {
  ctx.session ??= {};
  ctx.session.reminderStep = null;
  ctx.session.creatingReminder = null;
  ctx.session.isSettingCustomQuietHours = null;
  ctx.session.isSettingBirthday = null;
  await renderSettings(ctx);
};
