/**
 * The reels' rules as checks over a derived set (docs/DESIGN_TOKENS.md §8). `pnpm tokens`
 * refuses to write a set that breaks one, for the house seed and for every product seed;
 * the tests run them over a population of seeds. Every check reads the painted (8-bit) value.
 */
import { composite, contrast, leastContrast, lightnessOf } from './color.ts';
import { HEIGHTS, shadowLadder } from './depth.ts';
import { sharesReserve } from './hue.ts';
import type { Derived } from './derive.ts';
import { ROLES, SURFACES, type Palette, type Surface } from './palette.ts';
import type { Seed } from './seed.ts';

const ROWS: readonly Surface[] = ['cell', 'raised', 'float', 'top'];

const atLeast = (what: string, got: number, least: number): readonly string[] =>
  got >= least ? [] : [`${what}: ${got.toFixed(3)} < ${least}`];

/** An ink stays on its own side of what it stands on: darker than every ground by day, lighter by night. */
const sideBreaks = (
  p: Palette,
  name: string,
  ink: string,
  grounds: readonly string[]
): readonly string[] => {
  const l = lightnessOf(ink);
  const ls = grounds.map(lightnessOf);
  const holds = p.theme === 'light' ? l < Math.min(...ls) : l > Math.max(...ls);
  return holds ? [] : [`${p.theme} ${name} crosses to the other side of its grounds (C1)`];
};

const paletteBreaks = (s: Seed, p: Palette): readonly string[] => {
  const t = p.theme;
  const surfaces = SURFACES.map((n) => p.surface[n]);
  const rows = ROWS.map((n) => p.surface[n]);
  return [
    ...sideBreaks(p, 'text.secondary', p.text.secondary, p.grounds),
    ...sideBreaks(p, 'line.strong', p.line.strong, p.grounds),
    ...sideBreaks(p, 'line.subtle', p.line.subtle, rows),
    ...atLeast(
      `${t} text.primary on every ground (C1)`,
      leastContrast(p.text.primary, p.grounds),
      s.contrast.text
    ),
    ...atLeast(
      `${t} text.secondary on every ground (C1)`,
      leastContrast(p.text.secondary, p.grounds),
      s.contrast.text
    ),
    ...ROLES.flatMap((r) => [
      ...atLeast(
        `${t} ${r}.ink on every ground (C1)`,
        leastContrast(p.action[r].ink, p.grounds),
        s.contrast.text
      ),
      ...atLeast(
        `${t} ${r}.on on its fill (C1)`,
        contrast(p.action[r].fill, p.action[r].on),
        s.contrast.text
      ),
      ...atLeast(
        `${t} ${r}.fill apart from the surfaces (C2)`,
        leastContrast(p.action[r].fill, rows),
        s.contrast.nonText
      ),
      ...atLeast(
        `${t} ${r}.mark on every surface (C2)`,
        leastContrast(p.action[r].mark, surfaces),
        s.contrast.nonText
      ),
    ]),
    ...atLeast(
      `${t} line.strong on every ground (C2)`,
      leastContrast(p.line.strong, p.grounds),
      s.contrast.nonText
    ),
    ...atLeast(
      `${t} focus on every surface (C2)`,
      leastContrast(p.focus, surfaces),
      s.contrast.nonText
    ),
    ...atLeast(
      `${t} line.subtle on the row surfaces (C2)`,
      leastContrast(p.line.subtle, rows),
      s.contrast.line
    ),
    ...(p.shadowInk === '#000000' || p.scrim.hex === '#000000'
      ? [`${t} a black shadow or scrim (E1)`]
      : []),
  ];
};

const nightBreaks = (s: Seed, p: Palette): readonly string[] => {
  const held = SURFACES.slice(1).map((n) => p.surface[n]);
  const pairs = held.slice(1).flatMap((above, i) => {
    const below = held[i] as string;
    return [
      ...(lightnessOf(above) > lightnessOf(below)
        ? []
        : [`dark ladder: ${above} not lighter than ${below} (C3)`]),
      ...atLeast(`dark ladder ${below} → ${above} (C3)`, contrast(above, below), s.contrast.well),
    ];
  });
  const { well, ground, raised } = p.surface;
  const sinks =
    lightnessOf(well) < lightnessOf(ground) &&
    (contrast(well, ground) >= s.contrast.well || p.wellFloored);
  const dimmed = composite(raised, p.scrim.hex, p.scrim.alpha);
  return [
    ...pairs,
    ...(sinks ? [] : [`dark well ${well} does not sink under ${ground} (C3)`]),
    ...(lightnessOf(dimmed) <= lightnessOf(ground)
      ? []
      : ['dark scrim leaves raised above the ground (E2)']),
  ];
};

const dayBreaks = (s: Seed, p: Palette): readonly string[] => {
  const held = new Set(ROWS.map((n) => p.surface[n]));
  const dimmed = composite(p.surface.cell, p.scrim.hex, p.scrim.alpha);
  return [
    ...(held.size === 1
      ? []
      : ['light held surfaces differ: by day height is told by shadow (C3)']),
    ...atLeast(
      'light scrim: dimmed page apart from the modal (E2)',
      contrast(p.surface.top, dimmed),
      s.contrast.nonText
    ),
  ];
};

const shadowBreaks = (s: Seed): readonly string[] => {
  const ladder = shadowLadder(s);
  return HEIGHTS.slice(1).flatMap((h, i) => {
    const [, lift] = ladder[h];
    const [, below] = ladder[HEIGHTS[i] as (typeof HEIGHTS)[number]];
    return lift.y > below.y && lift.blur > below.blur && lift.alpha <= below.alpha
      ? []
      : [`shadow ${h}: must fall further and softer, never darker, than the height below (E1)`];
  });
};

const hueBreaks = (s: Seed): readonly string[] =>
  sharesReserve(s.color.accent, s.color.danger, s.hue.reserve, s.hue.minChroma)
    ? ['danger shares the accent hue: a destructive act would wear the accent (C5, reels 39, 43)']
    : [];

/** Every broken rule in a derived set; empty when the set holds. */
export const invariants = (d: Derived): readonly string[] => [
  ...hueBreaks(d.seed),
  ...paletteBreaks(d.seed, d.light),
  ...paletteBreaks(d.seed, d.dark),
  ...dayBreaks(d.seed, d.light),
  ...nightBreaks(d.seed, d.dark),
  ...shadowBreaks(d.seed),
];
