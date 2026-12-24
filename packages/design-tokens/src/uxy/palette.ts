/**
 * The solved palette of one theme (docs/DESIGN_TOKENS.md §3). Nothing here is picked:
 * surfaces come from the ground and the night ladder, every ink is the softest or nearest
 * lightness of its hue that reads on every ground it can stand on. A palette-mode seed (§11.6)
 * brings its own hue families in place of the derived series; the inks are still solved.
 */
import {
  composite,
  darkestTint,
  contrast,
  hueOf,
  leastContrast,
  leastShare,
  lightnessOf,
  nearest,
  paint,
  paintedAlpha,
  paintedAlphaAtLeast,
  softest,
  type Hex,
  type Oklch,
  oklchOf,
} from './color.ts';
import { familyBands, mixOklab } from './family.ts';
import { actionHues, paintedOutside } from './hue.ts';
import type { SeriesSlot } from './policy.ts';
import { all, chain, err, map, ok, sequence, type Result } from './result.ts';
import type { FamilySet, Seed } from './seed.ts';
import { seriesHues, seriesMarks, type SeriesMark, type SeriesTier } from './series.ts';

export type Theme = 'light' | 'dark';

/** Heights, lowest first (reels 00, 26). `well` sinks one step under the ground. */
export const SURFACES = ['well', 'ground', 'cell', 'raised', 'float', 'top'] as const;
export type Surface = (typeof SURFACES)[number];
export type Surfaces = Readonly<Record<Surface, Hex>>;

export const ROLES = ['primary', 'danger'] as const;
export type Role = (typeof ROLES)[number];

export interface Wash {
  readonly hex: Hex;
  readonly alpha: number;
}

export interface RoleInks {
  /** Charts, dots, rings: >= non-text contrast on every surface. */
  readonly mark: Hex;
  /** A fill that carries words, with `on` reading >= text contrast on it. */
  readonly fill: Hex;
  readonly on: Hex;
  /** The role's hue as text: >= text contrast on every ground. */
  readonly ink: Hex;
  /** A lit row or chip: the mark at the role's tint share. */
  readonly tint: Wash;
}

/** One categorical series in a theme: its hue, its mark, its lit-chip wash, and the rule that placed the mark. */
export interface SeriesInks {
  readonly hue: number;
  readonly mark: Hex;
  readonly tint: Wash;
  /** A fill of this series that carries words, and the words on it (solved as an action role's are). */
  readonly fill: Hex;
  readonly on: Hex;
  readonly tier: SeriesTier;
  /** Past the band's contrast edge: no lightness of the band held for this hue. */
  readonly beyond: boolean;
}

/** A status hue (information, never an action): mark, ink, wash. */
export interface StatusInks {
  readonly mark: Hex;
  readonly ink: Hex;
  readonly tint: Wash;
}

/** A hue family in one theme (palette mode, §11.6). */
export interface FamilyInks {
  readonly name: string;
  /** Words and marks in this theme: the text band by day; by night the bright band. */
  readonly text: Hex;
  readonly bright: Hex;
  /** The family mixed into the theme's ground (paper by day, the night ground by night), opaque. */
  readonly tint: Hex;
  /** The band derive painted; the other is the owner's own. */
  readonly derived: 'text' | 'bright' | null;
}

/** A deprecated series slot a family answers for: its fill, and the words that read on it. */
export interface SlotInks {
  readonly slot: SeriesSlot;
  readonly family: string;
  readonly fill: Hex;
  readonly on: Hex;
}

interface PaletteBase {
  readonly theme: Theme;
  readonly surface: Surfaces;
  /** `quiet` sets large text only (contrast.large): a receded word in a figure, never a sentence. */
  readonly text: { readonly primary: Hex; readonly secondary: Hex; readonly quiet: Hex };
  readonly line: { readonly strong: Hex; readonly subtle: Hex };
  readonly action: Readonly<Record<Role, RoleInks>>;
  readonly focus: Hex;
  /** Links, where the seed names an info hue: >= contrast.text on every ground. */
  readonly link: Hex | null;
  readonly scrim: Wash;
  readonly outline: Wash;
  /** The hue every shadow is drawn in. */
  readonly shadowInk: Hex;
  /** Every ground a word can stand on: each surface, each surface under each tint, each opaque tint. */
  readonly grounds: readonly Hex[];
  /** OKLCH lightness step between heights (night only). */
  readonly step?: number;
  /** The ground sits too near black to sink a whole step: the well is the darkest tint. */
  readonly wellFloored: boolean;
}

/** A house-mode theme as `palette()` solves it: its series in hue order, before the order both themes share. */
export interface SeriesHuePalette extends PaletteBase {
  readonly kind: 'series';
  /** The categorical series in hue order (the order the tiers alternate in). */
  readonly seriesByHue: readonly SeriesInks[];
  readonly status: { readonly good: StatusInks };
}

/** A house-mode theme as derive emits it: its series also in the slot order both themes share. */
export interface SeriesPalette extends SeriesHuePalette {
  /** The categorical series in slot order: slot 1 first. */
  readonly series: readonly SeriesInks[];
}

/** A palette-mode theme: the owner's families as given, in the seed's order. */
export interface FamilyPalette extends PaletteBase {
  readonly kind: 'families';
  readonly families: readonly FamilyInks[];
  /** The deprecated series slots, slot 1 first. */
  readonly slots: readonly SlotInks[];
}

export type HuePalette = SeriesHuePalette | FamilyPalette;
export type Palette = SeriesPalette | FamilyPalette;

/** Where contrast grows: darker by day (light grounds), lighter by night. */
const contrastEnd = (theme: Theme): number => (theme === 'light' ? 0 : 1);

/**
 * By day: the ground and paper; the raised surface the seed's white where it names one (a card),
 * else paper. The well is the seed's own, else the nearest darker lightness of the ground's hue
 * one contrast.well step under it.
 */
const daySurfaces = (s: Seed): Result<Surfaces> => {
  const ground = paint(s.color.ground);
  const paper = paint(s.color.paper);
  const well = s.color.well
    ? ok(paint(s.color.well))
    : nearest(
        hueOf(s.color.ground),
        s.color.ground[0],
        0,
        (hex) => contrast(hex, ground) >= s.contrast.well
      );
  return map(well, (w) => ({
    well: w,
    ground,
    cell: paper,
    raised: s.color.white ? paint(s.color.white) : paper,
    float: paper,
    top: paper,
  }));
};

/** The heights above the well, lowest first; the well is solved on its own (it has a floor). */
const HELD: readonly Surface[] = SURFACES.slice(1);

/** Surfaces a row, a divider or a filled control stands on. */
const ROW_SURFACES: readonly Surface[] = ['cell', 'raised', 'float', 'top'];

/** The night's tone: the seed's night hue and chroma (the ink's unless it names its own). */
const nightHue = (s: Seed) => hueOf([s.night.groundL, s.night.chroma, s.night.hue]);

/** Ground at `night.groundL` in the night's hue; each height one equal OKLCH-lightness step up. */
const nightHeld = (s: Seed, step: number): ReadonlyArray<readonly [Surface, Hex]> => {
  const at = nightHue(s);
  return HELD.map((name, i) => [name, at(s.night.groundL + i * step)] as const);
};

const ladderHolds = (held: ReadonlyArray<readonly [Surface, Hex]>, least: number): boolean =>
  held.slice(1).every(([, above], i) => {
    const below = (held[i] as readonly [Surface, Hex])[1];
    return lightnessOf(above) > lightnessOf(below) && contrast(above, below) >= least;
  });

/**
 * The least step at which every adjacent held pair reads as separate (contrast.well), on 8
 * bits. The well sinks one such step under the ground, or to the darkest of the hue when the
 * ground sits too near black to sink a whole step.
 */
const nightSurfaces = (
  s: Seed
): Result<{ surface: Surfaces; step: number; wellFloored: boolean }> => {
  const span = (1 - s.night.groundL) / (HELD.length - 1);
  return map(
    leastShare((share) => ladderHolds(nightHeld(s, share * span), s.contrast.well)),
    (share) => {
      const step = share * span;
      const held = Object.fromEntries(nightHeld(s, step)) as Omit<Surfaces, 'well'>;
      const at = nightHue(s);
      const sunk = nearest(
        at,
        s.night.groundL,
        0,
        (hex) => contrast(hex, held.ground) >= s.contrast.well
      );
      const well = sunk.ok && sunk.value !== '#000000' ? sunk.value : darkestTint(at);
      return {
        surface: { well, ...held },
        step,
        wellFloored: well !== (sunk.ok ? sunk.value : undefined),
      };
    }
  );
};

/**
 * A fill that carries words: the lightness nearest the seed at which the fill stands apart
 * from every surface it sits on (contrast.nonText) and paper, else the ink, reads on it
 * (contrast.text). Solved per theme: by night the fill lightens and takes the ink.
 */
const FILL_STEP = 1 / 500;

/** Words on a fill: the day's lightest colour (the seed's white, else paper) if it reads, else the ink. */
const onFor =
  (s: Seed) =>
  (fill: Hex): Hex | undefined => {
    const light = paint(s.color.white ?? s.color.paper);
    const ink = paint(s.color.ink);
    return contrast(fill, light) >= s.contrast.text
      ? light
      : contrast(fill, ink) >= s.contrast.text
        ? ink
        : undefined;
  };

const fillAndOn = (s: Seed, seed: Oklch, rows: readonly Hex[]): Result<{ fill: Hex; on: Hex }> => {
  const at = hueOf(seed);
  const wordsOn = onFor(s);
  for (let d = 0; d <= 1; d += FILL_STEP) {
    for (const l of d === 0 ? [seed[0]] : [seed[0] - d, seed[0] + d]) {
      if (l < 0 || l > 1) continue;
      const fill = at(l);
      const on = wordsOn(fill);
      if (on && leastContrast(fill, rows) >= s.contrast.nonText) return ok({ fill, on });
    }
  }
  return err('no fill of this hue stands apart from the surfaces and carries words');
};

const roleSeed = (s: Seed, role: Role): Oklch =>
  role === 'primary' ? s.color.accent : s.color.danger;
const roleShare = (s: Seed, role: Role): number =>
  role === 'primary' ? s.state.tint : s.state.alertTint;

const tintedGrounds = (surface: Surfaces, washes: readonly Wash[]): readonly Hex[] =>
  SURFACES.flatMap((name) => washes.map((w) => composite(surface[name], w.hex, w.alpha)));

/**
 * Under a modal the page steps back (reel 26). By day: the ink at the least share at which
 * the dimmed page reads as a separate component from the modal's top surface
 * (contrast.nonText). By night: the well step at the least share at which a raised surface
 * falls to the ground's lightness, so the modal stands the whole ladder above it.
 */
export const scrim = (s: Seed, theme: Theme, surface: Surfaces): Result<Wash> => {
  if (theme === 'light') {
    const ink = paint(s.color.ink);
    return map(
      leastShare(
        (a) => contrast(surface.top, composite(surface.cell, ink, a)) >= s.contrast.nonText
      ),
      (alpha) => ({ hex: ink, alpha: paintedAlphaAtLeast(alpha) })
    );
  }
  const target = lightnessOf(surface.ground);
  return map(
    leastShare((a) => lightnessOf(composite(surface.raised, surface.well, a)) <= target),
    (alpha) => ({ hex: surface.well, alpha: paintedAlphaAtLeast(alpha) })
  );
};

/** The veil around a picture: black by day, white by night (Beneath surface-depth). */
const outlineOf = (s: Seed, theme: Theme): Wash => ({
  hex: theme === 'light' ? '#000000' : '#ffffff',
  alpha: paintedAlpha(s.opacity.outline),
});

/**
 * Good's colour as painted, its hue held outside the actions' reserves on the painted value
 * (`paintedOutside`): `paintWith` solves its lightness at a given colour.
 */
const paintedGood = (s: Seed, paintWith: (at: Oklch) => Result<Hex>): Result<Hex> =>
  paintedOutside(
    s.color.good[2],
    (hue) => paintWith([s.color.good[0], s.color.good[1], hue]),
    actionHues(s),
    s.hue.reserve
  );

/** House mode: the series hues placed and marked, and good, as this theme paints them. */
const seriesColours = (
  s: Seed,
  theme: Theme,
  flat: readonly Hex[]
): Result<{ series: readonly Omit<SeriesInks, 'fill' | 'on'>[]; good: Hex }, readonly string[]> => {
  const end = contrastEnd(theme);
  const informed = chain(
    all({
      hues: seriesHues(s),
      good: paintedGood(s, (at) =>
        nearest(
          hueOf(at),
          s.color.good[0],
          end,
          (h) => leastContrast(h, flat) >= s.contrast.nonText
        )
      ),
    }),
    ({ hues, good }) =>
      map(seriesMarks(s, theme, flat, hues), (seriesMarked) => ({ hues, good, seriesMarked }))
  );
  if (!informed.ok) return err(informed.error.map((e) => `${theme} information hues: ${e}`));
  const lit = paintedAlpha(s.state.tint);
  return ok({
    series: informed.value.hues.map((hue, i) => {
      const placed = informed.value.seriesMarked[i] as SeriesMark;
      return { hue, ...placed, tint: { hex: placed.mark, alpha: lit } };
    }),
    good: informed.value.good,
  });
};

/**
 * Palette mode (§11.6): each family's bands as the owner gave them, a missing band derived; by
 * day it reads in its text band, by night in its bright band; its tint is that colour mixed into
 * the theme's ground in OKLab (paper by day, the night ground by night), opaque.
 */
const familyColours = (
  set: FamilySet,
  theme: Theme,
  paper: Hex,
  surface: Surfaces
): readonly FamilyInks[] =>
  set.members.map((f) => {
    const bands = familyBands(f, set.bands);
    const own = theme === 'light' ? bands.text : bands.bright;
    const under = theme === 'light' ? paper : surface.ground;
    return {
      name: f.name,
      text: own,
      bright: bands.bright,
      tint: mixOklab(own, under, set.tint),
      derived: bands.derived,
    };
  });

/** A deprecated series slot's fill (the family as this theme reads it) and the words on it. */
const slotInks = (
  s: Seed,
  set: FamilySet,
  families: readonly FamilyInks[]
): Result<readonly SlotInks[]> => {
  const wordsOn = onFor(s);
  const slots = set.members.flatMap((m, i) =>
    m.slot === null ? [] : [{ slot: m.slot, family: families[i] as FamilyInks }]
  );
  const solved = sequence(
    [...slots]
      .sort((a, b) => a.slot - b.slot)
      .map(({ slot, family }): Result<SlotInks> => {
        const on = wordsOn(family.text);
        return on
          ? ok({ slot, family: family.name, fill: family.text, on })
          : err(`series slot ${slot} (${family.name}): no words read on ${family.text}`);
      })
  );
  return solved.ok ? solved : err(solved.error.join('; '));
};

export const palette = (s: Seed, theme: Theme): Result<HuePalette, readonly string[]> => {
  const surfaces: Result<{
    surface: Surfaces;
    step?: number;
    wellFloored: boolean;
  }> =
    theme === 'light'
      ? map(daySurfaces(s), (surface) => ({ surface, wellFloored: false }))
      : nightSurfaces(s);
  if (!surfaces.ok) return err([`${theme} surfaces: ${surfaces.error}`]);
  const { surface, step, wellFloored } = surfaces.value;
  const flat = SURFACES.map((n) => surface[n]);
  const rows = ROW_SURFACES.map((n) => surface[n]);
  const end = contrastEnd(theme);

  const marks = all({
    primary: nearest(
      hueOf(roleSeed(s, 'primary')),
      roleSeed(s, 'primary')[0],
      end,
      (h) => leastContrast(h, flat) >= s.contrast.nonText
    ),
    danger: nearest(
      hueOf(roleSeed(s, 'danger')),
      roleSeed(s, 'danger')[0],
      end,
      (h) => leastContrast(h, flat) >= s.contrast.nonText
    ),
  });
  if (!marks.ok) return err(marks.error.map((e) => `${theme} marks: ${e}`));
  const washes = {
    primary: {
      hex: marks.value.primary,
      alpha: paintedAlpha(roleShare(s, 'primary')),
    },
    danger: {
      hex: marks.value.danger,
      alpha: paintedAlpha(roleShare(s, 'danger')),
    },
  };

  const set = s.series.families;
  const houseData = set ? null : seriesColours(s, theme, flat);
  if (houseData && !houseData.ok) return houseData;
  const families = set ? familyColours(set, theme, paint(s.color.paper), surface) : [];
  const placedSeries = houseData?.ok ? houseData.value.series : [];
  const good = houseData?.ok ? houseData.value.good : null;
  const goodTint: Wash | null = good ? { hex: good, alpha: paintedAlpha(s.state.tint) } : null;
  const grounds = [
    ...flat,
    ...tintedGrounds(surface, [
      washes.primary,
      washes.danger,
      ...placedSeries.map((x) => x.tint),
      ...(goodTint ? [goodTint] : []),
    ]),
    ...families.map((f) => f.tint),
  ];

  const inkSeed: Oklch =
    theme === 'light' ? s.color.ink : [s.night.inkL, s.night.inkChroma, s.night.inkHue];
  const primaryText = paint(inkSeed);
  /**
   * How far an ink may soften: up to the nearest ground's lightness, never across it. Past the
   * grounds contrast rises again on the other side, and a search would land there (black by night).
   */
  const towardGrounds = (grounds: readonly Hex[]): number => {
    const ls = grounds.map(lightnessOf);
    return theme === 'light' ? Math.min(...ls) : Math.max(...ls);
  };
  const shadowInk = paint(s.color.ink);
  const info = s.color.info;
  const nearestInfo = (holds: (h: Hex) => boolean): Result<Hex | null> =>
    info ? nearest(hueOf(info), info[0], end, holds) : ok(null);

  const solved = all({
    primaryText:
      leastContrast(primaryText, grounds) >= s.contrast.text
        ? ok(primaryText)
        : err(
            `text.primary reads ${leastContrast(primaryText, grounds).toFixed(2)}:1 on its worst ground`
          ),
    secondary: softest(
      hueOf(inkSeed),
      inkSeed[0],
      towardGrounds(grounds),
      (h) => leastContrast(h, grounds) >= s.contrast.text
    ),
    strong: softest(
      hueOf(inkSeed),
      inkSeed[0],
      towardGrounds(grounds),
      (h) => leastContrast(h, grounds) >= s.contrast.nonText
    ),
    quiet: softest(
      hueOf(inkSeed),
      inkSeed[0],
      towardGrounds(grounds),
      (h) => leastContrast(h, grounds) >= s.contrast.large
    ),
    seriesFills: ((r) => (r.ok ? ok(r.value) : err(`series fills: ${r.error.join('; ')}`)))(
      sequence(placedSeries.map((x) => fillAndOn(s, oklchOf(x.mark), rows)))
    ),
    slots: set ? slotInks(s, set, families) : ok([]),
    subtle: softest(
      hueOf(inkSeed),
      inkSeed[0],
      towardGrounds(rows),
      (h) => leastContrast(h, rows) >= s.contrast.line
    ),
    primaryInk: nearest(
      hueOf(roleSeed(s, 'primary')),
      roleSeed(s, 'primary')[0],
      end,
      (h) => leastContrast(h, grounds) >= s.contrast.text
    ),
    dangerInk: nearest(
      hueOf(roleSeed(s, 'danger')),
      roleSeed(s, 'danger')[0],
      end,
      (h) => leastContrast(h, grounds) >= s.contrast.text
    ),
    goodInk: set
      ? ok(null)
      : paintedGood(s, (at) =>
          nearest(
            hueOf(at),
            s.color.good[0],
            end,
            (h) => leastContrast(h, grounds) >= s.contrast.text
          )
        ),
    focus: nearestInfo((h) => leastContrast(h, flat) >= s.contrast.nonText),
    link: nearestInfo((h) => leastContrast(h, grounds) >= s.contrast.text),
    primaryFill: fillAndOn(s, roleSeed(s, 'primary'), rows),
    dangerFill: fillAndOn(s, roleSeed(s, 'danger'), rows),
    scrim: scrim(s, theme, surface),
  });
  if (!solved.ok) return err(solved.error.map((e) => `${theme}: ${e}`));
  const v = solved.value;

  const base = {
    theme,
    surface,
    text: { primary: v.primaryText, secondary: v.secondary, quiet: v.quiet },
    line: { strong: v.strong, subtle: v.subtle },
    action: {
      primary: {
        mark: washes.primary.hex,
        ...v.primaryFill,
        ink: v.primaryInk,
        tint: washes.primary,
      },
      danger: {
        mark: washes.danger.hex,
        ...v.dangerFill,
        ink: v.dangerInk,
        tint: washes.danger,
      },
    },
    focus: v.focus ?? v.primaryInk,
    link: v.link,
    scrim: v.scrim,
    outline: outlineOf(s, theme),
    shadowInk,
    grounds,
    wellFloored,
    ...(step === undefined ? {} : { step }),
  };
  if (set) return ok({ ...base, kind: 'families', families, slots: v.slots });
  return ok({
    ...base,
    kind: 'series',
    seriesByHue: placedSeries.map((x, i) => ({
      ...x,
      ...(v.seriesFills[i] as { fill: Hex; on: Hex }),
    })),
    status: {
      good: {
        mark: good as Hex,
        ink: v.goodInk as Hex,
        tint: goodTint as Wash,
      },
    },
  });
};
