/**
 * What an element means beyond its box (docs/REAL_TIME_DIFFUSION_UI.md §8):
 * a choice and what it does, a mark, a rule, a bar, a section. Paint reads it
 * to pick an ink; the runtime reads it to hit-test and to act.
 */

import type { press, PressColor } from '@sync/design-tokens';
import type { LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import type { MotifKind } from '@sync/civic/press/field';
import type { Element } from '../layout';
import type { AnswerSymbol, Ink, Look, Surface } from '../tokens';

/** The `opens | leaves | acts` grammar: one choice does one thing. */
/** The two desks the page composes, by the reads that fill them. */
export type DeskName = 'local' | 'national';

export type Target =
  | { readonly kind: 'opens'; readonly section: string }
  | { readonly kind: 'leaves'; readonly path: string }
  /** Leaves for an address off the site, in a new tab. */
  | { readonly kind: 'visits'; readonly url: string }
  | { readonly kind: 'acts'; readonly act: 'locate' }
  | { readonly kind: 'acts'; readonly act: 'town'; readonly town: string }
  /** Lets go of the town the device's position matched, before it counts. */
  | { readonly kind: 'acts'; readonly act: 'dismiss' }
  /** Opens the locality desk's ask again, the town kept until another is chosen. */
  | { readonly kind: 'acts'; readonly act: 'change' }
  /** The live map: a pin or a town row chooses the docket's town. */
  | { readonly kind: 'acts'; readonly act: 'map'; readonly town: string }
  /** Brings a question of the day onto its desk's card, in place (the rail, prev, next). */
  | {
      readonly kind: 'acts';
      readonly act: 'question';
      readonly desk: DeskName;
      readonly vote: string;
    }
  /** Chooses the page's look (§13.2). */
  | { readonly kind: 'acts'; readonly act: 'look'; readonly look: Look }
  /** Folds or unfolds the style control's chips. */
  | { readonly kind: 'acts'; readonly act: 'fold' }
  /** Switches the reading locale: the same page in the other language. */
  | { readonly kind: 'acts'; readonly act: 'locale'; readonly locale: 'he' | 'en' };

/** The inks a state prints in: the glyph ink or the red; the layout ink is the model's. */
export type StateInk = Extract<Ink, 'ink' | 'red'>;

/**
 * A choice's hover, painted (§13.5): the site's `:hover` and `:focus-visible`
 * restated in the inks - the box filled with its glyphs punched to paper, the
 * label's runs in another ink, an underline under its lines, a rule at its
 * start edge; any together. Only what the drums print: the site's tints
 * (`--np-paper-box`, `--np-ink-soft`) are no state here.
 */
export interface Hover {
  readonly fill?: { readonly ink: StateInk; readonly radius?: number };
  readonly ink?: StateInk;
  /** Under each of the label's lines, model px. */
  readonly underline?: { readonly weight: number; readonly ink?: StateInk };
  /** A rule along one side of the box, inside it, model px: its start edge, or under it (a `border-block-end`). */
  readonly edge?: { readonly weight: number; readonly ink: StateInk; readonly side?: EdgeSide };
}

/** Where a state's rule lies on its box: the start edge, or the block end. */
export type EdgeSide = 'start' | 'below';

/** The states a choice paints as variant keyframes (docs/RTD_ENGINES.md §2). */
export const PAINTED_STATES = ['hover', 'focus'] as const;
export type PaintedState = (typeof PAINTED_STATES)[number];
export const isPaintedState = (state: string): state is PaintedState =>
  (PAINTED_STATES as readonly string[]).includes(state);

/** A choice painted in a state: which choice, which state. */
export interface Painted {
  readonly id: string;
  readonly state: PaintedState;
}

/**
 * A choice's state sheet (docs/RTD_ENGINES.md §2): the rows it prints in each
 * state, declared once by its component. `hover` prints after the dwell;
 * `focus` prints from the keyboard alone, under the site's focus ring, and
 * defaults to `hover`; `selected` prints at rest on a choice its composer
 * marks selected; `rest` prints at rest otherwise - the standing decoration
 * a state restyles (a link's hair underline, a button's bottom rule); a
 * `disabled` choice is hit-tested, keeps its place in the focus order, and
 * activates nothing.
 */
export interface StateSheet {
  readonly rest?: Hover;
  readonly hover?: Hover;
  readonly focus?: Hover;
  readonly selected?: Hover;
  readonly disabled?: boolean;
}

/**
 * A choice's press (the site's `:active`; docs/RTD_ANIMATION.md §2): a fill
 * it turns, its glyphs to paper, and a move - down by a rule (`translateY`)
 * or scaled about its centre. The presenter poses it within a frame; the
 * model paints no press, so it is no painted state and no key reads it.
 */
export interface Press {
  readonly fill?: { readonly ink: StateInk };
  readonly move?: { readonly rule: keyof typeof press.rules } | { readonly scale: number };
}

/** The row a sheet prints in a state: focus falls back to hover. */
export const stateRow = (sheet: StateSheet | undefined, state: PaintedState): Hover | undefined =>
  state === 'focus' ? (sheet?.focus ?? sheet?.hover) : sheet?.hover;

export type Meta =
  | {
      readonly role: 'choice';
      readonly target: Target;
      readonly states?: StateSheet;
      /** Composed selected: a tab showing, an option answered; prints the sheet's `selected` row. */
      readonly selected?: boolean;
      /** Its press, posed by the presenter (docs/RTD_ANIMATION.md §4); the digest does not read it. */
      readonly press?: Press;
    }
  | { readonly role: 'mark'; readonly symbol: AnswerSymbol }
  /** A rule: printed in the glyph ink, since a line in the layout ink splits the scene. */
  | { readonly role: 'rule' }
  /** A result bar: layout ink, the model paints it. */
  | { readonly role: 'bar' }
  /**
   * A bordered box: its outline printed as rules of `weight` px in the glyph
   * ink. `opaque`: a card - its paper covers whatever the field drew under it.
   */
  | {
      readonly role: 'frame';
      readonly weight: number;
      readonly opaque?: boolean;
      /** Rounded corners (the site's card and pill radii), px. */
      readonly radius?: number;
    }
  /** A paper wash: covers what lies under it, no outline; a sheer one shows it through (`Sheer`). */
  | { readonly role: 'paper'; readonly sheer?: Sheer }
  /**
   * A filled box: its rect in the named ink, its glyphs punched out of the
   * fill so they print as paper (a knockout, §13.3). Only the ink and the red
   * fill: the layout ink is the model's to paint.
   */
  | { readonly role: 'fill'; readonly ink: Extract<Ink, 'ink' | 'red'>; readonly radius?: number }
  /** The country: the Israel outline in the layout ink, fitted to the box at the desk's frame. */
  | { readonly role: 'country' }
  /** A ledger instrument (`ledger-marks`): its strokes in the layout ink, scaled to the box. */
  | {
      readonly role: 'instrument';
      readonly kind: LedgerMarkKind;
      readonly value: number | null;
      /**
       * Whether it is one of the ledger's live glyphs (`.ledgerMarkGlyph`,
       * the field's): its strokes shimmer, breathe or pulse as its kind does.
       */
      readonly live: boolean;
    }
  /** A motif plate (`field.ts`): its pattern in the layout ink over the box. */
  | { readonly role: 'plate'; readonly kind: MotifKind }
  /**
   * A picture plate: the site's illustration as lightness in the glyph
   * channel, covering the box (bench30); without the picture, a hatch block.
   */
  | { readonly role: 'picture'; readonly src: string }
  /** A dot the box's size: a pin head in the red, a bullet in the ink. */
  | { readonly role: 'dot'; readonly ink: Extract<Ink, 'ink' | 'red'> }
  /**
   * A veil: the site's opacity on a subtree (a far mark) - or, with `ink`,
   * the soft or faint ink its glyphs take, `alpha` that ink's strength: a
   * colour, which holds the red and the paper. The guide prints a subtree at
   * or above the veil floor whole, in full ink, and one below it not at all
   * (bench29); a nested veil is judged on its own share, so a printed
   * reading keeps its label. The presenter's fades give it its share back.
   */
  | { readonly role: 'veil'; readonly alpha: number; readonly ink?: 'soft' | 'faint' }
  | { readonly role: 'section'; readonly surface: Surface };

const ROLES: ReadonlySet<string> = new Set([
  'choice',
  'mark',
  'rule',
  'bar',
  'frame',
  'paper',
  'fill',
  'instrument',
  'plate',
  'picture',
  'country',
  'dot',
  'veil',
  'section',
]);

/**
 * An entrance (docs/RTD_ANIMATION.md §4): the site's `<Reveal />` and its
 * `[data-armed]:not([data-seen])` rules. From when its host is composed, the
 * rows are held back; the first time `threshold` of the host is on screen
 * with its keyframes there, each row rises `riseCss` CSS px (a row that
 * `fades` does not rise) and fades in from the paper over `ms`, after its
 * own delay. Played once; under reduced motion, never held back.
 */
export interface Entrance {
  readonly threshold: number;
  readonly ms: number;
  readonly riseCss: number;
  readonly rows: readonly {
    readonly id: string;
    readonly delayMs: number;
    readonly fades?: true;
  }[];
}

/** A CSS box shadow's vertical offset and blur (CSS px) and its alpha. */
export interface BoxShadow {
  readonly y: number;
  readonly blur: number;
  readonly alpha: number;
}

/**
 * A stage's handoff (docs/RTD_ANIMATION.md §4): every section after it rises
 * over it as a layer, scaled from `scaleFrom` to 1 and casting its shadow
 * from `shadowFrom` to `shadowTo`, through a scrub of `scrubMs`.
 */
export interface Handoff {
  readonly scrubMs: number;
  readonly scaleFrom: number;
  readonly shadowFrom: BoxShadow;
  readonly shadowTo: BoxShadow;
  /** The shadow's colour. */
  readonly shade: PressColor;
}

/** A pose a face leaves or arrives in: its opacity and its offset down, CSS px. */
export interface FacePose {
  readonly opacity: number;
  readonly yCss: number;
}

/**
 * A box keyed by a face (docs/RTD_ANIMATION.md §4): the site's
 * `AnimatePresence mode="wait"`. A change of `face` plays the old face's
 * exit, then the new face's enter, each over `ms` on the press ease.
 */
export interface Presence {
  readonly face: string;
  readonly exit: FacePose;
  readonly enter: FacePose;
  readonly ms: number;
}

/** A timing function as CSS spells it: a cubic Bézier, or steps and their jump. */
export type Timing =
  | readonly [number, number, number, number]
  | { readonly steps: number; readonly jump: 'start' | 'end' | 'none' | 'both' };

/**
 * A CSS `infinite` animation of named numbers, as data: its pass, delay and
 * timing function, whether it alternates, the element's own style, and its
 * keyframes at their offsets (docs/RTD_ANIMATION.md §4).
 */
export interface LoopSpec<K extends string> {
  readonly ms: number;
  readonly delayMs: number;
  readonly timing: Timing;
  readonly alternate: boolean;
  readonly base: Readonly<Record<K, number>>;
  readonly frames: readonly { readonly at: number; readonly values: Readonly<Record<K, number>> }[];
}

/** What a wash's loop moves: its spread past its radius (model px), its scale, its alpha. */
export type WashValue = 'spread' | 'scale' | 'alpha';

/**
 * A wash the site lays on paper about an element, for ever (docs/RTD_ANIMATION.md
 * §4): a shadow - a box shadow's spread about a round element, from its edge
 * out and never under it - or a ring - a stroked circle scaled about its
 * centre - in `tint`, at the loop's alpha under the opacities over it: the
 * veils it sits under and the fades its ancestors declare, which the loop
 * layer reads off the tree. Under reduced motion it holds at `held`, or
 * shows nothing.
 */
export interface Wash {
  readonly kind: 'wash';
  readonly id: string;
  readonly tint: PressColor;
  readonly shape: 'shadow' | 'ring';
  /** Model px: the shadowed element's radius, a ring's at scale 1. */
  readonly radius: number;
  /** A ring's stroke at scale 1, model px. */
  readonly width: number;
  readonly loop: LoopSpec<WashValue>;
  readonly held: Readonly<Record<WashValue, number>> | null;
}

/**
 * A paper the site lays translucent (docs/RTD_ANIMATION.md §4): at `alpha`,
 * under two linear ramps intersected, each edge dissolving over `feather`
 * of its axis (the claim's wash, `.thesisCopy::before`), so what lies under
 * it shows at `1 − alpha h(x) v(y)`.
 */
export interface Sheer {
  readonly alpha: number;
  readonly feather: { readonly x: number; readonly y: number };
}

/** What a fade's loop moves: its opacity. */
export type FadeValue = 'alpha';

/**
 * An opacity the site sets on an element and all it holds that the guide
 * does not print (docs/RTD_ANIMATION.md §4): a fade, standing at `alpha`
 * (the ledger field's 0.62), which holds under reduced motion as the site's
 * does, and where the site animates it for ever (the gauge's pulse), times
 * its loop's alpha on the page's clock - under reduced motion the loop's
 * base, as the site's `animation: none` leaves it. What it holds - its ink,
 * the washes in it - shows at the product of the fades and printed veils
 * over it.
 */
export interface Fade {
  readonly kind: 'fade';
  readonly id: string;
  readonly alpha: number;
  readonly loop?: LoopSpec<FadeValue>;
}

/** What an element declares of its motion. */
export interface Motion {
  readonly entrance?: Entrance;
  readonly handoff?: Handoff;
  readonly presence?: Presence;
  readonly loop?: Wash;
  readonly fade?: Fade;
}

/** An element's fade, where it declares one. */
export const fadeOf = (element: Element): Fade | null => {
  const motion = element.motion;
  if (typeof motion !== 'object' || motion === null) return null;
  return (motion as Motion).fade ?? null;
};

/** An element's ambient loop, where it declares one. */
export const loopOf = (element: Element): Wash | null => {
  const motion = element.motion;
  if (typeof motion !== 'object' || motion === null) return null;
  return (motion as Motion).loop ?? null;
};

/** A stage's handoff, where it declares one. */
export const handoffOf = (element: Element): Handoff | null => {
  const motion = element.motion;
  if (typeof motion !== 'object' || motion === null) return null;
  return (motion as Motion).handoff ?? null;
};

/** An element's presence, where it is keyed by a face. */
export const presenceOf = (element: Element): Presence | null => {
  const motion = element.motion;
  if (typeof motion !== 'object' || motion === null) return null;
  return (motion as Motion).presence ?? null;
};

/** An element's entrance, where it hosts one. */
export const entranceOf = (element: Element): Entrance | null => {
  const motion = element.motion;
  if (typeof motion !== 'object' || motion === null) return null;
  return (motion as Motion).entrance ?? null;
};

export const metaOf = (element: Element): Meta | null => {
  const meta = element.meta;
  if (typeof meta !== 'object' || meta === null) return null;
  const role = (meta as { role?: unknown }).role;
  return typeof role === 'string' && ROLES.has(role) ? (meta as Meta) : null;
};
