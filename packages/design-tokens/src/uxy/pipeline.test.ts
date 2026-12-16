/**
 * D1 for the platform outputs: running `pnpm tokens` now writes exactly what is committed,
 * for the house seed (generated/) and for every product seed (uxy/<name>.seed.json →
 * products/<name>/). A change to a seed, the rules or the build that is not regenerated
 * fails here; a new product seed is covered by being added, with no edit to this file.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const pkg = resolve(__dirname, '../..');
const PRODUCT_SEED = /^(?<name>[a-z0-9-]+)\.seed\.json$/;

interface Build {
  readonly name: string;
  readonly seedArgs: readonly string[];
  readonly committed: string;
}

/** The house set, then one build per product seed beside the house seed. */
const builds: readonly Build[] = [
  { name: 'house', seedArgs: [], committed: join(pkg, 'generated') },
  ...readdirSync(join(pkg, 'uxy'))
    .map((file) => PRODUCT_SEED.exec(file)?.groups?.name)
    .filter((name): name is string => name !== undefined)
    .sort()
    .map((name) => ({
      name,
      seedArgs: ['--seed', `uxy/${name}.seed.json`],
      committed: join(pkg, 'products', name),
    })),
];

const scratch = mkdtempSync(join(tmpdir(), 'uxy-tokens-'));

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe.each(builds)('D1 pipeline drift: $name', ({ name, seedArgs, committed }) => {
  const fresh = join(scratch, name);
  const run = spawnSync(
    join(pkg, 'node_modules/.bin/tsx'),
    ['scripts/tokens.ts', ...seedArgs, '--out', fresh],
    { cwd: pkg, encoding: 'utf8' }
  );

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
