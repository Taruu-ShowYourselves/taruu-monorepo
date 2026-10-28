/**
 * The inputs a measured tree depends on: the digest of a file set, the files
 * a working tree holds for it, and the rule that keeps or refuses a tree.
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
import { digestOf, whyStale, workingDigestOf } from './inputs.mjs';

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

describe('a measured tree', () => {
  const inputs = { site: 'a1a1a1a1a1a1a1a1', measure: 'b2b2b2b2b2b2b2b2' };

  it('stands while its inputs match the working tree and its source was committed', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [] }, inputs), []);
  });

  it('names each input that differs', () => {
    assert.deepEqual(whyStale({ inputs: { ...inputs, site: 'c3c3c3c3c3c3c3c3' }, dirty: [] }, inputs), ['site source differs']);
    assert.deepEqual(whyStale({ inputs: { site: 'c3', measure: 'd4' }, dirty: [] }, inputs), ['site source differs', 'measure code differs']);
  });

  it('is stale with no inputs in its stamp', () => {
    assert.deepEqual(whyStale({ dirty: [] }, inputs), ['no inputs in the stamp']);
  });

  it('is stale when measured with uncommitted source, whatever its inputs', () => {
    assert.deepEqual(whyStale({ inputs, dirty: [' M src/app/page.tsx'] }, inputs), ['uncommitted source']);
  });
});
