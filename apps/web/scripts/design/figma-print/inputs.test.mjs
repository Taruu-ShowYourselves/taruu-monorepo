/**
 * The inputs a measured tree depends on: the digest of a file set, the files
 * a working tree holds for it, the stamp a build carries, and the rule that
 * keeps or refuses a tree.
 *
 *   node --test apps/web/scripts/design/figma-print/inputs.test.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { BUILD_STAMP, buildStampFrom, buildStampOf, digestOf, INPUTS, whyStale, workingDigestOf } from './inputs.mjs';

/** The id git gives a blob of `content`. */
const blobOf = (content) => createHash('sha1').update(`blob ${Buffer.byteLength(content)}\0`).update(content).digest('hex');

describe('the digest of a file set', () => {
  const entries = [
    ['src/a.ts', blobOf('a')],
    ['src/b.ts', blobOf('b')],
    ['../../packages/c.ts', blobOf('c')],
  ];

  it('does not depend on the order the files are listed in', () => {
    assert.equal(digestOf([...entries].reverse()), digestOf(entries));
  });

  it('changes when one file changes', () => {
    assert.notEqual(digestOf([entries[0], [entries[1][0], blobOf('b2')], entries[2]]), digestOf(entries));
  });

  it('changes when a file moves, comes or goes', () => {
    assert.notEqual(digestOf([entries[0], ['src/d.ts', entries[1][1]], entries[2]]), digestOf(entries));
    assert.notEqual(digestOf([...entries, ['src/e.ts', blobOf('e')]]), digestOf(entries));
    assert.notEqual(digestOf(entries.slice(1)), digestOf(entries));
  });

  it('is 16 hex characters', () => {
    assert.match(digestOf(entries), /^[0-9a-f]{16}$/);
    assert.match(digestOf([]), /^[0-9a-f]{16}$/);
  });
});

describe('the files a working tree holds', () => {
  let repo;
  const app = () => path.join(repo, 'app');
  const put = async (file, content) => {
    await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
    await writeFile(path.join(repo, file), content);
  };
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
  const odd = 'app/src/a "quoted"\\ name\n.ts';

  before(async () => {
    repo = await mkdtemp(path.join(os.tmpdir(), 'figma-print-inputs-'));
    git('init', '-q', '-b', 'main', '--object-format=sha1');
    await put('.gitignore', '*.log\n');
    await put('app/src/kept.ts', 'kept');
    await put('app/src/edited.ts', 'staged');
    await put('app/src/gone.ts', 'gone');
    await put('pkg/shared.ts', 'shared');
    await put('other/outside.ts', 'outside');
    git('add', '-A');
    await put('app/src/edited.ts', 'on disk');
    await unlink(path.join(repo, 'app/src/gone.ts'));
    await put('app/src/untracked.ts', 'untracked');
    await put('app/src/build.log', 'ignored');
    await put(odd, 'odd');
  });

  after(() => rm(repo, { recursive: true, force: true }));

  it('hashes the files on disk under the pathspecs, tracked or not, and leaves out the ignored and the missing', () => {
    const expected = digestOf([
      ['src/kept.ts', blobOf('kept')],
      ['src/edited.ts', blobOf('on disk')],
      ['src/untracked.ts', blobOf('untracked')],
      [path.relative('app', odd), blobOf('odd')],
      ['../pkg/shared.ts', blobOf('shared')],
    ]);
    assert.equal(workingDigestOf(app(), ['src', '../pkg']), expected);
  });

  it('changes when a file on disk changes', async () => {
    const was = workingDigestOf(app(), ['src', '../pkg']);
    await put('pkg/shared.ts', 'shared, edited');
    assert.notEqual(workingDigestOf(app(), ['src', '../pkg']), was);
  });
});

describe('the site source', () => {
  // The repository as the site lays it out: the app two levels down, the packages and the lockfile at the top.
  let repo;
  const app = () => path.join(repo, 'apps/web');
  const put = async (file, content) => {
    await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
    await writeFile(path.join(repo, file), content);
  };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const site = () => workingDigestOf(app(), INPUTS.site.pathspecs);

  before(async () => {
    repo = await mkdtemp(path.join(os.tmpdir(), 'figma-print-site-'));
    git('init', '-q', '-b', 'main', '--object-format=sha1');
    for (const file of ['apps/web/src/page.tsx', 'apps/web/next.config.ts', 'apps/web/postcss.config.mjs', 'apps/web/tsconfig.json', 'apps/web/package.json', 'apps/web/public/logo.svg', 'packages/civic/copy.ts', 'pnpm-lock.yaml']) await put(file, file);
    await put('apps/web/scripts/unrelated.mjs', 'not the site');
    git('add', '-A');
    git('commit', '-q', '-m', 'fixture');
  });

  after(() => rm(repo, { recursive: true, force: true }));

  it('takes in the build config, the served files and the lockfile', async () => {
    for (const file of ['apps/web/next.config.ts', 'apps/web/postcss.config.mjs', 'apps/web/tsconfig.json', 'apps/web/package.json', 'apps/web/public/logo.svg', 'pnpm-lock.yaml']) {
      const was = site();
      await put(file, `${file}, edited`);
      assert.notEqual(site(), was, file);
    }
  });

  it('leaves out the build stamp the build writes into public, and what the build does not read', async () => {
    const was = site();
    await put(`apps/web/public/${BUILD_STAMP}`, '{"commit":"c","site":"s"}');
    await put('apps/web/scripts/unrelated.mjs', 'still not the site');
    assert.equal(site(), was);
    // The measure's uncommitted-source check reads the same pathspecs; porcelain paths are the repository's.
    const dirty = execFileSync('git', ['status', '--porcelain', '--', ...INPUTS.site.pathspecs], { cwd: app(), encoding: 'utf8' }).split('\n').filter(Boolean);
    assert.deepEqual(dirty.sort(), ['next.config.ts', 'package.json', 'postcss.config.mjs', 'public/logo.svg', 'tsconfig.json'].map((file) => ` M apps/web/${file}`).concat(' M pnpm-lock.yaml').sort());
  });

  it('is what a build of the checkout stamps, with its commit', () => {
    assert.deepEqual(buildStampOf(app()), { commit: git('rev-parse', 'HEAD'), site: site() });
  });
});

describe('a served build stamp', () => {
  it('is its commit and site digest, and anything else is none', () => {
    assert.deepEqual(buildStampFrom({ commit: 'abc', site: 'a1', extra: 1 }), { commit: 'abc', site: 'a1' });
    for (const body of [null, undefined, 'abc', {}, { commit: 'abc' }, { commit: 1, site: 'a1' }]) assert.equal(buildStampFrom(body), null);
  });
});

describe('a measured tree', () => {
  const inputs = { site: 'a1a1a1a1a1a1a1a1', measure: 'b2b2b2b2b2b2b2b2' };
  const build = { commit: 'c0ffee', site: inputs.site };

  it('stands while its inputs match the working tree, its source was committed and its build is of that source', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [], build }, inputs), []);
  });

  it('names each input that differs', () => {
    assert.deepEqual(whyStale({ inputs: { ...inputs, measure: 'c3c3c3c3c3c3c3c3' }, dirty: [], build }, inputs), ['measure code differs']);
    assert.deepEqual(whyStale({ inputs: { site: 'c3', measure: 'd4' }, dirty: [], build: { ...build, site: 'c3' } }, inputs), ['site source differs', 'measure code differs']);
  });

  it('is stale with no inputs in its stamp', () => {
    assert.deepEqual(whyStale({ dirty: [], build }, inputs), ['no inputs in the stamp', 'the build is not of this source']);
  });

  it('is stale when measured with uncommitted source, whatever its inputs', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [' M src/app/page.tsx'], build }, inputs), ['uncommitted source']);
  });

  it('is stale when its build was built from other source, or carries no stamp', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [], build: { ...build, site: 'e5e5e5e5e5e5e5e5' } }, inputs), ['the build is not of this source']);
    assert.deepEqual(whyStale({ inputs, dirty: [], build: null }, inputs), ['the build is not of this source']);
    assert.deepEqual(whyStale({ inputs, dirty: [] }, inputs), ['the build is not of this source']);
  });
});
