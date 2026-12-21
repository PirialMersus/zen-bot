import { Markup } from 'telegraf';
import { getButtons } from '../constants/buttons.js';
import { DEFAULT_TIMEZONE } from '../constants/timezones.js';

export const settingsKeyboard = (enabled, language = 'ru', userPreferences = {}) => {
  const buttons = getButtons(language);

  const startHourFormatted = String(userPreferences.quietHours?.start ?? 23).padStart(2, '0');
  const startMinuteFormatted = String(userPreferences.quietHours?.startMinute ?? 0).padStart(
    2,
    '0'
  );
  const endHourFormatted = String(userPreferences.quietHours?.end ?? 8).padStart(2, '0');
  const endMinuteFormatted = String(userPreferences.quietHours?.endMinute ?? 0).padStart(2, '0');
  const quietHoursFormattedRange = `${startHourFormatted}:${startMinuteFormatted}–${endHourFormatted}:${endMinuteFormatted}`;

  const quietHoursScheduleBaseText = buttons.QUIET_HOURS_SCHEDULE;
  const quietHoursScheduleLabel = `${quietHoursScheduleBaseText} (${quietHoursFormattedRange})`;

  const userTimezoneValue = userPreferences.timezone || DEFAULT_TIMEZONE;
  const timezoneCityDisplayName = userTimezoneValue.includes('/')
    ? userTimezoneValue.split('/').pop().replace(/_/g, ' ')
    : userTimezoneValue;
  const timezoneButtonLabel = `${buttons.TIMEZONE} (${timezoneCityDisplayName})`;

  const localizedLanguageNames = {
    ru: '🇷🇺 Русский',
    uk: '🇺🇦 Українська',
    en: '🇬🇧 English',
    es: '🇪🇸 Español'
  };
  const activeLanguageName = localizedLanguageNames[language] || localizedLanguageNames.ru;
  const languageButtonLabel = `${buttons.LANGUAGE} (${activeLanguageName})`;

  const birthdayButtonLabel = userPreferences.birthdayMonthDay
    ? `${buttons.BIRTHDAY} (${userPreferences.birthdayMonthDay})`
    : buttons.BIRTHDAY;

  const keyboardRows = [
    [
      Markup.button.callback(
        enabled ? buttons.QUIET_OFF : buttons.QUIET_ON,
        'settings:quiet_toggle'
      )
    ],
    [Markup.button.callback(quietHoursScheduleLabel, 'settings:quiet_hours:menu')],
    [Markup.button.callback(timezoneButtonLabel, 'settings:timezone')],
    [Markup.button.callback(languageButtonLabel, 'settings:language')]
  ];

  if (userPreferences.showBirthday) {
    keyboardRows.push([Markup.button.callback(birthdayButtonLabel, 'settings:birthday')]);
  }

  keyboardRows.push([Markup.button.callback(buttons.BACK, 'settings:back')]);

  return Markup.inlineKeyboard(keyboardRows);
};
