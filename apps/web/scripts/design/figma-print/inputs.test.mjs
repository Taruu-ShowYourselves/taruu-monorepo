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
import { backendFrom, BUILD_STAMP, buildStampFrom, buildStampOf, BUILT_FROM, BUILT_PATHSPECS, digestOf, INPUTS, whyNoFixture, whyStale, workingDigestOf } from './inputs.mjs';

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

  it('is what a build of the checkout stamps, with its commit, its fixture and its harness', () => {
    assert.deepEqual(buildStampOf(app()), { commit: git('rev-parse', 'HEAD'), site: site(), fixture: workingDigestOf(app(), INPUTS.fixture.pathspecs), harness: workingDigestOf(app(), INPUTS.harness.pathspecs) });
  });
});

describe('the build harness', () => {
  // What makes the build and its backend: the fixture build's server, the backend, and the clock the site reads.
  let repo;
  const app = () => path.join(repo, 'apps/web');
  const put = async (file, content) => {
    await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
    await writeFile(path.join(repo, file), content);
  };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const digests = () => Object.fromEntries(Object.entries(INPUTS).map(([input, { pathspecs }]) => [input, workingDigestOf(app(), pathspecs)]));
  const harness = ['serve-build.mjs', 'backend.mjs', 'clock.mjs', 'held-clock.mjs'].map((file) => `apps/web/scripts/design/figma-print/${file}`);

  before(async () => {
    repo = await mkdtemp(path.join(os.tmpdir(), 'figma-print-harness-'));
    git('init', '-q', '-b', 'main', '--object-format=sha1');
    for (const file of [...harness, 'apps/web/src/page.tsx', 'apps/web/scripts/design/figma-print/fixture/10-clock.sql']) await put(file, file);
    git('add', '-A');
    git('commit', '-q', '-m', 'fixture');
  });

  after(() => rm(repo, { recursive: true, force: true }));

  it('takes in the build server, the backend and the clock, and no other input', async () => {
    for (const file of harness) {
      const was = digests();
      await put(file, `${file}, edited`);
      const now = digests();
      assert.notEqual(now.harness, was.harness, file);
      assert.deepEqual({ ...now, harness: was.harness }, was, file);
    }
  });

  it('is held uncommitted against a tree, as the source and the fixture are, and a build names the one it was made by', () => {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', ...BUILT_PATHSPECS], { cwd: app(), encoding: 'utf8' }).split('\n').filter(Boolean);
    assert.deepEqual(dirty.sort(), harness.map((file) => ` M ${file}`).sort());
    assert.equal(BUILT_FROM.harness, 'the build is not of this harness');
  });
});

describe('the fixture backend', () => {
  // The repository as the backend reads it: the print fixture beside the measure, the schema and seed at the top.
  let repo;
  const app = () => path.join(repo, 'apps/web');
  const put = async (file, content) => {
    await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
    await writeFile(path.join(repo, file), content);
  };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const digests = () => ({ site: workingDigestOf(app(), INPUTS.site.pathspecs), fixture: workingDigestOf(app(), INPUTS.fixture.pathspecs) });
  const fixtureFiles = ['apps/web/scripts/design/figma-print/fixture/10-member.sql', 'apps/web/scripts/design/figma-print/fixture/boundary/discovery.sql', 'supabase/migrations/20240101000000_initial_schema.sql', 'supabase/seed.sql', 'supabase/config.toml'];

  before(async () => {
    repo = await mkdtemp(path.join(os.tmpdir(), 'figma-print-fixture-'));
    git('init', '-q', '-b', 'main', '--object-format=sha1');
    for (const file of [...fixtureFiles, 'apps/web/src/page.tsx', 'supabase/tests/rls.sql']) await put(file, file);
    git('add', '-A');
    git('commit', '-q', '-m', 'fixture');
  });

  after(() => rm(repo, { recursive: true, force: true }));

  it('takes in the fixture rows, the stand-ins, the migrations, the seed and the stack config, and leaves the site digest alone', async () => {
    for (const file of fixtureFiles) {
      const was = digests();
      await put(file, `${file}, edited`);
      const now = digests();
      assert.notEqual(now.fixture, was.fixture, file);
      assert.equal(now.site, was.site, file);
    }
  });

  it('leaves out what the stack does not run', async () => {
    const was = digests();
    await put('supabase/tests/rls.sql', 'a test the stack never runs');
    assert.deepEqual(digests(), was);
  });

  it('is held uncommitted against a tree, as the site source is', () => {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', ...BUILT_PATHSPECS], { cwd: app(), encoding: 'utf8' }).split('\n').filter(Boolean);
    assert.deepEqual(dirty.sort(), fixtureFiles.map((file) => ` M ${file}`).sort());
  });

  it('is stamped from the app the backend read it from, where that is not the build’s checkout', async () => {
    const other = await mkdtemp(path.join(os.tmpdir(), 'figma-print-fixture-from-'));
    try {
      execFileSync('git', ['init', '-q', '-b', 'main', '--object-format=sha1'], { cwd: other });
      await mkdir(path.join(other, 'apps/web/scripts/design/figma-print/fixture'), { recursive: true });
      await writeFile(path.join(other, 'apps/web/scripts/design/figma-print/fixture/10-member.sql'), 'another fixture');
      const from = path.join(other, 'apps/web');
      const stamp = buildStampOf(app(), { fixture: from });
      assert.equal(stamp.commit, git('rev-parse', 'HEAD'));
      assert.equal(stamp.site, digests().site);
      assert.equal(stamp.fixture, workingDigestOf(from, INPUTS.fixture.pathspecs));
      assert.notEqual(stamp.fixture, digests().fixture);
    } finally {
      await rm(other, { recursive: true, force: true });
    }
  });
});

describe('a served build stamp', () => {
  const backend = { fixture: 'f1f1f1f1f1f1f1f1', cli: '2.54.11', project: 'taruu-figma-print' };
  const run = '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33';

  it('is its commit and site digest, and anything else is none', () => {
    assert.deepEqual(buildStampFrom({ commit: 'abc', site: 'a1', extra: 1 }), { commit: 'abc', site: 'a1' });
    for (const body of [null, undefined, 'abc', {}, { commit: 'abc' }, { commit: 1, site: 'a1' }]) assert.equal(buildStampFrom(body), null);
  });

  it('of the fixture build, also names its fixture and harness digests, its run, its backend’s origin and its backend', () => {
    assert.deepEqual(buildStampFrom({ commit: 'abc', site: 'a1', fixture: 'b2', harness: 'h3', run, api: 'http://127.0.0.1:55460/', backend }), { commit: 'abc', site: 'a1', fixture: 'b2', harness: 'h3', run, api: 'http://127.0.0.1:55460', backend });
  });

  it('names no backend origin off this machine, so a stamp a server sends never opens a reader to another host', () => {
    for (const api of ['https://abc.supabase.co', 'https://taruu.co.il', 'http://192.168.1.20:55460', 'http://127.0.0.1.example.test:55460']) assert.equal(buildStampFrom({ commit: 'abc', site: 'a1', run, api, backend }).api, undefined, api);
    for (const api of ['http://localhost:55460', 'http://[::1]:55460']) assert.equal(buildStampFrom({ commit: 'abc', site: 'a1', run, api, backend }).api, api, api);
  });

  it('keeps no part of those that is not one', () => {
    assert.deepEqual(buildStampFrom({ commit: 'abc', site: 'a1', fixture: '', run: 7, api: 'not a url', backend: { ...backend, cli: '' } }), { commit: 'abc', site: 'a1' });
  });

  it('names a backend only by its fixture digest, CLI and project, each given', () => {
    assert.deepEqual(backendFrom({ ...backend, keys: 'never kept' }), backend);
    for (const one of [null, {}, { ...backend, project: undefined }, { ...backend, fixture: 1 }]) assert.equal(backendFrom(one), null);
  });
});

describe('a tree of the fixture build', () => {
  const build = { commit: 'c0ffee', site: 's', fixture: 'f', run: '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33', api: 'http://127.0.0.1:55460', backend: { fixture: 'f1', cli: '2.54.11', project: 'taruu-figma-print' } };

  it('names its backend, its run and its backend on loopback', () => {
    assert.deepEqual(whyNoFixture({ build }), []);
  });

  it('is refused with no backend, no run, no backend on loopback, or no build stamp at all', () => {
    assert.deepEqual(whyNoFixture({ build: { ...build, backend: undefined } }), ['the build names no fixture backend']);
    assert.deepEqual(whyNoFixture({ build: { ...build, run: undefined } }), ['the build names no run']);
    assert.deepEqual(whyNoFixture({ build: { ...build, api: undefined } }), ['the build names no backend on loopback']);
    assert.deepEqual(whyNoFixture({ build: { ...build, api: 'https://abc.supabase.co' } }), ['the build names no backend on loopback']);
    for (const stamp of [{ build: null }, {}, { build: { commit: 'c0ffee', site: 's' } }]) assert.deepEqual(whyNoFixture(stamp), ['the build names no fixture backend', 'the build names no run', 'the build names no backend on loopback']);
  });
});

describe('a measured tree', () => {
  const inputs = { site: 'a1a1a1a1a1a1a1a1', fixture: 'f0f0f0f0f0f0f0f0', harness: 'd9d9d9d9d9d9d9d9', measure: 'b2b2b2b2b2b2b2b2' };
  const build = { commit: 'c0ffee', site: inputs.site, fixture: inputs.fixture, harness: inputs.harness };

  it('stands while its inputs match the working tree, its source was committed and its build is of that source', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [], build }, inputs), []);
  });

  it('names each input that differs', () => {
    assert.deepEqual(whyStale({ inputs: { ...inputs, measure: 'c3c3c3c3c3c3c3c3' }, dirty: [], build }, inputs), ['measure code differs']);
    assert.deepEqual(whyStale({ inputs: { ...inputs, site: 'c3', measure: 'd4' }, dirty: [], build: { ...build, site: 'c3' } }, inputs), ['site source differs', 'measure code differs']);
    assert.deepEqual(whyStale({ inputs: { ...inputs, fixture: 'e5' }, dirty: [], build: { ...build, fixture: 'e5' } }, inputs), ['fixture backend differs']);
    assert.deepEqual(whyStale({ inputs: { ...inputs, harness: 'e5' }, dirty: [], build: { ...build, harness: 'e5' } }, inputs), ['build harness differs']);
  });

  it('is stale with no inputs in its stamp', () => {
    assert.deepEqual(whyStale({ dirty: [], build }, inputs), ['no inputs in the stamp', 'the build is not of this source', 'the backend is not of this fixture', 'the build is not of this harness']);
  });

  it('is stale when measured with uncommitted source, whatever its inputs', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [' M src/app/page.tsx'], build }, inputs), ['uncommitted source']);
  });

  it('is stale when its build was built from other source, fixture or harness, or carries no stamp', () => {
    const none = ['the build is not of this source', 'the backend is not of this fixture', 'the build is not of this harness'];
    assert.deepEqual(whyStale({ inputs, dirty: [], build: { ...build, site: 'e5e5e5e5e5e5e5e5' } }, inputs), ['the build is not of this source']);
    assert.deepEqual(whyStale({ inputs, dirty: [], build: { ...build, fixture: 'e5e5e5e5e5e5e5e5' } }, inputs), ['the backend is not of this fixture']);
    assert.deepEqual(whyStale({ inputs, dirty: [], build: { ...build, harness: 'e5e5e5e5e5e5e5e5' } }, inputs), ['the build is not of this harness']);
    assert.deepEqual(whyStale({ inputs, dirty: [], build: { commit: 'c0ffee', site: inputs.site } }, inputs), none.slice(1));
    assert.deepEqual(whyStale({ inputs, dirty: [], build: null }, inputs), none);
    assert.deepEqual(whyStale({ inputs, dirty: [] }, inputs), none);
  });
});
