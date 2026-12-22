// tests/services/pointerCadence.test.js
import { expect, it, vi } from 'vitest';
import User from '../../src/models/User.js';
import Reminder from '../../src/models/Reminder.js';
import { Pointer } from '../../src/models/Pointer.js';
import { runSchedulerTick } from '../../src/services/scheduler.js';

const base = Date.parse('2026-12-22T10:00:00Z');
const at = (offset) => new Date(base + offset);
const setup = async (id, quietHours = { enabled: false }) => {
  await User.create({ telegramId: id, language: 'ru', timezone: 'UTC', quietHours });
  return Reminder.create({
    userId: id,
    chatId: id,
    intervalMinutes: 5,
    text: 'Fallback',
    isRandomPointer: true,
    nextRunAt: at(0)
  });
};
const fixture = async () => {
  await Pointer.create({ text: 'Тестовый указатель', tags: ['тишина'], isActive: true });
  return { telegram: { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) } };
};

it('keeps the five-minute pointer slot across tick jitter, for admin and ordinary accounts', async () => {
  const bot = await fixture();
  const ids = [Number(process.env.CREATOR_ID), 24399];
  for (const id of ids) await setup(id);
  const seen = new Map(ids.map((id) => [id, []]));
  let minute = 0;
  bot.telegram.sendMessage.mockImplementation(async (chatId) => {
    seen.get(chatId).push(minute);
    return { message_id: minute + 1 };
  });
  for (minute = 0; minute <= 10; minute++) {
    const jitter = minute === 0 ? 950 : minute === 5 ? 100 : 400;
    const time = at(minute * 60000 + jitter);
    await runSchedulerTick(bot, time);
    if (minute === 5) await runSchedulerTick(bot, time);
  }
  for (const id of ids) {
    expect(seen.get(id)).toEqual([0, 5, 10]);
    const calls = bot.telegram.sendMessage.mock.calls.filter(([chat]) => chat === id);
    expect(calls.map(([, text]) => text)).toEqual(Array(3).fill('Тестовый указатель'));
    expect((await Reminder.findOne({ userId: id })).nextRunAt).toEqual(at(900000));
  }
});

it('sends one overdue pointer after downtime without replaying missed slots', async () => {
  const bot = await fixture();
  const reminder = await setup(24400);
  for (const offset of [1199900, 1199900, 1200050]) await runSchedulerTick(bot, at(offset));
  expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
  expect((await Reminder.findById(reminder.id)).nextRunAt).toEqual(at(1499900));
});

it('resumes the five-minute cadence from quiet-hour end, not the late wake-up tick', async () => {
  const bot = await fixture();
  await setup(24401, { enabled: true, start: 9, end: 10, endMinute: 5 });
  await runSchedulerTick(bot, at(950));
  expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
  for (const offset of [300950, 600100]) await runSchedulerTick(bot, at(offset));
  expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(2);
});

it.each([
  { kind: 'empty', tokens: [] },
  { kind: 'invalid', tokens: ['not-an-expo-token'] }
])(
  'preserves the pointer queue when explicit app delivery has $kind tokens',
  async ({ tokens }) => {
    const id = 24402;
    const bot = await fixture();
    const record = await setup(id);
    await User.updateOne({ telegramId: id }, { notificationChannel: 'app', pushTokens: tokens });
    const push = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected push'));
    try {
      await runSchedulerTick(bot, at(0));
      await runSchedulerTick(bot, at(300000));
      expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
      const recordAfterRetry = await Reminder.findById(record.id);
      expect(recordAfterRetry.lastSentAt).toBeFalsy();
      expect(recordAfterRetry.lockOwner).toBeNull();
      expect(recordAfterRetry.nextRunAt).toEqual(at(600000));
      const user = await User.findOne({ telegramId: id });
      expect(user.tagShuffleQueue).toEqual([]);
      expect(user.tagShuffleIndex).toBe(0);
      await User.updateOne({ telegramId: id }, { notificationChannel: 'telegram' });
      await runSchedulerTick(bot, at(600000));
      expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
      expect((await Reminder.findById(record.id)).lastSentAt).toEqual(at(600000));
    } finally {
      push.mockRestore();
    }
  }
);
