import { describe, expect, it } from 'vitest';
import { parkReturn, peekReturn, POST_AUTH_RETURN_KEY, takeReturn } from './postAuthReturn';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    size: () => m.size,
  };
};

describe('the parked return of a sign-in', () => {
  it('returns the parked page once, then the fallback', () => {
    const s = memory();
    parkReturn('/he?x=1', s);
    expect(peekReturn('/dashboard', s)).toBe('/he?x=1');
    expect(takeReturn('/dashboard', s)).toBe('/he?x=1');
    expect(takeReturn('/dashboard', s)).toBe('/dashboard');
    expect(s.size()).toBe(0);
  });

  it('refuses an off-origin target, as the sign-in screen does', () => {
    const s = memory();
    s.setItem(POST_AUTH_RETURN_KEY, '//evil.example');
    expect(takeReturn('/dashboard', s)).toBe('/dashboard');
  });

  it('falls back when storage refuses', () => {
    const refusing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => parkReturn('/he', refusing)).not.toThrow();
    expect(takeReturn('/dashboard', refusing)).toBe('/dashboard');
    expect(takeReturn('/dashboard', null)).toBe('/dashboard');
  });
});
