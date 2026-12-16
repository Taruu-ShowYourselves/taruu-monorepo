/**
 * B1 at scale: derive holds every reel rule across a population of seeds, not only the house
 * seed and one fixture. Inks from near-black to slate, warm and cool; night grounds from near
 * black to dim; accents that pass and fail 4.5:1 with white as given.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { derive } from './derive.ts';
import { merge, type Tree } from './dtcg.ts';
import { invariants } from './invariants.ts';

const houseSeed = JSON.parse(
  readFileSync(resolve(__dirname, '../../uxy/seed.tokens.json'), 'utf8')
) as Tree;

const oklch = ([l, c, h]: readonly [number, number, number]) => ({
  $type: 'color',
  $value: { colorSpace: 'oklch', components: [l, c, h] },
  $description: 'population seed',
});

const INKS = [
  [0.15, 0.01, 260],
  [0.32, 0.04, 55],
] as const;
const NIGHT_GROUNDS = [0.1, 0.18, 0.26, 0.34] as const;
const ACCENTS = [
  [0.72, 0.17, 55],
  [0.65, 0.18, 145],
  [0.5, 0.24, 300],
] as const;

const seeds = INKS.flatMap((ink) =>
  NIGHT_GROUNDS.flatMap((groundL) =>
    ACCENTS.map((accent) => ({
      name: `ink ${ink.join('/')} · night ${groundL} · accent ${accent.join('/')}`,
      tree: merge(houseSeed, {
        seed: {
          color: { ink: oklch(ink), accent: oklch(accent) },
          night: { groundL: { $type: 'number', $value: groundL, $description: 'population seed' } },
        },
      }),
    }))
  )
);

describe('B1 a population of seeds derives and holds every reel rule', () => {
  it.each(seeds)('$name', ({ tree }) => {
    const d = derive(tree);
    expect(d.ok ? [] : d.error).toEqual([]);
    if (d.ok) expect(invariants(d.value)).toEqual([]);
  });
});
