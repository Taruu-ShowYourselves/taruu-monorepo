/**
 * The solved palette of one theme (docs/DESIGN_TOKENS.md §3). Nothing here is picked:
 * surfaces come from the ground and the night ladder, every ink is the softest or nearest
 * lightness of its hue that reads on every ground it can stand on.
 */
import {
  composite,
  contrast,
  hueOf,
  leastContrast,
  leastShare,
  lightnessOf,
  nearest,
  paint,
  softest,
  type Hex,
  type Oklch,
} from './color';
import { all, chain, err, map, ok, type Result } from './result';
import type { Seed } from './seed';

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

/** Ground at `night.groundL` in the ink's hue; each height one equal OKLCH-lightness step up. */
export const nightLadder = (s: Seed, step: number): Surfaces => {
  const at = hueOf(s.color.ink);
  const entries = SURFACES.map((name, i) => [name, at(s.night.groundL + (i - 1) * step)] as const);
  return Object.fromEntries(entries) as Surfaces;
};

const ladderHolds = (ladder: Surfaces, least: number): boolean =>
  SURFACES.slice(1).every((name, i) => {
    const below = ladder[SURFACES[i] as Surface];
    const above = ladder[name];
    return lightnessOf(above) > lightnessOf(below) && contrast(above, below) >= least;
  });

/** The least step at which every adjacent pair reads as separate (contrast.well), checked on 8 bits. */
const nightSurfaces = (s: Seed): Result<{ surface: Surfaces; step: number }> => {
  const span = (1 - s.night.groundL) / (SURFACES.length - 1);
  return map(
    leastShare((share) => ladderHolds(nightLadder(s, share * span), s.contrast.well)),
    (share) => ({ surface: nightLadder(s, share * span), step: share * span })
  );
};

const fillAndOn = (s: Seed, seed: Oklch): Result<{ fill: Hex; on: Hex }> => {
  const paper = paint(s.color.paper);
  const ink = paint(s.color.ink);
  const own = paint(seed);
  if (contrast(own, paper) >= s.contrast.text) return ok({ fill: own, on: paper });
  if (contrast(own, ink) >= s.contrast.text) return ok({ fill: own, on: ink });
  return map(
    nearest(hueOf(seed), seed[0], 0, (hex) => contrast(hex, paper) >= s.contrast.text),
    (fill) => ({ fill, on: paper })
  );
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
      (alpha) => ({ hex: ink, alpha })
    );
  }
  const target = lightnessOf(surface.ground);
  return map(
    leastShare((a) => lightnessOf(composite(surface.raised, surface.well, a)) <= target),
    (alpha) => ({ hex: surface.well, alpha })
  );
};

/** The veil around a picture: black by day, white by night (Beneath surface-depth). */
const outlineOf = (s: Seed, theme: Theme): Wash => ({
  hex: theme === 'light' ? '#000000' : '#ffffff',
  alpha: s.opacity.outline,
});

export const palette = (s: Seed, theme: Theme): Result<Palette, readonly string[]> => {
  const surfaces: Result<{ surface: Surfaces; step?: number }> =
    theme === 'light' ? map(daySurfaces(s), (surface) => ({ surface })) : nightSurfaces(s);
  if (!surfaces.ok) return err([`${theme} surfaces: ${surfaces.error}`]);
  const { surface, step } = surfaces.value;
  const flat = SURFACES.map((n) => surface[n]);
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
    primary: { hex: marks.value.primary, alpha: roleShare(s, 'primary') },
    danger: { hex: marks.value.danger, alpha: roleShare(s, 'danger') },
  };
  const grounds = [...flat, ...tintedGrounds(surface, washes)];

  const inkSeed: Oklch =
    theme === 'light' ? s.color.ink : [s.night.inkL, s.color.ink[1], s.color.ink[2]];
  const primaryText = paint(inkSeed);
  const away = 1 - end;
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
      away,
      (h) => leastContrast(h, grounds) >= s.contrast.text
    ),
    strong: softest(
      hueOf(inkSeed),
      inkSeed[0],
      away,
      (h) => leastContrast(h, grounds) >= s.contrast.nonText
    ),
    subtle: softest(
      hueOf(inkSeed),
      inkSeed[0],
      away,
      (h) => leastContrast(h, flat) >= s.contrast.line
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
    primaryFill: fillAndOn(s, roleSeed(s, 'primary')),
    dangerFill: fillAndOn(s, roleSeed(s, 'danger')),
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
    ...(step === undefined ? {} : { step }),
  });
};
