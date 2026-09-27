/**
 * The database's category check and the shared taxonomy are one list.
 *
 * What breaks if this fails: the ingest endpoint accepts a category the
 * database then refuses (a 500 mid-batch), or the database admits a value no
 * surface has a label for. `CIVIC_CATEGORIES` is the definition; the
 * migration's check constraint must list exactly the same values.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CIVIC_CATEGORIES, CIVIC_CATEGORY_LABELS } from '@sync/shared';

const migration = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260927000001_votes_category.sql'),
  'utf8'
);

function constraintValues(sql: string): string[] {
  const check = sql.match(/category in \(([\s\S]*?)\)/);
  if (!check) throw new Error('votes_category_check not found in migration');
  return [...check[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
}

describe('votes.category migration', () => {
  it('allows exactly the shared taxonomy', () => {
    expect(constraintValues(migration).sort()).toEqual([...CIVIC_CATEGORIES].sort());
  });

  it('keeps the column nullable - unclassified is a real state', () => {
    expect(migration).toMatch(/category is null or category in/);
    expect(migration).not.toMatch(/category text not null/i);
  });

  it('labels every category in both editions', () => {
    for (const category of CIVIC_CATEGORIES) {
      expect(CIVIC_CATEGORY_LABELS[category].he.trim()).not.toBe('');
      expect(CIVIC_CATEGORY_LABELS[category].en.trim()).not.toBe('');
    }
  });
});
