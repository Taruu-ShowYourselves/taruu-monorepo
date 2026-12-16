/**
 * The Uxy ratchet (docs/DESIGN_TOKENS.md §11.5). Every stylesheet under src
 * (tokens.css, the legacy source, aside) and the migrated scope's TSX are read
 * by the guard in scripts/uxy-baseline.mjs and held to uxy-baseline.json by
 * identity, `selector | property | value`, not by count: a violation the
 * baseline does not list fails, and so does a listed one that is gone, so the
 * baseline only falls. One test per file keeps a failure to its file.
 *
 * A new violation: name a --uxy-* token (`node scripts/uxy-migrate.mjs --suggest <file>`).
 * An entry gone: `pnpm --filter @sync/web uxy:baseline` writes the lower baseline.
 */
import { describe, expect, it } from 'vitest';
import { compareIds, readBaseline, readUxyTree } from '../../scripts/uxy-baseline.mjs';

const tree = readUxyTree();
const baseline = readBaseline();
const idsOf = (file: string): string[] =>
  (tree.files.get(file) ?? []).map((violation) => violation.id).sort();
const files = [...new Set([...tree.files.keys(), ...Object.keys(baseline)])].sort();

describe('the Uxy guard holds every stylesheet to its baseline', () => {
  it.each(files)('%s', (file) => {
    const { added, gone } = compareIds(idsOf(file), baseline[file] ?? []);
    expect(
      { added, gone },
      'added: use a --uxy-* token (scripts/uxy-migrate.mjs --suggest); gone: run `pnpm --filter @sync/web uxy:baseline`'
    ).toEqual({ added: [], gone: [] });
  });
});

/**
 * The migrated scope reaches 0 (§11.5): the home's modules and TSX, the
 * chrome's sheet, SubscribeForm and LogoMark (uxy-scope.json). Skipped while
 * they move (§11.6 step 3); `"enforced": true` in uxy-scope.json turns it on.
 */
const scopeReason = tree.scope.enforced
  ? ''
  : ' (skipped mid-migration, DESIGN_TOKENS §11.6 step 3: set "enforced": true in src/styles/uxy-scope.json)';

describe('the Uxy guard on the migrated scope', () => {
  it.skipIf(!tree.scope.enforced)(`the migrated scope is clean${scopeReason}`, () => {
    const dirty = tree.scopeFiles.flatMap((file) => idsOf(file).map((id) => `${file}: ${id}`));
    expect(dirty).toEqual([]);
  });
});
