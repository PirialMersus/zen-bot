import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelDeletionTimer,
  clearAllDeletionTimers,
  getDeletionTimer,
  hasDeletionTimer,
  registerDeletionTimer
} from '../../src/services/deletionTimers.js';

describe('Сервис таймеров автоудаления (deletionTimers)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearAllDeletionTimers();
  });

  afterEach(() => {
    clearAllDeletionTimers();
    vi.useRealTimers();
  });

  it('должен регистрировать таймер и вызывать колбэк по истечении времени', async () => {
    const onDeleteCallback = vi.fn().mockResolvedValue();

    registerDeletionTimer(100, 200, 5, onDeleteCallback);

    expect(hasDeletionTimer(100, 200)).toBe(true);
    expect(getDeletionTimer(100, 200)?.deleteAfterSeconds).toBe(5);

    await vi.advanceTimersByTimeAsync(4999);
    expect(onDeleteCallback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onDeleteCallback).toHaveBeenCalledTimes(1);
    expect(hasDeletionTimer(100, 200)).toBe(false);
    expect(getDeletionTimer(100, 200)).toBeNull();
  });

  it('должен перезаписывать существующий таймер для того же сообщения', async () => {
    const firstCallback = vi.fn();
    const secondCallback = vi.fn();

    registerDeletionTimer(100, 200, 5, firstCallback);
    registerDeletionTimer(100, 200, 10, secondCallback);

    await vi.advanceTimersByTimeAsync(5000);
    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);
    expect(secondCallback).toHaveBeenCalledTimes(1);
  });

  it('должен отменять таймер и возвращать корректный статус', async () => {
    const onDeleteCallback = vi.fn();
    registerDeletionTimer(100, 200, 5, onDeleteCallback);

    expect(cancelDeletionTimer(100, 200)).toBe(true);
    expect(hasDeletionTimer(100, 200)).toBe(false);
    expect(cancelDeletionTimer(100, 200)).toBe(false);

    await vi.advanceTimersByTimeAsync(10000);
    expect(onDeleteCallback).not.toHaveBeenCalled();
  });

  it('не должен падать, если колбэк выбрасывает ошибку', async () => {
    const failingCallback = vi.fn().mockRejectedValue(new Error('Telegram API error'));
    registerDeletionTimer(100, 200, 2, failingCallback);

    await vi.advanceTimersByTimeAsync(2000);
    expect(failingCallback).toHaveBeenCalledTimes(1);
    expect(hasDeletionTimer(100, 200)).toBe(false);
  });

  it('должен очищать все активные таймеры через clearAllDeletionTimers', async () => {
    const firstCallback = vi.fn();
    const secondCallback = vi.fn();

    registerDeletionTimer(1, 10, 5, firstCallback);
    registerDeletionTimer(2, 20, 5, secondCallback);

    clearAllDeletionTimers();

    expect(hasDeletionTimer(1, 10)).toBe(false);
    expect(hasDeletionTimer(2, 20)).toBe(false);

    await vi.advanceTimersByTimeAsync(10000);
    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).not.toHaveBeenCalled();
  });
});
