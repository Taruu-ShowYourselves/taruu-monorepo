/**
 * The client bundle (docs/REAL_TIME_DIFFUSION_UI.md §2): src/app.ts through
 * esbuild into dist/, with the fonts, under content hashes, and a manifest
 * naming them. New assets are written before the manifest is renamed into
 * place, so a document served a moment ago is never pointed at a file not yet
 * written; the build before the latest stays for documents already served.
 */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const out = path.join(root, 'dist');
const fonts = path.resolve(root, '..', '..', 'packages', 'design-tokens', 'fonts');
// The site's three faces (packages/design-tokens press.fonts): the display and
// body faces as variable files, the meta face as its regular and bold cuts.
const FONT_FILES = {
  heebo: 'Heebo[wght].ttf',
  assistant: 'Assistant[wght].ttf',
  plex: 'IBMPlexSansHebrew-Regular.ttf',
  plexBold: 'IBMPlexSansHebrew-Bold.ttf',
};

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

/** Assets a document served before this build may still ask for. */
const previous = new Set();

async function publish(bundle) {
  await mkdir(out, { recursive: true });
  const manifest = {
    app: `app.${hashOf(bundle.app)}.js`,
    worker: `worker.${hashOf(bundle.worker)}.js`,
    fonts: {},
  };
  for (const [name, file] of Object.entries(FONT_FILES)) {
    const source = path.join(fonts, file);
    const target = `${name}.${hashOf(await readFile(source))}.ttf`;
    await copyFile(source, path.join(out, target));
    manifest.fonts[name] = target;
  }
  await writeFile(path.join(out, manifest.app), bundle.app);
  await writeFile(path.join(out, manifest.worker), bundle.worker);
  const draft = path.join(out, 'manifest.json.next');
  await writeFile(draft, `${JSON.stringify(manifest)}\n`);
  await rename(draft, path.join(out, 'manifest.json'));
  const current = [manifest.app, manifest.worker, ...Object.values(manifest.fonts)];
  const keep = new Set([...current, 'manifest.json', ...previous]);
  for (const name of await readdir(out)) if (!keep.has(name)) await rm(path.join(out, name));
  previous.clear();
  current.forEach((name) => previous.add(name));
  return manifest;
}

/** Builds once, or keeps building; `onBuild` sees each manifest. */
export async function bundle({ watch = false, onBuild = () => undefined } = {}) {
  const options = {
    absWorkingDir: root,
    entryPoints: ['src/app.ts', 'src/worker.ts'],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    platform: 'browser',
    minify: !watch,
    sourcemap: watch ? 'inline' : false,
    write: false,
    tsconfig: 'tsconfig.json',
    logLevel: 'warning',
    outdir: 'dist-build',
    plugins: [
      {
        name: 'publish',
        setup(build) {
          build.onEnd(async (result) => {
            const files = result.outputFiles ?? [];
            const named = (entry) =>
              files.find((file) => path.basename(file.path) === `${entry}.js`);
            const app = named('app');
            const worker = named('worker');
            if (result.errors.length === 0 && app && worker) {
              onBuild(await publish({ app: app.contents, worker: worker.contents }));
            }
          });
        },
      },
    ],
  };
  if (!watch) {
    await esbuild.build(options);
    return;
  }
  const context = await esbuild.context(options);
  await context.watch();
}
