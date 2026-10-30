/**
 * What a measured tree depends on (docs/FIGMA_PRINT.md §3.1, §3.5): the site
 * source the measured build is built from, the fixture its backend is built
 * from, the harness that builds, starts and serves them, and the measure's
 * own code, each a content digest of its files as the working tree holds
 * them. The measure stamps every tree with them and the
 * planner recomputes them, so a commit that touches none keeps every tree.
 * The build carries the digests of the source and fixture it was built from
 * (`serve-build.mjs`), with its backend's identity and its run, so a tree also
 * says whether the build it read is of the source and fixture it names, and
 * whether it read the fixture build at all.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './config.mjs';
import { isLoopback } from './session.mjs';

const HERE = import.meta.dirname;

/** The file the isolated build serves at its root: what it was built from and against (`buildStampFrom`). It is written into `public`, which the site digest therefore leaves it out of. */
export const BUILD_STAMP = 'figma-print-build.json';

/** Each input, by the name the planner reports it under, with its files as pathspecs relative to the app. */
export const INPUTS = {
  site: {
    name: 'site source',
    // The source, the config the build reads, the files it serves, and the lockfile that fixes what it installs.
    pathspecs: ['src', '../../packages', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', 'package.json', 'public', `:(exclude)public/${BUILD_STAMP}`, '../../pnpm-lock.yaml'],
  },
  fixture: {
    name: 'fixture backend',
    // The print fixture's rows and what the stack runs before them: the schema, its seed and the stack's config.
    pathspecs: [path.relative(APP, path.join(HERE, 'fixture')), '../../supabase/migrations', '../../supabase/seed.sql', '../../supabase/config.toml'],
  },
  harness: {
    name: 'build harness',
    // What makes the build and its backend out of the source and the fixture: the site's environment, the stack's config and services, and the clock every site process reads.
    pathspecs: ['serve-build.mjs', 'backend.mjs', 'clock.mjs', 'held-clock.mjs'].map((file) => path.relative(APP, path.join(HERE, file))),
  },
  measure: {
    name: 'measure code',
    pathspecs: ['walker.mjs', 'measure.mjs', 'protocol.mjs', 'hold.mjs', 'structure.mjs', 'cascade.mjs', 'session.mjs', 'config.mjs', '../routes.mjs', '../visit.mjs'].map((file) => path.relative(APP, path.join(HERE, file))),
  },
};

/**
 * The inputs a build is made of, each with what a tree says when the build it
 * read was made of other files than the tree names: the build stamps the
 * digest of each, and the HEAD build cannot contain an uncommitted one.
 */
export const BUILT_FROM = {
  site: 'the build is not of this source',
  fixture: 'the backend is not of this fixture',
  harness: 'the build is not of this harness',
};

/** The pathspecs of every input a build is made of: what the measure holds uncommitted against a tree. */
export const BUILT_PATHSPECS = Object.keys(BUILT_FROM).flatMap((input) => INPUTS[input].pathspecs);

/** A file set's digest: the sha256 of its sorted `path blob` lines, as 16 hex characters. */
export const digestOf = (entries) =>
  createHash('sha256')
    .update(entries.map(([file, blob]) => `${file} ${blob}`).sort().join('\n'))
    .digest('hex')
    .slice(0, 16);

/** A git call in `cwd`: its standard output, with `input` on its standard input. */
const git = (cwd, args, input) => execFileSync('git', args, { cwd, encoding: 'utf8', input, maxBuffer: Infinity });

/** One `--stdin-paths` line: git reads a line that opens with a quote as a C string, which carries any name. */
const lineOf = (file) => (/[\n\r"\\]/.test(file) ? `"${file.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n').replaceAll('\r', '\\r')}"` : file);

/**
 * The digest of the files under `pathspecs` as the working tree in `cwd`
 * holds them: tracked or not, the ignored and the missing aside, each blob
 * hashed from its bytes on disk in one `git hash-object` call.
 */
export function workingDigestOf(cwd, pathspecs) {
  const listed = git(cwd, ['ls-files', '-z', '-co', '--exclude-standard', '--', ...pathspecs]).split('\0');
  const files = [...new Set(listed)].filter((file) => file !== '' && fs.statSync(path.resolve(cwd, file), { throwIfNoEntry: false })?.isFile());
  const blobs = git(cwd, ['hash-object', '--no-filters', '--stdin-paths'], files.map((file) => `${lineOf(path.resolve(cwd, file))}\n`).join('')).split('\n');
  return digestOf(files.map((file, at) => [file, blobs[at]]));
}

/** The digest of each input as the working tree holds it: `{ site, fixture, measure }`. */
export const inputsOf = () => Object.fromEntries(Object.entries(INPUTS).map(([input, { pathspecs }]) => [input, workingDigestOf(APP, pathspecs)]));

/**
 * The stamp a build of the app checked out at `app` carries of its files: its
 * commit and the digest of each input it is made of, read from `app` unless
 * `from` names the app an input was read from instead (the harness that ran,
 * or a backend started from the working tree's fixture).
 */
export const buildStampOf = (app, from = {}) => ({
  commit: git(app, ['rev-parse', 'HEAD']).trim(),
  ...Object.fromEntries(Object.keys(BUILT_FROM).map((input) => [input, workingDigestOf(from[input] ?? app, INPUTS[input].pathspecs)])),
});

const isText = (value) => typeof value === 'string' && value !== '';

/** A print backend's identity as the build stamps it (`backend.mjs`): its fixture digest, its CLI version and its project, or null for anything that is not one. */
export const backendFrom = (value) => (isText(value?.fixture) && isText(value?.cli) && isText(value?.project) ? { fixture: value.fixture, cli: value.cli, project: value.project } : null);

/**
 * A served build stamp as the measure records it, or null for anything that
 * is not one: its commit and site digest, and where the build has them, its
 * fixture and harness digests, its run, its backend's origin and its
 * backend's identity. A backend origin off this machine's loopback is none,
 * so what a served stamp says can never open a reader to another host.
 */
export function buildStampFrom(body) {
  if (typeof body?.commit !== 'string' || typeof body?.site !== 'string') return null;
  const backend = backendFrom(body.backend);
  return {
    commit: body.commit,
    site: body.site,
    ...(isText(body.fixture) ? { fixture: body.fixture } : {}),
    ...(isText(body.harness) ? { harness: body.harness } : {}),
    ...(isText(body.run) ? { run: body.run } : {}),
    ...(isText(body.api) && isLoopback(body.api) ? { api: new URL(body.api).origin } : {}),
    ...(backend ? { backend } : {}),
  };
}

/**
 * Why a measured tree no longer stands for what the measure reads now: each
 * input whose digest differs from the working tree's (or a stamp with none),
 * uncommitted source, which the HEAD build cannot contain, and a build that
 * was not made of the source and fixture the tree names (or carries no
 * stamp). Empty while the tree stands.
 */
export const whyStale = (stamp, inputs) => [
  ...(stamp.inputs ? Object.entries(INPUTS).filter(([input]) => stamp.inputs[input] !== inputs[input]).map(([, { name }]) => `${name} differs`) : ['no inputs in the stamp']),
  ...(stamp.dirty.length > 0 ? ['uncommitted source'] : []),
  ...Object.entries(BUILT_FROM).flatMap(([input, why]) => (stamp.build?.[input] === undefined || stamp.build[input] !== stamp.inputs?.[input] ? [why] : [])),
];

/**
 * Why a measured tree was not read from a fixture build (docs/FIGMA_PRINT.md
 * §3.5): a build that names no backend identity, no run, or no backend on
 * this machine's loopback. The plan refuses such a tree whatever the caller
 * allows, since nothing then says what data it printed, and the measure
 * reads no route of such a build. Empty for a tree of a fixture build.
 */
export const whyNoFixture = (stamp) => [
  ...(backendFrom(stamp.build?.backend) ? [] : ['the build names no fixture backend']),
  ...(isText(stamp.build?.run) ? [] : ['the build names no run']),
  ...(isLoopback(stamp.build?.api) ? [] : ['the build names no backend on loopback']),
];
