import { describe, expect, it } from 'vitest';
import { isRestylePath, parseRestyleUrl } from './policy';

describe('parseRestyleUrl', () => {
  it('accepts wss anywhere and ws on loopback', () => {
    expect(parseRestyleUrl('wss://render.example.org/ws')).toBe('wss://render.example.org/ws');
    expect(parseRestyleUrl(' ws://127.0.0.1:8790/ws ')).toBe('ws://127.0.0.1:8790/ws');
    expect(parseRestyleUrl('ws://localhost:8790/ws')).toBe('ws://localhost:8790/ws');
  });

  it.each([
    undefined,
    '',
    'ws://render.example.org/ws',
    'https://render.example.org/ws',
    'ws://localhost:8790/ws#bad',
    'wss://user:secret@render.example.org/ws',
    'not a url',
  ])('refuses %s', (raw) => {
    expect(parseRestyleUrl(raw)).toBeNull();
  });
});

describe('isRestylePath', () => {
  it.each(['/', '/front/broadsheet', '/en', '/en/votes/12', '/knesset'])('allows %s', (path) => {
    expect(isRestylePath(path)).toBe(true);
  });

  it.each(['/settings/security', '/en/settings', '/sign-in', '/admin/x', '/en/payments/1'])(
    'keeps %s on the device',
    (path) => {
      expect(isRestylePath(path)).toBe(false);
    }
  );
});
