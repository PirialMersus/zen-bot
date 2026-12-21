import { DateTime } from 'luxon';
import User from '../../models/User.js';
import { getTexts } from '../../constants/texts.js';
import { birthdayKeyboard } from '../../keyboard/birthday.js';
import { resolveUserLanguage, invalidateUserCache } from '../../middlewares/activity.js';
import { allKnownNavigationButtons } from '../../utils/navigation.js';
import { renderSettings } from './general.js';
import { logError, suppressExpectedError } from '../../utils/logger.js';
import { isValidMonthDay, formatMonthDay } from '../../services/birthdaySync.js';
import { clearConflictingInputModes } from '../../utils/inputModes.js';

const BIRTHDAY_DATE_LOCALES = {
  ru: 'ru-RU',
  en: 'en-GB',
  uk: 'uk-UA',
  es: 'es-ES'
};

export const formatBirthdayDate = (monthDay, language = 'ru') => {
  if (!isValidMonthDay(monthDay)) return '';
  const [month, day] = monthDay.split('-').map(Number);
  const dateTime = DateTime.fromObject({ year: 2000, month, day }, { zone: 'UTC' });
  const locale = BIRTHDAY_DATE_LOCALES[language] || BIRTHDAY_DATE_LOCALES.ru;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    dateTime.toJSDate()
  );
};

const formatQuietTextForBirthday = (user, language) => {
  const quietHours = user?.quietHours;
  if (!quietHours || quietHours.enabled === false) {
    const disabledWords = { ru: 'выключены', en: 'disabled', uk: 'вимкнені', es: 'desactivadas' };
    return disabledWords[language] || disabledWords.ru;
  }
  const formatTime = (hour, minute) =>
    `${String(hour ?? 0).padStart(2, '0')}:${String(minute ?? 0).padStart(2, '0')}`;
  return `${formatTime(quietHours.start ?? 23, quietHours.startMinute)}–${formatTime(
    quietHours.end ?? 8,
    quietHours.endMinute
  )}`;
};

const isPrivateChatContext = (ctx) => ctx.chat?.type === 'private';

const rejectNonPrivateContext = async (ctx) => {
  if (isPrivateChatContext(ctx)) return false;
  if (ctx.session) ctx.session.isSettingBirthday = null;
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(suppressExpectedError);
  }
  return true;
};

const renderBirthdayMenu = async (ctx, prefixMessage = '') => {
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);
  const user = await User.findOne({ telegramId: ctx.from.id })
    .lean()
    .catch(() => null);
  const monthDay = user?.birthday?.monthDay || null;

  let menuText;
  if (monthDay) {
    const formattedDate = formatBirthdayDate(monthDay, userLanguage);
    menuText = [
      `🎂 <b>${texts.SETTINGS.BIRTHDAY_SET_VALUE(formattedDate)}</b>`,
      texts.SETTINGS.BIRTHDAY_SCHEDULE_INFO(formatQuietTextForBirthday(user, userLanguage))
    ].join('\n\n');
  } else {
    menuText = texts.SETTINGS.BIRTHDAY_NOT_SET;
  }

  if (prefixMessage) {
    menuText = `${prefixMessage}\n\n${menuText}`;
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(suppressExpectedError);
    await ctx.deleteMessage().catch(suppressExpectedError);
  }

  await ctx.reply(menuText, {
    parse_mode: 'HTML',
    ...birthdayKeyboard(Boolean(monthDay), userLanguage)
  });
};

export const handleBirthdayMenu = async (ctx) => {
  if (await rejectNonPrivateContext(ctx)) return;
  if (ctx.session) ctx.session.isSettingBirthday = null;
  await renderBirthdayMenu(ctx);
};

export const handleBirthdayInputPrompt = async (ctx) => {
  if (await rejectNonPrivateContext(ctx)) return;
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  await ctx.answerCbQuery().catch(suppressExpectedError);
  await ctx.deleteMessage().catch(suppressExpectedError);

  ctx.session ??= {};
  clearConflictingInputModes(ctx, 'isSettingBirthday');
  ctx.session.isSettingBirthday = true;

  await ctx.reply(texts.SETTINGS.BIRTHDAY_PROMPT, { parse_mode: 'HTML' });
};

export const handleBirthdayDelete = async (ctx) => {
  if (await rejectNonPrivateContext(ctx)) return;
  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  if (ctx.session) ctx.session.isSettingBirthday = null;

  try {
    await User.updateOne(
      { telegramId: ctx.from.id },
      {
        $set: {
          'birthday.monthDay': null,
          'birthday.source': 'deleted'
        }
      },
      { upsert: true }
    );
  } catch (deleteError) {
    logError(deleteError, { context: 'BIRTHDAY_DELETE_ERROR', telegramId: ctx.from.id });
    await ctx.answerCbQuery().catch(suppressExpectedError);
    await ctx.reply(texts.AUTH.GENERIC_ERROR);
    return;
  }
  invalidateUserCache(ctx.from.id);

  await renderBirthdayMenu(ctx, texts.SETTINGS.BIRTHDAY_DELETED);
};

export const handleBirthdayInput = async (ctx) => {
  if (!ctx.session?.isSettingBirthday) return false;

  if (!isPrivateChatContext(ctx)) {
    ctx.session.isSettingBirthday = null;
    return false;
  }

  const rawInputText = ctx.message?.text?.trim() || '';
  if (rawInputText.startsWith('/') || allKnownNavigationButtons.includes(rawInputText)) {
    ctx.session.isSettingBirthday = null;
    return false;
  }

  const userLanguage = await resolveUserLanguage(ctx);
  const texts = getTexts(userLanguage);

  const parsedMatch = rawInputText.match(/^(\d{1,2})\.(\d{1,2})$/);
  const day = parsedMatch ? Number(parsedMatch[1]) : null;
  const month = parsedMatch ? Number(parsedMatch[2]) : null;
  const monthDay = parsedMatch ? formatMonthDay(day, month) : null;

  if (!monthDay || !isValidMonthDay(monthDay)) {
    await ctx.reply(texts.SETTINGS.BIRTHDAY_ERROR, { parse_mode: 'HTML' });
    return true;
  }

  ctx.session.isSettingBirthday = null;

  try {
    await User.updateOne(
      { telegramId: ctx.from.id },
      {
        $set: {
          'birthday.monthDay': monthDay,
          'birthday.source': 'manual'
        }
      },
      { upsert: true }
    );
  } catch (saveError) {
    logError(saveError, { context: 'BIRTHDAY_SAVE_ERROR', telegramId: ctx.from.id });
    ctx.session.isSettingBirthday = true;
    await ctx.reply(texts.AUTH.GENERIC_ERROR);
    return true;
  }
  invalidateUserCache(ctx.from.id);

  const formattedDate = formatBirthdayDate(monthDay, userLanguage);
  let confirmationText = texts.SETTINGS.BIRTHDAY_SAVED(formattedDate);
  if (monthDay === '02-29') {
    confirmationText = `${confirmationText}\n${texts.SETTINGS.BIRTHDAY_FEB29_NOTE}`;
  }

  await renderSettings(ctx, confirmationText);
  return true;
};
