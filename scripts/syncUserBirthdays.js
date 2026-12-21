import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Telegram } from 'telegraf';
import { connectDB, disconnectDB } from '../src/storage/db.js';
import User from '../src/models/User.js';
import {
  getRetryAfterMs,
  getTelegramErrorCode,
  isValidMonthDay,
  parseTelegramBirthdate,
  syncBirthdayFromTelegram
} from '../src/services/birthdaySync.js';
import { validateBotAndDatabaseEnvironmentCompatibility } from '../src/utils/env.js';
import { logError } from '../src/utils/logger.js';

const DEFAULT_DELAY_MS = 50;

const defaultSleep = (milliseconds) =>
  new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds));

// WebStorm Run без аргументов — только отчёт. Запись требует явного --apply.
const usage = [
  'node scripts/syncUserBirthdays.js            Отчёт из Telegram без записи в MongoDB',
  'node scripts/syncUserBirthdays.js --db-only  Только сохранённые даты, без запросов к Telegram',
  'node scripts/syncUserBirthdays.js --apply    Синхронизация с записью в MongoDB'
].join('\n');

const cleanLabel = (value) =>
  String(value ?? '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .trim();

const getReportRow = (user, chat, monthDay) => {
  const profileName = cleanLabel([chat?.first_name, chat?.last_name].filter(Boolean).join(' '));
  const storedName = cleanLabel([user.firstName, user.lastName].filter(Boolean).join(' '));
  const username = cleanLabel(chat ? chat.username : user.username);
  return {
    monthDay,
    name: profileName || storedName,
    account: username ? `@${username}` : `ID ${user.telegramId}`
  };
};

export const collectBirthdayReport = async ({
  getChat,
  dbOnly = false,
  sleep = defaultSleep,
  onProgress = () => {}
} = {}) => {
  if (!dbOnly && typeof getChat !== 'function') throw new Error('Для отчёта нужен getChat');
  const rows = [];
  const counts = { checked: 0, withoutDate: 0, skipped: 0, errors: 0 };
  const users = User.find({ telegramId: { $gt: 0 } })
    .select('telegramId firstName lastName username birthday.source birthday.monthDay')
    .lean()
    .cursor();

  for await (const user of users) {
    const source = user.birthday?.source;
    if (source === 'deleted' || (!dbOnly && source === 'manual')) {
      counts.skipped += 1;
      continue;
    }

    let chat;
    let monthDay = user.birthday?.monthDay;
    if (!dbOnly) {
      try {
        if (counts.checked + counts.errors > 0) await sleep(DEFAULT_DELAY_MS);
        try {
          chat = await getChat(user.telegramId);
        } catch (error) {
          if (getTelegramErrorCode(error) !== 429) throw error;
          await sleep(getRetryAfterMs(error) ?? 1000);
          chat = await getChat(user.telegramId);
        }
        monthDay = parseTelegramBirthdate(chat.birthdate);
      } catch (error) {
        if (getTelegramErrorCode(error) === 429) await sleep(getRetryAfterMs(error) ?? 1000);
        counts.errors += 1;
        continue;
      }
    }

    counts.checked += 1;
    if (isValidMonthDay(monthDay)) {
      rows.push(getReportRow(user, chat, monthDay));
    } else {
      counts.withoutDate += 1;
    }
    if (counts.checked % 100 === 0) onProgress(counts.checked, rows.length);
  }

  rows.sort(
    (a, b) =>
      a.monthDay.localeCompare(b.monthDay) ||
      a.name.localeCompare(b.name, 'ru') ||
      a.account.localeCompare(b.account)
  );
  return { counts, rows };
};

export const formatBirthdayReport = ({ counts, rows }) => {
  const lines = rows.map(({ monthDay, name, account }, index) => {
    const [month, day] = monthDay.split('-');
    return `${index + 1}. ${day}.${month} — ${[name, account].filter(Boolean).join(' · ')}`;
  });
  return [
    `Проверено ${counts.checked} · С датой ${rows.length} · Без даты ${counts.withoutDate} · Пропущено ${counts.skipped} · Ошибок ${counts.errors}`,
    '',
    ...(lines.length ? lines : ['Дат рождения не найдено.'])
  ].join('\n');
};

/**
 * One-off (or repeated) profile sweep for all stored users.
 * Sends nothing to chats, never touches greeting progress, and skips
 * recently checked, manual and deleted birthdays via the shared sync claim.
 */
export const runSyncUserBirthdays = async ({
  getChat,
  delayMs = DEFAULT_DELAY_MS,
  sleep = defaultSleep,
  now = () => new Date()
} = {}) => {
  const counts = {
    checked: 0,
    added: 0,
    updated: 0,
    withoutDate: 0,
    skipped: 0,
    errors: 0
  };

  const userCursor = User.find({ telegramId: { $gt: 0 } })
    .select({ telegramId: 1, birthday: 1 })
    .lean()
    .cursor();

  for await (const user of userCursor) {
    let result;
    try {
      result = await syncBirthdayFromTelegram({
        getChat,
        telegramId: user.telegramId,
        userId: user._id,
        now: now()
      });
    } catch (syncError) {
      logError(syncError, {
        context: 'SYNC_USER_BIRTHDAYS_USER_ERROR',
        telegramId: user.telegramId
      });
      counts.errors += 1;
      continue;
    }

    if (result.status === 'ok') {
      counts.checked += 1;
      if (!result.monthDay) {
        counts.withoutDate += 1;
      } else if (!result.previousMonthDay) {
        counts.added += 1;
      } else if (result.previousMonthDay !== result.monthDay) {
        counts.updated += 1;
      }
    } else if (result.status === 'error') {
      counts.errors += 1;
    } else {
      counts.skipped += 1;
    }

    // Only a Telegram rate limit (429) pauses the whole traversal. Any
    // other per-user error delays just that user's next attempt.
    if (result.pauseMs && result.pauseMs > 0) {
      await sleep(result.pauseMs);
    } else if (delayMs > 0 && result.status === 'ok') {
      await sleep(delayMs);
    }
  }

  return counts;
};

const executeBirthdaySyncScript = async () => {
  const { values } = parseArgs({
    options: {
      'db-only': { type: 'boolean' },
      apply: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  if (values.help) return console.log(usage);
  const dbOnly = values['db-only'] === true;
  if (dbOnly && values.apply) throw new Error('Выбери один режим.\n' + usage);

  config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
  const production = process.env.NODE_ENV === 'production';
  const token = production
    ? process.env.PROD_BOT_TOKEN || process.env.BOT_TOKEN
    : process.env.BOT_TOKEN;
  if (!dbOnly && !token) {
    throw new Error(production ? 'Не задан PROD_BOT_TOKEN или BOT_TOKEN' : 'Не задан BOT_TOKEN');
  }
  const telegram = dbOnly ? null : new Telegram(token);
  const getChat = (telegramId) => telegram.getChat(telegramId);
  try {
    await connectDB(values.apply ? {} : { autoCreate: false, autoIndex: false });
    if (telegram) await validateBotAndDatabaseEnvironmentCompatibility({ telegram });

    if (!values.apply) {
      console.log(dbOnly ? '🎂 Дни рождения из MongoDB' : '🎂 Дни рождения из профилей Telegram');
      console.log('Только чтение. Сообщения не отправляются.');
      const report = await collectBirthdayReport({
        dbOnly,
        getChat,
        onProgress: (checked, found) => console.log(`Проверено ${checked}, найдено дат ${found}`)
      });
      console.log(formatBirthdayReport(report));
      return;
    }

    const counts = await runSyncUserBirthdays({ getChat });

    console.log(
      `Проверено: ${counts.checked}, добавлено дат: ${counts.added}, обновлено дат: ${counts.updated}, ` +
        `без даты: ${counts.withoutDate}, пропущено: ${counts.skipped}, ошибок: ${counts.errors}`
    );

    return counts;
  } finally {
    await disconnectDB();
  }
};

const isDirectScriptRun =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isDirectScriptRun) {
  executeBirthdaySyncScript().catch((error) => {
    let message = String(error.message || 'Ошибка выполнения');
    for (const token of [process.env.PROD_BOT_TOKEN, process.env.BOT_TOKEN]) {
      if (token) message = message.replaceAll(token, '[скрыто]');
    }
    console.error(message);
    process.exitCode = 1;
  });
}
