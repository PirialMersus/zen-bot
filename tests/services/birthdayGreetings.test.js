import { afterEach, describe, expect, it, vi } from 'vitest';
import User from '../../src/models/User.js';
import { BIRTHDAY_GREETINGS } from '../../src/constants/birthdayGreetings.js';
import {
  getBirthdayDecision,
  processBirthdayGreetings
} from '../../src/services/birthdayGreetings.js';

const makePureUser = (overrides = {}) => ({
  telegramId: 92001,
  timezone: 'UTC',
  language: 'ru',
  quietHours: { enabled: true, start: 23, end: 8, startMinute: 0, endMinute: 0 },
  birthday: {
    monthDay: '09-05',
    source: 'manual',
    checkedAt: null,
    checkAfter: null,
    cycleYear: null,
    nextIndex: 0,
    nextAllowedAt: null
  },
  ...overrides
});

const withBirthday = (user, birthdayOverrides) => ({
  ...user,
  birthday: { ...user.birthday, ...birthdayOverrides }
});

/** Simulates minute ticks of the pure decision through one local day (UTC). */
const simulatePureDay = (user, dateString) => {
  const sentTimes = [];
  const simulatedUser = {
    ...user,
    quietHours: { ...user.quietHours },
    birthday: { ...user.birthday }
  };
  const dayStartMs = new Date(`${dateString}T00:00:00.000Z`).getTime();

  for (let minuteOffset = 0; minuteOffset < 24 * 60; minuteOffset += 1) {
    const currentMoment = new Date(dayStartMs + minuteOffset * 60 * 1000);
    const decision = getBirthdayDecision(simulatedUser, currentMoment);
    if (decision.action !== 'send') continue;
    sentTimes.push(currentMoment.toISOString().slice(11, 16));
    simulatedUser.birthday.cycleYear = decision.cycleYear;
    simulatedUser.birthday.nextIndex = decision.index + 1;
    simulatedUser.birthday.nextAllowedAt = new Date(currentMoment.getTime() + 120 * 60 * 1000);
  }

  return sentTimes;
};

const createMockBot = (sendMessageImplementation) => ({
  telegram: {
    sendMessage: vi.fn(sendMessageImplementation || (async () => ({ message_id: 1 })))
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Расчёт расписания поздравлений (getBirthdayDecision)', () => {
  it('соответствует таблице для стандартных тихих часов 23:00–08:00', () => {
    expect(simulatePureDay(makePureUser(), '2026-09-05')).toEqual([
      '08:00',
      '10:00',
      '12:00',
      '14:00',
      '16:00',
      '18:00',
      '20:00',
      '22:00'
    ]);
  });

  it('соответствует таблице для тихих часов 22:00–07:00', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 22, end: 7, startMinute: 0, endMinute: 0 }
    });
    expect(simulatePureDay(user, '2026-09-05')).toEqual([
      '07:00',
      '09:00',
      '11:00',
      '13:00',
      '15:00',
      '17:00',
      '19:00',
      '21:00'
    ]);
  });

  it('соответствует таблице для тихих часов 00:00–09:00', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 0, end: 9, startMinute: 0, endMinute: 0 }
    });
    expect(simulatePureDay(user, '2026-09-05')).toEqual([
      '09:00',
      '11:00',
      '13:00',
      '15:00',
      '17:00',
      '19:00',
      '21:00',
      '23:00'
    ]);
  });

  it('соответствует таблице для тихих часов 22:00–10:00 (помещается только шесть)', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 22, end: 10, startMinute: 0, endMinute: 0 }
    });
    expect(simulatePureDay(user, '2026-09-05')).toEqual([
      '10:00',
      '12:00',
      '14:00',
      '16:00',
      '18:00',
      '20:00'
    ]);
  });

  it('соответствует таблице для дневной паузы 13:00–15:00', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 13, end: 15, startMinute: 0, endMinute: 0 }
    });
    expect(simulatePureDay(user, '2026-09-05')).toEqual([
      '08:00',
      '10:00',
      '12:00',
      '15:00',
      '17:00',
      '19:00',
      '21:00',
      '23:00'
    ]);
  });

  it('соответствует таблице при выключенных тихих часах', () => {
    const user = makePureUser({
      quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 }
    });
    expect(simulatePureDay(user, '2026-09-05')).toEqual([
      '08:00',
      '10:00',
      '12:00',
      '14:00',
      '16:00',
      '18:00',
      '20:00',
      '22:00'
    ]);
  });

  it('учитывает минуты тихих часов: старт в 07:15, а не в 08:00', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 23, end: 7, startMinute: 35, endMinute: 15 }
    });

    const beforeEnd = getBirthdayDecision(user, new Date('2026-09-05T07:14:00.000Z'));
    expect(beforeEnd.action).toBe('skip');
    expect(beforeEnd.reason).toBe('quiet_hours');

    const atFirstAllowedWithStartMinute = getBirthdayDecision(
      user,
      new Date('2026-09-05T07:15:00.000Z')
    );
    expect(atFirstAllowedWithStartMinute.action).toBe('send');
    expect(atFirstAllowedWithStartMinute.index).toBe(0);
    expect(atFirstAllowedWithStartMinute.firstAllowedAt.toISOString()).toBe(
      '2026-09-05T07:15:00.000Z'
    );
  });

  it('если 08:00 тихая из-за нестандартных часов, первое поздравление — в конце тишины', () => {
    const user = makePureUser({
      quietHours: { enabled: true, start: 7, end: 8, startMinute: 30, endMinute: 30 }
    });
    const decision = getBirthdayDecision(user, new Date('2026-09-05T08:29:00.000Z'));
    expect(decision.action).toBe('skip');
    expect(decision.firstAllowedAt.toISOString()).toBe('2026-09-05T08:30:00.000Z');
    expect(getBirthdayDecision(user, new Date('2026-09-05T08:30:00.000Z')).action).toBe('send');
  });

  it('определяет местную дату в разных поясах по обе стороны полуночи', () => {
    const aucklandUser = makePureUser({ timezone: 'Pacific/Auckland' });
    const aucklandMorning = new Date('2026-09-04T20:00:00.000Z'); // 05.09 08:00 в Окленде
    const aucklandDecision = getBirthdayDecision(aucklandUser, aucklandMorning);
    expect(aucklandDecision.action).toBe('send');
    expect(aucklandDecision.localDate).toBe('2026-09-05');

    const newYorkUser = makePureUser({ timezone: 'America/New_York' });
    const newYorkEarlyUtc = new Date('2026-09-05T02:00:00.000Z'); // ещё 04.09 в Нью-Йорке
    const newYorkDecision = getBirthdayDecision(newYorkUser, newYorkEarlyUtc);
    expect(newYorkDecision.action).toBe('skip');
    expect(newYorkDecision.reason).toBe('not_birthday');
  });

  it('корректно работает в переход летнего времени в Европе', () => {
    const warsawUser = makePureUser({
      timezone: 'Europe/Warsaw',
      quietHours: { enabled: true, start: 23, end: 8, startMinute: 0, endMinute: 0 }
    });
    warsawUser.birthday = { ...warsawUser.birthday, monthDay: '10-25' };

    // 25.10.2026 Варшава переходит на зимнее время: 08:00 по местному = 07:00Z.
    const beforeFirst = getBirthdayDecision(warsawUser, new Date('2026-10-25T06:59:00.000Z'));
    expect(beforeFirst.action).toBe('skip');
    expect(beforeFirst.firstAllowedAt.toISOString()).toBe('2026-10-25T07:00:00.000Z');

    const atFirst = getBirthdayDecision(warsawUser, new Date('2026-10-25T07:00:00.000Z'));
    expect(atFirst.action).toBe('send');
    expect(atFirst.localDate).toBe('2026-10-25');
  });

  it('29 февраля наблюдается 28 февраля в невисокосный год, но не в високосный', () => {
    const feb29User = withBirthday(
      makePureUser({
        quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 }
      }),
      { monthDay: '02-29' }
    );

    expect(getBirthdayDecision(feb29User, new Date('2025-02-28T08:00:00.000Z')).action).toBe(
      'send'
    );
    expect(getBirthdayDecision(feb29User, new Date('2024-02-28T08:00:00.000Z')).action).toBe(
      'skip'
    );
    expect(getBirthdayDecision(feb29User, new Date('2024-02-28T08:00:00.000Z')).reason).toBe(
      'not_birthday'
    );
    expect(getBirthdayDecision(feb29User, new Date('2024-02-29T08:00:00.000Z')).action).toBe(
      'send'
    );
    expect(feb29User.birthday.monthDay).toBe('02-29');
  });

  it('поздний старт: одно поздравление сразу, следующее не раньше чем через два часа', () => {
    const disabledQuietUser = makePureUser({
      quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 }
    });

    const lateStart = new Date('2026-09-05T13:20:00.000Z');
    const firstDecision = getBirthdayDecision(disabledQuietUser, lateStart);
    expect(firstDecision.action).toBe('send');
    expect(firstDecision.index).toBe(0);

    const afterFirst = withBirthday(disabledQuietUser, {
      cycleYear: 2026,
      nextIndex: 1,
      nextAllowedAt: new Date(lateStart.getTime() + 120 * 60 * 1000)
    });

    expect(getBirthdayDecision(afterFirst, new Date('2026-09-05T14:00:00.000Z')).action).toBe(
      'skip'
    );
    const secondDecision = getBirthdayDecision(afterFirst, new Date('2026-09-05T15:20:00.000Z'));
    expect(secondDecision.action).toBe('send');
    expect(secondDecision.index).toBe(1);
  });

  it('новый местный год начинает серию с индекса 0', () => {
    const lastYearUser = withBirthday(
      makePureUser({
        quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 }
      }),
      { cycleYear: 2025, nextIndex: 8 }
    );

    const decision = getBirthdayDecision(lastYearUser, new Date('2026-09-05T08:00:00.000Z'));
    expect(decision.action).toBe('send');
    expect(decision.index).toBe(0);
    expect(decision.cycleYear).toBe(2026);
  });

  it('не отправляет ничего при отсутствии даты и при завершённой серии', () => {
    const noDateUser = withBirthday(makePureUser(), { monthDay: null, source: null });
    expect(getBirthdayDecision(noDateUser, new Date('2026-09-05T10:00:00.000Z')).action).toBe(
      'skip'
    );

    const doneUser = withBirthday(
      makePureUser({
        quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 }
      }),
      { cycleYear: 2026, nextIndex: 8 }
    );
    const doneDecision = getBirthdayDecision(doneUser, new Date('2026-09-05T10:00:00.000Z'));
    expect(doneDecision.action).toBe('skip');
    expect(doneDecision.reason).toBe('done');
  });
});

describe('Отправка поздравлений (processBirthdayGreetings)', () => {
  const BIRTHDAY_NOW = new Date('2026-09-05T08:00:00.000Z');

  const createBirthdayUser = async (telegramId, overrides = {}) =>
    User.create({
      telegramId,
      timezone: 'UTC',
      language: 'ru',
      quietHours: { enabled: false, start: 23, end: 8, startMinute: 0, endMinute: 0 },
      birthday: {
        monthDay: '09-05',
        source: 'manual',
        checkedAt: null,
        checkAfter: null,
        cycleYear: null,
        nextIndex: 0,
        nextAllowedAt: null
      },
      ...overrides
    });

  it('за полный день отправляет ровно восемь разных текстов по порядку, девятого нет и завтра переноса нет', async () => {
    const telegramId = 92101;
    await createBirthdayUser(telegramId);
    const bot = createMockBot();

    const dayStartMs = new Date('2026-09-05T00:00:00.000Z').getTime();
    // Тики каждую минуту, как в проде, с полуночи до следующего утра.
    for (let minuteOffset = 0; minuteOffset <= 33 * 60; minuteOffset += 1) {
      const tickMoment = new Date(dayStartMs + minuteOffset * 60 * 1000);
      await processBirthdayGreetings({ bot, now: tickMoment, sentThisTick: new Set() });
    }

    const sentTexts = bot.telegram.sendMessage.mock.calls.map((call) => call[1]);
    expect(sentTexts).toEqual(BIRTHDAY_GREETINGS.map((greeting) => greeting.ru));
    expect(new Set(sentTexts).size).toBe(8);

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(8);
    expect(storedUser.birthday.cycleYear).toBe(2026);
  });

  it('после перезапуска продолжает серию с сохранённого индекса и не сбрасывается при смене языка', async () => {
    const telegramId = 92102;
    await createBirthdayUser(telegramId);
    const bot = createMockBot();

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });
    expect(bot.telegram.sendMessage.mock.calls[0][1]).toBe(BIRTHDAY_GREETINGS[0].ru);

    await User.updateOne({ telegramId }, { $set: { language: 'en' } });

    // Новый вызов после «перезапуска» — состояние только из MongoDB.
    const secondTick = new Date(BIRTHDAY_NOW.getTime() + 121 * 60 * 1000);
    await processBirthdayGreetings({ bot, now: secondTick, sentThisTick: new Set() });
    expect(bot.telegram.sendMessage.mock.calls[1][1]).toBe(BIRTHDAY_GREETINGS[1].en);

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(2);
  });

  it('откладывает поздравление при совпадении с обычным напоминанием, но не дольше пяти минут', async () => {
    const telegramId = 92103;
    await createBirthdayUser(telegramId);
    const bot = createMockBot();

    const deferredResult = await processBirthdayGreetings({
      bot,
      now: new Date('2026-09-05T08:02:00.000Z'),
      sentThisTick: new Set([telegramId])
    });
    expect(deferredResult.deferred).toBe(1);
    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    expect((await User.findOne({ telegramId }).lean()).birthday.nextIndex).toBe(0);

    const allowedResult = await processBirthdayGreetings({
      bot,
      now: new Date('2026-09-05T08:05:00.000Z'),
      sentThisTick: new Set([String(telegramId)])
    });
    expect(allowedResult.sent).toBe(1);
    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('при одновременном запуске двух обработчиков отправляет текст только один раз', async () => {
    const telegramId = 92104;
    await createBirthdayUser(telegramId);
    const bot = createMockBot(async () => {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 20));
      return { message_id: 42 };
    });

    await Promise.all([
      processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() }),
      processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() })
    ]);

    expect(bot.telegram.sendMessage).toHaveBeenCalledTimes(1);
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(1);
  });

  it('при 429 откатывает индекс и назначает следующую попытку через retry_after', async () => {
    const telegramId = 92105;
    await createBirthdayUser(telegramId);
    const rateLimitError = new Error('Too Many Requests');
    rateLimitError.response = { error_code: 429, parameters: { retry_after: 600 } };
    const bot = createMockBot(async () => {
      throw rateLimitError;
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(0);
    const retryAtMs = new Date(storedUser.birthday.nextAllowedAt).getTime();
    expect(retryAtMs).toBeGreaterThanOrEqual(BIRTHDAY_NOW.getTime() + 600 * 1000);
    expect(retryAtMs).toBeLessThan(BIRTHDAY_NOW.getTime() + 610 * 1000);
  });

  it('при постоянном отказе адресата завершает серию индексом 8', async () => {
    const telegramId = 92106;
    await createBirthdayUser(telegramId);
    const forbiddenError = new Error('Forbidden: bot was blocked by the user');
    forbiddenError.response = {
      error_code: 403,
      description: 'Forbidden: bot was blocked by the user'
    };
    const bot = createMockBot(async () => {
      throw forbiddenError;
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });

    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(8);
  });

  it('при потере ответа сети не повторяет отправку и не откатывает резерв', async () => {
    const telegramId = 92107;
    await createBirthdayUser(telegramId);
    const bot = createMockBot(async () => {
      throw new Error('socket hang up');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await processBirthdayGreetings({
      bot,
      now: BIRTHDAY_NOW,
      sentThisTick: new Set()
    });

    expect(result.uncertain).toBe(1);
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(1);
    expect(new Date(storedUser.birthday.nextAllowedAt).getTime()).toBeGreaterThanOrEqual(
      BIRTHDAY_NOW.getTime() + 120 * 60 * 1000
    );
  });

  it('для канала приложения отправляет push с локализованным заголовком и не пишет в Telegram', async () => {
    const telegramId = 92108;
    await createBirthdayUser(telegramId, {
      notificationChannel: 'app',
      pushTokens: ['ExponentPushToken[test-token]']
    });
    const bot = createMockBot();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }] }) });
    vi.stubGlobal('fetch', fetchMock);

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });

    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)[0];
    expect(sentBody.title).toBe('С днём рождения!');
    expect(sentBody.body).toBe(BIRTHDAY_GREETINGS[0].ru);
  });

  it('при push без валидных токенов откатывает резерв, потому что запрос точно не ушёл', async () => {
    const telegramId = 92110;
    await createBirthdayUser(telegramId, {
      notificationChannel: 'app',
      pushTokens: ['not-an-exponent-token']
    });
    const bot = createMockBot();

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });

    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    const storedUser = await User.findOne({ telegramId }).lean();
    expect(storedUser.birthday.nextIndex).toBe(0);
    const retryAtMs = new Date(storedUser.birthday.nextAllowedAt).getTime();
    expect(retryAtMs).toBeGreaterThanOrEqual(BIRTHDAY_NOW.getTime() + 120 * 60 * 1000);
    expect(retryAtMs).toBeLessThan(BIRTHDAY_NOW.getTime() + 121 * 60 * 1000);
  });

  it('перепроверяет тихие часы по актуальному времени перед отправкой, а не по времени начала тика', async () => {
    const telegramId = 92120;
    await createBirthdayUser(telegramId, {
      quietHours: { enabled: true, start: 23, end: 8, startMinute: 0, endMinute: 0 }
    });
    const bot = createMockBot();

    // Тик начался в 22:59:59, но к моменту проверки прошло больше секунды,
    // и наступили тихие часы 23:00 — отправлять нельзя.
    const realNowBase = Date.now();
    let dateNowCallCount = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      dateNowCallCount += 1;
      return dateNowCallCount <= 2 ? realNowBase : realNowBase + 2000;
    });

    const result = await processBirthdayGreetings({
      bot,
      now: new Date('2026-09-05T22:59:59.000Z'),
      sentThisTick: new Set()
    });

    expect(result.skipped).toBe(1);
    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    expect((await User.findOne({ telegramId }).lean()).birthday.nextIndex).toBe(0);
  });

  it('пропускает пользователя с некорректным часовым поясом и не отправляет ничего', async () => {
    const telegramId = 92109;
    await createBirthdayUser(telegramId, { timezone: 'Mars/Olympus_Mons' });
    const bot = createMockBot();
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await processBirthdayGreetings({ bot, now: BIRTHDAY_NOW, sentThisTick: new Set() });

    expect(bot.telegram.sendMessage).not.toHaveBeenCalled();
    expect((await User.findOne({ telegramId }).lean()).birthday.nextIndex).toBe(0);
  });
});
