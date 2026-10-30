/**
 * The fixture build's plan (docs/FIGMA_PRINT.md §3.5, §10), read as data:
 * nothing here checks out, installs, starts a backend, builds or serves.
 *
 *   node --test apps/web/scripts/design/figma-print/serve-build.test.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { FIXTURE_DIR } from './backend.mjs';
import { CLOCK_ENV, clockEnvOf, HELD_CLOCK } from './clock.mjs';
import { APP, CONFIG } from './config.mjs';
import { BUILD_STAMP } from './inputs.mjs';
import { backendFault, commandEnvOf, planOf, siteEnvOf, stampFault, stampOf, toolEnvOf, undoOf } from './serve-build.mjs';
import { RUN_MODE, RUNS, SESSION_FILE } from './session.mjs';

const repo = '/work/taruu';
const app = path.join(repo, 'apps/web');
const node = '/usr/local/bin/node';
const base = 'http://localhost:3604';
const run = '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33';
const runDir = path.join(RUNS, run);
const now = Date.parse('2026-11-01T08:00:00.000Z');
const planned = (overrides = {}) => planOf({ argv: ['/scratch/build-head'], env: {}, cwd: '/somewhere', repo, app, base, node, run, now, ...overrides });
const step = (plan, name) => plan.steps.find((one) => one.name === name);
const next = path.join('node_modules', 'next', 'dist', 'bin', 'next');

describe('the fixture build', () => {
  it('opens its run, checks HEAD out, installs, starts its backend, draws its key, stamps, mints the session, builds and serves, in that order', () => {
    const plan = planned();
    assert.equal(plan.ok, true);
    assert.deepEqual(
      plan.steps.map((one) => one.name),
      ['port', 'run', 'checkout', 'pristine', 'install', 'backend', 'key', 'stamp', 'session', 'build', 'serve']
    );
    assert.deepEqual(step(plan, 'checkout').run, { command: 'git', args: ['-C', repo, 'worktree', 'add', '--detach', '/scratch/build-head', 'HEAD'] });
    assert.deepEqual(step(plan, 'install').run, { command: 'pnpm', args: ['install', '--frozen-lockfile', '--prefer-offline'], cwd: '/scratch/build-head' });
  });

  it('keeps the run in a directory of its own, its owner’s alone, named by the run', () => {
    const plan = planned();
    assert.equal(plan.runDir, runDir);
    assert.deepEqual(step(plan, 'run').mkdir, { dir: runDir, mode: RUN_MODE });
    assert.equal(RUN_MODE, 0o700);
  });

  it('starts and stops its backend from the run directory, with the schema and fixture of the checkout, the commit the build is of', () => {
    const plan = planned();
    const sources = { repo: '/scratch/build-head', fixtureDir: path.join('/scratch/build-head/apps/web', path.relative(APP, FIXTURE_DIR)) };
    assert.equal(sources.fixtureDir, '/scratch/build-head/apps/web/scripts/design/figma-print/fixture');
    assert.deepEqual(step(plan, 'backend').backend, { runDir, ...sources });
    // A stop needs the run directory alone, whatever the sources hold.
    assert.deepEqual(step(plan, 'backend').undo.stop, { runDir });
  });

  it('starts its backend from the working tree’s schema and fixture where --worktree-fixture asks, still building HEAD, and stamps the fixture it read', () => {
    const plan = planned({ argv: ['/scratch/build-head', '--worktree-fixture'] });
    const sources = { repo, fixtureDir: path.join(app, path.relative(APP, FIXTURE_DIR)) };
    assert.deepEqual(step(plan, 'backend').backend, { runDir, ...sources });
    assert.deepEqual(step(plan, 'backend').undo.stop, { runDir });
    assert.deepEqual(step(plan, 'stamp').stamp, { app: '/scratch/build-head/apps/web', from: { harness: app, fixture: app }, to: `/scratch/build-head/apps/web/public/${BUILD_STAMP}`, run });
    assert.deepEqual(step(plan, 'checkout').run.args.slice(-2), ['/scratch/build-head', 'HEAD']);
    assert.deepEqual(step(planned(), 'stamp').stamp.from, { harness: app });
  });

  it('copies no secrets file, and builds only in a checkout that holds no build output and no file Next.js reads an environment from', () => {
    const plan = planned();
    assert.equal(
      plan.steps.some((one) => one.copy),
      false
    );
    assert.deepEqual(
      step(plan, 'pristine').absent.map((file) => path.relative('/scratch/build-head/apps/web', file)),
      ['.next', '.dev.vars', '.env', '.env.local', '.env.production', '.env.production.local']
    );
  });

  it('draws a 256-bit key for the run, and writes the build stamp of its run into the public files of the checkout before it builds', () => {
    const plan = planned();
    assert.deepEqual(step(plan, 'key').draw, { bytes: 32 });
    // The harness that ran is this app's, whichever checkout the build is of.
    assert.deepEqual(step(plan, 'stamp').stamp, { app: '/scratch/build-head/apps/web', from: { harness: app }, to: `/scratch/build-head/apps/web/public/${BUILD_STAMP}`, run });
    const names = plan.steps.map((one) => one.name);
    assert.ok(names.indexOf('backend') < names.indexOf('stamp') && names.indexOf('stamp') < names.indexOf('build'));
  });

  it('mints the member’s session from the checkout into the run, for the origin it serves', () => {
    assert.deepEqual(step(planned(), 'session').session, { app: '/scratch/build-head/apps/web', runDir, run, origin: base, node });
  });

  it('builds with the heap it needs and serves on the port of the fixture base, on loopback, both in the site’s environment alone', () => {
    const plan = planned();
    assert.deepEqual(step(plan, 'build').run, { command: node, args: [next, 'build'], cwd: '/scratch/build-head/apps/web', site: true, nodeOptions: ['--max-old-space-size=8192'] });
    assert.deepEqual(step(plan, 'serve').run, { command: node, args: [next, 'start', '--hostname', 'localhost', '--port', '3604'], cwd: '/scratch/build-head/apps/web', site: true });
    assert.deepEqual(step(plan, 'port').free, { host: 'localhost', port: '3604' });
    // git and pnpm need the user's own environment; neither builds nor serves the site.
    assert.equal(step(plan, 'install').run.site, undefined);
  });

  it('removes the session first, stops its backend, then removes the checkout and the run, however far it got', () => {
    const { steps } = planned();
    const undos = (done) => undoOf(done).map((undo) => [undo.name, undo.remove ?? undo.stop?.runDir ?? undo.run.args.join(' ')]);
    // The run directory goes last, and stays where the backend did not stop: it holds the record of what the backend started.
    assert.equal(undoOf(steps).at(-1).unless, 'backend');
    assert.deepEqual(undos(steps), [
      ['session', path.join(runDir, SESSION_FILE)],
      ['backend', runDir],
      ['checkout', `-C ${repo} worktree remove --force /scratch/build-head`],
      ['run', runDir],
    ]);
    // Stopped while the backend started: it is stopped too, as it may have made part of a stack.
    assert.deepEqual(
      undoOf(steps.slice(0, steps.findIndex((one) => one.name === 'backend') + 1)).map((undo) => undo.name),
      ['backend', 'checkout', 'run']
    );
    assert.deepEqual(undoOf(steps.slice(0, 2)), [{ name: 'run', remove: runDir, unless: 'backend' }]);
    assert.deepEqual(undoOf(steps.slice(0, 1)), []);
  });

  it('undoes a step that may have made part of something even where it failed: the checkout, the backend and the session, never the run directory', () => {
    const partial = planned()
      .steps.filter((one) => one.partial)
      .map((one) => one.name);
    assert.deepEqual(partial, ['checkout', 'backend', 'session']);
  });

  it('builds in the directory the argument names, else FIGMA_PRINT_BUILD_DIR, read against the working directory', () => {
    assert.equal(planned({ argv: [], env: { FIGMA_PRINT_BUILD_DIR: '/scratch/from-env' } }).checkout, '/scratch/from-env');
    assert.equal(planned({ env: { FIGMA_PRINT_BUILD_DIR: '/scratch/from-env' } }).checkout, '/scratch/build-head');
    assert.equal(planned({ argv: ['build-head'] }).checkout, '/somewhere/build-head');
  });

  it('refuses no directory, two directories, a flag it does not know, a base not on loopback or none, and a run id that is not one', () => {
    assert.deepEqual(planned({ argv: [], env: { FIGMA_PRINT_BUILD_DIR: ' ' } }), { ok: false, error: 'no directory to build in' });
    assert.equal(planned({ argv: ['/a', '/b'] }).ok, false);
    assert.equal(planned({ argv: ['--force', '/a'] }).ok, false);
    assert.equal(planned({ base: 'https://taruu.co.il' }).ok, false);
    assert.equal(planned({ base: 'not a url' }).ok, false);
    // By default, the fixture build's base, apart from every other server the print runs.
    assert.equal(planned({ base: undefined }).base, new URL(CONFIG.backend.base).origin);
    assert.notEqual(new URL(CONFIG.backend.base).port, new URL(CONFIG.base).port);
    for (const bad of ['../../etc', 'run', undefined]) assert.equal(planned({ run: bad }).ok, false, String(bad));
    assert.equal(planned({ now: Number.NaN }).ok, false);
    assert.equal(step(planned({ base: 'http://127.0.0.1:4000' }), 'serve').run.args.slice(-4).join(' '), '--hostname 127.0.0.1 --port 4000');
    assert.equal(step(planned({ base: 'http://[::1]:4000' }), 'serve').run.args.slice(-4).join(' '), '--hostname ::1 --port 4000');
  });
});

describe('the site’s environment', () => {
  const stack = { apiUrl: 'http://127.0.0.1:55021', anonKey: 'anon', serviceRoleKey: 'service', dbUrl: 'postgresql://postgres:postgres@127.0.0.1:55022/postgres', projectId: 'figma-print', identity: { fixture: 'f1', cli: '2.0.0', project: 'figma-print' }, fixtureInput: 'f2' };
  const system = { PATH: '/usr/bin', HOME: '/Users/me', AUTH_MASTER_KEY: 'ambient', SUPABASE_SERVICE_ROLE_KEY: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', OPENAI_API_KEY: 'ops', CLOUDFLARE_API_TOKEN: 'ops', TZ: 'America/New_York', NODE_OPTIONS: '--require=/somewhere/else.js' };
  const clock = planned().clock;
  const preload = `--import=${new URL(`file://${HELD_CLOCK}`).href}`;

  it('is the stack’s URL and keys, the run’s key, the site’s own origin and the run’s clock, with the plumbing, and nothing else of this process’s', () => {
    assert.deepEqual(siteEnvOf({ stack, key: 'run-key', base, clock, system }), {
      PATH: '/usr/bin',
      HOME: '/Users/me',
      TZ: CONFIG.backend.timeZone,
      [CLOCK_ENV.epoch]: CONFIG.backend.epoch,
      [CLOCK_ENV.at]: String(now),
      NODE_OPTIONS: preload,
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_APP_URL: base,
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55021',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      AUTH_MASTER_KEY: 'run-key',
    });
  });

  it('starts the run’s clock at the epoch when the run begins, read in the fixture’s zone', () => {
    assert.deepEqual(clock, { epoch: CONFIG.backend.epoch, at: now, timeZone: CONFIG.backend.timeZone });
    assert.deepEqual(clockEnvOf(clock), { TZ: CONFIG.backend.timeZone, [CLOCK_ENV.epoch]: CONFIG.backend.epoch, [CLOCK_ENV.at]: String(now), NODE_OPTIONS: preload });
  });

  it('takes the plumbing only where this process has it', () => {
    assert.equal('TMPDIR' in siteEnvOf({ stack, key: 'k', base, clock, system }), false);
    assert.equal(siteEnvOf({ stack, key: 'k', base, clock, system: { ...system, TMPDIR: '/tmp/me' } }).TMPDIR, '/tmp/me');
  });

  it('gives the build its heap after the clock’s preload, and the server the preload alone', () => {
    const plan = planned();
    const context = { stack, key: 'k', base, clock };
    assert.equal(commandEnvOf(step(plan, 'build').run, context, system).NODE_OPTIONS, `${preload} --max-old-space-size=8192`);
    assert.equal(commandEnvOf(step(plan, 'serve').run, context, system).NODE_OPTIONS, preload);
  });

  it('runs git and pnpm, and the install scripts pnpm runs, with the user’s tools and settings and nothing of the site’s', () => {
    const plan = planned();
    const ambient = { ...system, TMPDIR: '/tmp/me', USER: 'me', npm_config_registry: 'https://registry.npmjs.org/', PNPM_HOME: '/Users/me/Library/pnpm', HTTPS_PROXY: 'http://proxy.test:8080', DIRENV_DIFF: 'opaque', JWT_SECRET: 'secret', RESEND_API_KEY: 'key' };
    for (const name of ['checkout', 'install']) {
      const env = commandEnvOf(step(plan, name).run, { stack, key: 'k', base, clock }, ambient);
      assert.deepEqual(env, { PATH: '/usr/bin', HOME: '/Users/me', TMPDIR: '/tmp/me', USER: 'me', npm_config_registry: 'https://registry.npmjs.org/', PNPM_HOME: '/Users/me/Library/pnpm', HTTPS_PROXY: 'http://proxy.test:8080' }, name);
    }
    assert.deepEqual(toolEnvOf({ PATH: '/usr/bin', SUPABASE_SERVICE_ROLE_KEY: 'production', AUTH_MASTER_KEY: 'ambient', OPENAI_API_KEY: 'ops', CLOUDFLARE_API_TOKEN: 'ops' }), { PATH: '/usr/bin' });
  });

  it('stamps only the fixture its backend read', () => {
    assert.equal(stampFault({ commit: 'c', site: 's', fixture: 'f2' }, stack), null);
    assert.match(stampFault({ commit: 'c', site: 's', fixture: 'f3' }, stack), /the fixture is f3 now, and the backend read f2/);
    assert.match(stampFault({ commit: 'c', site: 's', fixture: 'f2' }, { ...stack, fixtureInput: undefined }), /backend read undefined/);
  });

  it('stamps the build with its files, its run, its backend’s origin and its backend’s identity', () => {
    assert.deepEqual(stampOf({ files: { commit: 'c0ffee', site: 's1', fixture: 'f2' }, run, stack: { ...stack, apiUrl: 'http://127.0.0.1:55021/' } }), {
      commit: 'c0ffee',
      site: 's1',
      fixture: 'f2',
      run,
      api: 'http://127.0.0.1:55021',
      backend: { fixture: 'f1', cli: '2.0.0', project: 'figma-print' },
    });
  });

  it('serves no build against a backend off this machine', () => {
    assert.equal(backendFault(stack), null);
    assert.match(backendFault({ ...stack, apiUrl: 'https://abc.supabase.co' }), /not on this machine's loopback/);
    assert.match(backendFault({ ...stack, apiUrl: 'not a url' }), /not on this machine's loopback/);
    assert.match(backendFault(null), /not on this machine's loopback/);
  });
});
