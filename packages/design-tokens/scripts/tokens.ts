/**
 * pnpm tokens [-- --seed <product.seed.json>]... [--out <dir>]
 *
 * Derives the Uxy set from the default seed (merged with any product seeds, later wins),
 * writes the DTCG files, then builds CSS, JS and native through Terrazzo.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { derive, FILES } from '../src/uxy/derive.ts';
import { merge, type Tree } from '../src/uxy/dtcg.ts';
import { invariants } from '../src/uxy/invariants.ts';
import { unwrap } from '../src/uxy/result.ts';

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const { values } = parseArgs({
  options: {
    seed: { type: 'string', multiple: true },
    out: { type: 'string' },
  },
});

const read = (path: string): Tree => JSON.parse(readFileSync(path, 'utf8')) as Tree;

const seeds = [
  resolve(pkg, 'uxy/seed.tokens.json'),
  ...(values.seed ?? []).map((p) => resolve(process.cwd(), p)),
];
const out = values.out ? resolve(process.cwd(), values.out) : resolve(pkg, 'generated');

const derived = unwrap(derive(merge(...seeds.map(read))), 'The seed does not derive');

const broken = invariants(derived);
if (broken.length > 0) {
  process.stderr.write(`The seed derives a set that breaks the reels:\n  ${broken.join('\n  ')}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
for (const key of Object.keys(FILES) as Array<keyof typeof FILES>) {
  writeFileSync(resolve(out, FILES[key]), `${JSON.stringify(derived.files[key], null, 2)}\n`);
}

const build = spawnSync(
  resolve(pkg, 'node_modules/.bin/terrazzo'),
  ['build', '--config', resolve(pkg, 'terrazzo.config.mts')],
  {
    cwd: pkg,
    stdio: 'inherit',
    env: { ...process.env, UXY_OUT: out },
  }
);
process.exit(build.status ?? 1);
