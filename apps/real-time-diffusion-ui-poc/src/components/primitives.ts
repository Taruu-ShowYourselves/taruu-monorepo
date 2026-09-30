/**
 * Element factories and primitives (docs/REAL_TIME_DIFFUSION_UI.md §8):
 * frozen records, typed props, no transform. Every size is the theme's.
 */

import type { MotifKind } from '@sync/civic/press/field';
import { MARK_BOX, type LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import type { BoxElement, Element, Style, TextElement } from '../layout';
import type { FontSpec, Run } from '../text';
import { inkStrength, type AnswerSymbol, type Ink, type press, type Surface } from '../tokens';
import type {
  EdgeSide,
  Entrance,
  Handoff,
  Hover,
  Meta,
  Motion,
  Press,
  Sheer,
  StateInk,
  Target,
} from './meta';
import type { Theme } from './theme';

/** Style names for runs: the ink they print in and whether they are stressed. */
export type RunKey = 'body' | 'stress' | 'red';

interface Named {
  readonly id?: string;
  readonly meta?: Meta;
  readonly motion?: Motion;
}

export const box = (
  style: Style,
  children: readonly Element[] = [],
  named: Named = {}
): BoxElement => Object.freeze({ kind: 'box', style, children, ...named });

/** An element under a name: what an entrance's row, a test or the runtime finds it by; no key reads it. */
export const withId = <E extends Element>(element: E, id: string): E =>
  Object.freeze({ ...element, id });

export const column = (style: Style, children: readonly Element[], named?: Named): BoxElement =>
  box({ flow: 'column', ...style }, children, named);

export const row = (style: Style, children: readonly Element[], named?: Named): BoxElement =>
  box({ flow: 'row', ...style }, children, named);

export interface TextProps {
  readonly style?: Style;
  readonly lineHeight: number;
  readonly textAlign?: TextElement['textAlign'];
  readonly lines?: number;
  readonly balance?: number;
}

export const text = (
  runs: readonly Run<RunKey>[],
  props: TextProps,
  named: Named = {}
): TextElement =>
  Object.freeze({
    kind: 'text',
    style: props.style ?? {},
    runs,
    lineHeight: props.lineHeight,
    ...(props.textAlign !== undefined ? { textAlign: props.textAlign } : {}),
    ...(props.lines !== undefined ? { lines: props.lines } : {}),
    ...(props.balance !== undefined ? { balance: props.balance } : {}),
    ...named,
  });

/** The copy's `*stress*` grammar as runs: the readable site's own parser. */
export const runsOf = (copy: string, font: FontSpec, plain: RunKey = 'body'): Run<RunKey>[] =>
  emphasisParts(copy).map(({ text: value, stressed }) => ({
    text: value,
    font,
    key: stressed ? 'stress' : plain,
  }));

/** The share of the first line a balanced headline's last line keeps. */
const BALANCE_SHARE = 0.5;

export interface HeadingProps {
  readonly step: number;
  readonly id?: string;
  readonly role?: 'display' | 'body' | 'meta';
  readonly lines?: number;
  readonly style?: Style;
  /** The plain runs' ink: the glyph ink unless the site prints the line in the red. */
  readonly ink?: Extract<RunKey, 'red'>;
}

export const heading = (t: Theme, copy: string, props: HeadingProps): TextElement => {
  const font = t.font(props.step, props.role ?? 'display');
  return text(
    runsOf(copy, font, props.ink ?? 'body'),
    {
      lineHeight: t.lineHeight(font, 'tight'),
      balance: BALANCE_SHARE,
      ...(props.lines !== undefined ? { lines: props.lines } : {}),
      style: { maxWidth: t.measure(props.step), ...props.style },
    },
    props.id !== undefined ? { id: props.id } : {}
  );
};

export interface ParagraphProps {
  readonly step?: number;
  readonly id?: string;
  readonly role?: 'display' | 'body' | 'meta';
  readonly lines?: number;
  readonly style?: Style;
  readonly ink?: Extract<RunKey, 'red'>;
  /** The face's weight where the site sets one on the line (a bold prompt, a rail index). */
  readonly weight?: number;
  /** The line's pitch as a share of the size, where the site leads a line off the scale. */
  readonly lead?: number;
}

export const paragraph = (t: Theme, copy: string, props: ParagraphProps = {}): TextElement => {
  const step = props.step ?? 0;
  const font = t.font(step, props.role ?? 'body', props.weight);
  return text(
    runsOf(copy, font, props.ink ?? 'body'),
    {
      lineHeight: props.lead !== undefined ? props.lead * font.sizePx : t.lineHeight(font),
      ...(props.lines !== undefined ? { lines: props.lines } : {}),
      style: { maxWidth: t.measure(step), ...props.style },
    },
    props.id !== undefined ? { id: props.id } : {}
  );
};

/**
 * A headline whose last words the site sets in the red (`.headline` with its
 * `.red` span: the desks' accents, the colophon's second line, the locality
 * desk's town): the lead in the glyph ink, a space, the accent in the drum.
 */
export const accented = (
  t: Theme,
  lead: string,
  accent: string,
  props: HeadingProps
): TextElement => {
  const font = t.font(props.step, props.role ?? 'display');
  return text(
    [...runsOf(lead, font), { text: ` ${accent}`, font, key: 'red' }],
    {
      lineHeight: t.lineHeight(font, 'tight'),
      balance: BALANCE_SHARE,
      ...(props.lines !== undefined ? { lines: props.lines } : {}),
      style: { maxWidth: t.measure(props.step), ...props.style },
    },
    props.id !== undefined ? { id: props.id } : {}
  );
};

/** The site's kicker square (`.kickerTick`): its side in ems of the kicker. */
const KICKER_TICK_EM = 0.7;

export interface KickerProps {
  readonly id?: string;
  readonly step?: number;
  /** The site's red square before the words (the desks, the locality desk, the colophon). */
  readonly tick?: boolean;
}

/**
 * A kicker: the section's small line in the meta face, in the red as the
 * site sets `.kicker`, with its square where the site prints one.
 */
export const kicker = (t: Theme, copy: string, props: KickerProps = {}): Element => {
  const step = props.step ?? 0;
  const font = t.font(step, 'meta');
  const words = text(
    runsOf(copy, font, 'red'),
    { lineHeight: t.lineHeight(font), style: { shrink: 1 } },
    props.id !== undefined && !props.tick ? { id: props.id } : {}
  );
  if (!props.tick) return words;
  const side = font.sizePx * KICKER_TICK_EM;
  return row(
    { align: 'center', gap: t.space(2) },
    [filled('red', { width: side, height: side, shrink: 0 }, []), words],
    props.id !== undefined ? { id: props.id } : {}
  );
};

/** A rule across its parent, in the glyph ink. */
export const rule = (t: Theme, kind: keyof typeof press.rules, style: Style = {}): BoxElement =>
  box({ height: t.rule(kind), alignSelf: 'stretch', ...style }, [], { meta: { role: 'rule' } });

const PERCENT = 100;

/** A result bar of `share` of its parent's width, in the layout ink. */
export const bar = (t: Theme, share: number, style: Style = {}): BoxElement =>
  box(
    {
      height: t.space(2),
      width: `${Math.round(Math.min(1, Math.max(0, share)) * PERCENT)}%`,
      ...style,
    },
    [],
    {
      meta: { role: 'bar' },
    }
  );

/** A mark's side, in ems of the step it sits beside. */
const MARK_EM = 1;

export const mark = (t: Theme, symbol: AnswerSymbol, step = 0): BoxElement => {
  const side = t.font(step).sizePx * MARK_EM;
  return box({ width: side, height: side, shrink: 0 }, [], { meta: { role: 'mark', symbol } });
};

/**
 * A hover as a component states it: the site's rule with its underline in
 * ems of the label (`text-decoration-thickness: 0.08em`) or as a rule kind
 * (a coloured `border-block-end`), resolved to model px by the label's font.
 */
export interface HoverSpec {
  readonly fill?: Hover['fill'];
  readonly ink?: StateInk;
  readonly underline?:
    | { readonly em: number; readonly ink?: StateInk }
    | { readonly rule: keyof typeof press.rules; readonly ink?: StateInk };
  readonly edge?: {
    readonly rule: keyof typeof press.rules;
    readonly ink: StateInk;
    readonly side?: EdgeSide;
  };
}

const hoverOf = (t: Theme, font: FontSpec, spec: HoverSpec): Hover => ({
  ...(spec.fill ? { fill: spec.fill } : {}),
  ...(spec.ink ? { ink: spec.ink } : {}),
  ...(spec.underline
    ? {
        underline: {
          weight:
            'em' in spec.underline ? font.sizePx * spec.underline.em : t.rule(spec.underline.rule),
          ...(spec.underline.ink ? { ink: spec.underline.ink } : {}),
        },
      }
    : {}),
  ...(spec.edge
    ? {
        edge: {
          weight: t.rule(spec.edge.rule),
          ink: spec.edge.ink,
          ...(spec.edge.side ? { side: spec.edge.side } : {}),
        },
      }
    : {}),
});

export interface ChoiceProps {
  readonly id: string;
  readonly target: Target;
  /** The site's hover on this choice, painted after the dwell (§13.5). */
  readonly hover?: HoverSpec;
  /** What it prints at rest that a state restyles: a standing underline, a bottom rule. */
  readonly rest?: HoverSpec;
  /** The site's `:active` on this choice, posed by the presenter (docs/RTD_ANIMATION.md §2). */
  readonly press?: Press;
  readonly step?: number;
  readonly role?: 'display' | 'body' | 'meta';
  /** An answer's mark; a link carries none. */
  readonly symbol?: AnswerSymbol;
  readonly style?: Style;
  readonly ink?: Extract<RunKey, 'red'>;
  readonly weight?: number;
  /** The label's face outright, where the site sizes it fluidly rather than on the scale. */
  readonly font?: FontSpec;
  /** The label's pitch as a share of its size, where the site leads it off the scale. */
  readonly lead?: number;
}

/** A hit target: a label and, for an answer, its mark. */
export const choice = (t: Theme, label: string, props: ChoiceProps): BoxElement => {
  const step = props.step ?? 0;
  const font = props.font ?? t.font(step, props.role ?? 'body', props.weight);
  const children: Element[] = [
    ...(props.symbol !== undefined ? [mark(t, props.symbol, step)] : []),
    text(runsOf(label, font, props.ink ?? 'body'), {
      lineHeight: props.lead !== undefined ? props.lead * font.sizePx : t.lineHeight(font),
      style: { shrink: 1 },
    }),
  ];
  return row({ align: 'center', gap: t.space(3), ...props.style }, children, {
    id: props.id,
    meta: {
      role: 'choice',
      target: props.target,
      ...(props.hover || props.rest
        ? {
            states: {
              ...(props.hover ? { hover: hoverOf(t, font, props.hover) } : {}),
              ...(props.rest ? { rest: hoverOf(t, font, props.rest) } : {}),
            },
          }
        : {}),
      ...(props.press ? { press: props.press } : {}),
    },
  });
};

export const spacer = (px: number): BoxElement => box({ height: px }, []);

/** The site's red button (`NewsButton` `.red.md`): the display face at this weight. */
const DOOR_WEIGHT = 800;

/** The site's button variants: a red or ink knockout, or the ink's rule around paper. */
export type DoorVariant = 'red' | 'ink' | 'outline';

/** The site's button hover (`NewsButton.module.css`): each variant fills with the other ink, its label to paper. */
const DOOR_HOVER: Record<DoorVariant, StateInk> = { red: 'ink', ink: 'red', outline: 'ink' };
/** The site's button press (`NewsButton.module.css` `.btn:active`, `translateY(1px)`): down by the hair rule. */
const DOOR_PRESS: Press = { move: { rule: 'hair' } };

export interface DoorProps {
  readonly id: string;
  readonly target: Target;
  readonly step?: number;
  readonly variant?: DoorVariant;
  /** Across its parent (`justify-items: stretch`), the label centred. */
  readonly stretch?: boolean;
  /** The label's face: the display face (`NewsButton`) or the meta face (a chapter's `.cta`). */
  readonly face?: 'display' | 'meta';
  /** The knockout's padding where the site sets it in ems of the label rather than the spacing scale. */
  readonly padding?: { readonly vertical: number; readonly horizontal: number };
}

/**
 * A door: a hit target printed as the site's button (`NewsButton`, md) - a
 * red or ink knockout with its label punched to paper, or the outline with
 * the label in the ink.
 */
export const door = (t: Theme, label: string, props: DoorProps): BoxElement => {
  const font = t.font(props.step ?? 0, props.face ?? 'display', DOOR_WEIGHT);
  const variant = props.variant ?? 'red';
  const padding = props.padding ?? { vertical: t.space(3), horizontal: t.space(6) };
  const label_ = text(runsOf(label, font), {
    lineHeight: t.lineHeight(font),
    textAlign: 'center',
    style: { grow: 1 },
  });
  const face =
    variant === 'outline'
      ? framed(t, 'rule', { padding, grow: 1, justify: 'center' }, [label_])
      : filled(variant, { padding, grow: 1, justify: 'center' }, [label_]);
  return row({ alignSelf: props.stretch ? 'stretch' : 'start' }, [face], {
    id: props.id,
    meta: {
      role: 'choice',
      target: props.target,
      states: { hover: { fill: { ink: DOOR_HOVER[variant] } } },
      press: DOOR_PRESS,
    },
  });
};

/** A frame's name and, where the site rounds it, its radius. */
type Framing = Named & { readonly radius?: number };

const frameMeta = (t: Theme, kind: keyof typeof press.rules, framing: Framing, opaque: boolean) =>
  ({
    role: 'frame',
    weight: t.rule(kind),
    ...(opaque ? { opaque } : {}),
    ...(framing.radius !== undefined ? { radius: framing.radius } : {}),
  }) as const;

const namedOf = ({ id, meta, motion }: Framing): Named => ({
  ...(id !== undefined ? { id } : {}),
  ...(meta !== undefined ? { meta } : {}),
  ...(motion !== undefined ? { motion } : {}),
});

/** A bordered box: the outline is a rule of `kind` in the glyph ink. */
export const framed = (
  t: Theme,
  kind: keyof typeof press.rules,
  style: Style,
  children: readonly Element[],
  framing: Framing = {}
): BoxElement =>
  box(style, children, { ...namedOf(framing), meta: frameMeta(t, kind, framing, false) });

/** A card: a bordered box on its own paper, covering what the field drew under it. */
export const card = (
  t: Theme,
  kind: keyof typeof press.rules,
  style: Style,
  children: readonly Element[],
  framing: Framing = {}
): BoxElement =>
  box(style, children, { ...namedOf(framing), meta: frameMeta(t, kind, framing, true) });

/** A wash of paper under its children, covering what lies beneath it. */
export const ground = (style: Style, children: readonly Element[], named: Named = {}): BoxElement =>
  box(style, children, { ...named, meta: { role: 'paper' } });

/** A sheer paper: the paper laid translucent over what is painted before it, its edges dissolving. */
export const sheer = (
  spec: Sheer,
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement => box(style, children, { ...named, meta: { role: 'paper', sheer: spec } });

/** A filled box: `ink` over its rect (rounded where the site rounds it), its glyphs punched to paper. */
export const filled = (
  ink: 'ink' | 'red',
  style: Style,
  children: readonly Element[],
  framing: Framing = {}
): BoxElement =>
  box(style, children, {
    ...namedOf(framing),
    meta: {
      role: 'fill',
      ink,
      ...(framing.radius !== undefined ? { radius: framing.radius } : {}),
    },
  });

/** The country: the Israel outline fitted to its box, in the layout ink. */
export const country = (style: Style, named: Named = {}): BoxElement =>
  box(style, [], { ...named, meta: { role: 'country' } });

/** A box under the site's opacity `alpha`: printed whole above the veil floor, not at all below it. */
export const veil = (
  alpha: number,
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement => box(style, children, { ...named, meta: { role: 'veil', alpha } });

/** A subtree in the soft or faint ink: a veil at that ink's strength. */
export const inked = (
  ink: Extract<Ink, 'soft' | 'faint'>,
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement =>
  box(style, children, { ...named, meta: { role: 'veil', alpha: inkStrength(ink), ink } });

/** A dot of `side` px in the ink or the red. */
export const dot = (
  side: number,
  ink: 'ink' | 'red',
  style: Style = {},
  named: Omit<Named, 'meta'> = {}
): BoxElement =>
  box({ width: side, height: side, shrink: 0, ...style }, [], {
    ...named,
    meta: { role: 'dot', ink },
  });

/**
 * A ledger instrument `width` px wide, at the instrument box's aspect; live
 * where it is one of the field's glyphs, which keep measuring
 * (docs/RTD_ANIMATION.md §4).
 */
export const instrument = (
  width: number,
  kind: LedgerMarkKind,
  value: number | null,
  style: Style = {},
  { live = false, ...named }: Named & { readonly live?: boolean } = {}
): BoxElement =>
  box({ width, height: (width * MARK_BOX.height) / MARK_BOX.width, shrink: 0, ...style }, [], {
    ...named,
    meta: { role: 'instrument', kind, value, live },
  });

/** A motif plate over its box. */
export const plate = (kind: MotifKind, style: Style, named: Named = {}): BoxElement =>
  box(style, [], { ...named, meta: { role: 'plate', kind } });

/** A picture plate: the image at `src` covering its box. */
export const picture = (src: string, style: Style, named: Named = {}): BoxElement =>
  box(style, [], { ...named, meta: { role: 'picture', src } });

export interface SectionProps {
  readonly id: string;
  readonly surface?: Surface;
  /** A full-height section: `min-height: 100dvh`. */
  readonly full?: boolean;
  readonly frameHeight?: number;
  readonly style?: Style;
  /** Its entrance, where the site reveals it (docs/RTD_ANIMATION.md §4). */
  readonly entrance?: Entrance;
  /** Its handoff, where the sections after it rise over it (docs/RTD_ANIMATION.md §4). */
  readonly handoff?: Handoff;
}

/** A section: the container, the gutter, and its material. */
export const section = (t: Theme, props: SectionProps, children: readonly Element[]): BoxElement =>
  column(
    {
      padding: { horizontal: t.space(6), vertical: t.space(12) },
      maxWidth: t.container,
      alignSelf: 'stretch',
      ...(props.full && props.frameHeight !== undefined ? { minHeight: props.frameHeight } : {}),
      ...props.style,
    },
    children,
    {
      id: props.id,
      meta: { role: 'section', surface: props.surface ?? 'paper' },
      ...(props.entrance || props.handoff
        ? {
            motion: {
              ...(props.entrance ? { entrance: props.entrance } : {}),
              ...(props.handoff ? { handoff: props.handoff } : {}),
            },
          }
        : {}),
    }
  );
