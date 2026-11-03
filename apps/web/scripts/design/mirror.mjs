#!/usr/bin/env node
/**
 * The design mirror (README.md): the site's design tooling and its specs,
 * with their history, in their own repository. This checkout stays the
 * source; the mirror is cut from it by one table of paths, so a run is
 * deterministic: the same history cuts to the same commits, and the push
 * only fast-forwards.
 *
 *   node apps/web/scripts/design/mirror.mjs [--branch <name>] [--dry-run]
 *
 * Before anything leaves the machine, the cut history is read for every
 * secret-shaped value in apps/web/.dev.vars and for the shapes of common
 * keys; a match stops the run and names the key, never the value.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** What the mirror holds and where it goes. */
export const MIRROR = {
  remote: 'https://github.com/Taruu-ShowYourselves/taruu-design.git',
  branch: 'main',
  /** Kept at the paths they have here, so a commit reads the same in both. */
  paths: ['apps/web/scripts/design/', 'docs/FIGMA_PRINT.md', 'docs/SITE_BENTO.md', 'docs/HOME_SHEETS.md', 'docs/home-bento/'],
  /** The tooling's README is the mirror's own. */
  renames: [['apps/web/scripts/design/README.md', 'README.md']],
};

/** Keys whose values are public by name: they ship to every browser and phone. */
const PUBLIC = /^(NEXT_PUBLIC_|EXPO_PUBLIC_)/;

/** The bits a value carries, by the spread of its characters: a key's strength. */
export function bitsOf(value) {
  const counts = new Map();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  const perChar = [...counts.values()].reduce((sum, count) => sum - (count / value.length) * Math.log2(count / value.length), 0);
  return perChar * value.length;
}

/** Keys whose names say they hold a secret. */
const SECRET_NAME = /(SECRET|TOKEN|KEY|PASSWORD|PASS|SID|PRIVATE|CREDENTIAL)/;

/** The weakest secret worth the name: a value under it is configuration (a mode, an expiry). */
const SECRET_BITS = 64;

/** Configuration however long: a list, words, or an address that carries no credential. */
const CONFIGURATION = /[\s,]|^https?:\/\/[^@\s]+$/;

/**
 * The values in a `.dev.vars` text that are secrets: set, not public by
 * name, and either named as a secret or as strong as a key without being
 * configuration.
 */
export function secretsOf(text) {
  return text.split('\n').flatMap((line) => {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (!match) return [];
    const [, name, raw] = match;
    const value = raw.replace(/^(['"])(.*)\1$/, '$2');
    if (value === '' || PUBLIC.test(name)) return [];
    return SECRET_NAME.test(name) || (bitsOf(value) >= SECRET_BITS && !CONFIGURATION.test(value)) ? [{ name, value }] : [];
  });
}

/** The shapes of keys a history must never hold, by what issues them; a private key with its body. */
export const KEY_SHAPES = [
  { name: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/=\s]{64,}-----END/g },
  { name: 'an AWS access key', pattern: /AKIA[0-9A-Z]{16}/g },
  { name: 'a GitHub token', pattern: /gh[pousr]_[A-Za-z0-9]{36,}/g },
  { name: 'an OpenAI or Anthropic key', pattern: /sk-(ant-)?[A-Za-z0-9_-]{32,}/g },
  { name: 'a Slack token', pattern: /xox[abprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'a signed JWT', pattern: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
];

/**
 * Text of a key's shape that a person read and found to be no key, by the
 * SHA-256 of the exact text, with why: only that text passes, never another
 * of its shape.
 */
export const REVIEWED = new Map([
  ['9494e4aeffa5e8c598b9e8e51177fc7e03b6d35d43c705553400a3efc4b8440b', 'figma-print/backend.test.mjs: a made-up anon token, payload {"role":"anon"} with no issuer, project or expiry, that the redaction test hides'],
]);

const fingerprintOf = (text) => createHash('sha256').update(text).digest('hex');

/** What in a history must not leave: the names of the secrets it holds and the key shapes it matches that nobody reviewed. */
export const leaksIn = (history, secrets, reviewed = REVIEWED) => [
  ...secrets.filter(({ value }) => history.includes(value)).map(({ name }) => `the value of ${name}`),
  ...KEY_SHAPES.filter(({ pattern }) => [...history.matchAll(pattern)].some(([text]) => !reviewed.has(fingerprintOf(text)))).map(({ name }) => name),
];

/** The arguments that cut a history down to the mirror's paths. */
export const filterArgs = ({ paths, renames }) => ['filter-repo', '--force', ...paths.flatMap((one) => ['--path', one]), ...renames.flatMap(([from, to]) => ['--path-rename', `${from}:${to}`])];

const run = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'inherit'] });

function main(argv) {
  const flag = (name) => argv.includes(name);
  const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = run(here, ['rev-parse', '--show-toplevel']).trim();
  const branch = option('--branch') ?? run(root, ['branch', '--show-current']).trim();
  const vars = path.join(root, 'apps/web/.dev.vars');
  const secrets = existsSync(vars) ? secretsOf(readFileSync(vars, 'utf8')) : [];
  const work = mkdtempSync(path.join(tmpdir(), 'taruu-design-'));
  try {
    run(work, ['clone', '--quiet', '--no-local', '--single-branch', '--branch', branch, root, 'cut']);
    const cut = path.join(work, 'cut');
    run(cut, filterArgs(MIRROR));
    const leaks = leaksIn(run(cut, ['log', '-p', '--all']), secrets);
    if (leaks.length > 0) throw new Error(`the cut history holds ${leaks.join(', ')}; nothing was pushed`);
    const head = run(cut, ['log', '--oneline', '-1']).trim();
    const count = run(cut, ['rev-list', '--count', 'HEAD']).trim();
    console.log(`mirror: ${branch} cuts to ${count} commits, ${head}; ${secrets.length} secrets and ${KEY_SHAPES.length} key shapes read, none found`);
    if (flag('--dry-run')) return;
    // gh's credential, for this push only: nothing in the git config changes.
    run(cut, ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '--quiet', MIRROR.remote, `HEAD:${MIRROR.branch}`]);
    console.log(`mirror: pushed to ${MIRROR.remote} ${MIRROR.branch}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
