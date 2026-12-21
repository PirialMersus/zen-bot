import { describe, expect, it, vi } from 'vitest';
import User from '../../src/models/User.js';
import { syncBirthdayFromTelegram } from '../../src/services/birthdaySync.js';
import { runSyncUserBirthdays } from '../../scripts/syncUserBirthdays.js';

const NOW = new Date('2026-09-01T10:00:00.000Z');

describe('Синхронизация дня рождения из Telegram', () => {
  it('сохраняет день и месяц из профиля для документа без поля birthday, год не сохраняет', async () => {
    const telegramId = 61001;
    await User.create({ telegramId });

    const getChat = vi
      .fn()
      .mockResolvedValue({ id: telegramId, birthdate: { day: 5, month: 9, year: 1990 } });

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('ok');
    expect(result.monthDay).toBe('09-05');
    expect(getChat).toHaveBeenCalledWith(telegramId);

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBe('09-05');
    expect(storedUser.birthday.source).toBe('telegram');
    expect(storedUser.birthday.year).toBeUndefined();
    expect(new Date(storedUser.birthday.checkedAt).getTime()).toBe(NOW.getTime());
    expect(new Date(storedUser.birthday.checkAfter).getTime()).toBeGreaterThan(
      NOW.getTime() + 29 * 24 * 60 * 60 * 1000
    );
    expect(new Date(storedUser.birthday.checkAfter).getTime()).toBeLessThanOrEqual(
      NOW.getTime() + 31 * 24 * 60 * 60 * 1000
    );
  });

  it('работает с сырым документом без поля birthday, как старые пользователи в боевой базе', async () => {
    const telegramId = 61021;
    await User.collection.insertOne({ telegramId, language: 'ru' });
    const getChat = vi.fn().mockResolvedValue({ birthdate: { day: 3, month: 4 } });

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('ok');
    expect(result.monthDay).toBe('04-03');
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBe('04-03');
    expect(storedUser.birthday.source).toBe('telegram');
  });

  it('при успешном ответе без даты очищает прежнюю дату, но не трогает прогресс серии', async () => {
    const telegramId = 61002;
    const nextAllowedAt = new Date('2026-09-05T12:00:00.000Z');
    await User.create({
      telegramId,
      birthday: {
        monthDay: '09-05',
        source: 'telegram',
        checkedAt: new Date('2026-08-01T10:00:00.000Z'),
        checkAfter: new Date('2026-08-31T10:00:00.000Z'),
        cycleYear: 2026,
        nextIndex: 3,
        nextAllowedAt
      }
    });

    const getChat = vi.fn().mockResolvedValue({ id: telegramId });
    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('ok');
    expect(result.monthDay).toBeNull();

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBeNull();
    expect(storedUser.birthday.source).toBeNull();
    expect(storedUser.birthday.cycleYear).toBe(2026);
    expect(storedUser.birthday.nextIndex).toBe(3);
    expect(new Date(storedUser.birthday.nextAllowedAt).getTime()).toBe(nextAllowedAt.getTime());
    expect(new Date(storedUser.birthday.checkedAt).getTime()).toBe(NOW.getTime());
  });

  it('пропускает недавнюю проверку и повторяет её после 30 дней', async () => {
    const telegramId = 61003;
    await User.create({
      telegramId,
      birthday: {
        monthDay: null,
        source: null,
        checkedAt: NOW,
        checkAfter: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000)
      }
    });
    const getChat = vi.fn().mockResolvedValue({ birthdate: { day: 1, month: 1 } });

    const earlyResult = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });
    expect(earlyResult.status).toBe('skipped');
    expect(getChat).not.toHaveBeenCalled();

    const laterNow = new Date(NOW.getTime() + 31 * 24 * 60 * 60 * 1000);
    const laterResult = await syncBirthdayFromTelegram({ getChat, telegramId, now: laterNow });
    expect(laterResult.status).toBe('ok');
    expect(laterResult.monthDay).toBe('01-01');
    expect(getChat).toHaveBeenCalledTimes(1);
  });

  it('при сетевой ошибке сохраняет дату и checkedAt, откладывает повторную попытку', async () => {
    const telegramId = 61004;
    const previousCheckedAt = new Date('2026-08-01T10:00:00.000Z');
    await User.create({
      telegramId,
      birthday: {
        monthDay: '09-05',
        source: 'telegram',
        checkedAt: previousCheckedAt,
        checkAfter: new Date('2026-08-31T10:00:00.000Z'),
        nextIndex: 2
      }
    });
    const getChat = vi.fn().mockRejectedValue(new Error('socket hang up'));

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('error');
    expect(result.pauseMs).toBeNull();
    expect(result.retryAfterMs).toBeNull();
    expect(result.nextAttemptDelayMs).toBe(60 * 60 * 1000);
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBe('09-05');
    expect(new Date(storedUser.birthday.checkedAt).getTime()).toBe(previousCheckedAt.getTime());
    expect(storedUser.birthday.nextIndex).toBe(2);
    const checkAfterMs = new Date(storedUser.birthday.checkAfter).getTime();
    expect(checkAfterMs).toBeGreaterThan(NOW.getTime());
    expect(checkAfterMs).toBeLessThan(NOW.getTime() + 2 * 60 * 60 * 1000);
  });

  it('при 429 выдерживает retry_after', async () => {
    const telegramId = 61005;
    await User.create({ telegramId });
    const rateLimitError = new Error('Too Many Requests');
    rateLimitError.response = { error_code: 429, parameters: { retry_after: 600 } };
    const getChat = vi.fn().mockRejectedValue(rateLimitError);

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('error');
    expect(result.retryAfterMs).toBe(600 * 1000);
    expect(result.pauseMs).toBe(600 * 1000);
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(new Date(storedUser.birthday.checkAfter).getTime()).toBe(NOW.getTime() + 600 * 1000);
    expect(storedUser.birthday.checkedAt).toBeNull();
  });

  it('ручной ввод во время запроса побеждает ответ Telegram', async () => {
    const telegramId = 61006;
    await User.create({ telegramId });

    const getChat = vi.fn().mockImplementation(async () => {
      await User.updateOne(
        { telegramId },
        { $set: { 'birthday.monthDay': '01-01', 'birthday.source': 'manual' } }
      );
      return { birthdate: { day: 5, month: 9 } };
    });

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('skipped');
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBe('01-01');
    expect(storedUser.birthday.source).toBe('manual');
  });

  it('удаление во время запроса побеждает ответ Telegram', async () => {
    const telegramId = 61007;
    await User.create({
      telegramId,
      birthday: { monthDay: '09-05', source: 'telegram', checkedAt: null, checkAfter: null }
    });

    const getChat = vi.fn().mockImplementation(async () => {
      await User.updateOne(
        { telegramId },
        { $set: { 'birthday.monthDay': null, 'birthday.source': 'deleted' } }
      );
      return { birthdate: { day: 5, month: 9 } };
    });

    const result = await syncBirthdayFromTelegram({ getChat, telegramId, now: NOW });

    expect(result.status).toBe('skipped');
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.monthDay).toBeNull();
    expect(storedUser.birthday.source).toBe('deleted');
  });

  it('скрипт синхронизации: два запуска подряд, без сообщений, прогресс серии сохранён', async () => {
    const dueUserId = 61011;
    const manualUserId = 61012;
    const recentUserId = 61013;
    const runNow = new Date();

    await User.create({
      telegramId: dueUserId,
      birthday: {
        monthDay: null,
        source: null,
        checkedAt: null,
        checkAfter: null,
        cycleYear: 2026,
        nextIndex: 2,
        nextAllowedAt: new Date(runNow.getTime() + 60 * 60 * 1000)
      }
    });
    await User.create({
      telegramId: manualUserId,
      birthday: { monthDay: '03-04', source: 'manual', checkedAt: null, checkAfter: null }
    });
    await User.create({
      telegramId: recentUserId,
      birthday: {
        monthDay: null,
        source: null,
        checkedAt: runNow,
        checkAfter: new Date(runNow.getTime() + 30 * 24 * 60 * 60 * 1000)
      }
    });

    const sleep = vi.fn().mockResolvedValue();
    const getChat = vi.fn().mockResolvedValue({ birthdate: { day: 7, month: 8 } });

    const firstCounts = await runSyncUserBirthdays({
      getChat,
      delayMs: 0,
      sleep,
      now: () => runNow
    });
    expect(firstCounts).toEqual({
      checked: 1,
      added: 1,
      updated: 0,
      withoutDate: 0,
      skipped: 2,
      errors: 0
    });
    expect(getChat).toHaveBeenCalledTimes(1);
    expect(getChat).toHaveBeenCalledWith(dueUserId);

    const secondCounts = await runSyncUserBirthdays({
      getChat,
      delayMs: 0,
      sleep,
      now: () => runNow
    });
    expect(secondCounts).toEqual({
      checked: 0,
      added: 0,
      updated: 0,
      withoutDate: 0,
      skipped: 3,
      errors: 0
    });
    expect(getChat).toHaveBeenCalledTimes(1);

    const dueUser = await User.findOne({ telegramId: dueUserId }).lean();
    expect(dueUser.birthday.monthDay).toBe('08-07');
    expect(dueUser.birthday.source).toBe('telegram');
    expect(dueUser.birthday.nextIndex).toBe(2);
    expect(dueUser.birthday.cycleYear).toBe(2026);

    const manualUser = await User.findOne({ telegramId: manualUserId }).lean();
    expect(manualUser.birthday.monthDay).toBe('03-04');
    expect(manualUser.birthday.source).toBe('manual');
  });

  it('скрипт не останавливает обход при 403 у одного пользователя и не спит час', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const forbiddenUserId = 61031;
    const dueUserId = 61032;
    await User.create({ telegramId: forbiddenUserId });
    await User.create({ telegramId: dueUserId });

    const forbiddenError = new Error('Forbidden: bot was blocked by the user');
    forbiddenError.response = {
      error_code: 403,
      description: 'Forbidden: bot was blocked by the user'
    };

    const getChat = vi.fn(async (telegramId) => {
      if (telegramId === forbiddenUserId) throw forbiddenError;
      return { birthdate: { day: 2, month: 3 } };
    });
    const sleep = vi.fn().mockResolvedValue(undefined);

    const counts = await runSyncUserBirthdays({
      getChat,
      delayMs: 0,
      sleep,
      now: () => new Date()
    });

    expect(counts.errors).toBe(1);
    expect(counts.checked).toBe(1);
    expect(counts.added).toBe(1);
    expect(getChat).toHaveBeenCalledTimes(2);
    expect(sleep).not.toHaveBeenCalledWith(60 * 60 * 1000);
    expect(sleep).not.toHaveBeenCalled();

    const dueUser = await User.findOne({ telegramId: dueUserId }).lean();
    expect(dueUser.birthday.monthDay).toBe('03-02');
    vi.restoreAllMocks();
  });
});
