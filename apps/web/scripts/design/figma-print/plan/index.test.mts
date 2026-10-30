/**
 * What the planner refuses whatever the caller allows (docs/FIGMA_PRINT.md
 * §3.1, §3.5): a tree not of the fixture build, and trees of more than one
 * build, fixture run or browser. `--allow-stale` excuses a stale tree, never
 * one of these. Each case runs the planner on trees of its own, in an output
 * of its own.
 *
 *   node --test apps/web/scripts/design/figma-print/plan/index.test.mts
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import type { RawPage } from './raw.mts';

const INDEX = path.join(import.meta.dirname, 'index.mts');
const scratch = await mkdtemp(path.join(os.tmpdir(), 'figma-print-plan-'));
after(() => rm(scratch, { recursive: true, force: true }));

const backend = { fixture: 'f1f1f1f1f1f1f1f1', cli: '2.118.0', project: 'taruu-figma-print' };
const stampOf = (run: string, browser = '143.0.7499.4'): RawPage['stamp'] => ({
  commit: 'c0ffee',
  dirty: [],
  base: 'http://localhost:3610',
  build: { commit: 'c0ffee', site: 's', fixture: 'f', harness: 'h', run, api: 'http://127.0.0.1:55460', backend },
  browser,
  buildId: 'b1',
  measuredAt: '2026-10-30T00:00:00.000Z',
});

/** The planner's exit and its error output, for the home route's two trees stamped `wide` and `narrow`. */
async function planOf(wide: RawPage['stamp'], narrow: RawPage['stamp'], args: readonly string[]): Promise<{ readonly status: number | null; readonly stderr: string }> {
  const out = await mkdtemp(path.join(scratch, 'out-'));
  const raw = path.join(out, 'raw');
  await mkdir(raw);
  for (const [viewport, stamp] of [['wide', wide], ['narrow', narrow]] as const) await writeFile(path.join(raw, `home.${viewport}.json`), JSON.stringify({ route: '/', viewport, stamp }));
  const result = spawnSync(process.execPath, [INDEX, '--routes=/', ...args], { env: { PATH: process.env['PATH'] ?? '', FIGMA_PRINT_OUT: out, FIGMA_PRINT_RAW: raw }, encoding: 'utf8' });
  return { status: result.status, stderr: result.stderr };
}

describe('the trees a bundle plans', () => {
  it('are refused from two fixture runs, stale allowed or not', async () => {
    const mixed = await planOf(stampOf('0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33'), stampOf('7c1d2e3f-4a5b-4c6d-8e7f-901234567890'), ['--allow-stale']);
    assert.equal(mixed.status, 1);
    assert.match(mixed.stderr, /the trees come from 2 fixture runs; measure them against one; --allow-stale does not excuse it/);
  });

  it('are refused read by two browsers, stale allowed or not', async () => {
    const run = '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33';
    const mixed = await planOf(stampOf(run, '143.0.7499.4'), stampOf(run, '144.0.7559.2'), ['--allow-stale']);
    assert.equal(mixed.status, 1);
    assert.match(mixed.stderr, /read by 2 browsers .*--allow-stale does not excuse it/);
  });

  it('are refused not of the fixture build, stale allowed or not', async () => {
    const run = '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33';
    const remote = { ...stampOf(run), build: { ...stampOf(run).build!, api: 'https://abc.supabase.co' } };
    const refused = await planOf(remote, stampOf(run), ['--allow-stale']);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /the build names no backend on loopback: \/ wide/);
  });
});
