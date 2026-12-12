import { describe, expect, it } from 'vitest';
import {
  allKnownNavigationButtons,
  isNavigationButton
} from '../../src/utils/navigation.js';

describe('Утилита проверки навигационных кнопок (navigation)', () => {
  it('должна распознавать известные кнопки навигации', () => {
    expect(allKnownNavigationButtons.length).toBeGreaterThan(0);
    expect(isNavigationButton(allKnownNavigationButtons[0])).toBe(true);
    expect(isNavigationButton(allKnownNavigationButtons[allKnownNavigationButtons.length - 1])).toBe(
      true
    );
  });

  it('должна возвращать false для обычного текста и пустых значений', () => {
    expect(isNavigationButton('Обычный текст напоминания')).toBe(false);
    expect(isNavigationButton('')).toBe(false);
    expect(isNavigationButton(null)).toBe(false);
    expect(isNavigationButton(undefined)).toBe(false);
  });
});
