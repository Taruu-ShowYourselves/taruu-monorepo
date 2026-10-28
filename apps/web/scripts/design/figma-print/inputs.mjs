/**
 * What a measured tree depends on (docs/FIGMA_PRINT.md §3.1): the site source
 * the measured build is built from and the measure's own code, each a content
 * digest of its files as the working tree holds them. The measure stamps every
 * tree with them and the planner recomputes them, so a commit that touches
 * neither keeps every tree.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { APP } from './config.mjs';

const HERE = import.meta.dirname;

/** Each input, by the name the planner reports it under, with its files as pathspecs relative to the app. */
export const INPUTS = {
  site: { name: 'site source', pathspecs: ['src', '../../packages'] },
  measure: {
    name: 'measure code',
    pathspecs: ['walker.mjs', 'measure.mjs', 'cascade.mjs', 'config.mjs', '../routes.mjs', '../visit.mjs'].map((file) => path.relative(APP, path.join(HERE, file))),
  },
};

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

/** The digest of each input as the working tree holds it: `{ site, measure }`. */
export const inputsOf = () => Object.fromEntries(Object.entries(INPUTS).map(([input, { pathspecs }]) => [input, workingDigestOf(APP, pathspecs)]));

/**
 * Why a measured tree no longer stands for what the measure reads now: each
 * input whose digest differs from the working tree's (or a stamp with none),
 * and uncommitted source, which the HEAD build cannot contain. Empty while the
 * tree stands.
 */
export const whyStale = (stamp, inputs) => [
  ...(stamp.inputs ? Object.entries(INPUTS).filter(([input]) => stamp.inputs[input] !== inputs[input]).map(([, { name }]) => `${name} differs`) : ['no inputs in the stamp']),
  ...(stamp.dirty.length > 0 ? ['uncommitted source'] : []),
];
