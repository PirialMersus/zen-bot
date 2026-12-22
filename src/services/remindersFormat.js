import { Markup } from 'telegraf';
import { DateTime } from 'luxon';
import { getTexts } from '../constants/texts.js';
import { getUi } from '../constants/ui.js';
import { DEFAULT_TIMEZONE } from '../constants/timezones.js';
import { previewText } from '../utils/text.js';
import { escapeHtml } from '../utils/escapeHtml.js';

const REMINDERS_FORMAT_LOCALIZATIONS = {
  ru: {
    intervalDay: 'Раз в день ⌛',
    intervalHour: 'Каждый час ⌛',
    intervalMinutes: (minutes) => `Каждые ${minutes} мин ⌛`,
    todayAt: (time) => `сегодня в ${time}`,
    tomorrowAt: (time) => `завтра в ${time}`,
    autoDeleteNever: '(автоудаление: не удаляется)',
    autoDeleteSeconds: (seconds) => `(автоудаление: через ${seconds} сек)`,
    photo: '📷 Фотография',
    photoWithCaption: '📷 Фото',
    video: '🎬 Видео',
    nextRun: '🕒 Следующее',
    pause: '⏸️ Приостановить',
    resume: '▶️ Возобновить',
    delete: '🗑 Удалить',
    backToList: '⬅️ Ко всем напоминаниям',
    headerTitle: '📋 <b>Твои напоминания:</b>',
    hintFooter: '<i>Нажми на напоминание ниже, чтобы включить (▶️), приостановить (⏸️) или настроить 👇</i>',
    pausedHint: '(Напоминание на паузе. Нажми «▶️ Возобновить» ниже, чтобы включить)',
    listPausedBadge: 'на паузе ⏸️',
    listAutoDeleteSeconds: (seconds) => `🗑 автоудаление: ${seconds} сек`
  },
  en: {
    intervalDay: 'Once a day ⌛',
    intervalHour: 'Every hour ⌛',
    intervalMinutes: (minutes) => `Every ${minutes} min ⌛`,
    todayAt: (time) => `today at ${time}`,
    tomorrowAt: (time) => `tomorrow at ${time}`,
    autoDeleteNever: '(auto-delete: do not delete)',
    autoDeleteSeconds: (seconds) => `(auto-delete: in ${seconds} sec)`,
    photo: '📷 Photo',
    photoWithCaption: '📷 Photo',
    video: '🎬 Video',
    nextRun: '🕒 Next run',
    pause: '⏸️ Pause',
    resume: '▶️ Resume',
    delete: '🗑 Delete',
    backToList: '⬅️ All reminders',
    headerTitle: '📋 <b>Your reminders:</b>',
    hintFooter: '<i>Tap a reminder below to resume (▶️), pause (⏸️), or manage 👇</i>',
    pausedHint: '(Reminder is paused. Tap "▶️ Resume" below to turn it on)',
    listPausedBadge: 'paused ⏸️',
    listAutoDeleteSeconds: (seconds) => `🗑 auto-delete: ${seconds} sec`
  },
  uk: {
    intervalDay: 'Раз на день ⌛',
    intervalHour: 'Щогодини ⌛',
    intervalMinutes: (minutes) => `Кожні ${minutes} хв ⌛`,
    todayAt: (time) => `сьогодні о ${time}`,
    tomorrowAt: (time) => `завтра о ${time}`,
    autoDeleteNever: '(автовидалення: не видаляється)',
    autoDeleteSeconds: (seconds) => `(автовидалення: через ${seconds} сек)`,
    photo: '📷 Фотографія',
    photoWithCaption: '📷 Фото',
    video: '🎬 Відео',
    nextRun: '🕒 Наступне',
    pause: '⏸️ Призупинити',
    resume: '▶️ Відновити',
    delete: '🗑 Видалити',
    backToList: '⬅️ До всіх нагадувань',
    headerTitle: '📋 <b>Твої нагадування:</b>',
    hintFooter: '<i>Натисни на нагадування нижче, щоб увімкнути (▶️), призупинити (⏸️) або налаштувати 👇</i>',
    pausedHint: '(Нагадування на паузі. Натисни «▶️ Відновити» нижче, щоб увімкнути)',
    listPausedBadge: 'на паузі ⏸️',
    listAutoDeleteSeconds: (seconds) => `🗑 автовидалення: ${seconds} сек`
  },
  es: {
    intervalDay: 'Una vez al día ⌛',
    intervalHour: 'Cada hora ⌛',
    intervalMinutes: (minutes) => `Cada ${minutes} min ⌛`,
    todayAt: (time) => `hoy a las ${time}`,
    tomorrowAt: (time) => `mañana a las ${time}`,
    autoDeleteNever: '(autoeliminación: no eliminar)',
    autoDeleteSeconds: (seconds) => `(autoeliminación: en ${seconds} seg)`,
    photo: '📷 Foto',
    photoWithCaption: '📷 Foto',
    video: '🎬 Video',
    nextRun: '🕒 Siguiente',
    pause: '⏸️ Pausar',
    resume: '▶️ Reanudar',
    delete: '🗑 Eliminar',
    backToList: '⬅️ A todos los recordatorios',
    headerTitle: '📋 <b>Tus recordatorios:</b>',
    hintFooter: '<i>Toca un recordatorio abajo para reanudar (▶️), pausar (⏸️) o gestionar 👇</i>',
    pausedHint: '(El recordatorio está en pausa. Toca "▶️ Reanudar" abajo para activarlo)',
    listPausedBadge: 'en pausa ⏸️',
    listAutoDeleteSeconds: (seconds) => `🗑 autoeliminación: ${seconds} seg`
  }
};

const resolveFormatLocalization = (language) =>
  REMINDERS_FORMAT_LOCALIZATIONS[language] || REMINDERS_FORMAT_LOCALIZATIONS.ru;

export const formatAutoDelete = (deleteAfterSeconds, language = 'ru') => {
  const formatLocalization = resolveFormatLocalization(language);
  return deleteAfterSeconds === null
    ? formatLocalization.autoDeleteNever
    : formatLocalization.autoDeleteSeconds(deleteAfterSeconds);
};

export const formatInterval = (reminderOrMinutes, language = 'ru') => {
  const formatLocalization = resolveFormatLocalization(language);
  if (
    typeof reminderOrMinutes === 'object' &&
    reminderOrMinutes?.type === 'daily' &&
    reminderOrMinutes?.targetTime
  ) {
    const dailyLabels = {
      ru: `Каждый день в ${reminderOrMinutes.targetTime} ⌛`,
      en: `Every day at ${reminderOrMinutes.targetTime} ⌛`,
      uk: `Щодня о ${reminderOrMinutes.targetTime} ⌛`,
      es: `Todos los días a las ${reminderOrMinutes.targetTime} ⌛`
    };
    return dailyLabels[language] || dailyLabels.ru;
  }
  const minutes =
    typeof reminderOrMinutes === 'object' ? reminderOrMinutes.intervalMinutes : reminderOrMinutes;
  if (minutes === 1440) return formatLocalization.intervalDay;
  if (minutes === 60) return formatLocalization.intervalHour;
  return formatLocalization.intervalMinutes(minutes);
};

export const formatNextRunTime = (
  nextRunDate,
  userTimezone = DEFAULT_TIMEZONE,
  language = 'ru'
) => {
  if (!nextRunDate) return '';

  const formatLocalization = resolveFormatLocalization(language);
  const targetDate = DateTime.fromJSDate(nextRunDate).setZone(userTimezone);
  const now = DateTime.now().setZone(userTimezone);
  const timeString = targetDate.toFormat('HH:mm');

  if (targetDate.hasSame(now, 'day')) {
    return formatLocalization.todayAt(timeString);
  }

  if (targetDate.hasSame(now.plus({ days: 1 }), 'day')) {
    return formatLocalization.tomorrowAt(timeString);
  }

  return `${targetDate.toFormat('dd.MM')} ${timeString}`;
};

export const resolveReminderDisplayText = (reminderItem, formatLocalization, ui) => {
  if (reminderItem.isFavoritePointer) {
    return ui.REMINDER_FAVORITE;
  }
  if (reminderItem.isRandomPointer) {
    return ui.REMINDER_RANDOM;
  }
  if (reminderItem.photoFileId) {
    return reminderItem.caption
      ? `${formatLocalization.photoWithCaption}: «${reminderItem.caption}»`
      : formatLocalization.photo;
  }
  if (reminderItem.videoFileId) {
    return reminderItem.caption
      ? `${formatLocalization.video}: «${reminderItem.caption}»`
      : formatLocalization.video;
  }
  return reminderItem.text;
};

export const formatReminderMessageText = (
  reminderItem,
  indexNumberString,
  language = 'ru',
  userTimezone = DEFAULT_TIMEZONE
) => {
  const texts = getTexts(language);
  const ui = getUi(language);
  const formatLocalization = resolveFormatLocalization(language);
  const status = reminderItem.isActive ? texts.STATUS.ACTIVE : texts.STATUS.PAUSED;

  const autoDeleteLabel =
    reminderItem.deleteAfterSeconds === null
      ? formatLocalization.autoDeleteNever
      : formatLocalization.autoDeleteSeconds(reminderItem.deleteAfterSeconds);

  const displayText = resolveReminderDisplayText(reminderItem, formatLocalization, ui);

  const nextRunString =
    reminderItem.isActive && reminderItem.nextRunAt
      ? formatNextRunTime(reminderItem.nextRunAt, userTimezone, language)
      : null;

  const nextRunLine = nextRunString
    ? `\n<i>${formatLocalization.nextRun}: ${nextRunString}</i>`
    : '';

  const pausedExplanation = !reminderItem.isActive && formatLocalization.pausedHint
    ? `\n<i>${formatLocalization.pausedHint}</i>`
    : '';

  return `<b>${indexNumberString}.</b> ${status}${pausedExplanation}

<i>${formatInterval(reminderItem, language)}</i>
<i>${autoDeleteLabel}</i>${nextRunLine}

«${escapeHtml(displayText)}»`;
};

export const getReminderMessageKeyboard = (
  reminderItem,
  language = 'ru',
  showBackToList = true,
  page = 0
) => {
  const formatLocalization = resolveFormatLocalization(language);

  const suffix = page > 0 ? ':' + page : '';
  const actionRow = [
    reminderItem.isActive
      ? Markup.button.callback(formatLocalization.pause, `pause:${reminderItem.id}${suffix}`)
      : Markup.button.callback(formatLocalization.resume, `resume:${reminderItem.id}${suffix}`),
    Markup.button.callback(formatLocalization.delete, `delete:${reminderItem.id}${suffix}`)
  ];

  const rows = [actionRow];
  if (showBackToList) {
    rows.push([Markup.button.callback(formatLocalization.backToList, 'reminder:list' + suffix)]);
  }

  return Markup.inlineKeyboard(rows);
};

export const REMINDERS_PAGE_SIZE = 8;

export const buildRemindersListPayload = (
  reminders,
  userLanguage = 'ru',
  userTimezone = DEFAULT_TIMEZONE,
  requestedPage = 0
) => {
  const texts = getTexts(userLanguage);
  const ui = getUi(userLanguage);
  const formatLocalization = resolveFormatLocalization(userLanguage);

  if (!reminders || reminders.length === 0) {
    return {
      text: texts.REMINDERS.NONE,
      keyboard: null
    };
  }

  const pages = Math.ceil(reminders.length / REMINDERS_PAGE_SIZE);
  const page = Math.max(0, Math.min(pages - 1, Number.isSafeInteger(requestedPage) ? requestedPage : 0));
  const offset = page * REMINDERS_PAGE_SIZE;
  const visible = reminders.slice(offset, offset + REMINDERS_PAGE_SIZE);
  const renderedLines = [];
  const keyboardRows = [];

  for (const [index, reminderItem] of visible.entries()) {
    const indexNumber = offset + index + 1;
    const statusIcon = reminderItem.isActive ? '🟢' : '⏸️';
    const displayText = resolveReminderDisplayText(reminderItem, formatLocalization, ui);

    const shortText = previewText(displayText);
    const intervalLabel = formatInterval(reminderItem, userLanguage);

    const nextRunTime =
      reminderItem.isActive && reminderItem.nextRunAt
        ? formatNextRunTime(reminderItem.nextRunAt, userTimezone, userLanguage)
        : null;

    const nextRunSuffix = nextRunTime ? ` • 🕒 ${nextRunTime}` : '';
    const hasAutoDelete =
      reminderItem.deleteAfterSeconds !== null &&
      reminderItem.deleteAfterSeconds !== undefined;
    const autoDeleteSuffix = hasAutoDelete
      ? ` • ${formatLocalization.listAutoDeleteSeconds(reminderItem.deleteAfterSeconds)}`
      : '';
    const pausedSuffix =
      !reminderItem.isActive && formatLocalization.listPausedBadge
        ? ` • <i>${formatLocalization.listPausedBadge}</i>`
        : '';
    const currentLine = `<b>${indexNumber}.</b> ${statusIcon} «${escapeHtml(shortText)}»\n   <i>${intervalLabel}${nextRunSuffix}${autoDeleteSuffix}${pausedSuffix}</i>`;

    renderedLines.push(currentLine);
    const label = `${indexNumber}. ${statusIcon} ${previewText(displayText, 28)}`;
    keyboardRows.push([Markup.button.callback(label, `reminder:view:${reminderItem.id || reminderItem._id}${page ? ':' + page : ''}`)]);
  }

  if (pages > 1) {
    const arrows = [];
    if (page > 0) arrows.push(Markup.button.callback('◀ ' + page + '/' + pages, 'reminder:list:' + (page - 1)));
    if (page + 1 < pages) arrows.push(Markup.button.callback((page + 2) + '/' + pages + ' ▶', 'reminder:list:' + (page + 1)));
    keyboardRows.push(arrows);
  }
  const pageBadge = pages > 1 ? `  ${page + 1}/${pages}` : '';
  const fullText = [formatLocalization.headerTitle + pageBadge, ...renderedLines, formatLocalization.hintFooter].join('\n\n');
  return {
    text: fullText,
    keyboard: Markup.inlineKeyboard(keyboardRows)
  };
};
