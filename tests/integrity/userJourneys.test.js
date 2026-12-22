// tests/integrity/userJourneys.test.js
import { Context } from 'telegraf';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bot } from '../../src/bot.js';
import User from '../../src/models/User.js';
import Session from '../../src/models/Session.js';
import Reminder from '../../src/models/Reminder.js';
import CleanupSummary from '../../src/models/CleanupSummary.js';
import { Pointer, PointerEn } from '../../src/models/Pointer.js';
import { getUi } from '../../src/constants/ui.js';
import { getTexts } from '../../src/constants/texts.js';
import { getButtons } from '../../src/constants/buttons.js';
import { runSchedulerTick } from '../../src/services/scheduler.js';
import { rescheduleForPreferences } from '../../src/services/reminderSchedule.js';
import { deliverReminder } from '../../src/services/reminderDelivery.js';
import { clearUserCache } from '../../src/middlewares/activity.js';
import { createMockContext } from '../helpers/mockContext.js';

const scenario = (id, language = 'ru') => {
  const api = createMockContext({ userId: id }).telegram;
  const from = { id, first_name: 'Test', language_code: language };
  const chat = { type: 'private', id };
  let sequence = 0;
  const update = async (data) => {
    const ctx = new Context({ update_id: ++sequence, ...data }, api, {
      id: 99,
      username: 'test_bot'
    });
    await bot.middleware()(ctx, async () => {});
  };
  return {
    api,
    text: (text) =>
      update({
        message: {
          from,
          chat,
          text,
          message_id: sequence + 1,
          ...(text.startsWith('/')
            ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] }
            : {})
        }
      }),
    click: (data, shown = 'card') =>
      update({
        callback_query: {
          data,
          from,
          id: 'test' + sequence,
          message: { chat, text: shown, message_id: sequence + 1 }
        }
      }),
    membership: (chat) =>
      update({ my_chat_member: { chat, from, new_chat_member: { status: 'kicked' } } }),
    session: async () => (await Session.findOne({ key: id + ':' + id }).lean())?.data
  };
};

afterEach(() => {
  clearUserCache();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Navigation and delivery across real routes', () => {
  it.each(['ru', 'en', 'uk', 'es'])(
    'localizes feedback, handles failure, and discards it on navigation (%s)',
    async (language) => {
      const id = 39001;
      await User.create({ telegramId: id, language });
      const flow = scenario(id, language);
      const ui = getUi(language),
        buttons = getButtons(language),
        texts = getTexts(language);
      await flow.click('feedback:start');
      expect(flow.api.sendMessage.mock.lastCall[1]).toBe(texts.FEEDBACK_PROMPT);
      expect(flow.api.sendMessage.mock.lastCall[2].reply_markup.inline_keyboard[0][0].text).toBe(
        buttons.CANCEL
      );
      await flow.click('feedback:cancel');
      expect(flow.api.editMessageText.mock.lastCall).toContain(texts.ADMIN.REPLY_CANCELLED);
      await flow.click('feedback:start');
      await flow.text('/start');
      await flow.text('Private note');
      expect(flow.api.copyMessage).not.toHaveBeenCalled();
      await flow.click('feedback:start');
      await flow.text(buttons.BACK);
      await flow.text('Another note');
      expect(flow.api.copyMessage).not.toHaveBeenCalled();
      await flow.click('feedback:start');
      await flow.text(buttons.REMINDERS);
      await flow.text(ui.REMINDER_CREATE);
      await flow.text('Remember this');
      expect((await flow.session()).creatingReminder.text).toBe('Remember this');
      expect(flow.api.copyMessage).not.toHaveBeenCalled();
      await flow.click('feedback:start');
      flow.api.copyMessage.mockRejectedValueOnce(new Error('transport failure'));
      await flow.text('Feedback');
      expect(flow.api.sendMessage.mock.lastCall[1]).toBe(texts.FEEDBACK_FAILED);
      expect((await flow.session()).feedbackAwaiting).toBe(false);
      await flow.click('feedback:start');
      await flow.text('Feedback');
      expect(flow.api.sendMessage.mock.lastCall[1]).toBe(texts.FEEDBACK_SUCCESS);
    }
  );

  it('old search buttons cannot page a new query, skip its next page, or revive it after Back', async () => {
    const id = 39100,
      flow = scenario(id);
    await User.create({ telegramId: id, language: 'ru' });
    await Pointer.insertMany(
      ['Alpha', 'Beta'].flatMap((source) =>
        Array.from({ length: 12 }, (_, i) => ({
          source,
          number: i + 1,
          text: source + ' / ' + (i + 1)
        }))
      )
    );
    const more = () =>
      flow.api.sendMessage.mock.lastCall[2].reply_markup.inline_keyboard.flat()[0].callback_data;
    await flow.text('/find Alpha');
    const oldPage = more();
    await flow.text('/find Beta');
    const firstPage = more();
    flow.api.sendMessage.mockClear();
    await flow.click(oldPage);
    expect(flow.api.sendMessage).not.toHaveBeenCalled();
    expect(flow.api.answerCbQuery.mock.lastCall).toContain(getTexts('ru').SEARCH.EXPIRED_SESSION);
    await flow.click(firstPage);
    expect(
      flow.api.sendMessage.mock.calls.filter(([, text]) => text.startsWith('Beta /'))
    ).toHaveLength(5);
    const secondPage = more();
    flow.api.sendMessage.mockClear();
    await flow.click(firstPage);
    expect(flow.api.sendMessage).not.toHaveBeenCalled();
    await flow.text(getButtons('ru').BACK);
    flow.api.sendMessage.mockClear();
    await flow.click(secondPage);
    expect(flow.api.sendMessage).not.toHaveBeenCalled();
    expect(flow.api.answerCbQuery.mock.lastCall).toContain(getTexts('ru').SEARCH.EXPIRED_SESSION);
  });

  it.each(['ru', 'en', 'uk', 'es'])(
    'first start, settings and returning main menu stay in %s',
    async (language) => {
      const flow = scenario(39101, language),
        texts = getTexts(language),
        buttons = getButtons(language);
      await flow.text('/start');
      const welcome = flow.api.sendMessage.mock.calls.filter(([id]) => id === 39101);
      expect(welcome).toHaveLength(2);
      expect(welcome[0][1]).toBe(texts.MENU.START);
      const actions = welcome[1][2].reply_markup.inline_keyboard.flat();
      expect(actions.find((button) => button.callback_data === 'start:pointer').text).toBe(
        getUi(language).ONBOARDING_POINTER
      );
      expect(actions.find((button) => button.callback_data === 'settings:birthday:set').text).toBe(
        texts.MENU.ONBOARDING_BIRTHDAY_BUTTON
      );
      await flow.click('settings:birthday:set');
      expect((await flow.session()).isSettingBirthday).toBeTruthy();
      await flow.text(buttons.BACK);
      await flow.text('/start');
      expect(flow.api.sendMessage.mock.lastCall[1]).toBe(texts.MENU.MAIN);
      expect((await flow.session()).isSettingBirthday).toBeFalsy();
    }
  );

  it('first and returning start, visible search and exact card even after another result', async () => {
    const id = 39002,
      flow = scenario(id);
    const a = await Pointer.create({ text: 'Focus A', source: 'Writer', isActive: true });
    await Pointer.create({ text: 'Focus B', source: 'Writer', isActive: true });
    const english = await PointerEn.create({ text: 'English pointer', isActive: true });
    await flow.text('/start');
    expect(
      flow.api.sendMessage.mock.lastCall[2].reply_markup.inline_keyboard
        .flat()
        .map((b) => b.callback_data)
    ).toEqual(
      expect.arrayContaining([
        'start:pointer',
        'start:reminder',
        'settings:timezone',
        'settings:language',
        'settings:birthday:set'
      ])
    );
    flow.api.sendMessage.mockClear();
    await flow.text('/start');
    expect(flow.api.sendMessage).toHaveBeenCalledTimes(1);
    expect(flow.api.sendMessage.mock.lastCall[1]).toBe(getTexts('ru').MENU.MAIN);
    await flow.click('start:pointer');
    expect(flow.api.sendMessage.mock.calls.at(-2)[2].reply_markup.keyboard.flat()).toContain(
      getUi('ru').POINTER_SEARCH
    );
    await flow.text(getUi('ru').POINTER_SEARCH);
    expect((await flow.session()).isWaitingForSearchQuery).toBe(true);
    await flow.text('Writer');
    const card = flow.api.sendMessage.mock.calls.find(
      (call) => call[1].startsWith('Focus A') && call[2].reply_markup.inline_keyboard
    );
    expect(card).toBeDefined();
    const data = card[2].reply_markup.inline_keyboard
      .flat()
      .find((b) => b.callback_data.startsWith('pointer:to_reminder')).callback_data;
    expect(data).toBe('pointer:to_reminder:ru:' + a.id);
    await flow.click(data);
    expect((await flow.session()).creatingReminder.text).toBe(a.text);
    await flow.click('pointer:to_reminder:en:' + english.id);
    expect((await flow.session()).creatingReminder.text).toBe(english.text);
    await flow.click('pointer:to_reminder', 'Legacy visible card A');
    expect((await flow.session()).creatingReminder.text).toBe('Legacy visible card A');
    await a.deleteOne();
    await flow.click(data);
    expect(flow.api.sendMessage.mock.lastCall[1]).toBe(getTexts('ru').EXPIRED_POINTER);
  });

  it('keeps global numbers and page through management and deletion, clamps last page', async () => {
    const id = 39003,
      flow = scenario(id),
      now = Date.now();
    const items = await Reminder.insertMany(
      Array.from({ length: 17 }, (_, i) => ({
        userId: id,
        chatId: id,
        text: 'Item ' + (i + 1),
        intervalMinutes: 5,
        createdAt: new Date(now + i)
      }))
    );
    await flow.click('reminder:list:1');
    const visible = flow.api.editMessageText.mock.lastCall
      .at(-1)
      .reply_markup.inline_keyboard.flat();
    const cells = visible.filter((b) => b.callback_data.startsWith('reminder:view:'));
    expect(cells).toHaveLength(8);
    expect(cells[0].text).toBe('9. 🟢 Item 9');
    await flow.click(cells[0].callback_data);
    const card = flow.api.editMessageText.mock.lastCall;
    expect(card.at(-2)).toContain('<b>9.</b>');
    const keys = card.at(-1).reply_markup.inline_keyboard.flat();
    expect(keys.at(-1).callback_data).toBe('reminder:list:1');
    await flow.click(keys[0].callback_data);
    expect((await Reminder.findById(items[8].id)).isActive).toBe(false);
    expect(
      flow.api.editMessageText.mock.lastCall.at(-1).reply_markup.inline_keyboard.flat().at(-1)
        .callback_data
    ).toBe('reminder:list:1');
    await flow.click('delete:' + items[16].id + ':2');
    await flow.click('confirm:cancel:' + items[16].id + ':2');
    expect(
      flow.api.editMessageReplyMarkup.mock.lastCall.at(-1).inline_keyboard.flat().at(-1)
        .callback_data
    ).toBe('reminder:list:2');
    await flow.click('confirm:delete:' + items[16].id + ':2');
    expect(flow.api.editMessageText.mock.lastCall.at(-2)).toContain('2/2');
  });

  it('separates group membership from private cleanup and stores expiring counters only', async () => {
    const id = 39004,
      flow = scenario(id);
    await User.create({ telegramId: id });
    await Reminder.create({ userId: id, chatId: id, text: 'Synthetic', intervalMinutes: 5 });
    await Session.create({ key: id + ':' + id, data: { test: true } });
    await flow.membership({ type: 'group', id: -700 });
    expect(await User.exists({ telegramId: id })).toBeTruthy();
    await flow.membership({ type: 'private', id });
    expect(await User.exists({ telegramId: id })).toBeNull();
    expect(await Session.countDocuments({ key: id + ':' + id })).toBe(0);
    expect(await Reminder.countDocuments({ userId: id })).toBe(0);
    const record = await CleanupSummary.findOne().lean();
    expect(Object.keys(record).sort()).toEqual([
      '_id',
      'activities',
      'expiresAt',
      'reminders',
      'sessions',
      'users'
    ]);
    expect(record).toMatchObject({ users: 1, reminders: 1, sessions: 1 });
    expect(+record.expiresAt - Date.parse(record._id)).toBe(7 * 86400000);
  });

  it('daily wizard shows first actual local time after quiet hours and keeps both back paths', async () => {
    const id = 39005,
      flow = scenario(id),
      ui = getUi('ru'),
      texts = getTexts('ru'),
      buttons = getButtons('ru');
    const now = new Date('2026-12-04T18:00:00Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    await User.create({
      telegramId: id,
      timezone: 'Europe/Kyiv',
      quietHours: { enabled: true, start: 23, end: 8 }
    });
    await flow.click('start:reminder');
    await flow.text('Daily reminder');
    const assertSingleScheduleScreen = () => {
      const [, prompt, extra] = flow.api.sendMessage.mock.lastCall;
      expect(prompt).toContain(texts.REMINDERS.ASK_INTERVAL_HINT);
      expect(extra.reply_markup.keyboard).toEqual([
        [ui.INTERVAL_5, ui.INTERVAL_15],
        [ui.INTERVAL_60, ui.INTERVAL_1440],
        [buttons.BACK, buttons.CANCEL]
      ]);
    };
    assertSingleScheduleScreen();
    await flow.text(buttons.BACK);
    expect(flow.api.sendMessage.mock.lastCall[1]).toContain(texts.REMINDERS.ASK_TEXT);
    await flow.text('Daily reminder');
    await flow.text('10');
    expect(flow.api.sendMessage.mock.lastCall[1]).toContain(texts.REMINDERS.ASK_DELETE_AFTER);
    await flow.text(buttons.BACK);
    assertSingleScheduleScreen();
    await flow.text('06:00');
    expect(flow.api.sendMessage.mock.lastCall[1]).toContain(texts.REMINDERS.ASK_DELETE_AFTER);
    await flow.text(buttons.BACK);
    assertSingleScheduleScreen();
    await flow.text('06:00');
    await flow.text('10 сек');
    const created = await Reminder.findOne({ userId: id }).lean();
    expect(created).toMatchObject({
      targetTime: '06:00',
      nextRunAt: new Date('2026-12-05T06:00:00Z'),
      quietDeferredFrom: new Date('2026-12-05T04:00:00Z')
    });
    expect(flow.api.sendMessage.mock.lastCall[1]).toContain('08:00 (Europe/Kyiv)');
    expect(flow.api.sendMessage.mock.lastCall[2].reply_markup.keyboard.flat()).toContain(
      ui.REMINDER_MY
    );
  });

  it('releases the acquired lease on every tick and does not deliver twice at a single instant', async () => {
    const id = 39006,
      now = new Date('2026-12-10T12:00:00Z'),
      api = scenario(id).api;
    await User.create({ telegramId: id, timezone: 'UTC', quietHours: { enabled: false } });
    const r = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Tick',
      intervalMinutes: 1,
      nextRunAt: now
    });
    for (let i = 0; i < 5; i++) {
      const tick = new Date(+now + i * 60000);
      await runSchedulerTick({ telegram: api }, tick);
      await runSchedulerTick({ telegram: api }, tick);
      const fresh = await Reminder.findById(r.id).lean();
      expect(fresh).toMatchObject({ lastSentAt: tick, lockedAt: null, lockOwner: null });
    }
    expect(api.sendMessage).toHaveBeenCalledTimes(5);
  });

  it('defers to the quiet end once, restores the nominal time after a change and leaves other due dates alone', async () => {
    const id = 39007,
      now = new Date('2026-12-10T23:14:00Z'),
      api = scenario(id).api;
    const user = await User.create({
      telegramId: id,
      timezone: 'UTC',
      quietHours: { enabled: true, end: 8, start: 23 }
    });
    const r = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Tick',
      intervalMinutes: 1,
      nextRunAt: now
    });
    const later = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Lunch',
      intervalMinutes: 1440,
      nextRunAt: new Date('2026-12-11T12:00Z')
    });
    const writes = vi.spyOn(Reminder, 'updateOne');
    await runSchedulerTick({ telegram: api }, now);
    await runSchedulerTick({ telegram: api }, new Date(+now + 60000));
    expect(writes).toHaveBeenCalledTimes(1);
    expect(api.sendMessage).not.toHaveBeenCalled();
    expect((await Reminder.findById(r.id)).nextRunAt.toISOString()).toBe(
      '2026-12-11T08:00:00.000Z'
    );
    user.quietHours.enabled = false;
    const newTime = new Date(+now + 60000);
    await rescheduleForPreferences(user, false, newTime);
    expect(+(await Reminder.findById(r.id)).nextRunAt).toBe(+newTime);
    expect(+(await Reminder.findById(later.id)).nextRunAt).toBe(+later.nextRunAt);
  });

  it('does not mark an app reminder delivered when the provider rejects every ticket', async () => {
    const id = 39009,
      flow = scenario(id),
      time = new Date('2026-04-12T12:00:00Z');
    await User.create({
      telegramId: id,
      timezone: 'UTC',
      quietHours: { enabled: false },
      notificationChannel: 'app',
      pushTokens: ['ExpoPushToken[fake]']
    });
    const record = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Test',
      intervalMinutes: 1,
      nextRunAt: time
    });
    const fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'error' }] }) });
    vi.stubGlobal('fetch', fetch);
    await runSchedulerTick({ telegram: flow.api }, time);
    const fresh = await Reminder.findById(record.id);
    expect(fresh.lastSentAt).toBeFalsy();
    expect(fresh.lockOwner).toBeNull();
    expect(+fresh.nextRunAt).toBeGreaterThan(+time);
    expect(flow.api.sendMessage).not.toHaveBeenCalled();
  });

  it('changing the timezone updates a daily reminder without disturbing interval reminders', async () => {
    const id = 39010,
      now = new Date('2026-12-01T03:00:00Z');
    const user = await User.create({
      telegramId: id,
      timezone: 'Europe/Minsk',
      quietHours: { enabled: false }
    });
    const daily = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Daily',
      type: 'daily',
      intervalMinutes: 1440,
      targetTime: '09:00',
      nextRunAt: new Date('2026-12-01T06:00:00Z')
    });
    const interval = await Reminder.create({
      userId: id,
      text: 'Interval',
      intervalMinutes: 600,
      nextRunAt: new Date('2026-12-01T10:00Z')
    });
    user.timezone = 'Europe/Kyiv';
    await rescheduleForPreferences(user, true, now);
    expect(+(await Reminder.findById(daily.id)).nextRunAt).toBe(+new Date('2026-12-01T07:00Z'));
    expect(+(await Reminder.findById(interval.id)).nextRunAt).toBe(+interval.nextRunAt);
  });

  it('a delayed transport completion cannot overwrite a newer reminder lease', async () => {
    const id = 39011,
      time = new Date('2026-04-12T12:00:00Z');
    await User.create({ telegramId: id, timezone: 'UTC', quietHours: { enabled: false } });
    const record = await Reminder.create({
      userId: id,
      chatId: id,
      text: 'Test',
      intervalMinutes: 1,
      nextRunAt: time
    });
    const api = scenario(id).api;
    api.sendMessage.mockImplementationOnce(async () => {
      await Reminder.updateOne(
        { _id: record.id },
        { $set: { lockOwner: 'replacement', lockedAt: time } }
      );
      return { message_id: 1 };
    });
    await runSchedulerTick({ telegram: api }, time);
    const fresh = await Reminder.findById(record.id);
    expect(fresh.lockOwner).toBe('replacement');
    expect(fresh.lastSentAt).toBeFalsy();
  });

  it('honors explicit app delivery, including empty tokens, mixed Expo tickets and rejected batches', async () => {
    const api = scenario(39008).api;
    const user = { notificationChannel: 'app', pushTokens: [] };
    const send = () =>
      deliverReminder({
        bot: { telegram: api },
        reminder: { chatId: 39008 },
        user,
        userLanguage: 'ru',
        messageText: 'test'
      });
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await send()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    user.pushTokens = ['ExpoPushToken[test1]', 'ExponentPushToken[test2]'];
    const err = { status: 'error', details: { error: 'DeviceNotRegistered' } };
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [err, { status: 'ok', id: 'test' }] })
    });
    expect(await send()).toBe(true);
    fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [err, err] }) });
    expect(await send()).toBe(false);
    expect(api.sendMessage).not.toHaveBeenCalled();
  });
});
