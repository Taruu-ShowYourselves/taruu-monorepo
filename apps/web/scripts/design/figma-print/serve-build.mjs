/**
 * The HEAD production build the measure reads (docs/FIGMA_PRINT.md §3.5,
 * §10), built so it carries its source, against a print backend of its own.
 * It opens a run directory of mode 0700, checks HEAD out, detached, in a
 * directory of its own, installs from the lockfile, starts the print backend
 * (`backend.mjs`) from that run directory and the checkout's schema and
 * fixture, so the build and its data are of one commit, draws the run's
 * AUTH_MASTER_KEY,
 * writes `public/figma-print-build.json` (what the build is built from and
 * against, `inputs.mjs`) before it builds, mints the fixture member's session
 * (`session.mjs`) into the run directory, builds, and serves the build on the
 * loopback port of the fixture build's base until it is stopped.
 *
 * The build and its server run in an environment written from an allowlist
 * (`siteEnvOf`): the stack's URL and keys, the run's key, the site's own
 * origin and the run's clock (`clock.mjs`), besides the process plumbing
 * Node needs. Nothing comes from `.dev.vars` or this process's environment,
 * `NEXT_PUBLIC_*` is frozen at build time from that list, and the checkout
 * holds no `.next` and no file Next.js reads an environment from. git and
 * pnpm, which check out and install (and run the install scripts of the
 * dependencies), get an allowlist of their own (`toolEnvOf`): where the
 * user's tools and their settings live, and nothing of the site's. The keys
 * live in this process's memory and the children's environments only, and
 * the member's session in the run directory, mode 0600. However the run
 * ends, it removes the session first, stops its backend, and removes the
 * checkout and then the run directory, which it keeps while a backend it
 * could not stop is recorded there.
 *
 * `--worktree-fixture` starts the backend from the working tree's schema,
 * seed and fixture instead, for a fixture not yet committed: the stamp then
 * names the digest of what the backend read, which the measure holds
 * uncommitted against every tree, so the plan takes them only under
 * `--allow-stale`. Either way the stamp names the fixture the backend read
 * and the harness that ran, and the run refuses to stamp a fixture that
 * changed since the backend read it.
 *
 * The steps are planned as data (`planOf`) and only then performed, so the
 * plan is tested without building anything.
 *
 * usage: node apps/web/scripts/design/figma-print/serve-build.mjs <dir> [--worktree-fixture]   (or FIGMA_PRINT_BUILD_DIR=<dir>)
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import { constants } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { FIXTURE_DIR, FIXTURE_MEMBER, startBackend, stopBackend } from './backend.mjs';
import { clockEnvOf, clockOf } from './clock.mjs';
import { APP, CONFIG } from './config.mjs';
import { BUILD_STAMP, buildStampOf } from './inputs.mjs';
import { bundleMint, isLoopback, originOf, planMint, readMember, renewAfterOf, RUN_MODE, runDirOf, runMint, SESSION_FILE, sessionRecordOf, writeSession } from './session.mjs';

const USAGE = 'usage: node apps/web/scripts/design/figma-print/serve-build.mjs <dir> [--worktree-fixture]   (or FIGMA_PRINT_BUILD_DIR=<dir>)';

/** The Next.js CLI inside an installed app, run with Node. */
const NEXT = path.join('node_modules', 'next', 'dist', 'bin', 'next');
/** The heap `next build` needs on this app. */
const BUILD_NODE_OPTIONS = '--max-old-space-size=8192';
/**
 * What must not be in the checkout's app when it builds: a build output, the
 * app's secrets file, and every file Next.js loads an environment from in
 * production, which would put values beside the allowlist.
 */
const NOT_IN_CHECKOUT = ['.next', '.dev.vars', '.env', '.env.local', '.env.production', '.env.production.local'];
/** The process plumbing a Node toolchain needs to run at all, read by name from this process: no configuration and no secret. */
const PLUMBING = ['PATH', 'HOME', 'TMPDIR'];
/**
 * What git and pnpm read from this process, by name or by prefix, besides
 * the plumbing: who and where the user is, where their tools keep settings
 * and caches, the package manager's and the registry's own settings, and the
 * proxy the network is reached through. Nothing of the site's, the stack's
 * or any service's.
 */
const TOOL_ENV = {
  names: ['USER', 'LOGNAME', 'SHELL', 'TERM', 'LANG', 'LC_ALL', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy'],
  prefixes: ['npm_config_', 'NPM_CONFIG_', 'PNPM_', 'COREPACK_'],
};
/** The run's AUTH_MASTER_KEY, in random bytes: 256 bits, the length of the HS256 keys the site derives from it. */
const KEY_BYTES = 32;

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/** The variables of `system` the allowlist names. */
const pick = (system, names, prefixes = []) => Object.fromEntries(Object.entries(system).filter(([name, value]) => value && (names.includes(name) || prefixes.some((prefix) => name.startsWith(prefix)))));

/** The environment git and pnpm run in: the plumbing and TOOL_ENV of `system`, nothing else. */
export const toolEnvOf = (system) => pick(system, [...PLUMBING, ...TOOL_ENV.names], TOOL_ENV.prefixes);

/**
 * The site's environment, all of it, for the build and its server: the
 * process plumbing from `system`, the run's clock (its zone, its epoch and
 * the preload that reads it, ahead of `nodeOptions`), the stack's URL and
 * keys, the run's key, the site's own origin (every absolute link and origin
 * check it makes reads it), and Next.js's telemetry off, so the build calls
 * no one.
 */
export const siteEnvOf = ({ stack, key, base, clock, system, nodeOptions = [] }) => ({
  ...pick(system, PLUMBING),
  ...clockEnvOf(clock, nodeOptions),
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_APP_URL: new URL(base).origin,
  NEXT_PUBLIC_SUPABASE_URL: stack.apiUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: stack.anonKey,
  SUPABASE_SERVICE_ROLE_KEY: stack.serviceRoleKey,
  AUTH_MASTER_KEY: key,
});

/**
 * The stamp a build of run `run` carries (`buildStampFrom`): what it is built
 * from (`files`, its commit and digests), the run, its backend's origin, which
 * the measure lets the page reach, and its backend's identity.
 */
export const stampOf = ({ files, run, stack }) => ({ ...files, run, api: originOf(stack.apiUrl), backend: stack.identity });

/** Why a started backend may not serve this build, or null: its API must answer on loopback, as the build does. */
export const backendFault = (stack) => (isLoopback(stack?.apiUrl) ? null : `the backend's API ${stack?.apiUrl} is not on this machine's loopback`);

/** Why the build may not stamp `files` (`buildStampOf`), or null: the fixture it names must be the one its backend read (`fixtureInput`, backend.mjs). */
export const stampFault = (files, stack) =>
  files.fixture === stack?.fixtureInput ? null : `the fixture is ${files.fixture} now, and the backend read ${stack?.fixtureInput}; serve the build again`;

/** The environment a planned command runs in: a `site` command the site's, with its own `env` and `nodeOptions`; any other the tools'. */
export const commandEnvOf = ({ site, env = {}, nodeOptions = [] }, context, system) => ({ ...(site ? siteEnvOf({ ...context, system, nodeOptions }) : toolEnvOf(system)), ...env });

/**
 * The run the arguments ask for, as data, or why they ask for none: `argv`
 * and `env` as the process has them, `cwd` the directory a relative `dir` is
 * read against, `repo` the repository's top level and `app` the app in it,
 * `base` the URL the measure reads the fixture build at, `node` the Node
 * binary to build with, `run` the run's id and `now` the instant it begins,
 * at which its clock stands at the epoch. Each step names one thing to
 * do; a step with an `undo` is undone on the way out once it has been done,
 * the last done first, and a `partial` one even where it failed or was
 * stopped, as it may have made part of what its undo takes away. An undo
 * `unless` another failed is skipped, as what it would remove is the record
 * that one needs.
 */
export function planOf({ argv, env, cwd, repo, app, base = CONFIG.backend.base, node = process.execPath, run, now = Date.now() }) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, allowPositionals: true, strict: true, options: { 'worktree-fixture': { type: 'boolean', default: false } } });
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
  if (parsed.positionals.length > 1) return { ok: false, error: `one directory at most, not ${parsed.positionals.join(' ')}` };
  const dir = parsed.positionals[0] ?? env.FIGMA_PRINT_BUILD_DIR?.trim();
  if (!dir) return { ok: false, error: 'no directory to build in' };
  if (!URL.canParse(base)) return { ok: false, error: `the fixture build's base ${base} is not a URL (CONFIG.backend.base)` };
  const url = new URL(base);
  if (!isLoopback(base)) return { ok: false, error: `${base} is not on this machine's loopback, so no build served here answers it` };
  const runDir = runDirOf(run);
  if (!runDir) return { ok: false, error: `${run} is not a run id` };
  const clock = clockOf({ epoch: CONFIG.backend.epoch, at: now, timeZone: CONFIG.backend.timeZone });
  if (!clock.ok) return clock;
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const checkout = path.resolve(cwd, dir);
  const built = path.join(checkout, path.relative(repo, app));
  const next = (...args) => ({ command: node, args: [NEXT, ...args], cwd: built, site: true });
  // The backend's schema, seed and fixture: the checkout's, of the commit the build is, or the working tree's where asked.
  const fromWorktree = parsed.values['worktree-fixture'];
  const sources = { repo: fromWorktree ? repo : checkout, fixtureDir: path.join(fromWorktree ? app : built, path.relative(APP, FIXTURE_DIR)) };
  return {
    ok: true,
    checkout,
    app: built,
    port,
    base: url.origin,
    run,
    runDir,
    clock: clock.clock,
    steps: [
      { name: 'port', free: { host, port } },
      // The backend records in the run directory what it started, which a stop that failed needs.
      { name: 'run', mkdir: { dir: runDir, mode: RUN_MODE }, undo: { name: 'run', remove: runDir, unless: 'backend' } },
      { name: 'checkout', partial: true, run: { command: 'git', args: ['-C', repo, 'worktree', 'add', '--detach', checkout, 'HEAD'] }, undo: { name: 'checkout', run: { command: 'git', args: ['-C', repo, 'worktree', 'remove', '--force', checkout] } } },
      { name: 'pristine', absent: NOT_IN_CHECKOUT.map((file) => path.join(built, file)) },
      { name: 'install', run: { command: 'pnpm', args: ['install', '--frozen-lockfile', '--prefer-offline'], cwd: checkout } },
      { name: 'backend', partial: true, backend: { runDir, ...sources }, undo: { name: 'backend', stop: { runDir } } },
      { name: 'key', draw: { bytes: KEY_BYTES } },
      // Before the build, so the build serves it: the site digest leaves the stamp file out. The harness is the one running, this app's.
      { name: 'stamp', stamp: { app: built, from: { harness: app, ...(fromWorktree ? { fixture: app } : {}) }, to: path.join(built, 'public', BUILD_STAMP), run } },
      { name: 'session', partial: true, session: { app: built, runDir, run, origin: url.origin, node }, undo: { name: 'session', remove: path.join(runDir, SESSION_FILE) } },
      { name: 'build', run: { ...next('build'), nodeOptions: [BUILD_NODE_OPTIONS] } },
      { name: 'serve', run: next('start', '--hostname', host, '--port', port) },
    ],
  };
}

/** The undos of the steps `done`, in the order they run: the last done first. */
export const undoOf = (done) => done.flatMap((step) => (step.undo ? [step.undo] : [])).reverse();

/** The children running now, which a stop signal ends. */
const running = new Set();

/**
 * Runs one command on this terminal: its exit code, a signal reported the
 * way a shell reports it. A `site` command (the build and its server) gets
 * the site's environment and its own `env` alone; git and pnpm get the
 * tools' (`commandEnvOf`).
 */
const runCommand = (call, context) =>
  new Promise((resolve) => {
    const { command, args, cwd } = call;
    const child = spawn(command, args, { cwd, env: commandEnvOf(call, context, process.env), stdio: 'inherit' });
    running.add(child);
    child.once('error', (error) => {
      running.delete(child);
      console.error(`serve-build: ${command}: ${messageOf(error)}`);
      resolve(1);
    });
    child.once('exit', (code, signal) => {
      running.delete(child);
      resolve(code ?? 128 + (constants.signals[signal] ?? 0));
    });
  });

/** Whether nothing answers on `host:port`: a connection refused there leaves the port to the build. */
const portFree = ({ host, port }) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port) });
    socket.once('connect', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(true));
  });

const say = (step, outcome) => console.log(`serve-build · ${step} · ${outcome}`);

/**
 * Mints the member's session for the build of the run and writes it into the
 * run directory, then mints it again each time half its life has passed, for
 * as long as the run serves. The token never reaches this terminal.
 */
async function mintSession({ app, runDir, run, origin, node }, context) {
  const member = await readMember({ apiUrl: context.stack.apiUrl, serviceRoleKey: context.stack.serviceRoleKey, member: context.member, signal: context.signal });
  if (!member.ok) throw new Error(member.error);
  // The run's clock and zone, as every site process of the run reads them.
  const plan = planMint({ app, runDir, node, env: clockEnvOf(context.clock) });
  await bundleMint(plan);
  const mint = async () => {
    // The site's own environment, the build's, less the process plumbing a child of Node's own does not need.
    const minted = await runMint(plan, { env: siteEnvOf({ ...context, system: {} }), payload: member.payload, signal: context.signal });
    if (!minted.ok) throw new Error(minted.error);
    const record = sessionRecordOf({ run, origin, member: context.member.id, minted: minted.minted, mintedAt: Date.now() });
    writeSession(runDir, record);
    const renewAfter = renewAfterOf(record);
    if (renewAfter !== null) {
      context.renewal = setTimeout(() => mint().catch((error) => console.error(`serve-build: session: minting it again failed: ${messageOf(error)}`)), renewAfter);
      context.renewal.unref();
    }
    return record;
  };
  const record = await mint();
  say('session', `member ${record.member} of run ${run}, for ${origin}, until ${Number.isFinite(record.expiresAt) ? new Date(record.expiresAt).toISOString() : 'stopped'}`);
}

/** Performs one step or undo against the run's `context` (its member, its stack and key once drawn): its exit code. */
async function perform(step, context) {
  try {
    if (step.run) return await runCommand(step.run, context);
    if (step.free) {
      if (await portFree(step.free)) return 0;
      console.error(`serve-build: something already answers on ${step.free.host}:${step.free.port}; stop it first`);
      return 1;
    }
    if (step.mkdir) {
      fs.mkdirSync(path.dirname(step.mkdir.dir), { recursive: true });
      // Its own, new: a directory already there is someone else's run.
      fs.mkdirSync(step.mkdir.dir, { mode: step.mkdir.mode });
      fs.chmodSync(step.mkdir.dir, step.mkdir.mode);
      say('run', step.mkdir.dir);
      return 0;
    }
    if (step.absent) {
      const present = step.absent.filter((file) => fs.existsSync(file));
      if (present.length === 0) return 0;
      console.error(`serve-build: the checkout holds ${present.join(', ')}; the build reads no environment but its own`);
      return 1;
    }
    if (step.backend) {
      context.stack = await startBackend(step.backend);
      const fault = backendFault(context.stack);
      if (fault) throw new Error(fault);
      say('backend', `project ${context.stack.identity.project}, fixture ${context.stack.identity.fixture}, ${context.stack.identity.cli}, at ${originOf(context.stack.apiUrl)}`);
      return 0;
    }
    if (step.stop) {
      clearTimeout(context.renewal);
      await stopBackend(step.stop);
      return 0;
    }
    if (step.draw) {
      context.key = randomBytes(step.draw.bytes).toString('base64url');
      return 0;
    }
    if (step.stamp) {
      const files = buildStampOf(step.stamp.app, step.stamp.from);
      const fault = stampFault(files, context.stack);
      if (fault) throw new Error(fault);
      const stamp = stampOf({ files, run: step.stamp.run, stack: context.stack });
      fs.writeFileSync(step.stamp.to, `${JSON.stringify(stamp)}\n`);
      say('stamp', `commit ${stamp.commit}, site ${stamp.site}, fixture ${stamp.fixture}, harness ${stamp.harness}, run ${stamp.run}`);
      return 0;
    }
    if (step.session) {
      await mintSession(step.session, context);
      return 0;
    }
    if (step.remove) {
      if (step.name === 'session') clearTimeout(context.renewal);
      fs.rmSync(step.remove, { force: true, recursive: true });
      return 0;
    }
    throw new Error(`step ${step.name} names nothing to do`);
  } catch (error) {
    console.error(`serve-build: ${step.name}: ${messageOf(error)}`);
    return 1;
  }
}

async function main(argv) {
  const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: APP, encoding: 'utf8' }).trim();
  const plan = planOf({ argv, env: process.env, cwd: process.cwd(), repo, app: APP, run: randomUUID(), now: Date.now() });
  if (!plan.ok) {
    console.error(`serve-build: ${plan.error}\n${USAGE}`);
    return 2;
  }
  if (fs.existsSync(plan.checkout)) {
    console.error(`serve-build: ${plan.checkout} exists; give a directory that does not`);
    return 2;
  }
  const controller = new AbortController();
  const context = { member: FIXTURE_MEMBER, signal: controller.signal, base: plan.base, clock: plan.clock, stack: null, key: null, renewal: null };
  let stopping = null;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      stopping ??= signal;
      controller.abort();
      for (const child of running) child.kill('SIGTERM');
    });
  }
  const done = [];
  let code = 0;
  try {
    for (const step of plan.steps) {
      if (stopping) break;
      say(step.name, step.name === 'serve' ? `${plan.app} on port ${plan.port} until stopped` : 'start');
      code = await perform(step, context);
      if (code === 0 || step.partial) done.push(step);
      if (stopping) {
        say(step.name, `stopped by ${stopping}`);
        break;
      }
      if (code !== 0) {
        say(step.name, `failed with exit ${code}`);
        break;
      }
    }
  } finally {
    // Nothing of the run's goes on once it is undone: no renewal, no mint, no read in flight.
    clearTimeout(context.renewal);
    controller.abort();
    const failed = new Set();
    for (const undo of undoOf(done)) {
      if (failed.has(undo.unless)) {
        say(`undo ${undo.name}`, `kept ${undo.remove}, which records the ${undo.unless} that did not stop`);
        continue;
      }
      const undone = await perform(undo, context);
      if (undone !== 0) failed.add(undo.name);
      say(`undo ${undo.name}`, undone === 0 ? 'ok' : `failed with exit ${undone}; ${undo.stop ? `stop the backend of ${undo.stop.runDir} by hand` : `remove ${undo.remove ?? plan.checkout} by hand`}`);
    }
  }
  return stopping ? 128 + (constants.signals[stopping] ?? 0) : code;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));

