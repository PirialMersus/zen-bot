import { describe, expect, it } from 'vitest';
import {
  handleFallbackCreateReminder,
  handleUnknownMessage
} from '../../src/handlers/fallback.js';
import { REMINDER_STEP } from '../../src/handlers/reminders.js';
import { getTexts } from '../../src/constants/texts.js';
import { createMockContext } from '../helpers/mockContext.js';

describe('Обработчик неизвестных сообщений (fallback)', () => {
  it('должен предлагать создать напоминание для обычного текстового сообщения', async () => {
    const mockContext = createMockContext({
      message: { text: 'Позвонить врачу' }
    });
    const texts = getTexts('ru');

    await handleUnknownMessage(mockContext);

    expect(mockContext.session.pendingFallbackReminderText).toBe('Позвонить врачу');
    expect(mockContext.reply).toHaveBeenCalledTimes(2);
    expect(mockContext.reply).toHaveBeenNthCalledWith(
      1,
      texts.FALLBACK.UNKNOWN_MESSAGE,
      expect.anything()
    );
    expect(mockContext.reply).toHaveBeenNthCalledWith(
      2,
      texts.FALLBACK.OFFER_CREATE_REMINDER,
      expect.anything()
    );
  });

  it('не должен предлагать создание напоминания для неизвестной slash-команды', async () => {
    const mockContext = createMockContext({
      message: { text: '/unknown_command' }
    });

    await handleUnknownMessage(mockContext);

    expect(mockContext.session.pendingFallbackReminderText).toBeUndefined();
    expect(mockContext.reply).toHaveBeenCalledTimes(1);
  });

  it('должен переходить к выбору интервала, если в сессии сохранён текст напоминания', async () => {
    const mockContext = createMockContext({
      session: {
        pendingFallbackReminderText: 'Купить молоко'
      }
    });

    await handleFallbackCreateReminder(mockContext);

    expect(mockContext.answerCbQuery).toHaveBeenCalledTimes(1);
    expect(mockContext.session.creatingReminder).toEqual({
      deleteAfterSeconds: null,
      text: 'Купить молоко',
      isRandomPointer: false
    });
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);
    expect(mockContext.session.pendingFallbackReminderText).toBeNull();
  });

  it('должен переходить к вводу текста, если в сессии нет сохранённого текста', async () => {
    const mockContext = createMockContext({
      session: {}
    });

    await handleFallbackCreateReminder(mockContext);

    expect(mockContext.answerCbQuery).toHaveBeenCalledTimes(1);
    expect(mockContext.session.creatingReminder).toEqual({
      deleteAfterSeconds: null
    });
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.TEXT);
  });
});
