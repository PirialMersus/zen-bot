import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanExpiredRateLimitEntries,
  isRequestWithinRateLimit
} from '../../src/api/middleware/rateLimit.js';

describe('Ограничитель частоты запросов API (rateLimit)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.advanceTimersByTime(120 * 1000);
    cleanExpiredRateLimitEntries();
    vi.useRealTimers();
  });

  it('должен разрешать запросы в пределах лимита и блокировать при превышении', () => {
    const key = 'user-limit-test-1';

    expect(isRequestWithinRateLimit(key, 3, 10000)).toBe(true);
    expect(isRequestWithinRateLimit(key, 3, 10000)).toBe(true);
    expect(isRequestWithinRateLimit(key, 3, 10000)).toBe(true);
    expect(isRequestWithinRateLimit(key, 3, 10000)).toBe(false);
  });

  it('должен сбрасывать счётчик после истечения временного окна', () => {
    const key = 'user-limit-test-2';

    expect(isRequestWithinRateLimit(key, 2, 5000)).toBe(true);
    expect(isRequestWithinRateLimit(key, 2, 5000)).toBe(true);
    expect(isRequestWithinRateLimit(key, 2, 5000)).toBe(false);

    vi.advanceTimersByTime(5001);

    expect(isRequestWithinRateLimit(key, 2, 5000)).toBe(true);
  });

  it('должен изолировать лимиты для разных ключей', () => {
    expect(isRequestWithinRateLimit('key-a', 1, 10000)).toBe(true);
    expect(isRequestWithinRateLimit('key-a', 1, 10000)).toBe(false);
    expect(isRequestWithinRateLimit('key-b', 1, 10000)).toBe(true);
  });
});
