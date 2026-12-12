import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../../src/utils/escapeHtml.js';

describe('Утилита экранирования HTML (escapeHtml)', () => {
  it('должна экранировать все опасные HTML-символы', () => {
    expect(escapeHtml('<script>alert("xss" & \'test\')</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;test&#39;)&lt;/script&gt;'
    );
  });

  it('должна корректно обрабатывать null, undefined и числа', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(12345)).toBe('12345');
  });
});
