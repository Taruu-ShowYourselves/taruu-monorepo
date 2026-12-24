/**
 * The reels' rules as checks over a derived set (docs/DESIGN_TOKENS.md §8). `pnpm tokens`
 * refuses to write a set that breaks one, for the house seed and for every product seed;
 * the tests run them over a population of seeds. Every check reads the painted (8-bit) value.
 */
import {
  composite,
  contrast,
  leastContrast,
  lightnessOf,
  oklchOf,
  paint,
  type Hex,
} from './color.ts';
import { DEFICIENCIES, deltaE } from './cvd.ts';
import { HEIGHTS, shadowLadder } from './depth.ts';
import { hueDistance, reservedHues, sharesReserve } from './hue.ts';
import type { Derived } from './derive.ts';
import {
  ROLES,
  SURFACES,
  type FamilyPalette,
  type Palette,
  type SeriesPalette,
  type Surface,
} from './palette.ts';
import { SHARED_ROLES, type FamilySet, type Seed } from './seed.ts';
import { bandGrid, L_STEP, markHolds } from './series.ts';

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
      `${t} text.quiet on every ground, large text (C1)`,
      leastContrast(p.text.quiet, p.grounds),
      s.contrast.large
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
    ...(p.link === null
      ? []
      : atLeast(
          `${t} link on every ground (C1)`,
          leastContrast(p.link, p.grounds),
          s.contrast.text
        )),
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

/**
 * By day height is told by shadow, not fill: the held surfaces are one fill, but a raised surface
 * the seed paints (a card's white) may differ from it by less than a well step, which never reads
 * as a separate area. The well sinks a whole well step under the ground, solved or as painted.
 */
const dayBreaks = (s: Seed, p: Palette): readonly string[] => {
  const { well, ground, cell, raised, float, top } = p.surface;
  const held = new Set([cell, float, top]);
  const raisedHolds =
    raised === cell || (s.color.white !== null && contrast(raised, cell) < s.contrast.well);
  const dimmed = composite(cell, p.scrim.hex, p.scrim.alpha);
  return [
    ...(held.size === 1 && raisedHolds
      ? []
      : ['light held surfaces differ: by day height is told by shadow (C3)']),
    ...(lightnessOf(well) < lightnessOf(ground) && contrast(well, ground) >= s.contrast.well
      ? []
      : [`light well ${well} does not sink a well step under ${ground} (C3)`]),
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

const hueBreaks = (s: Seed): readonly string[] => [
  ...(sharesReserve(s.color.accent, s.color.danger, s.hue.reserve, s.hue.minChroma)
    ? ['danger shares the accent hue: a destructive act would wear the accent (C5, reels 39, 43)']
    : []),
  ...[s.color.accent, s.color.danger]
    .filter((role) => sharesReserve(s.color.good, role, s.hue.reserve, s.hue.minChroma))
    .map(() => "good shares a role's hue: a good state would wear an action (C5, reel 39)"),
];

/**
 * A mark may stand past the band only on its contrast side, and only when no painted lightness on
 * derive's band grid (either tier's) holds for that hue: contrast is the standard, the band a
 * calibration.
 */
const beyondHolds = (
  s: Seed,
  theme: 'light' | 'dark',
  hue: number,
  l: number,
  surfaces: readonly Hex[]
): boolean => {
  const [from, to] = s.series.band[theme];
  const pastContrastEdge = theme === 'light' ? l < from : l > to;
  const grid = bandGrid(s, theme).band;
  const inBandHolds = [...grid.near, ...grid.far].some((at) =>
    markHolds(s, paint([at, s.series.chroma, hue]), [from, to], surfaces)
  );
  return pastContrastEdge && !inBandHolds;
};

/**
 * Neighbours on the wheel take alternate tiers, the wrap included where the count lets them
 * alternate all the way round: each pair differs in tier and in painted lightness by more than
 * derive's own lightness step.
 */
const tierBreaks = (p: SeriesPalette): readonly string[] => {
  const hues = p.seriesByHue;
  const pairs = hues.map((x, i) => [x, hues[(i + 1) % hues.length]] as const);
  const checked = hues.length % 2 === 0 ? pairs : pairs.slice(0, -1);
  return checked.flatMap(([a, b]) =>
    b !== undefined &&
    (a.tier === b.tier || Math.abs(lightnessOf(a.mark) - lightnessOf(b.mark)) <= L_STEP)
      ? [`${p.theme} series hues ${a.hue.toFixed(1)} and ${b.hue.toFixed(1)} share a tier (S1)`]
      : []
  );
};

/** The series as painted, in slot order (docs/DESIGN_TOKENS.md §3): band, chroma, contrast, hue, neighbours. */
const seriesBreaks = (s: Seed, light: SeriesPalette, dark: SeriesPalette): readonly string[] => {
  const reserved = reservedHues(s);
  const each = [light, dark].flatMap((p) => {
    const [from, to] = s.series.band[p.theme];
    const surfaces = SURFACES.map((n) => p.surface[n]);
    return p.series.flatMap((x, i) => {
      const [l, c] = oklchOf(x.mark);
      const at = `${p.theme} series ${i + 1} (${x.mark})`;
      return [
        ...(l >= from && l <= to
          ? []
          : beyondHolds(s, p.theme, x.hue, l, surfaces)
            ? []
            : [`${at}: lightness ${l.toFixed(3)} outside [${from}, ${to}] (S1)`]),
        ...atLeast(`${at} chroma (S1)`, c, s.series.chromaFloor),
        ...atLeast(
          `${at} on every surface (S1)`,
          leastContrast(x.mark, surfaces),
          s.contrast.nonText
        ),
        ...atLeast(
          `${at} fill apart from the row surfaces (C2)`,
          leastContrast(
            x.fill,
            ROWS.map((r) => p.surface[r])
          ),
          s.contrast.nonText
        ),
        ...atLeast(`${at} on its fill (C1)`, contrast(x.fill, x.on), s.contrast.text),
        ...reserved
          .filter((h) => hueDistance(oklchOf(x.mark)[2], h) <= s.hue.reserve)
          .map(
            (h) =>
              `${at}: painted hue ${oklchOf(x.mark)[2].toFixed(1)} inside the reserve of ${h.toFixed(1)} (S2)`
          ),
      ];
    });
  });
  const neighbours = [light, dark].flatMap((p) =>
    p.series.slice(1).flatMap((x, i) => {
      const prev = p.series[i] as SeriesPalette['series'][number];
      const at = `${p.theme} series ${i + 1}-${i + 2}`;
      return [
        ...atLeast(`${at} under normal vision (S3)`, deltaE(prev.mark, x.mark), s.series.distinct),
        ...DEFICIENCIES.flatMap((k) =>
          atLeast(`${at} under ${k} (S3)`, deltaE(prev.mark, x.mark, k), s.series.cvd)
        ),
      ];
    })
  );
  return [...each, ...neighbours, ...tierBreaks(light), ...tierBreaks(dark)];
};

/** The good status as painted: a mark on every surface, an ink on every ground. */
const statusBreaks = (s: Seed, p: SeriesPalette): readonly string[] => [
  // The painted mark and ink, not the seed: what a reader sees stays outside the actions' reserves.
  ...(['mark', 'ink'] as const).flatMap((k) =>
    [s.color.accent, s.color.danger]
      .filter((role) =>
        sharesReserve(oklchOf(p.status.good[k]), role, s.hue.reserve, s.hue.minChroma)
      )
      .map(() => `${p.theme} status.good.${k} wears an action's hue (C5, reel 39)`)
  ),
  ...atLeast(
    `${p.theme} status.good.mark on every surface (C2)`,
    leastContrast(
      p.status.good.mark,
      SURFACES.map((n) => p.surface[n])
    ),
    s.contrast.nonText
  ),
  ...atLeast(
    `${p.theme} status.good.ink on every ground (C1)`,
    leastContrast(p.status.good.ink, p.grounds),
    s.contrast.text
  ),
];

/**
 * Palette mode (§11.6), as painted; each family's promise is the sheet's, said where it is used.
 * F1: by day its text band reads >= contrast.text on every surface but the well, and
 * >= contrast.large on the well (large text and marks there). F2: by day it reads
 * >= contrast.text on its own tint (a chapter's words on its panel). F3: by night it reads in its
 * bright band: >= contrast.text on the night ground (words there), >= contrast.nonText on every
 * night surface and on its own tint (marks and large text there). F4: a family's painted hue sits
 * inside an action role's reserve only where the seed names that role (`shares`, with the
 * owner's word), and a named role is one it sits inside. F5: a deprecated series slot keeps the
 * series' promise: its mark on every surface and its fill apart from the row surfaces
 * (>= contrast.nonText), its words on its fill (>= contrast.text).
 */
const familyBreaks = (
  s: Seed,
  set: FamilySet,
  light: FamilyPalette,
  dark: FamilyPalette
): readonly string[] => {
  const roles = { accent: s.color.accent, danger: s.color.danger };
  const open = SURFACES.filter((n) => n !== 'well').map((n) => light.surface[n]);
  const day = light.families.flatMap((f, i) => {
    const shares = set.members[i]?.shares ?? null;
    const painted = [f.text, f.bright].map(oklchOf).filter(([, c]) => c >= s.hue.minChroma);
    const inside = SHARED_ROLES.filter((r) =>
      painted.some(([, , h]) => hueDistance(h, roles[r][2]) <= s.hue.reserve)
    );
    return [
      ...atLeast(
        `family ${f.name} text on the open surfaces (F1)`,
        leastContrast(f.text, open),
        s.contrast.text
      ),
      ...atLeast(
        `family ${f.name} text on the well, large (F1)`,
        contrast(f.text, light.surface.well),
        s.contrast.large
      ),
      ...atLeast(
        `family ${f.name} text on its tint (F2)`,
        contrast(f.text, f.tint),
        s.contrast.text
      ),
      ...inside
        .filter((r) => shares?.role !== r)
        .map(
          (r) =>
            `family ${f.name} sits inside the ${r}'s hue reserve without the owner's leave (F4)`
        ),
      ...(shares && !inside.includes(shares.role)
        ? [
            `family ${f.name} shares the ${shares.role}'s hue but sits outside its reserve: drop the leave (F4)`,
          ]
        : []),
    ];
  });
  const nightSurfaces = SURFACES.map((n) => dark.surface[n]);
  const night = dark.families.flatMap((f, i) => [
    ...(f.text === f.bright && f.bright === light.families[i]?.bright
      ? []
      : [`dark family ${f.name} does not read in its bright band (F3)`]),
    ...atLeast(
      `dark family ${f.name} on the night ground (F3)`,
      contrast(f.text, dark.surface.ground),
      s.contrast.text
    ),
    ...atLeast(
      `dark family ${f.name} on every night surface (F3)`,
      leastContrast(f.text, nightSurfaces),
      s.contrast.nonText
    ),
    ...atLeast(
      `dark family ${f.name} on its tint (F3)`,
      contrast(f.text, f.tint),
      s.contrast.nonText
    ),
  ]);
  const slots = [light, dark].flatMap((p) => {
    const surfaces = SURFACES.map((n) => p.surface[n]);
    const rows = ROWS.map((n) => p.surface[n]);
    return p.slots.flatMap((x) => [
      ...atLeast(
        `${p.theme} series slot ${x.slot} mark on every surface (F5)`,
        leastContrast(x.fill, surfaces),
        s.contrast.nonText
      ),
      ...atLeast(
        `${p.theme} series slot ${x.slot} fill apart from the row surfaces (F5)`,
        leastContrast(x.fill, rows),
        s.contrast.nonText
      ),
      ...atLeast(
        `${p.theme} series slot ${x.slot} words on its fill (F5)`,
        contrast(x.on, x.fill),
        s.contrast.text
      ),
    ]);
  });
  return [...day, ...night, ...slots];
};

/** The data colours of a derived set, by its mode. */
const dataBreaks = (d: Derived): readonly string[] => {
  const { light, dark } = d;
  if (light.kind === 'series' && dark.kind === 'series')
    return [
      ...seriesBreaks(d.seed, light, dark),
      ...statusBreaks(d.seed, light),
      ...statusBreaks(d.seed, dark),
    ];
  const set = d.seed.series.families;
  return light.kind === 'families' && dark.kind === 'families' && set
    ? familyBreaks(d.seed, set, light, dark)
    : ['the two themes disagree on the palette mode'];
};

/** Every broken rule in a derived set; empty when the set holds. */
export const invariants = (d: Derived): readonly string[] => [
  ...hueBreaks(d.seed),
  ...dataBreaks(d),
  ...paletteBreaks(d.seed, d.light),
  ...paletteBreaks(d.seed, d.dark),
  ...dayBreaks(d.seed, d.light),
  ...nightBreaks(d.seed, d.dark),
  ...shadowBreaks(d.seed),
];
