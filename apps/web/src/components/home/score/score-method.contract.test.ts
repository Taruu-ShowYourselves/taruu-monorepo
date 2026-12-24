/**
 * The score's method (`SCORE_METHOD`) and the SQL that owns it are one method.
 *
 * What breaks if this fails: the score section prints weights, and the reader's try-it runs
 * formulas, that the RPCs no longer compute, so the page tells the reader the score rests on
 * what it does not. Each value is read back out of the newest migration that defines its
 * function: a re-weighted RPC fails here until the table mirrors it.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CityAxisKey, GovAxisKey } from '@sync/civic/press/ScoreSection.copy';
import { SCORE_METHOD } from './score-model';

const MIGRATIONS = new URL('../../../../../../supabase/migrations/', import.meta.url);

/** The migration each function's values are mirrored from, as `SCORE_METHOD`'s comment names it. */
const OWNERS = {
  government_civic_stats: '20260811000001_government_roster.sql',
  municipality_civic_stats: '20260902000004_civic_score_unmeasured_reach.sql',
} as const;

type Rpc = keyof typeof OWNERS;

/** The index each axis is named by in the SQL: the RPCs call agreement `cooperation`. */
const SQL_INDEX = {
  representation: 'representation',
  trust: 'trust',
  engagement: 'engagement',
  agreement: 'cooperation',
  satisfaction: 'satisfaction',
} as const satisfies Record<GovAxisKey | CityAxisKey, string>;

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;

/** Where `public.<rpc>()` is defined: however its name is quoted or its empty list spaced. */
const definitionHead = (rpc: string): RegExp =>
  new RegExp(
    String.raw`CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+"?public"?\s*\.\s*"?${rpc}"?\s*\(\s*\)`,
    'gi'
  );

/** The newest definition of `public.<rpc>()`: its migration file and its body. */
const newestDefinition = (rpc: Rpc): { readonly file: string; readonly body: string } => {
  const head = definitionHead(rpc);
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .reverse();
  for (const file of files) {
    const sql = readFileSync(new URL(file, MIGRATIONS), 'utf8');
    const from = [...sql.matchAll(head)].at(-1)?.index;
    if (from === undefined) continue;
    const rest = sql.slice(from);
    const quote = /\bAS\s+(\$\w*\$)/i.exec(rest);
    if (quote === null) throw new Error(`${file}: public.${rpc}() has no dollar-quoted body`);
    const start = quote.index + quote[0].length;
    return { file, body: rest.slice(start, rest.indexOf(quote[1] ?? '', start)) };
  }
  throw new Error(`no migration defines public.${rpc}()`);
};

/** Every match of `pattern` in `body`, its captures as numbers. */
const numbersIn = (body: string, pattern: string): number[][] =>
  [...body.matchAll(new RegExp(pattern, 'gi'))].map((match) => match.slice(1).map(Number));

/**
 * The overall's weights as a body writes them twice: each part's guard (`<index> IS NULL THEN 0
 * ELSE <w>`, the reweighting) and its term in the sum (`coalesce(<x>.<index> * <w>, 0)`).
 */
const weightsIn = (body: string) => {
  const by = (pattern: RegExp) =>
    Object.fromEntries([...body.matchAll(pattern)].map((match) => [match[1], Number(match[2])]));
  return {
    guards: by(new RegExp(String.raw`\.(\w+)\s+IS\s+NULL\s+THEN\s+0\s+ELSE\s+${NUMBER}`, 'gi')),
    terms: by(new RegExp(String.raw`coalesce\(\w+\.(\w+)\s*\*\s*${NUMBER}\s*,\s*0\)`, 'gi')),
  };
};

/** A body's weights keyed as the SQL names its indexes. */
const sqlWeights = (weights: Readonly<Partial<Record<GovAxisKey | CityAxisKey, number>>>) =>
  Object.fromEntries(
    Object.entries(weights).map(([axis, weight]) => [
      SQL_INDEX[axis as keyof typeof SQL_INDEX],
      weight,
    ])
  );

const SCALE = String.raw`\*\s*${NUMBER}\s*-\s*${NUMBER}`;

describe('the score method mirrors its RPCs', () => {
  const gov = newestDefinition('government_civic_stats');
  const city = newestDefinition('municipality_civic_stats');

  it('finds a definition however it is written, and not another function', () => {
    const found = (sql: string) => [...sql.matchAll(definitionHead('government_civic_stats'))];
    for (const sql of [
      'CREATE OR REPLACE FUNCTION public.government_civic_stats()',
      'create function public.government_civic_stats( )',
      'CREATE FUNCTION "public"."government_civic_stats"(\n)',
    ]) {
      expect(found(sql), sql).toHaveLength(1);
    }
    expect(found('CREATE FUNCTION public.government_civic_stats_v2()')).toHaveLength(0);
  });

  it('mirrors the newest definition of each function, the one its comment names', () => {
    expect(gov.file).toBe(OWNERS.government_civic_stats);
    expect(city.file).toBe(OWNERS.municipality_civic_stats);
  });

  it("maps every index onto the signed scale the table's way", () => {
    const { span, offset } = SCORE_METHOD.scale;
    for (const { body } of [gov, city]) {
      const scales = numbersIn(body, SCALE);
      expect(scales.length).toBeGreaterThan(0);
      expect(scales).toEqual(scales.map(() => [span, offset]));
    }
  });

  it("weighs the Knesset's overall as the table does, and on nothing else", () => {
    const expected = sqlWeights(SCORE_METHOD.weights.gov);
    expect(weightsIn(gov.body)).toEqual({ guards: expected, terms: expected });
  });

  it("weighs an authority's overall as the table does, and on nothing else", () => {
    const expected = sqlWeights(SCORE_METHOD.weights.city);
    expect(weightsIn(city.body)).toEqual({ guards: expected, terms: expected });
  });

  it("fills an authority's reach and blends its engagement as the table does", () => {
    expect(numbersIn(city.body, String.raw`official_population\s*/\s*${NUMBER}`)).toEqual([
      [SCORE_METHOD.fullReach],
    ]);
    expect(
      numbersIn(
        city.body,
        String.raw`${NUMBER}\s*\*\s*parts\.reach\s*\+\s*${NUMBER}\s*\*\s*parts\.activity`
      )
    ).toEqual([[SCORE_METHOD.engagement.reach, SCORE_METHOD.engagement.activity]]);
  });

  it('reads a rating onto the index as the table does, in both functions', () => {
    const { floor, span } = SCORE_METHOD.rating;
    const rating = String.raw`rating\s*-\s*${NUMBER}\)\s*/\s*${NUMBER}`;
    expect(numbersIn(gov.body, rating)).toEqual([[floor, span]]);
    expect(numbersIn(city.body, rating)).toEqual([[floor, span]]);
  });

  it('fails a re-weighted function', () => {
    const reweighted = gov.body.replaceAll('0.65', '0.70').replaceAll('0.35', '0.30');
    const expected = sqlWeights(SCORE_METHOD.weights.gov);
    expect(weightsIn(reweighted)).not.toEqual({ guards: expected, terms: expected });
  });
});
