#!/usr/bin/env node
/**
 * Builds the zero-DOM surface's client (docs/ZERO_DOM.md §9) into
 * public/zero-dom/: the bundle and the Heebo font under content hashes, and a
 * manifest naming both, which the /zero route reads. `--watch` rebuilds beside
 * the dev server.
 */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'zero-dom');
const fontSource = path.join(root, '..', '..', 'packages', 'design-tokens', 'fonts', 'Heebo[wght].ttf');
const watch = process.argv.includes('--watch');

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

/** Hashed assets a document served before this build may still ask for. */
const previous = new Set();

/**
 * New assets first, then the manifest by an atomic rename, so a document is
 * never pointed at a file not yet written; the build before this one stays
 * for documents already served, anything older goes.
 */
async function publish(bundle) {
  await mkdir(out, { recursive: true });
  const font = `heebo.${hashOf(await readFile(fontSource))}.ttf`;
  const app = `app.${hashOf(bundle)}.js`;
  await copyFile(fontSource, path.join(out, font));
  await writeFile(path.join(out, app), bundle);
  const draft = path.join(out, 'manifest.json.next');
  await writeFile(draft, `${JSON.stringify({ app, font })}\n`);
  await rename(draft, path.join(out, 'manifest.json'));
  const keep = new Set([font, app, 'manifest.json', ...previous]);
  for (const name of await readdir(out)) if (!keep.has(name)) await rm(path.join(out, name));
  previous.clear();
  previous.add(font).add(app);
  console.log(`[build-zero] ${app}`);
}

const options = {
  absWorkingDir: root,
  entryPoints: ['src/zero/app.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'browser',
  minify: !watch,
  sourcemap: false,
  write: false,
  tsconfig: 'tsconfig.json',
  logLevel: 'warning',
  plugins: [
    {
      name: 'publish',
      setup(build) {
        build.onEnd(async (result) => {
          const [file] = result.outputFiles ?? [];
          if (result.errors.length === 0 && file) await publish(file.contents);
        });
      },
    },
  ],
  outfile: 'app.js',
};

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
