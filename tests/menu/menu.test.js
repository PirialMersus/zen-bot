import { describe, expect, it, vi } from 'vitest';
import { TEXTS } from '../../src/constants/texts.js';
import { handleBack } from '../../src/handlers/back.js';
import { handleStart, handleHelp } from '../../src/handlers/menu.js';
import { registerBotCommands } from '../../src/bot.js';
import { REMINDER_STEP } from '../../src/handlers/reminders.js';
import { createMockContext } from '../helpers/mockContext.js';
import User from '../../src/models/User.js';
import { activityMiddleware, clearUserCache } from '../../src/middlewares/activity.js';

describe('Главное меню и навигация', () => {
  it('должен отправлять приветственное сообщение и карточку онбординга часового пояса при вызове handleStart без параметров', async () => {
    const mockContext = createMockContext();

    mockContext.state = { isNewUser: true };
    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    expect(mockContext.reply.mock.calls[0][0]).toBe(TEXTS.MENU.START);
    expect(mockContext.reply.mock.calls[1][0]).toContain('Europe/Minsk');
    expect(mockContext.reply.mock.calls[1][0]).toContain('23:00–08:00');
    expect(
      mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard[1][0].callback_data
    ).toBe('settings:timezone');
    expect(
      mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard[2][0].callback_data
    ).toBe('settings:language');
  });

  it('должен отображать кастомный часовой пояс и кастомные тихие часы в карточке онбординга', async () => {
    const customUserTelegramIdentifier = 87654321;
    await User.create({
      telegramId: customUserTelegramIdentifier,
      timezone: 'Europe/Kyiv',
      quietHours: {
        enabled: true,
        start: 23,
        end: 7
      }
    });

    const mockContext = createMockContext({
      from: { id: customUserTelegramIdentifier }
    });

    mockContext.state = { isNewUser: true };
    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    expect(mockContext.reply.mock.calls[1][0]).toContain('Europe/Kyiv');
    expect(mockContext.reply.mock.calls[1][0]).toContain('23:00–07:00');
  });

  it('должен отображать статус отключенных тихих часов в карточке онбординга', async () => {
    const disabledQuietHoursUserTelegramIdentifier = 98765432;
    await User.create({
      telegramId: disabledQuietHoursUserTelegramIdentifier,
      timezone: 'Europe/Warsaw',
      quietHours: {
        enabled: false,
        start: 23,
        end: 8
      }
    });

    const mockContext = createMockContext({
      from: { id: disabledQuietHoursUserTelegramIdentifier }
    });

    mockContext.state = { isNewUser: true };
    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    expect(mockContext.reply.mock.calls[1][0]).toContain('Europe/Warsaw');
    expect(mockContext.reply.mock.calls[1][0]).toContain('выключены');
  });

  it('должен отправлять справочное сообщение при вызове handleHelp', async () => {
    const mockContext = createMockContext();

    await handleHelp(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(1);
    expect(mockContext.reply.mock.calls[0][0]).toBe(TEXTS.MENU.HELP);
  });

  it('должен возвращать в главное меню при нажатии Назад без активного шага', async () => {
    const mockContext = createMockContext({
      session: { reminderStep: null }
    });

    await handleBack(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(1);
    expect(mockContext.reply.mock.calls[0][0]).toBe(TEXTS.MENU.MAIN);
  });

  it('должен возвращать на шаг выбора интервала при нажатии Назад со стадии автоудаления', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.AUTO_DELETE,
        creatingReminder: { text: 'Медитация', intervalMinutes: 15 }
      }
    });

    await handleBack(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
    expect(mockContext.reply).toHaveBeenCalled();
  });

  it('должен возвращать на шаг ввода текста при нажатии Назад со стадии интервала', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: { text: 'Медитация' }
      }
    });

    await handleBack(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.TEXT);
    expect(mockContext.reply).toHaveBeenCalled();
  });

  it('должен сбрасывать процесс создания напоминания при нажатии Назад со стадии ввода текста', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.TEXT,
        creatingReminder: { text: 'Медитация' }
      }
    });

    await handleBack(mockContext);

    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.creatingReminder).toBeNull();
    expect(mockContext.reply).toHaveBeenCalledTimes(1);
    expect(mockContext.reply.mock.calls[0][0]).toBe(TEXTS.MENU.MAIN);
  });

  it('должен регистрировать команды Telegram для всех поддерживаемых языков', async () => {
    const mockBot = {
      telegram: {
        setMyCommands: vi.fn().mockResolvedValue(true)
      }
    };

    await registerBotCommands(mockBot);

    expect(mockBot.telegram.setMyCommands).toHaveBeenCalledTimes(4);
    expect(mockBot.telegram.setMyCommands).toHaveBeenNthCalledWith(1, [
      { command: 'start', description: 'Запустить бота / Главное меню' },
      { command: 'help', description: 'Справка и возможности' },
      { command: 'find', description: 'Поиск указателей по автору или фразе' }
    ]);
    expect(mockBot.telegram.setMyCommands).toHaveBeenNthCalledWith(
      2,
      [
        { command: 'start', description: 'Start the bot / Main menu' },
        { command: 'help', description: 'Help and features' },
        { command: 'find', description: 'Search pointers by author or phrase' }
      ],
      { language_code: 'en' }
    );
    expect(mockBot.telegram.setMyCommands).toHaveBeenNthCalledWith(
      3,
      [
        { command: 'start', description: 'Запустити бота / Головне меню' },
        { command: 'help', description: 'Довідка та можливості' },
        { command: 'find', description: 'Пошук вказівників за автором або фразою' }
      ],
      { language_code: 'uk' }
    );
    expect(mockBot.telegram.setMyCommands).toHaveBeenNthCalledWith(
      4,
      [
        { command: 'start', description: 'Iniciar el bot / Menú principal' },
        { command: 'help', description: 'Ayuda y características' },
        { command: 'find', description: 'Buscar punteros por autor o frase' }
      ],
      { language_code: 'es' }
    );
  });

  it('добавляет кнопку дня рождения только при первом обычном /start нового пользователя без даты', async () => {
    const mockContext = createMockContext({ userId: 77880001 });
    mockContext.state = {
      isNewUser: true,
      birthdaySync: { status: 'ok', monthDay: null }
    };

    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    const onboardingKeyboard = mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard;
    expect(onboardingKeyboard).toHaveLength(4);
    expect(onboardingKeyboard[3][0].text).toBe('🎂 Указать день рождения');
    expect(onboardingKeyboard[3][0].callback_data).toBe('settings:birthday:set');
  });

  it('не добавляет кнопку дня рождения при известной дате из Telegram', async () => {
    const mockContext = createMockContext({ userId: 77880002 });
    mockContext.state = {
      isNewUser: true,
      birthdaySync: { status: 'ok', monthDay: '09-05' }
    };

    await handleStart(mockContext);

    const onboardingKeyboard = mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard;
    expect(onboardingKeyboard).toHaveLength(3);
  });

  it('не добавляет кнопку дня рождения при ошибке проверки профиля', async () => {
    const mockContext = createMockContext({ userId: 77880003 });
    mockContext.state = {
      isNewUser: true,
      birthdaySync: { status: 'error', monthDay: null }
    };

    await handleStart(mockContext);

    const onboardingKeyboard = mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard;
    expect(onboardingKeyboard).toHaveLength(3);
  });

  it('не добавляет кнопку дня рождения при повторном /start существующего пользователя', async () => {
    const mockContext = createMockContext({ userId: 77880004 });
    mockContext.state = {
      isNewUser: false,
      birthdaySync: { status: 'skipped', monthDay: null, reason: 'never_checked' }
    };

    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(1);
    expect(mockContext.reply.mock.calls[0][0]).toBe(TEXTS.ru.MENU.MAIN);
  });

  it('не добавляет кнопку дня рождения при /start getcode', async () => {
    const mockContext = createMockContext({ userId: 77880005 });
    mockContext.state = {
      isNewUser: true,
      birthdaySync: { status: 'ok', monthDay: null }
    };
    mockContext.startPayload = 'getcode';

    await handleStart(mockContext);

    const allReplyOptions = JSON.stringify(mockContext.reply.mock.calls);
    expect(allReplyOptions).not.toContain('settings:birthday:set');
  });

  it('показывает кнопку при настоящем первом /start нового пользователя после проверки профиля без даты', async () => {
    clearUserCache();
    const mockContext = createMockContext({ userId: 77880006 });
    mockContext.telegram.getChat = vi.fn().mockResolvedValue({});
    const nextFunction = vi.fn().mockResolvedValue();

    await activityMiddleware(mockContext, nextFunction);

    expect(mockContext.state.isNewUser).toBe(true);
    expect(mockContext.state.birthdaySync).toMatchObject({ status: 'ok', monthDay: null });
    expect(mockContext.telegram.getChat).toHaveBeenCalledWith(77880006);

    await handleStart(mockContext);

    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    const onboardingKeyboard = mockContext.reply.mock.calls[1][1].reply_markup.inline_keyboard;
    expect(onboardingKeyboard).toHaveLength(4);
    expect(onboardingKeyboard[3][0].callback_data).toBe('settings:birthday:set');
  });

  it('для существующего пользователя без даты не запрашивает дату при обычном взаимодействии, даже спустя 30 дней', async () => {
    clearUserCache();
    const telegramUserId = 77880007;
    await User.create({ telegramId: telegramUserId });

    const getChat = vi.fn().mockResolvedValue({ birthdate: { day: 5, month: 9 } });

    for (let interactionIndex = 0; interactionIndex < 2; interactionIndex += 1) {
      clearUserCache();
      const mockContext = createMockContext({
        userId: telegramUserId,
        text: 'обычное сообщение'
      });
      mockContext.telegram.getChat = getChat;
      const nextFunction = vi.fn().mockResolvedValue();

      await activityMiddleware(mockContext, nextFunction);

      expect(mockContext.state.isNewUser).toBe(false);
      expect(mockContext.state.birthdaySync.status).toBe('skipped');
    }

    expect(getChat).not.toHaveBeenCalled();
  });
});
