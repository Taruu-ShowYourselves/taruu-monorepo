/**
 * The design mirror's cut and its leak check (mirror.mjs): what it keeps,
 * which values count as secrets, and that a secret or a key's shape in the
 * history stops it.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { bitsOf, filterArgs, KEY_SHAPES, leaksIn, MIRROR, secretsOf } from './mirror.mjs';

describe('the cut', () => {
  it('keeps each path of the table and makes the tooling README the root one', () => {
    const args = filterArgs({ paths: ['a/', 'b.md'], renames: [['a/README.md', 'README.md']] });
    assert.deepEqual(args, ['filter-repo', '--force', '--path', 'a/', '--path', 'b.md', '--path-rename', 'a/README.md:README.md']);
  });

  it('holds the tooling, its specs and the README it renames', () => {
    assert.ok(MIRROR.paths.includes('apps/web/scripts/design/'));
    assert.ok(MIRROR.paths.includes('docs/FIGMA_PRINT.md'));
    assert.ok(MIRROR.renames.every(([from]) => MIRROR.paths.some((kept) => from.startsWith(kept))));
  });
});

describe('secrets', () => {
  const vars = [
    'JWT_SECRET=Zq8vN2xLr4TpWm9sKd7fHc3bYa6uEg1j',
    'JWT_EXPIRY=7d',
    'GREENINVOICE_ENV=sandbox',
    'OTP_CHANNELS=twilio,sms019,http-sms,email,dev',
    'SUPABASE_URL=https://abcdefghijklmnop.supabase.co',
    'SMS019_TOKEN=short',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY=Pq7wE3rT9yU1iO5pA2sD8fG4hJ6kL0zX',
    'RESEND_API_KEY=',
    '# a comment',
  ].join('\n');

  it('counts a value named a secret or as strong as a key, and not configuration, public keys or empty ones', () => {
    assert.deepEqual(
      secretsOf(vars).map(({ name }) => name),
      ['JWT_SECRET', 'SMS019_TOKEN'],
    );
  });

  it('weighs a value by the spread of its characters', () => {
    assert.ok(bitsOf('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') < 1);
    assert.ok(bitsOf('Zq8vN2xLr4TpWm9sKd7fHc3bYa6uEg1j') >= 64);
  });

  it('names a secret the history holds, never its value', () => {
    const secrets = secretsOf(vars);
    const leaks = leaksIn('+const key = "Zq8vN2xLr4TpWm9sKd7fHc3bYa6uEg1j";', secrets);
    assert.deepEqual(leaks, ['the value of JWT_SECRET']);
    assert.ok(leaks.every((leak) => !leak.includes('Zq8v')));
  });

  // Key-shaped text is built here, so this file holds none of it.
  const pem = ['-----BEGIN RSA PRIVATE KEY-----', 'M'.repeat(64), '-----END RSA PRIVATE KEY-----'].join('\n');
  const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJyb2xlIjoidGVzdCJ9', 's'.repeat(24)].join('.');

  it('stops on the shape of a key, and passes a clean history', () => {
    assert.deepEqual(leaksIn(pem, []), ['a private key']);
    assert.deepEqual(leaksIn(pem.split('\n')[0], []), []);
    assert.deepEqual(leaksIn('docs: the print reads its own fixture backend', secretsOf(vars)), []);
    assert.ok(KEY_SHAPES.length > 0);
  });

  it('passes only the exact text a person reviewed', () => {
    const reviewed = new Map([[createHash('sha256').update(jwt).digest('hex'), 'a test token']]);
    assert.deepEqual(leaksIn(`token: ${jwt}`, [], reviewed), []);
    assert.deepEqual(leaksIn(`token: ${jwt.slice(0, -1)}t`, [], reviewed), ['a signed JWT']);
  });
});
