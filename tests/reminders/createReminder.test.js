import { describe, expect, it } from 'vitest';
import { TEXTS } from '../../src/constants/texts.js';
import { UI } from '../../src/constants/ui.js';
import {
  handleCreateReminder,
  handleDeleteAfterPreset,
  handleIntervalInput,
  handleIntervalPreset,
  handleReminderText,
  REMINDER_STEP
} from '../../src/handlers/reminders.js';
import Reminder from '../../src/models/Reminder.js';
import User from '../../src/models/User.js';
import { createMockContext } from '../helpers/mockContext.js';
import {
  MAX_REMINDERS_PER_USER,
  MAX_REMINDER_INTERVAL_MINUTES
} from '../../src/constants/limits.js';

describe('Создание напоминаний', () => {
  it('должен инициализировать сессию и переводить на шаг ввода текста', async () => {
    const mockContext = createMockContext();

    await handleCreateReminder(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.TEXT);
    expect(mockContext.session.creatingReminder).toEqual({
      deleteAfterSeconds: null
    });
    expect(mockContext.reply).toHaveBeenCalled();
  });

  it('должен сохранять текст и переводить на шаг выбора интервала', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.TEXT,
        creatingReminder: { deleteAfterSeconds: 10 }
      },
      text: 'Быть здесь и сейчас'
    });

    await handleReminderText(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
    expect(mockContext.session.creatingReminder.text).toBe('Быть здесь и сейчас');
    expect(mockContext.session.creatingReminder.isRandomPointer).toBe(false);
  });

  it('должен устанавливать флаг случайного указателя при выборе соответствующей опции', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.TEXT,
        creatingReminder: { deleteAfterSeconds: 10 }
      },
      text: UI.REMINDER_RANDOM
    });

    await handleReminderText(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
    expect(mockContext.session.creatingReminder.isRandomPointer).toBe(true);
  });

  it('должен сохранять интервал из пресета и переводить на выбор автоудаления', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: {
          text: 'Осознанность',
          deleteAfterSeconds: 10
        }
      }
    });

    await handleIntervalPreset(mockContext, 15);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.AUTO_DELETE);
    expect(mockContext.session.creatingReminder.intervalMinutes).toBe(15);
  });

  it('должен валидировать и сохранять пользовательский интервал текстом', async () => {
    const invalidMockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: { text: 'Осознанность' }
      },
      text: '-5'
    });

    const isHandledInvalid = await handleIntervalInput(invalidMockContext);
    expect(isHandledInvalid).toBe(true);
    expect(invalidMockContext.reply).toHaveBeenCalledWith(TEXTS.REMINDERS.MIN_INTERVAL);

    const validMockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: { text: 'Осознанность' }
      },
      text: '45'
    });

    const isHandledValid = await handleIntervalInput(validMockContext);
    expect(isHandledValid).toBe(true);
    expect(validMockContext.session.reminderStep).toBe(REMINDER_STEP.AUTO_DELETE);
    expect(validMockContext.session.creatingReminder.intervalMinutes).toBe(45);
  });

  it('должен завершать создание напоминания и сохранять запись в базе данных', async () => {
    const telegramUserId = 99887766;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: {
        reminderStep: REMINDER_STEP.AUTO_DELETE,
        creatingReminder: {
          text: 'Дыхание и покой',
          intervalMinutes: 30
        }
      },
      text: '10 сек'
    });

    await handleDeleteAfterPreset(mockContext);

    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.creatingReminder).toBeNull();

    const createdReminder = await Reminder.findOne({ userId: String(telegramUserId) });
    expect(createdReminder).not.toBeNull();
    expect(createdReminder.text).toBe('Дыхание и покой');
    expect(createdReminder.intervalMinutes).toBe(30);
    expect(createdReminder.deleteAfterSeconds).toBe(10);
    expect(createdReminder.isActive).toBe(true);
  });

  it('должен корректно сохранять напоминание с опцией Не удалять', async () => {
    const telegramUserId = 44556677;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: {
        reminderStep: REMINDER_STEP.AUTO_DELETE,
        creatingReminder: {
          text: 'Постоянное напоминание',
          intervalMinutes: 60
        }
      },
      text: 'Не удалять'
    });

    await handleDeleteAfterPreset(mockContext);

    const createdReminder = await Reminder.findOne({ userId: String(telegramUserId) });
    expect(createdReminder).not.toBeNull();
    expect(createdReminder.deleteAfterSeconds).toBeNull();
  });

  it('должен отображать не более двух последних текстов в клавиатуре при создании напоминания', async () => {
    const telegramUserId = 55667788;
    await User.create({
      telegramId: telegramUserId,
      language: 'ru',
      lastReminderTexts: [
        'Пользовательский текст 1',
        'Пользовательский текст 2',
        'Пользовательский текст 3',
        'Пользовательский текст 4'
      ]
    });

    const mockContext = createMockContext({
      userId: telegramUserId
    });

    await handleCreateReminder(mockContext);

    expect(mockContext.reply).toHaveBeenCalled();
    const [, replyOptions] = mockContext.reply.mock.calls[0];
    const keyboardRows = replyOptions.reply_markup.keyboard;

    expect(keyboardRows).toHaveLength(3);
    expect(keyboardRows[0]).toEqual([UI.ru.REMINDER_RANDOM, UI.ru.REMINDER_FAVORITE]);
    expect(keyboardRows[1]).toEqual(['Пользовательский текст 1', 'Пользовательский текст 2']);
    expect(keyboardRows[2]).toEqual(['⬅️ Назад', '❌ Отмена']);
  });

  it('должен корректно экранировать HTML спецсимволы в тексте напоминания', async () => {
    const rawTextWithSpecialChars = 'Люблю <3 & медитацию <tags>';
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.TEXT,
        creatingReminder: { deleteAfterSeconds: 10 }
      },
      text: rawTextWithSpecialChars
    });

    await handleReminderText(mockContext);

    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
    expect(mockContext.reply).toHaveBeenCalled();
    const [stepMessageText] = mockContext.reply.mock.calls[0];
    expect(stepMessageText).toContain('&lt;3 &amp; медитацию &lt;tags&gt;');
  });

  it('должен сбрасывать type daily и targetTime при возврате Назад и выборе пресета интервала', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: {
          text: 'Тест ежедневного',
          deleteAfterSeconds: 10
        }
      },
      text: '09:00'
    });

    await handleIntervalInput(mockContext);
    expect(mockContext.session.creatingReminder.type).toBe('daily');
    expect(mockContext.session.creatingReminder.targetTime).toBe('09:00');
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.AUTO_DELETE);

    mockContext.session.reminderStep = REMINDER_STEP.INTERVAL;

    await handleIntervalPreset(mockContext, 5);

    expect(mockContext.session.creatingReminder.type).toBe('interval');
    expect(mockContext.session.creatingReminder.targetTime).toBeNull();
    expect(mockContext.session.creatingReminder.intervalMinutes).toBe(5);
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.AUTO_DELETE);
  });

  it('должен блокировать создание напоминания при достижении лимита 100 напоминаний', async () => {
    const testUserId = 778899;
    await Reminder.deleteMany({ userId: testUserId });

    const reminderDocumentsArray = Array.from({ length: MAX_REMINDERS_PER_USER }).map(
      (_, reminderIndex) => ({
        userId: testUserId,
        chatId: testUserId,
        text: `Напоминание ${reminderIndex}`,
        intervalMinutes: 10,
        nextRunAt: new Date()
      })
    );
    await Reminder.insertMany(reminderDocumentsArray);

    const mockContext = createMockContext({
      from: { id: testUserId, language_code: 'ru' }
    });

    await handleCreateReminder(mockContext);

    expect(mockContext.reply).toHaveBeenCalledWith(TEXTS.ru.REMINDERS.LIMIT_REACHED);
    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.creatingReminder).toBeNull();

    await Reminder.deleteMany({ userId: testUserId });
  });

  it('должен отклонять интервал более 525600 минут при ручном вводе', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.INTERVAL,
        creatingReminder: { text: 'Лимит интервала' }
      },
      text: `${MAX_REMINDER_INTERVAL_MINUTES + 1}`,
      from: { id: 12345, language_code: 'ru' }
    });

    const isProcessed = await handleIntervalInput(mockContext);

    expect(isProcessed).toBe(true);
    expect(mockContext.reply).toHaveBeenCalledWith(TEXTS.ru.REMINDERS.MAX_INTERVAL);
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
  });
});
