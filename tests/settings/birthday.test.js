import { describe, expect, it, vi } from 'vitest';
import User from '../../src/models/User.js';
import { handleBack, handleCancel } from '../../src/handlers/back.js';
import {
  handleBirthdayMenu,
  handleBirthdayInputPrompt,
  handleBirthdayInput,
  handleBirthdayDelete
} from '../../src/handlers/settings/birthday.js';
import { handleSettings } from '../../src/handlers/settings/general.js';
import { handleFeedbackMessage } from '../../src/handlers/admin.js';
import { handleSearchPointers } from '../../src/handlers/pointers.js';
import { createMockContext } from '../helpers/mockContext.js';

describe('Настройка дня рождения (Settings Birthday)', () => {
  it('не переходит в режим ввода без явного выбора поля', async () => {
    const telegramUserId = 71001;
    const mockContext = createMockContext({ userId: telegramUserId, text: '05.09' });

    const isHandled = await handleBirthdayInput(mockContext);

    expect(isHandled).toBe(false);
    expect(await User.findOne({ telegramId: telegramUserId })).toBeNull();
  });

  it('открывает ввод только по кнопке и сразу сохраняет дату без дополнительного вопроса', async () => {
    const telegramUserId = 71002;
    await User.create({ telegramId: telegramUserId });

    const promptContext = createMockContext({
      userId: telegramUserId,
      callbackData: 'settings:birthday:set'
    });
    await handleBirthdayInputPrompt(promptContext);

    expect(promptContext.session.isSettingBirthday).toBe(true);
    expect(promptContext.reply.mock.calls[0][0]).toContain(
      'Напиши день и месяц, например 05.09. Год не нужен'
    );

    const inputContext = createMockContext({
      userId: telegramUserId,
      session: promptContext.session,
      text: '05.09'
    });
    const isHandled = await handleBirthdayInput(inputContext);

    expect(isHandled).toBe(true);
    expect(inputContext.session.isSettingBirthday).toBeNull();

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBe('09-05');
    expect(storedUser.birthday.source).toBe('manual');

    const allReplyTexts = inputContext.reply.mock.calls.map((call) => call[0]).join('\n');
    expect(allReplyTexts).toContain('🎂 Запомнил, твой день рождения — 5 сентября');
  });

  it('отклоняет несуществующую дату 31.04 и оставляет ввод открытым', async () => {
    const telegramUserId = 71003;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: { isSettingBirthday: true },
      text: '31.04'
    });

    const isHandled = await handleBirthdayInput(mockContext);

    expect(isHandled).toBe(true);
    expect(mockContext.session.isSettingBirthday).toBe(true);
    expect(mockContext.reply.mock.calls[0][0]).toContain('ДД.ММ');

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBeNull();
  });

  it('при вводе 29.02 показывает правило невисокосного года', async () => {
    const telegramUserId = 71004;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: { isSettingBirthday: true },
      text: '29.02'
    });
    await handleBirthdayInput(mockContext);

    const allReplyTexts = mockContext.reply.mock.calls.map((call) => call[0]).join('\n');
    expect(allReplyTexts).toContain('29 февраля');
    expect(allReplyTexts).toContain('В невисокосные годы поздравим 28 февраля');

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBe('02-29');
  });

  it('изменение даты сохраняет прогресс серии', async () => {
    const telegramUserId = 71005;
    await User.create({
      telegramId: telegramUserId,
      birthday: {
        monthDay: '09-05',
        source: 'manual',
        cycleYear: 2026,
        nextIndex: 3,
        nextAllowedAt: new Date('2026-09-05T12:00:00.000Z')
      }
    });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: { isSettingBirthday: true },
      text: '10.06'
    });
    await handleBirthdayInput(mockContext);

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBe('06-10');
    expect(storedUser.birthday.source).toBe('manual');
    expect(storedUser.birthday.nextIndex).toBe(3);
    expect(storedUser.birthday.cycleYear).toBe(2026);
    expect(new Date(storedUser.birthday.nextAllowedAt).toISOString()).toBe(
      '2026-09-05T12:00:00.000Z'
    );
  });

  it('удаление даты ставит source deleted и сохраняет прогресс', async () => {
    const telegramUserId = 71006;
    await User.create({
      telegramId: telegramUserId,
      birthday: {
        monthDay: '09-05',
        source: 'manual',
        cycleYear: 2026,
        nextIndex: 5,
        nextAllowedAt: null
      }
    });

    const mockContext = createMockContext({
      userId: telegramUserId,
      callbackData: 'settings:birthday:delete'
    });
    await handleBirthdayDelete(mockContext);

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBeNull();
    expect(storedUser.birthday.source).toBe('deleted');
    expect(storedUser.birthday.nextIndex).toBe(5);
    expect(mockContext.reply.mock.calls[0][0]).toContain('Дата рождения удалена');
  });

  it('отмена и назад сбрасывают режим ввода даты', async () => {
    const cancelContext = createMockContext({
      userId: 71007,
      session: { isSettingBirthday: true },
      text: '❌ Отмена'
    });
    await handleCancel(cancelContext);
    expect(cancelContext.session.isSettingBirthday).toBeNull();

    const backContext = createMockContext({
      userId: 71007,
      session: { isSettingBirthday: true, reminderStep: null },
      text: '⬅️ Назад'
    });
    await handleBack(backContext);
    expect(backContext.session.isSettingBirthday).toBeNull();

    const settingsContext = createMockContext({
      userId: 71007,
      session: { isSettingBirthday: true }
    });
    await handleSettings(settingsContext);
    expect(settingsContext.session.isSettingBirthday).toBeNull();
  });

  it('ввод с навигационной кнопкой не сохраняется и закрывает ввод', async () => {
    const telegramUserId = 71008;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: { isSettingBirthday: true },
      text: '⬅️ Назад'
    });

    const isHandled = await handleBirthdayInput(mockContext);

    expect(isHandled).toBe(false);
    expect(mockContext.session.isSettingBirthday).toBeNull();
    expect(
      (await User.findOne({ telegramId: telegramUserId }).lean()).birthday.monthDay
    ).toBeNull();
  });

  it('в меню даты показывает дату, частоту и тихие часы', async () => {
    const telegramUserId = 71009;
    await User.create({
      telegramId: telegramUserId,
      quietHours: { enabled: true, start: 23, end: 8, startMinute: 0, endMinute: 0 },
      birthday: { monthDay: '09-05', source: 'manual' }
    });

    const mockContext = createMockContext({
      userId: telegramUserId,
      callbackData: 'settings:birthday'
    });
    await handleBirthdayMenu(mockContext);

    const [menuText, menuOptions] = mockContext.reply.mock.calls[0];
    expect(menuText).toContain('5 сентября');
    expect(menuText).toContain('до 8 поздравлений');
    expect(menuText).toContain('23:00–08:00');

    const callbacks = menuOptions.reply_markup.inline_keyboard
      .flat()
      .map((button) => button.callback_data);
    expect(callbacks).toContain('settings:birthday:set');
    expect(callbacks).toContain('settings:birthday:delete');
    expect(callbacks).toContain('settings:menu');
  });

  it('в главном меню настроек показывает кнопку дня рождения только в личном чате', async () => {
    const telegramUserId = 71010;
    await User.create({
      telegramId: telegramUserId,
      birthday: { monthDay: '09-05', source: 'manual' }
    });

    const privateContext = createMockContext({ userId: telegramUserId });
    await handleSettings(privateContext);
    const privateCallbacks = privateContext.reply.mock.calls[0][1].reply_markup.inline_keyboard
      .flat()
      .map((button) => button.callback_data);
    expect(privateCallbacks).toContain('settings:birthday');
    const birthdayButtonText = privateContext.reply.mock.calls[0][1].reply_markup.inline_keyboard
      .flat()
      .find((button) => button.callback_data === 'settings:birthday')?.text;
    expect(birthdayButtonText).toContain('05.09');

    const groupContext = createMockContext({
      userId: telegramUserId,
      chat: { type: 'group' }
    });
    await handleSettings(groupContext);
    const groupCallbacks = groupContext.reply.mock.calls[0][1].reply_markup.inline_keyboard
      .flat()
      .map((button) => button.callback_data);
    expect(groupCallbacks).not.toContain('settings:birthday');
  });

  it('игнорирует вход в неличном чате', async () => {
    const mockContext = createMockContext({
      userId: 71011,
      chat: { type: 'group' },
      callbackData: 'settings:birthday'
    });
    const getChatSpy = vi.fn();

    await handleBirthdayMenu(mockContext);

    expect(mockContext.reply).not.toHaveBeenCalled();
    expect(getChatSpy).not.toHaveBeenCalled();
  });

  it('открытие ввода даты сбрасывает конфликтующие режимы ввода', async () => {
    const telegramUserId = 71012;
    const mockContext = createMockContext({
      userId: telegramUserId,
      callbackData: 'settings:birthday:set',
      session: {
        feedbackAwaiting: true,
        adminBroadcastStep: 'AWAITING_MESSAGE',
        isWaitingForSearchQuery: true,
        isSettingCustomQuietHours: true,
        reminderStep: 'text',
        creatingReminder: { text: 'что-то' }
      }
    });

    await handleBirthdayInputPrompt(mockContext);

    expect(mockContext.session.isSettingBirthday).toBe(true);
    expect(mockContext.session.feedbackAwaiting).toBe(false);
    expect(mockContext.session.adminBroadcastStep).toBeNull();
    expect(mockContext.session.isWaitingForSearchQuery).toBe(false);
    expect(mockContext.session.isSettingCustomQuietHours).toBeNull();
    expect(mockContext.session.reminderStep).toBeNull();
    expect(mockContext.session.creatingReminder).toBeNull();
  });

  it('дата не уходит администратору как обратная связь даже при обоих флагах в сессии', async () => {
    const telegramUserId = 71013;
    await User.create({ telegramId: telegramUserId });

    const mockContext = createMockContext({
      userId: telegramUserId,
      session: { feedbackAwaiting: true, isSettingBirthday: true },
      text: '05.09'
    });
    mockContext.message = { message_id: 9001, text: '05.09', chat: mockContext.chat };

    // Порядок в bot.on('text'): сначала обратная связь, затем ввод даты.
    const feedbackHandled = await handleFeedbackMessage(mockContext);
    expect(feedbackHandled).toBe(false);
    expect(mockContext.telegram.sendMessage).not.toHaveBeenCalled();
    expect(mockContext.telegram.copyMessage).not.toHaveBeenCalled();
    expect(mockContext.session.feedbackAwaiting).toBe(false);

    const birthdayHandled = await handleBirthdayInput(mockContext);
    expect(birthdayHandled).toBe(true);
    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBe('09-05');
    expect(storedUser.birthday.source).toBe('manual');
  });

  it('вызов /find сбрасывает ввод даты рождения', async () => {
    const mockContext = createMockContext({
      userId: 71014,
      session: { isSettingBirthday: true },
      text: '/find'
    });
    mockContext.message = { message_id: 9002, text: '/find', chat: mockContext.chat };

    await handleSearchPointers(mockContext);

    expect(mockContext.session.isSettingBirthday).toBeNull();
    expect(mockContext.session.isWaitingForSearchQuery).toBe(true);

    const birthdayHandled = await handleBirthdayInput(mockContext);
    expect(birthdayHandled).toBe(false);
  });

  it('при ошибке MongoDB не подтверждает удаление даты и показывает ошибку', async () => {
    const telegramUserId = 71015;
    await User.create({
      telegramId: telegramUserId,
      birthday: { monthDay: '09-05', source: 'manual', nextIndex: 2 }
    });

    const updateOneSpy = vi.spyOn(User, 'updateOne').mockRejectedValueOnce(new Error('mongo down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const mockContext = createMockContext({
        userId: telegramUserId,
        callbackData: 'settings:birthday:delete'
      });
      await handleBirthdayDelete(mockContext);

      const allReplyTexts = mockContext.reply.mock.calls.map((call) => call[0]).join('\n');
      expect(allReplyTexts).not.toContain('Дата рождения удалена');
      expect(allReplyTexts).toContain('Произошла ошибка');
    } finally {
      updateOneSpy.mockRestore();
    }

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBe('09-05');
    expect(storedUser.birthday.source).toBe('manual');
    expect(storedUser.birthday.nextIndex).toBe(2);
  });

  it('при ошибке MongoDB не подтверждает сохранение даты и оставляет ввод открытым', async () => {
    const telegramUserId = 71016;
    await User.create({ telegramId: telegramUserId });

    const updateOneSpy = vi.spyOn(User, 'updateOne').mockRejectedValueOnce(new Error('mongo down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const mockContext = createMockContext({
        userId: telegramUserId,
        session: { isSettingBirthday: true },
        text: '05.09'
      });
      const isHandled = await handleBirthdayInput(mockContext);

      expect(isHandled).toBe(true);
      expect(mockContext.session.isSettingBirthday).toBe(true);
      const allReplyTexts = mockContext.reply.mock.calls.map((call) => call[0]).join('\n');
      expect(allReplyTexts).not.toContain('Запомнил');
      expect(allReplyTexts).toContain('Произошла ошибка');
    } finally {
      updateOneSpy.mockRestore();
    }

    const storedUser = await User.findOne({ telegramId: telegramUserId }).lean();
    expect(storedUser.birthday.monthDay).toBeNull();
  });
});
