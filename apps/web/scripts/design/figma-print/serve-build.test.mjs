/**
 * The isolated build's plan (docs/FIGMA_PRINT.md §10), read as data: nothing
 * here checks out, installs, builds or serves.
 *
 *   node --test apps/web/scripts/design/figma-print/serve-build.test.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { CONFIG } from './config.mjs';
import { BUILD_STAMP } from './inputs.mjs';
import { planOf, undoOf } from './serve-build.mjs';

const repo = '/work/taruu';
const app = path.join(repo, 'apps/web');
const node = '/usr/local/bin/node';
const planned = (overrides = {}) => planOf({ argv: ['/scratch/build-head'], env: {}, cwd: '/somewhere', repo, app, node, ...overrides });
const step = (plan, name) => plan.steps.find((one) => one.name === name);

describe('the isolated build', () => {
  it('checks HEAD out, copies the secrets in, installs, stamps, builds and serves, in that order', () => {
    const plan = planned();
    assert.equal(plan.ok, true);
    assert.deepEqual(
      plan.steps.map((one) => one.name),
      ['port', 'checkout', 'secrets', 'install', 'stamp', 'build', 'serve']
    );
    assert.deepEqual(step(plan, 'checkout').run, { command: 'git', args: ['-C', repo, 'worktree', 'add', '--detach', '/scratch/build-head', 'HEAD'] });
    assert.deepEqual(step(plan, 'install').run, { command: 'pnpm', args: ['install', '--frozen-lockfile', '--prefer-offline'], cwd: '/scratch/build-head' });
  });

  it('copies the app secrets into the app of the checkout, as a copy and never a read', () => {
    assert.deepEqual(step(planned(), 'secrets').copy, { from: path.join(app, '.dev.vars'), to: '/scratch/build-head/apps/web/.dev.vars' });
  });

  it('writes the build stamp into the public files of the checkout before it builds', () => {
    const plan = planned();
    assert.deepEqual(step(plan, 'stamp').stamp, { app: '/scratch/build-head/apps/web', to: `/scratch/build-head/apps/web/public/${BUILD_STAMP}` });
    const names = plan.steps.map((one) => one.name);
    assert.ok(names.indexOf('stamp') < names.indexOf('build'));
  });

  it('builds with the heap it needs and serves on the port of the measured base, on loopback, both with the secrets Node reads', () => {
    const plan = planned();
    const next = path.join('node_modules', 'next', 'dist', 'bin', 'next');
    assert.deepEqual(step(plan, 'build').run, { command: node, args: ['--env-file=.dev.vars', next, 'build'], cwd: '/scratch/build-head/apps/web', env: { NODE_OPTIONS: '--max-old-space-size=8192' } });
    assert.deepEqual(step(plan, 'serve').run, { command: node, args: ['--env-file=.dev.vars', next, 'start', '--hostname', 'localhost', '--port', new URL(CONFIG.base).port], cwd: '/scratch/build-head/apps/web' });
    assert.deepEqual(step(plan, 'port').free, { host: 'localhost', port: new URL(CONFIG.base).port });
  });

  it('removes the copied secrets first and the checkout after, however far it got', () => {
    const { steps } = planned();
    assert.deepEqual(
      undoOf(steps).map((undo) => [undo.name, undo.remove ?? undo.run.args.join(' ')]),
      [
        ['secrets', '/scratch/build-head/apps/web/.dev.vars'],
        ['checkout', `-C ${repo} worktree remove --force /scratch/build-head`],
      ]
    );
    // Stopped after the checkout, before the secrets were copied: only the checkout goes.
    assert.deepEqual(
      undoOf(steps.slice(0, 2)).map((undo) => undo.name),
      ['checkout']
    );
    assert.deepEqual(undoOf(steps.slice(0, 1)), []);
  });

  it('builds in the directory the argument names, else FIGMA_PRINT_BUILD_DIR, read against the working directory', () => {
    assert.equal(planned({ argv: [], env: { FIGMA_PRINT_BUILD_DIR: '/scratch/from-env' } }).checkout, '/scratch/from-env');
    assert.equal(planned({ env: { FIGMA_PRINT_BUILD_DIR: '/scratch/from-env' } }).checkout, '/scratch/build-head');
    assert.equal(planned({ argv: ['build-head'] }).checkout, '/somewhere/build-head');
  });

  it('refuses no directory, two directories, a flag it does not know, and a base not on loopback', () => {
    assert.deepEqual(planned({ argv: [], env: { FIGMA_PRINT_BUILD_DIR: ' ' } }), { ok: false, error: 'no directory to build in' });
    assert.equal(planned({ argv: ['/a', '/b'] }).ok, false);
    assert.equal(planned({ argv: ['--force', '/a'] }).ok, false);
    assert.equal(planned({ base: 'https://taruu.co.il' }).ok, false);
    assert.equal(step(planned({ base: 'http://127.0.0.1:4000' }), 'serve').run.args.slice(-4).join(' '), '--hostname 127.0.0.1 --port 4000');
    assert.equal(step(planned({ base: 'http://[::1]:4000' }), 'serve').run.args.slice(-4).join(' '), '--hostname ::1 --port 4000');
  });
});
