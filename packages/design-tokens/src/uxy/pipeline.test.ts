/**
 * D1 for the platform outputs: running `pnpm tokens` now writes exactly what is committed
 * under generated/ (DTCG files, CSS, JS, native). A change to the seed, the rules or the
 * build that is not regenerated fails here.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const pkg = resolve(__dirname, '../..');
const committed = join(pkg, 'generated');
const fresh = mkdtempSync(join(tmpdir(), 'uxy-tokens-'));

afterAll(() => rmSync(fresh, { recursive: true, force: true }));

describe('D1 pipeline drift', () => {
  const run = spawnSync(join(pkg, 'node_modules/.bin/tsx'), ['scripts/tokens.ts', '--out', fresh], {
    cwd: pkg,
    encoding: 'utf8',
  });

  it('pnpm tokens succeeds', () => {
    expect(run.status, run.stderr || run.stdout).toBe(0);
  });

  it('writes the same files', () => {
    expect(readdirSync(fresh).sort()).toEqual(readdirSync(committed).sort());
  });

  it.each(readdirSync(committed).sort())('%s is current', (file) => {
    expect(readFileSync(join(fresh, file), 'utf8')).toBe(
      readFileSync(join(committed, file), 'utf8')
    );
  });
});
