/**
 * The solved palette of one theme (docs/DESIGN_TOKENS.md §3). Nothing here is picked:
 * surfaces come from the ground and the night ladder, every ink is the softest or nearest
 * lightness of its hue that reads on every ground it can stand on.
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
} from './color.ts';
import { all, chain, err, map, ok, type Result } from './result.ts';
import type { Seed } from './seed.ts';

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

export interface Palette {
  readonly theme: Theme;
  readonly surface: Surfaces;
  readonly text: { readonly primary: Hex; readonly secondary: Hex };
  readonly line: { readonly strong: Hex; readonly subtle: Hex };
  readonly action: Readonly<Record<Role, RoleInks>>;
  readonly focus: Hex;
  readonly scrim: Wash;
  readonly outline: Wash;
  /** The hue every shadow is drawn in. */
  readonly shadowInk: Hex;
  /** Every ground a word can stand on: each surface, and each surface under each role's tint. */
  readonly grounds: readonly Hex[];
  /** OKLCH lightness step between heights (night only). */
  readonly step?: number;
  /** The ground sits too near black to sink a whole step: the well is the darkest tint. */
  readonly wellFloored: boolean;
}

/** Where contrast grows: darker by day (light grounds), lighter by night. */
const contrastEnd = (theme: Theme): number => (theme === 'light' ? 0 : 1);

const daySurfaces = (s: Seed): Result<Surfaces> => {
  const ground = paint(s.color.ground);
  const paper = paint(s.color.paper);
  return map(
    nearest(
      hueOf(s.color.ground),
      s.color.ground[0],
      0,
      (hex) => contrast(hex, ground) >= s.contrast.well
    ),
    (well) => ({ well, ground, cell: paper, raised: paper, float: paper, top: paper })
  );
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

const fillAndOn = (s: Seed, seed: Oklch, rows: readonly Hex[]): Result<{ fill: Hex; on: Hex }> => {
  const paper = paint(s.color.paper);
  const ink = paint(s.color.ink);
  const at = hueOf(seed);
  const onFor = (fill: Hex): Hex | undefined =>
    contrast(fill, paper) >= s.contrast.text
      ? paper
      : contrast(fill, ink) >= s.contrast.text
        ? ink
        : undefined;
  for (let d = 0; d <= 1; d += FILL_STEP) {
    for (const l of d === 0 ? [seed[0]] : [seed[0] - d, seed[0] + d]) {
      if (l < 0 || l > 1) continue;
      const fill = at(l);
      const on = onFor(fill);
      if (on && leastContrast(fill, rows) >= s.contrast.nonText) return ok({ fill, on });
    }
  }
  return err('no fill of this hue stands apart from the surfaces and carries words');
};

const roleSeed = (s: Seed, role: Role): Oklch =>
  role === 'primary' ? s.color.accent : s.color.danger;
const roleShare = (s: Seed, role: Role): number =>
  role === 'primary' ? s.state.tint : s.state.alertTint;

const tintedGrounds = (surface: Surfaces, marks: Readonly<Record<Role, Wash>>): readonly Hex[] =>
  SURFACES.flatMap((name) =>
    ROLES.map((role) => composite(surface[name], marks[role].hex, marks[role].alpha))
  );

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

export const palette = (s: Seed, theme: Theme): Result<Palette, readonly string[]> => {
  const surfaces: Result<{ surface: Surfaces; step?: number; wellFloored: boolean }> =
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
    primary: { hex: marks.value.primary, alpha: paintedAlpha(roleShare(s, 'primary')) },
    danger: { hex: marks.value.danger, alpha: paintedAlpha(roleShare(s, 'danger')) },
  };
  const grounds = [...flat, ...tintedGrounds(surface, washes)];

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
    primaryFill: fillAndOn(s, roleSeed(s, 'primary'), rows),
    dangerFill: fillAndOn(s, roleSeed(s, 'danger'), rows),
    scrim: scrim(s, theme, surface),
  });
  if (!solved.ok) return err(solved.error.map((e) => `${theme}: ${e}`));
  const v = solved.value;

  return ok({
    theme,
    surface,
    text: { primary: v.primaryText, secondary: v.secondary },
    line: { strong: v.strong, subtle: v.subtle },
    action: {
      primary: {
        mark: washes.primary.hex,
        ...v.primaryFill,
        ink: v.primaryInk,
        tint: washes.primary,
      },
      danger: { mark: washes.danger.hex, ...v.dangerFill, ink: v.dangerInk, tint: washes.danger },
    },
    focus: v.primaryInk,
    scrim: v.scrim,
    outline: outlineOf(s, theme),
    shadowInk,
    grounds,
    wellFloored,
    ...(step === undefined ? {} : { step }),
  });
};
