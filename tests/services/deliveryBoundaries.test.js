// tests/services/deliveryBoundaries.test.js
import { afterEach, describe, expect, it, vi } from 'vitest';
import User from '../../src/models/User.js';
import Reminder from '../../src/models/Reminder.js';
import Session from '../../src/models/Session.js';
import CleanupSummary from '../../src/models/CleanupSummary.js';
import { calculateDailyNextRun, runSchedulerTick } from '../../src/services/scheduler.js';
import { getQuietEndDate } from '../../src/services/quietHours.js';
import { processBirthdayGreetings } from '../../src/services/birthdayGreetings.js';
import { BIRTHDAY_GREETINGS } from '../../src/constants/birthdayGreetings.js';
import { createMockContext } from '../helpers/mockContext.js';

const base = new Date('2026-09-05T10:00:00Z');
const after = (seconds) => new Date(+base + seconds * 1000);
const schedule = async (id, change = {}) => {
  await User.create({ telegramId: id, timezone: 'UTC', quietHours: { enabled: false } });
  return Reminder.create({
    userId: id,
    chatId: id,
    text: 'Synthetic fixture',
    intervalMinutes: 1,
    nextRunAt: base,
    ...change
  });
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Timezone and delivery boundaries', () => {
  it.each([
    ['2026-03-28T22:40:00Z', '2026-03-29T01:30:00Z'],
    ['2026-03-29T21:40:00Z', '2026-03-30T00:30:00Z'],
    ['2026-10-25T22:40:00Z', '2026-10-26T01:30:00Z']
  ])(
    'keeps 02:30 local for the next calendar day from %s, with DST normalization only on the gap day',
    (from, expected) => {
      const user = {
        timezone: 'Europe/Warsaw',
        quietHours: { enabled: true, start: 23, end: 2, endMinute: 30 }
      };
      expect(calculateDailyNextRun('02:30', user.timezone, new Date(from))).toEqual(
        new Date(expected)
      );
      expect(getQuietEndDate(user, new Date(from))).toEqual(new Date(expected));
    }
  );

  it('Telegram retry_after postpones a due reminder, then sends exactly once without marking failed delivery as sent', async () => {
    const record = await schedule(39102),
      bot = { telegram: createMockContext().telegram };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    bot.telegram.sendMessage.mockRejectedValueOnce(
      Object.assign(new Error('retry later'), {
        response: { error_code: 429, parameters: { retry_after: 150 } }
      })
    );
    await runSchedulerTick(bot, base);
    const waiting = await Reminder.findById(record.id);
    expect(waiting.lastSentAt).toBeFalsy();
    expect(waiting.nextRunAt).toEqual(after(150));
    expect(waiting.lockedAt).toBeNull();
    await runSchedulerTick(bot, after(149));
    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
    await runSchedulerTick(bot, after(150));
    await runSchedulerTick(bot, after(150));
    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(2);
    expect((await Reminder.findById(record.id)).lastSentAt).toEqual(after(150));
  });

  it('a second tick while Telegram is still processing does not send the same minute twice', async () => {
    const record = await schedule(39103),
      bot = { telegram: createMockContext().telegram };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let entered, release;
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    bot.telegram.sendMessage.mockImplementationOnce(() => {
      entered();
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    const inFlight = runSchedulerTick(bot, base);
    try {
      await started;
      await runSchedulerTick(bot, base);
      expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
    } finally {
      release({ message_id: 1 });
      await inFlight;
    }
    expect((await Reminder.findById(record.id)).lockedAt).toBeNull();
  });

  it('recovers an abandoned lease but leaves a fresh worker alone', async () => {
    const record = await schedule(39104, { lockedAt: base, lockOwner: 'synthetic worker' });
    const bot = { telegram: createMockContext().telegram };
    await runSchedulerTick(bot, after(119));
    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    await runSchedulerTick(bot, after(121));
    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
    expect((await Reminder.findById(record.id)).lockOwner).toBeNull();
  });

  it('group delivery rejection cannot clear a private profile, its session, or its private reminder', async () => {
    const id = 39105;
    const group = await schedule(id, { chatId: -400 });
    const personal = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Private',
      intervalMinutes: 20,
      nextRunAt: after(1200)
    });
    await Session.create({ key: id + ':' + id, data: { test: true } });
    const bot = { telegram: createMockContext().telegram };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    bot.telegram.sendMessage.mockRejectedValueOnce(
      Object.assign(new Error('Forbidden'), {
        response: { error_code: 403, description: 'Forbidden: bot was kicked from the group chat' }
      })
    );
    await runSchedulerTick(bot, base);
    expect(await User.exists({ telegramId: id })).toBeTruthy();
    expect(await Session.exists({ key: id + ':' + id })).toBeTruthy();
    expect(await Reminder.exists({ _id: personal._id })).toBeTruthy();
    expect(await CleanupSummary.countDocuments()).toBe(0);
    expect((await Reminder.findById(group.id)).lastSentAt).toBeFalsy();
  });

  it('an uncertain Expo response keeps the birthday reservation; it never falls back to Telegram or immediately repeats', async () => {
    const id = 39106,
      bot = { telegram: createMockContext().telegram };
    await User.create({
      telegramId: id,
      language: 'uk',
      timezone: 'UTC',
      quietHours: { enabled: false },
      notificationChannel: 'app',
      pushTokens: ['ExpoPushToken[test]'],
      birthday: { monthDay: '09-05', source: 'manual' }
    });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{}] }) });
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const first = await processBirthdayGreetings({ bot, now: base, sentThisTick: new Set() });
    expect(first.uncertain).toBe(1);
    expect((await User.findOne({ telegramId: id })).birthday.nextIndex).toBe(1);
    await processBirthdayGreetings({ bot, now: after(60), sentThisTick: new Set() });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body)[0].body).toBe(BIRTHDAY_GREETINGS[0].uk);
    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
  });
});
