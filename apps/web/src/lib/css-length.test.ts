import { describe, expect, it } from 'vitest';
import { parseLength } from './css-length';

describe('parseLength', () => {
  it('reads rem at the root size, px as written, and anything else as 0', () => {
    expect(parseLength('0.25rem', 16)).toBe(4);
    expect(parseLength(' 1rem ', 18)).toBe(18);
    expect(parseLength('16px', 16)).toBe(16);
    expect(parseLength('0', 16)).toBe(0);
    expect(parseLength('', 16)).toBe(0);
    expect(parseLength('-2px', 16)).toBe(0);
  });
});
