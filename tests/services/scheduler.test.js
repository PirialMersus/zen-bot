import { describe, expect, it, vi } from 'vitest';
import Reminder from '../../src/models/Reminder.js';
import User from '../../src/models/User.js';
import { Pointer } from '../../src/models/Pointer.js';
import { isQuietNow, getQuietEndDate } from '../../src/services/quietHours.js';
import { getNextPointerForUser } from '../../src/services/pointers.js';
import { runSchedulerTick } from '../../src/services/scheduler.js';
import { BIRTHDAY_GREETINGS } from '../../src/constants/birthdayGreetings.js';

describe('Планировщик и тихие часы (Scheduler & Quiet Hours)', () => {
  it('должен возвращать false, если тихие часы отключены', () => {
    const testUser = {
      quietHours: { enabled: false, start: 23, end: 8 },
      timezone: 'UTC'
    };
    const testDate = new Date('2026-08-31T02:00:00Z');

    const result = isQuietNow(testUser, testDate);

    expect(result).toBe(false);
  });

  it('должен определять активные тихие часы при переходе через полночь', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'UTC'
    };

    const midnightDate = new Date('2026-08-31T01:30:00Z');
    const afternoonDate = new Date('2026-08-31T14:00:00Z');

    expect(isQuietNow(testUser, midnightDate)).toBe(true);
    expect(isQuietNow(testUser, afternoonDate)).toBe(false);
  });

  it('должен корректно учитывать часовой пояс пользователя', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'Europe/Warsaw'
    };

    const targetDateUtc = new Date('2026-08-31T22:30:00Z');

    const result = isQuietNow(testUser, targetDateUtc);

    expect(result).toBe(true);
  });

  it('должен вычислять окончание тихих часов на следующее утро при вызове поздно вечером', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'UTC'
    };
    const lateEveningDate = new Date('2026-10-27T23:30:00Z');
    const expectedEndDate = new Date('2026-10-28T08:00:00Z');

    const result = getQuietEndDate(testUser, lateEveningDate);

    expect(result.toISOString()).toBe(expectedEndDate.toISOString());
  });

  it('должен вычислять окончание тихих часов на текущее утро при вызове ранним утром', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'UTC'
    };
    const earlyMorningDate = new Date('2026-10-28T07:15:00Z');
    const expectedEndDate = new Date('2026-10-28T08:00:00Z');

    const result = getQuietEndDate(testUser, earlyMorningDate);

    expect(result.toISOString()).toBe(expectedEndDate.toISOString());
  });

  it('должен корректно определять статус тихих часов с произвольными минутами', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, startMinute: 35, end: 7, endMinute: 0 },
      timezone: 'UTC'
    };

    const beforeQuietTime = new Date('2026-10-27T23:34:00Z');
    const exactStartTime = new Date('2026-10-27T23:35:00Z');
    const middleOfQuietTime = new Date('2026-10-28T04:12:00Z');
    const rightBeforeEndTime = new Date('2026-10-28T06:59:00Z');
    const exactEndTime = new Date('2026-10-28T07:00:00Z');

    expect(isQuietNow(testUser, beforeQuietTime)).toBe(false);
    expect(isQuietNow(testUser, exactStartTime)).toBe(true);
    expect(isQuietNow(testUser, middleOfQuietTime)).toBe(true);
    expect(isQuietNow(testUser, rightBeforeEndTime)).toBe(true);
    expect(isQuietNow(testUser, exactEndTime)).toBe(false);
  });

  it('должен корректно рассчитывать окончание тихих часов с минутами', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, startMinute: 35, end: 7, endMinute: 15 },
      timezone: 'UTC'
    };

    const eveningDate = new Date('2026-10-27T23:50:00Z');
    const morningDate = new Date('2026-10-28T05:00:00Z');
    const expectedEndDate = new Date('2026-10-28T07:15:00Z');

    expect(getQuietEndDate(testUser, eveningDate).toISOString()).toBe(
      expectedEndDate.toISOString()
    );
    expect(getQuietEndDate(testUser, morningDate).toISOString()).toBe(
      expectedEndDate.toISOString()
    );
  });

  it('должен находить только активные напоминания, чей срок выполнения наступил', async () => {
    const currentTime = new Date();
    const pastTime = new Date(currentTime.getTime() - 60000);
    const futureTime = new Date(currentTime.getTime() + 60000);

    await Reminder.create({
      userId: '1001',
      chatId: 1001,
      text: 'Напоминание 1',
      intervalMinutes: 15,
      isActive: true,
      nextRunAt: pastTime
    });

    await Reminder.create({
      userId: '1002',
      chatId: 1002,
      text: 'Напоминание 2 (в будущем)',
      intervalMinutes: 15,
      isActive: true,
      nextRunAt: futureTime
    });

    await Reminder.create({
      userId: '1003',
      chatId: 1003,
      text: 'Напоминание 3 (на паузе)',
      intervalMinutes: 15,
      isActive: false,
      nextRunAt: pastTime
    });

    const readyReminders = await Reminder.find({
      isActive: true,
      nextRunAt: { $lte: currentTime }
    });

    expect(readyReminders.length).toBe(1);
    expect(readyReminders[0].userId).toBe(1001);
  });

  it('должен сдвигать короткое напоминание в тихие часы на свой интервал', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'UTC'
    };
    const currentNightTime = new Date('2026-10-27T23:15:00Z');
    const intervalMinutes = 5;

    const quietEndDate = getQuietEndDate(testUser, currentNightTime);
    const nextByInterval = new Date(currentNightTime.getTime() + intervalMinutes * 60 * 1000);
    const nextScheduledDate = nextByInterval < quietEndDate ? nextByInterval : quietEndDate;

    expect(nextScheduledDate.toISOString()).toBe('2026-10-27T23:20:00.000Z');
  });

  it('должен сдвигать суточное напоминание в тихие часы на момент окончания тихих часов', () => {
    const testUser = {
      quietHours: { enabled: true, start: 23, end: 8 },
      timezone: 'UTC'
    };
    const currentNightTime = new Date('2026-10-28T07:19:00Z');
    const intervalMinutes = 1440;

    const quietEndDate = getQuietEndDate(testUser, currentNightTime);
    const nextByInterval = new Date(currentNightTime.getTime() + intervalMinutes * 60 * 1000);
    const nextScheduledDate = nextByInterval < quietEndDate ? nextByInterval : quietEndDate;

    expect(nextScheduledDate.toISOString()).toBe('2026-10-28T08:00:00.000Z');
  });
});

describe('Рандомные напоминания — фильтр по тегу тишина', () => {
  it('должен возвращать только указатели с тегом тишина для рандомного напоминания', async () => {
    await Pointer.create({ text: 'Тишина для напоминания', tags: ['тишина'], isActive: true });
    await Pointer.create({
      text: 'Практика — не для напоминания',
      tags: ['практика'],
      isActive: true
    });
    await Pointer.create({ text: 'Без тега — не для напоминания', tags: [], isActive: true });

    const telegramUserId = 55500001;
    await User.create({ telegramId: telegramUserId });

    const pointer = await getNextPointerForUser(telegramUserId, 'тишина');

    expect(pointer).not.toBeNull();
    expect(pointer.tags).toContain('тишина');
    expect(pointer.text).toBe('Тишина для напоминания');
  });

  it('не должен возвращать указатель, если нет ни одного с тегом тишина', async () => {
    await Pointer.create({ text: 'Только практика', tags: ['практика'], isActive: true });
    await Pointer.create({ text: 'Без тегов вообще', tags: [], isActive: true });

    const telegramUserId = 55500002;
    await User.create({ telegramId: telegramUserId });

    const pointer = await getNextPointerForUser(telegramUserId, 'тишина');

    expect(pointer).toBeNull();
  });

  it('рандомное напоминание без тишина-указателей не должно подменять текст напоминания', async () => {
    await Pointer.create({ text: 'Любой активный без тишины', tags: ['практика'], isActive: true });

    const telegramUserId = 55500003;
    const fixedReminderText = 'Мой фиксированный текст напоминания';

    await User.create({ telegramId: telegramUserId });

    const pointer = await getNextPointerForUser(telegramUserId, 'тишина');

    const actualMessageText = pointer
      ? pointer.source
        ? `${pointer.text}\n\n— ${pointer.source}`
        : pointer.text
      : fixedReminderText;

    expect(actualMessageText).toBe(fixedReminderText);
  });

  it('должен чередовать указатели с тегом тишина без повторов', async () => {
    await Pointer.create({ text: 'Тишина X', tags: ['тишина'], isActive: true });
    await Pointer.create({ text: 'Тишина Y', tags: ['тишина'], isActive: true });

    const telegramUserId = 55500004;
    await User.create({ telegramId: telegramUserId });

    const firstPointer = await getNextPointerForUser(telegramUserId, 'тишина');
    const secondPointer = await getNextPointerForUser(telegramUserId, 'тишина');

    expect(firstPointer).not.toBeNull();
    expect(secondPointer).not.toBeNull();
    expect(firstPointer.tags).toContain('тишина');
    expect(secondPointer.tags).toContain('тишина');
    expect(firstPointer.text).not.toBe(secondPointer.text);
  });

  it('не должен добавлять футер автоудаления в текст сообщения указателя', () => {
    const pointer = {
      text: 'Внимательность — это ключ',
      source: 'Будда'
    };
    const deleteAfterSeconds = 30;
    const isPointerMessage = true;

    const formattedPointerText = pointer.source
      ? `${pointer.text}\n\n— ${pointer.source}`
      : pointer.text;

    const footer =
      deleteAfterSeconds && !isPointerMessage
        ? `\n\n<i>(автоудаление через ${deleteAfterSeconds} сек)</i>`
        : '';

    const finalMessageText = formattedPointerText + footer;

    expect(finalMessageText).not.toContain('автоудаление');
    expect(finalMessageText).toBe('Внимательность — это ключ\n\n— Будда');
  });
});

describe('Планировщик с поздравлениями ко дню рождения', () => {
  const createBirthdayTickUser = async (telegramId) =>
    User.create({
      telegramId,
      timezone: 'UTC',
      language: 'ru',
      quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 },
      birthday: {
        monthDay: '09-05',
        source: 'manual',
        cycleYear: null,
        nextIndex: 0,
        nextAllowedAt: null
      }
    });

  const createMockBot = () => ({
    telegram: {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 777 })
    }
  });

  it('выполняет настоящий тик при пустой коллекции напоминаний и отправляет первое поздравление', async () => {
    const telegramId = 93001;
    await createBirthdayTickUser(telegramId);
    const bot = createMockBot();

    await runSchedulerTick(bot, new Date('2026-09-05T08:00:00.000Z'));

    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.telegram.sendMessage.mock.calls[0][0]).toBe(telegramId);
    expect(bot.telegram.sendMessage.mock.calls[0][1]).toBe(BIRTHDAY_GREETINGS[0].ru);

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(1);
    expect(storedUser.birthday.cycleYear).toBe(2026);
  });

  it('при совпадении с обычным напоминанием откладывает поздравление, но не дольше пяти минут от срока', async () => {
    const telegramId = 93002;
    await createBirthdayTickUser(telegramId);
    const reminder = await Reminder.create({
      userId: String(telegramId),
      chatId: telegramId,
      text: 'Обычное напоминание',
      intervalMinutes: 60,
      isActive: true,
      nextRunAt: new Date('2026-09-05T08:00:00.000Z')
    });
    const bot = createMockBot();

    // Тик 08:00: обычное напоминание уходит первым, поздравление отложено без траты текста.
    await runSchedulerTick(bot, new Date('2026-09-05T08:00:00.000Z'));
    expect(bot.telegram.sendMessage.mock.calls.map((call) => call[1])).toEqual([
      'Обычное напоминание'
    ]);
    expect((await User.findOne({ telegramId }).lean()).birthday.nextIndex).toBe(0);

    // Тик 08:05: напоминание снова совпадает в этом же тике, но отсрочка ограничена
    // пятью минутами от срока поздравления — разрешены обе отправки.
    await Reminder.updateOne(
      { _id: reminder._id },
      { $set: { nextRunAt: new Date('2026-09-05T08:05:00.000Z'), lockedAt: null } }
    );
    await runSchedulerTick(bot, new Date('2026-09-05T08:05:00.000Z'));

    const sentTexts = bot.telegram.sendMessage.mock.calls.map((call) => call[1]);
    expect(sentTexts.filter((text) => text === BIRTHDAY_GREETINGS[0].ru)).toHaveLength(1);
    expect(sentTexts.filter((text) => text.includes('Обычное напоминание'))).toHaveLength(2);

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(1);
  });
});
