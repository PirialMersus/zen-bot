import { describe, expect, it } from 'vitest';
import { handleBack, handleCancel } from '../../src/handlers/back.js';
import { REMINDER_STEP } from '../../src/handlers/reminders.js';
import { getTexts } from '../../src/constants/texts.js';
import { createMockContext } from '../helpers/mockContext.js';

describe('Обработчики возврата и отмены (back)', () => {
  it('должен сбрасывать историю и возвращать в главное меню при отсутствии шага напоминания', async () => {
    const mockContext = createMockContext({
      session: {
        isSettingCustomQuietHours: 'from',
        isWaitingForSearchQuery: true,
        searchLanguage: 'ru',
        lastFailedSearchQuery: 'тест',
        pointerHistory: ['p1'],
        pointerHistoryIndex: 0,
        favoriteHistory: ['f1'],
        favoriteHistoryIndex: 0
      }
    });

    await handleBack(mockContext);

    expect(mockContext.session.isSettingCustomQuietHours).toBeNull();
    expect(mockContext.session.isWaitingForSearchQuery).toBe(false);
    expect(mockContext.session.pointerHistory).toBeNull();
    expect(mockContext.session.favoriteHistory).toBeNull();
    expect(mockContext.reply).toHaveBeenCalledWith(getTexts('ru').MENU.MAIN, expect.anything());
  });

  it('должен откатывать шаг создания напоминания назад: AUTO_DELETE -> INTERVAL -> TEXT -> MAIN', async () => {
    const mockContext = createMockContext({
      session: {
        reminderStep: REMINDER_STEP.AUTO_DELETE,
        creatingReminder: { text: 'Текст' }
      }
    });

    await handleBack(mockContext);
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.INTERVAL);

    await handleBack(mockContext);
    expect(mockContext.session.reminderStep).toBe(REMINDER_STEP.TEXT);

    await handleBack(mockContext);
    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.creatingReminder).toBeNull();
  });

  it('должен полностью сбрасывать состояние сессии в handleCancel', async () => {
    const mockContext = createMockContext({
      session: {
        creatingReminder: { text: 'Текст' },
        reminderStep: REMINDER_STEP.INTERVAL,
        feedbackAwaiting: true,
        adminBroadcastStep: 'waiting_text',
        isWaitingForSearchQuery: true
      }
    });

    await handleCancel(mockContext);

    expect(mockContext.session.creatingReminder).toBeNull();
    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.feedbackAwaiting).toBe(false);
    expect(mockContext.session.adminBroadcastStep).toBeNull();
    expect(mockContext.session.isWaitingForSearchQuery).toBe(false);
    expect(mockContext.reply).toHaveBeenCalledWith(getTexts('ru').MENU.MAIN, expect.anything());
  });
});
