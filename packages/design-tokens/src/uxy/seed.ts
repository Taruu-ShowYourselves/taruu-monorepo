/**
 * The typed inputs derive reads from a seed tree (uxy/seed.tokens.json merged with a product
 * seed). Every input is checked for presence, type and range; all problems are reported at once.
 */
import { oklchOf, type Hex, type Oklch } from './color.ts';
import {
  descriptionAt,
  extensionAt,
  groupKeys,
  hasPath,
  readDimension,
  readHex,
  readNumber,
  readNumberGroup,
  readOklch,
  type NumberEntry,
  type Tree,
} from './dtcg.ts';
import type { Bands } from './family.ts';
import { SERIES_SLOTS, type SeriesSlot } from './policy.ts';
import { all, chain, err, map, ok, sequence, type Result } from './result.ts';

/** Space roles derive reads by name: the radius family is concentric at these paddings. */
export const HOLDER_PADS = ['pad.card', 'pad.tile'] as const;
export type HolderPad = (typeof HOLDER_PADS)[number];

export type SeriesBand = readonly [from: number, to: number];

export interface Role {
  readonly step: number;
  readonly does: string;
}

/** The action roles a family may share a hue with, by its owner's leave (§11.6). */
export const SHARED_ROLES = ['accent', 'danger'] as const;
export type SharedRole = (typeof SHARED_ROLES)[number];

/** One hue family of a palette-mode seed (`seed.series.families.<name>`). */
export interface FamilySeed {
  readonly name: string;
  readonly does: string;
  /** The owner's colours; at least one band is given, the other derived. */
  readonly text: Hex | null;
  readonly bright: Hex | null;
  /** The one action role whose hue reserve the family may sit inside, and who allowed it. */
  readonly shares: { readonly role: SharedRole; readonly source: string } | null;
  /** The deprecated `color.series.<slot>` the family answers for until its consumers read families. */
  readonly slot: SeriesSlot | null;
}

/** What a family means beyond its hue: the vote's sides and the scale's middle (§11.6). */
export const MEANINGS = ['for', 'against', 'mid'] as const;
export type Meaning = (typeof MEANINGS)[number];

/** Palette mode: the families as given, the bands a missing colour is painted in, the tint share. */
export interface FamilySet {
  readonly members: readonly FamilySeed[];
  readonly bands: Bands;
  /** Share of the family in its opaque OKLab tint. */
  readonly tint: number;
  /** Meaning → the family that carries it (a vote for, against; a grade in the middle band). */
  readonly meaning: Readonly<Record<Meaning, string>>;
}

/** A reference neutral the owner painted: a mark's colour, never a solved ink (`color.neutral.<name>`). */
export interface Neutral {
  readonly name: string;
  readonly hex: Hex;
  readonly does: string;
}

/**
 * Anchored-type mode: the owner's sizes at the wide endpoint, one geometric fill between two of
 * them, levels beyond the fill on the same ratio, and the phone's body the narrow end scales to.
 */
export interface AnchoredType {
  /** Role and px at the wide endpoint, ascending. */
  readonly anchors: ReadonlyArray<readonly [role: string, px: number]>;
  /** Role and step, ascending; the first and last are anchors and fix the ratio. */
  readonly fill: ReadonlyArray<readonly [role: string, step: number]>;
  /** Role and steps past the fill's last level, ascending. */
  readonly beyond: ReadonlyArray<readonly [role: string, steps: number]>;
  /** The phone's body in px: every level is its wide size × phone ÷ body, never under the floor. */
  readonly phoneBody: number;
}

/** The page's measure and its inline edge (rem): a product layout input. */
export interface Page {
  readonly max: number;
  readonly gutterMin: number;
  readonly gutterMax: number;
}

export interface Seed {
  readonly color: {
    readonly ink: Oklch;
    readonly paper: Oklch;
    readonly ground: Oklch;
    readonly accent: Oklch;
    readonly danger: Oklch;
    /** A good state and a rising score: information, never an action (`color.status.good`). */
    readonly good: Oklch;
    /** The well by day, as the owner painted it; else solved one contrast.well step under the ground. */
    readonly well: Oklch | null;
    /** The raised surface by day (cards), as the owner painted it; else paper. */
    readonly white: Oklch | null;
    /** The hue of links and focus; else focus is the accent's ink and there is no link. */
    readonly info: Oklch | null;
    readonly neutral: readonly Neutral[];
  };
  readonly night: {
    readonly groundL: number;
    readonly inkL: number;
    /** The night's hue and chroma: the ink's unless the seed names its own (`seed.night.hue`). */
    readonly hue: number;
    readonly chroma: number;
    /** The night ink's hue and chroma: the night's unless the seed names its own (`seed.night.inkHue`). */
    readonly inkHue: number;
    readonly inkChroma: number;
  };
  readonly hue: { readonly reserve: number; readonly minChroma: number };
  /** The categorical series (docs/DESIGN_TOKENS.md §3). */
  readonly series: {
    /** OKLCH lightness band of a mark, per theme: [from, to]. */
    readonly band: { readonly light: SeriesBand; readonly dark: SeriesBand };
    readonly chroma: number;
    readonly chromaFloor: number;
    /** Least neighbour difference (OKLab x 100) under protanopia and deuteranopia. */
    readonly cvd: number;
    /** Least neighbour difference (OKLab x 100) under normal vision. */
    readonly distinct: number;
    /** Palette mode: the owner's families in place of derived series hues. */
    readonly families: FamilySet | null;
  };
  readonly shadow: {
    readonly edge: {
      readonly y: number;
      readonly blur: number;
      readonly alpha: number;
    };
    readonly lift: {
      readonly y: number;
      readonly ratio: number;
      readonly blur: number;
      readonly alpha: number;
      readonly fall: number;
    };
  };
  readonly type: {
    readonly baseMin: number;
    readonly baseMax: number;
    readonly ratioMin: number;
    readonly ratioMax: number;
    readonly floor: number;
    readonly leadingText: number;
    readonly leadingControl: number;
    readonly leadingHeadingFrom: number;
    readonly leadingHeadingTo: number;
    readonly trackingHeadingFrom: number;
    readonly trackingHeadingTo: number;
    /** Role name → scale step, in document order. */
    readonly roles: ReadonlyArray<readonly [name: string, step: number]>;
    readonly headingFrom: number;
    /** Anchored mode: the owner's sizes and a fill in place of base × ratio^step. */
    readonly anchored: AnchoredType | null;
    /** Role → its leading or tracking (em) where the owner set one; the rule sets the rest. */
    readonly leading: Readonly<Record<string, number>>;
    readonly track: Readonly<Record<string, number>>;
  };
  readonly space: {
    readonly base: number;
    readonly maxStep: number;
    /** Role path (`near`, `pad.card`) → its step. */
    readonly roles: Readonly<Record<string, Role>> & Readonly<Record<HolderPad, Role>>;
  };
  readonly radius: { readonly chip: number; readonly field: number };
  readonly contrast: {
    readonly text: number;
    readonly nonText: number;
    /** Large text (24 px, or 18.66 px at 600): the floor `color.text.quiet` is solved to. */
    readonly large: number;
    readonly line: number;
    readonly well: number;
  };
  readonly size: { readonly tap: number; readonly dense: number };
  readonly layout: {
    readonly narrow: number;
    readonly fluidMin: number;
    readonly fluidMax: number;
    readonly page: Page | null;
  };
  readonly opacity: { readonly outline: number };
  readonly state: { readonly tint: number; readonly alertTint: number };
}

const within =
  (min: number, max: number, what: string) =>
  (path: string) =>
  (r: Result<number>): Result<number> =>
    chain(r, (v) => (v >= min && v <= max ? ok(v) : err(`${path}: ${v} is not ${what}`)));

const share = within(0, 1, 'a share in [0, 1]');
const ratio = within(1, 21, 'a contrast ratio in [1, 21]');
const positive = within(Number.MIN_VALUE, Number.MAX_VALUE, 'positive');
const lightness = within(0, 1, 'an OKLCH lightness in [0, 1]');

const num = (
  t: Tree,
  path: string,
  check?: (p: string) => (r: Result<number>) => Result<number>
) => (check ? check(path)(readNumber(t, path)) : readNumber(t, path));
const dim = (t: Tree, path: string, unit: 'px' | 'rem') =>
  positive(path)(readDimension(t, path, unit));

/** An optional input: absent, it reads as null (its default is the reader's); present, it is checked. */
const optional = <T>(t: Tree, path: string, read: () => Result<T>): Result<T | null> =>
  hasPath(t, path) ? read() : ok(null);

/** A lightness band: both ends lightnesses, the first under the second. */
const band = (t: Tree, path: string): Result<SeriesBand> =>
  chain(num(t, `${path}From`, lightness), (from) =>
    chain(num(t, `${path}To`, lightness), (to) =>
      from < to ? ok([from, to] as const) : err(`${path}: ${from} is not under ${to}`)
    )
  );

const color = (t: Tree, path: string): Result<Oklch> =>
  chain(readOklch(t, path), ([l, c, h]) =>
    l < 0 || l > 1
      ? err(`${path}: lightness ${l} is not in [0, 1] (OKLCH L is a fraction, not a percent)`)
      : c < 0 || c > 0.5
        ? err(`${path}: chroma ${c} is not in [0, 0.5]`)
        : h < 0 || h > 360
          ? err(`${path}: hue ${h} is not in [0, 360]`)
          : ok([l, c, h] as const)
  );

const steps = (
  entries: readonly NumberEntry[],
  path: string,
  max?: number
): Result<readonly NumberEntry[]> => {
  const bad = entries.filter(
    (e) => !Number.isInteger(e.value) || (max !== undefined && (e.value < 1 || e.value > max))
  );
  return bad.length > 0
    ? err(
        `${path}: ${bad.map((e) => `${e.path}=${e.value}`).join(', ')} must be whole steps${max ? ` in [1, ${max}]` : ''}`
      )
    : ok(entries);
};

const groupOf = <T>(
  t: Tree,
  path: string,
  read: (name: string, path: string) => Result<T>
): Result<readonly T[]> =>
  chain(groupKeys(t, path), (names) => {
    const r = sequence(names.map((name) => read(name, `${path}.${name}`)));
    return r.ok ? ok(r.value) : err(r.error.join('; '));
  });

const slotAt = (t: Tree, path: string): Result<SeriesSlot> =>
  chain(num(t, path), (v) =>
    (SERIES_SLOTS as readonly number[]).includes(v)
      ? ok(v as SeriesSlot)
      : err(`${path}: ${v} is not a series slot (${SERIES_SLOTS.join(', ')})`)
  );

/** A family's shared hue: a role this house knows, and the owner's word for it. */
const sharesAt = (t: Tree, path: string): Result<FamilySeed['shares']> => {
  const { shares, source } = extensionAt(t, path);
  if (shares === undefined) return ok(null);
  if (!(SHARED_ROLES as readonly unknown[]).includes(shares))
    return err(`${path}: shares ${String(shares)} is not ${SHARED_ROLES.join(' or ')}`);
  return typeof source === 'string' && source.length > 0
    ? ok({ role: shares as SharedRole, source })
    : err(`${path}: shares ${String(shares)} without the owner's source`);
};

const familyAt = (t: Tree, name: string, path: string): Result<FamilySeed> =>
  chain(
    ((r) => (r.ok ? r : err(r.error.join('; '))))(
      all({
        text: optional(t, `${path}.text`, () => readHex(t, `${path}.text`)),
        bright: optional(t, `${path}.bright`, () => readHex(t, `${path}.bright`)),
        slot: optional(t, `${path}.slot`, () => slotAt(t, `${path}.slot`)),
        shares: sharesAt(t, path),
      })
    ),
    (v) =>
      v.text === null && v.bright === null
        ? err(`${path}: a family gives its text band, its bright band or both`)
        : ok({ name, does: descriptionAt(t, path), ...v })
  );

/** Palette mode, read when the seed names `seed.series.families`. */
const familySet = (t: Tree): Result<FamilySet | null> => {
  const base = 'seed.series.families';
  if (!hasPath(t, base)) return ok(null);
  const r = all({
    members: groupOf(t, base, (name, path) => familyAt(t, name, path)),
    text: num(t, 'seed.series.bands.text', lightness),
    bright: num(t, 'seed.series.bands.bright', lightness),
    tint: num(t, 'seed.series.tint', within(Number.MIN_VALUE, 1, 'a share in (0, 1]')),
  });
  if (!r.ok) return err(r.error.join('; '));
  const { members, text, bright, tint } = r.value;
  const slots = members.flatMap((m) => (m.slot === null ? [] : [m.slot]));
  const twice = slots.filter((x, i) => slots.indexOf(x) !== i);
  if (members.length === 0) return err(`${base}: no family`);
  if (twice.length > 0) return err(`${base}: slot ${twice.join(', ')} taken twice`);
  if (text >= bright) return err(`seed.series.bands: text ${text} is not under bright ${bright}`);
  const named = extensionAt(t, base).meaning as Readonly<Record<string, unknown>> | undefined;
  const names = new Set(members.map((m) => m.name));
  const unmet = MEANINGS.filter(
    (k) => typeof named?.[k] !== 'string' || !names.has(named[k] as string)
  );
  return unmet.length > 0
    ? err(`${base}: meaning ${unmet.join(', ')} must name a family ($extensions.meaning)`)
    : ok({ members, bands: { text, bright }, tint, meaning: named as Record<Meaning, string> });
};

const ascending = (xs: readonly number[]): boolean =>
  xs.every((x, i) => i === 0 || x > (xs[i - 1] as number));

/** Anchored-type mode, read when the seed names `seed.type.anchors`. */
const anchoredType = (t: Tree): Result<AnchoredType | null> => {
  if (!hasPath(t, 'seed.type.anchors')) return ok(null);
  const r = all({
    anchors: groupOf(t, 'seed.type.anchors', (role, path) =>
      map(dim(t, path, 'px'), (px) => [role, px] as const)
    ),
    fill: chain(readNumberGroup(t, 'seed.type.fill'), (e) => steps(e, 'seed.type.fill')),
    beyond: hasPath(t, 'seed.type.beyond')
      ? chain(readNumberGroup(t, 'seed.type.beyond'), (e) => steps(e, 'seed.type.beyond'))
      : ok([]),
    phoneBody: dim(t, 'seed.type.phone', 'px'),
  });
  if (!r.ok) return err(r.error.join('; '));
  const { anchors, fill, beyond, phoneBody } = r.value;
  const anchored = new Set(anchors.map(([role]) => role));
  const sizeOf = new Map(anchors);
  const [first, last] = [fill[0], fill[fill.length - 1]];
  const inner = fill.slice(1, -1).filter((e) => anchored.has(e.path));
  const names = [
    ...anchors.map(([role]) => role),
    ...fill.slice(1, -1).map((e) => e.path),
    ...beyond.map((e) => e.path),
  ];
  const problems = [
    ...(ascending(anchors.map(([, px]) => px))
      ? []
      : ['seed.type.anchors: sizes must rise in order']),
    ...(fill.length >= 2 && first && last && anchored.has(first.path) && anchored.has(last.path)
      ? []
      : ['seed.type.fill: the first and last levels must be anchors']),
    ...(first && last && (sizeOf.get(last.path) ?? 0) <= (sizeOf.get(first.path) ?? 0)
      ? ['seed.type.fill: its upper anchor must be larger than its lower one']
      : []),
    ...inner.map((e) => `seed.type.fill.${e.path}: an anchor inside the fill`),
    ...(ascending(fill.map((e) => e.value)) ? [] : ['seed.type.fill: steps must rise in order']),
    ...(ascending(beyond.map((e) => e.value)) && beyond.every((e) => e.value > 0)
      ? []
      : ['seed.type.beyond: steps past the fill must be positive and rise in order']),
    ...names
      .filter((n, i) => names.indexOf(n) !== i)
      .map((n) => `seed.type: role ${n} named twice`),
  ];
  return problems.length > 0
    ? err(problems.join('; '))
    : ok({
        anchors,
        fill: fill.map((e) => [e.path, e.value] as const),
        beyond: beyond.map((e) => [e.path, e.value] as const),
        phoneBody,
      });
};

/** A per-role override group: role → number, empty when absent. */
const perRole = (t: Tree, path: string): Result<Readonly<Record<string, number>>> =>
  hasPath(t, path)
    ? map(readNumberGroup(t, path), (e) => Object.fromEntries(e.map((x) => [x.path, x.value])))
    : ok({});

/** The page's measure and edge: all three, or none. */
const page = (t: Tree): Result<Page | null> => {
  const keys = ['max', 'gutterMin', 'gutterMax'] as const;
  const named = keys.filter((k) => hasPath(t, `layout.page.${k}`));
  if (named.length === 0) return ok(null);
  const r = all({
    max: dim(t, 'layout.page.max', 'rem'),
    gutterMin: dim(t, 'layout.page.gutterMin', 'rem'),
    gutterMax: dim(t, 'layout.page.gutterMax', 'rem'),
  });
  if (!r.ok) return err(r.error.join('; '));
  const p = r.value;
  return p.gutterMin <= p.gutterMax && 2 * p.gutterMax < p.max
    ? ok(p)
    : err('layout.page: gutterMin <= gutterMax and two gutterMax inside max');
};

/** Reference neutrals: painted hexes that reserve no hue. */
const neutrals = (t: Tree): Result<readonly Neutral[]> =>
  hasPath(t, 'seed.color.neutral')
    ? groupOf(t, 'seed.color.neutral', (name, path) =>
        map(readHex(t, path), (hex) => ({ name, hex, does: descriptionAt(t, path) }))
      )
    : ok([]);

/** Checks across inputs: a per-role override names a role the scale has; a neutral carries no hue. */
const coherent = (s: Seed): Result<Seed, readonly string[]> => {
  const roles = new Set(
    s.type.anchored
      ? [
          ...s.type.anchored.anchors.map(([r]) => r),
          ...s.type.anchored.fill.map(([r]) => r),
          ...s.type.anchored.beyond.map(([r]) => r),
        ]
      : s.type.roles.map(([r]) => r)
  );
  const problems = [
    ...(['leading', 'track'] as const).flatMap((k) =>
      Object.keys(s.type[k])
        .filter((role) => !roles.has(role))
        .map((role) => `seed.type.${k}.${role}: no such type role`)
    ),
    ...s.color.neutral
      .filter((n) => oklchOf(n.hex)[1] >= s.hue.minChroma)
      .map((n) => `seed.color.neutral.${n.name}: ${n.hex} carries a hue (chroma >= hue.minChroma)`),
  ];
  return problems.length > 0 ? err(problems) : ok(s);
};

/** Read every input; a missing, mistyped or out-of-range one is reported, all at once. */
export const readSeed = (t: Tree): Result<Seed, readonly string[]> => {
  const maxStep = num(t, 'seed.space.maxStep');
  const r = all({
    ink: color(t, 'seed.color.ink'),
    paper: color(t, 'seed.color.paper'),
    ground: color(t, 'seed.color.ground'),
    accent: color(t, 'seed.color.accent'),
    danger: color(t, 'seed.color.danger'),
    good: color(t, 'seed.color.good'),
    well: optional(t, 'seed.color.well', () => color(t, 'seed.color.well')),
    white: optional(t, 'seed.color.white', () => color(t, 'seed.color.white')),
    info: optional(t, 'seed.color.info', () => color(t, 'seed.color.info')),
    neutral: neutrals(t),
    families: familySet(t),
    anchored: anchoredType(t),
    leading: perRole(t, 'seed.type.leading'),
    track: perRole(t, 'seed.type.track'),
    page: page(t),
    groundL: num(t, 'seed.night.groundL', lightness),
    inkL: num(t, 'seed.night.inkL', lightness),
    nightHue: optional(t, 'seed.night.hue', () =>
      num(t, 'seed.night.hue', within(0, 360, 'a hue in [0, 360] degrees'))
    ),
    nightChroma: optional(t, 'seed.night.chroma', () =>
      num(t, 'seed.night.chroma', within(0, 0.5, 'a chroma in [0, 0.5]'))
    ),
    nightInkHue: optional(t, 'seed.night.inkHue', () =>
      num(t, 'seed.night.inkHue', within(0, 360, 'a hue in [0, 360] degrees'))
    ),
    nightInkChroma: optional(t, 'seed.night.inkChroma', () =>
      num(t, 'seed.night.inkChroma', within(0, 0.5, 'a chroma in [0, 0.5]'))
    ),
    hueReserve: num(t, 'seed.hue.reserve', within(0, 90, 'a hue reserve in [0, 90] degrees')),
    minChroma: num(t, 'seed.hue.minChroma', within(0, 0.5, 'a chroma in [0, 0.5]')),
    seriesLight: band(t, 'seed.series.band.light'),
    seriesDark: band(t, 'seed.series.band.dark'),
    seriesChroma: num(t, 'seed.series.chroma', within(0, 0.5, 'a chroma in [0, 0.5]')),
    seriesFloor: num(t, 'seed.series.chromaFloor', within(0, 0.5, 'a chroma in [0, 0.5]')),
    seriesCvd: num(t, 'seed.series.cvd', within(0, 100, 'an OKLab difference in [0, 100]')),
    seriesDistinct: num(
      t,
      'seed.series.distinct',
      within(0, 100, 'an OKLab difference in [0, 100]')
    ),
    edgeY: dim(t, 'seed.shadow.edge.y', 'px'),
    edgeBlur: dim(t, 'seed.shadow.edge.blur', 'px'),
    edgeAlpha: num(t, 'seed.shadow.edge.alpha', share),
    liftY: dim(t, 'seed.shadow.lift.y', 'px'),
    liftRatio: num(t, 'seed.shadow.lift.ratio', within(1, 10, 'a ratio in [1, 10]')),
    liftBlur: num(t, 'seed.shadow.lift.blur', positive),
    liftAlpha: num(t, 'seed.shadow.lift.alpha', share),
    liftFall: num(t, 'seed.shadow.lift.fall', share),
    baseMin: dim(t, 'seed.type.baseMin', 'rem'),
    baseMax: dim(t, 'seed.type.baseMax', 'rem'),
    ratioMin: num(t, 'seed.type.ratioMin', within(1, 2, 'a scale ratio in [1, 2]')),
    ratioMax: num(t, 'seed.type.ratioMax', within(1, 2, 'a scale ratio in [1, 2]')),
    floor: dim(t, 'seed.type.floor', 'rem'),
    leadingText: num(t, 'seed.type.leadingText', positive),
    leadingControl: num(t, 'seed.type.leadingControl', positive),
    leadingHeadingFrom: num(t, 'seed.type.leadingHeadingFrom', positive),
    leadingHeadingTo: num(t, 'seed.type.leadingHeadingTo', positive),
    trackingHeadingFrom: num(t, 'seed.type.trackingHeadingFrom'),
    trackingHeadingTo: num(t, 'seed.type.trackingHeadingTo'),
    typeRoles: chain(readNumberGroup(t, 'seed.type.roles'), (e) => steps(e, 'seed.type.roles')),
    headingFrom: num(t, 'seed.type.headingFrom'),
    spaceBase: dim(t, 'seed.space.base', 'rem'),
    maxStep: chain(maxStep, (m) =>
      Number.isInteger(m) && m >= 1 ? ok(m) : err(`seed.space.maxStep: ${m} is not a whole step`)
    ),
    spaceRoles: chain(
      chain(readNumberGroup(t, 'seed.space.roles'), (e) =>
        steps(e, 'seed.space.roles', maxStep.ok ? maxStep.value : undefined)
      ),
      (e) => {
        const missing = HOLDER_PADS.filter((p) => !e.some((x) => x.path === p));
        return missing.length > 0 ? err(`seed.space.roles: ${missing.join(', ')} missing`) : ok(e);
      }
    ),
    chip: dim(t, 'radius.chip', 'rem'),
    field: dim(t, 'radius.field', 'rem'),
    cText: num(t, 'contrast.text', ratio),
    cNonText: num(t, 'contrast.nonText', ratio),
    cLine: num(t, 'contrast.line', ratio),
    cWell: num(t, 'contrast.well', ratio),
    cLarge: num(t, 'contrast.large', ratio),
    tap: dim(t, 'size.tap', 'rem'),
    dense: dim(t, 'size.control.dense', 'rem'),
    narrow: num(t, 'layout.measure.narrow', positive),
    fluidMin: dim(t, 'layout.viewport.fluidMin', 'rem'),
    fluidMax: dim(t, 'layout.viewport.fluidMax', 'rem'),
    outline: num(t, 'opacity.outline', share),
    tint: num(t, 'state.tint', share),
    alertTint: num(t, 'state.alertTint', share),
  });
  const seed = map(
    r,
    (v): Seed => ({
      color: {
        ink: v.ink,
        paper: v.paper,
        ground: v.ground,
        accent: v.accent,
        danger: v.danger,
        good: v.good,
        well: v.well,
        white: v.white,
        info: v.info,
        neutral: v.neutral,
      },
      night: {
        groundL: v.groundL,
        inkL: v.inkL,
        hue: v.nightHue ?? v.ink[2],
        chroma: v.nightChroma ?? v.ink[1],
        inkHue: v.nightInkHue ?? v.nightHue ?? v.ink[2],
        inkChroma: v.nightInkChroma ?? v.nightChroma ?? v.ink[1],
      },
      hue: { reserve: v.hueReserve, minChroma: v.minChroma },
      series: {
        band: { light: v.seriesLight, dark: v.seriesDark },
        chroma: v.seriesChroma,
        chromaFloor: v.seriesFloor,
        cvd: v.seriesCvd,
        distinct: v.seriesDistinct,
        families: v.families,
      },
      shadow: {
        edge: { y: v.edgeY, blur: v.edgeBlur, alpha: v.edgeAlpha },
        lift: {
          y: v.liftY,
          ratio: v.liftRatio,
          blur: v.liftBlur,
          alpha: v.liftAlpha,
          fall: v.liftFall,
        },
      },
      type: {
        baseMin: v.baseMin,
        baseMax: v.baseMax,
        ratioMin: v.ratioMin,
        ratioMax: v.ratioMax,
        floor: v.floor,
        leadingText: v.leadingText,
        leadingControl: v.leadingControl,
        leadingHeadingFrom: v.leadingHeadingFrom,
        leadingHeadingTo: v.leadingHeadingTo,
        trackingHeadingFrom: v.trackingHeadingFrom,
        trackingHeadingTo: v.trackingHeadingTo,
        roles: v.typeRoles.map((e) => [e.path, e.value] as const),
        headingFrom: v.headingFrom,
        anchored: v.anchored,
        leading: v.leading,
        track: v.track,
      },
      space: {
        base: v.spaceBase,
        maxStep: v.maxStep,
        roles: Object.fromEntries(
          v.spaceRoles.map((e) => [e.path, { step: e.value, does: e.description }])
        ) as Seed['space']['roles'],
      },
      radius: { chip: v.chip, field: v.field },
      contrast: {
        text: v.cText,
        nonText: v.cNonText,
        large: v.cLarge,
        line: v.cLine,
        well: v.cWell,
      },
      size: { tap: v.tap, dense: v.dense },
      layout: { narrow: v.narrow, fluidMin: v.fluidMin, fluidMax: v.fluidMax, page: v.page },
      opacity: { outline: v.outline },
      state: { tint: v.tint, alertTint: v.alertTint },
    })
  );
  return chain(seed, coherent);
};
