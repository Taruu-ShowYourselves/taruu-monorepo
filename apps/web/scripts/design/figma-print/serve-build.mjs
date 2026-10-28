/**
 * The HEAD production build the measure reads (docs/FIGMA_PRINT.md §10),
 * built so it carries its source. It checks HEAD out, detached, in a
 * directory of its own, copies the app's `.dev.vars` in without reading it,
 * installs from the lockfile, writes `public/figma-print-build.json` (that
 * checkout's commit and site digest, `inputs.mjs`) before it builds, builds,
 * and serves the build on the loopback port of CONFIG.base until it is
 * stopped. However the run ends, it removes the copied `.dev.vars` first and
 * the checkout after it. The measure records the stamp it serves, and the
 * plan refuses a tree whose build is not of the source the tree names.
 *
 * The steps are planned as data (`planOf`) and only then performed, so the
 * plan is tested without building anything.
 *
 * usage: node apps/web/scripts/design/figma-print/serve-build.mjs <dir>   (or FIGMA_PRINT_BUILD_DIR=<dir>)
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { constants } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { APP, CONFIG } from './config.mjs';
import { BUILD_STAMP, buildStampOf } from './inputs.mjs';

const USAGE = 'usage: node apps/web/scripts/design/figma-print/serve-build.mjs <dir>   (or FIGMA_PRINT_BUILD_DIR=<dir>)';

/** The Next.js CLI inside an installed app, run with Node so the secrets come through Node's own env-file reader. */
const NEXT = path.join('node_modules', 'next', 'dist', 'bin', 'next');
/** The secrets file of the app, which Node reads for each Next.js process and nothing here reads at all. */
const SECRETS = '.dev.vars';
/** The heap `next build` needs on this app. */
const BUILD_NODE_OPTIONS = '--max-old-space-size=8192';
/** The hosts a build served here may be reached at: it runs with the app's secrets, so it listens on loopback only. */
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/**
 * The run the arguments ask for, as data, or why they ask for none: `argv`
 * and `env` as the process has them, `cwd` the directory a relative `dir` is
 * read against, `repo` the repository's top level and `app` the app in it,
 * `base` the URL the measure reads and `node` the Node binary to build with.
 * Each step names one thing to do; a step with an `undo` is undone on the way
 * out once it has been done, the last done first.
 */
export function planOf({ argv, env, cwd, repo, app, base = CONFIG.base, node = process.execPath }) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, allowPositionals: true, strict: true, options: {} });
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
  if (parsed.positionals.length > 1) return { ok: false, error: `one directory at most, not ${parsed.positionals.join(' ')}` };
  const dir = parsed.positionals[0] ?? env.FIGMA_PRINT_BUILD_DIR?.trim();
  if (!dir) return { ok: false, error: 'no directory to build in' };
  const url = new URL(base);
  if (!LOOPBACK.has(url.hostname)) return { ok: false, error: `${base} is not on this machine's loopback, so no build served here answers it` };
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const checkout = path.resolve(cwd, dir);
  const built = path.join(checkout, path.relative(repo, app));
  const secrets = path.join(built, SECRETS);
  const next = (...args) => ({ command: node, args: [`--env-file=${SECRETS}`, NEXT, ...args], cwd: built });
  return {
    ok: true,
    checkout,
    app: built,
    port,
    steps: [
      { name: 'port', free: { host, port } },
      { name: 'checkout', run: { command: 'git', args: ['-C', repo, 'worktree', 'add', '--detach', checkout, 'HEAD'] }, undo: { name: 'checkout', run: { command: 'git', args: ['-C', repo, 'worktree', 'remove', '--force', checkout] } } },
      { name: 'secrets', copy: { from: path.join(app, SECRETS), to: secrets }, undo: { name: 'secrets', remove: secrets } },
      { name: 'install', run: { command: 'pnpm', args: ['install', '--frozen-lockfile', '--prefer-offline'], cwd: checkout } },
      // Before the build, so the build serves it: the site digest leaves the stamp file out.
      { name: 'stamp', stamp: { app: built, to: path.join(built, 'public', BUILD_STAMP) } },
      { name: 'build', run: { ...next('build'), env: { NODE_OPTIONS: BUILD_NODE_OPTIONS } } },
      { name: 'serve', run: next('start', '--hostname', host, '--port', port) },
    ],
  };
}

/** The undos of the steps `done`, in the order they run: the last done first. */
export const undoOf = (done) => done.flatMap((step) => (step.undo ? [step.undo] : [])).reverse();

/** The children running now, which a stop signal ends. */
const running = new Set();

/** Runs one command on this terminal: its exit code, a signal reported the way a shell reports it. */
const runCommand = ({ command, args, cwd, env }) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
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

/** Performs one step or undo: its exit code. */
async function perform(step) {
  try {
    if (step.run) return await runCommand(step.run);
    if (step.free) {
      if (await portFree(step.free)) return 0;
      console.error(`serve-build: something already answers on ${step.free.host}:${step.free.port}; stop it first`);
      return 1;
    }
    if (step.copy) {
      // Copied by the file system, never read here; only its owner may read the copy.
      fs.copyFileSync(step.copy.from, step.copy.to, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(step.copy.to, 0o600);
      return 0;
    }
    if (step.remove) {
      fs.rmSync(step.remove, { force: true });
      return 0;
    }
    if (step.stamp) {
      const stamp = buildStampOf(step.stamp.app);
      fs.writeFileSync(step.stamp.to, `${JSON.stringify(stamp)}\n`);
      say('stamp', `commit ${stamp.commit}, site ${stamp.site}`);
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
  const plan = planOf({ argv, env: process.env, cwd: process.cwd(), repo, app: APP });
  if (!plan.ok) {
    console.error(`serve-build: ${plan.error}\n${USAGE}`);
    return 2;
  }
  if (fs.existsSync(plan.checkout)) {
    console.error(`serve-build: ${plan.checkout} exists; give a directory that does not`);
    return 2;
  }
  let stopping = null;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      stopping ??= signal;
      for (const child of running) child.kill('SIGTERM');
    });
  }
  const done = [];
  let code = 0;
  try {
    for (const step of plan.steps) {
      if (stopping) break;
      say(step.name, step.name === 'serve' ? `${plan.app} on port ${plan.port} until stopped` : 'start');
      code = await perform(step);
      if (stopping) {
        say(step.name, `stopped by ${stopping}`);
        break;
      }
      if (code !== 0) {
        say(step.name, `failed with exit ${code}`);
        break;
      }
      done.push(step);
    }
  } finally {
    for (const undo of undoOf(done)) {
      const undone = await perform(undo);
      say(`undo ${undo.name}`, undone === 0 ? 'ok' : `failed with exit ${undone}; remove ${undo.remove ?? plan.checkout} by hand`);
    }
  }
  return stopping ? 128 + (constants.signals[stopping] ?? 0) : code;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
