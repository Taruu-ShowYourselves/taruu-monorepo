/**
 * Element factories and primitives (docs/REAL_TIME_DIFFUSION_UI.md §8):
 * frozen records, typed props, no transform. Every size is the theme's.
 */

import type { MotifKind } from '@sync/civic/press/field';
import { MARK_BOX, type LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import type { BoxElement, Element, Style, TextElement } from '../layout';
import type { FontSpec, Run } from '../text';
import { inkStrength, type AnswerSymbol, type Ink, type press } from '../tokens';
import type { Meta, Target } from './meta';
import type { Theme } from './theme';

/** Style names for runs: the ink they print in and whether they are stressed. */
export type RunKey = 'body' | 'stress' | 'red';

interface Named {
  readonly id?: string;
  readonly meta?: Meta;
}

export const box = (
  style: Style,
  children: readonly Element[] = [],
  named: Named = {}
): BoxElement => Object.freeze({ kind: 'box', style, children, ...named });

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
}

export const heading = (t: Theme, copy: string, props: HeadingProps): TextElement => {
  const font = t.font(props.step, props.role ?? 'display');
  return text(
    runsOf(copy, font),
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
}

export const paragraph = (t: Theme, copy: string, props: ParagraphProps = {}): TextElement => {
  const step = props.step ?? 0;
  const font = t.font(step, props.role ?? 'body');
  return text(
    runsOf(copy, font),
    {
      lineHeight: t.lineHeight(font),
      ...(props.lines !== undefined ? { lines: props.lines } : {}),
      style: { maxWidth: t.measure(step), ...props.style },
    },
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

export interface ChoiceProps {
  readonly id: string;
  readonly target: Target;
  readonly step?: number;
  readonly role?: 'display' | 'body' | 'meta';
  /** An answer's mark; a link carries none. */
  readonly symbol?: AnswerSymbol;
  readonly style?: Style;
}

/** A hit target: a label and, for an answer, its mark. */
export const choice = (t: Theme, label: string, props: ChoiceProps): BoxElement => {
  const step = props.step ?? 0;
  const font = t.font(step, props.role ?? 'body');
  const children: Element[] = [
    ...(props.symbol !== undefined ? [mark(t, props.symbol, step)] : []),
    text(runsOf(label, font), { lineHeight: t.lineHeight(font), style: { shrink: 1 } }),
  ];
  return row({ align: 'center', gap: t.space(3), ...props.style }, children, {
    id: props.id,
    meta: { role: 'choice', target: props.target },
  });
};

export const spacer = (px: number): BoxElement => box({ height: px }, []);

/** A bordered box: the outline is a rule of `kind` in the glyph ink. */
export const framed = (
  t: Theme,
  kind: keyof typeof press.rules,
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement => box(style, children, { ...named, meta: { role: 'frame', weight: t.rule(kind) } });

/** A card: a bordered box on its own paper, covering what the field drew under it. */
export const card = (
  t: Theme,
  kind: keyof typeof press.rules,
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement =>
  box(style, children, { ...named, meta: { role: 'frame', weight: t.rule(kind), opaque: true } });

/** A wash of paper under its children, covering what lies beneath it. */
export const ground = (style: Style, children: readonly Element[], named: Named = {}): BoxElement =>
  box(style, children, { ...named, meta: { role: 'paper' } });

/** A filled box: `ink` over its rect, its glyphs punched to paper. */
export const filled = (
  ink: 'ink' | 'red',
  style: Style,
  children: readonly Element[],
  named: Named = {}
): BoxElement => box(style, children, { ...named, meta: { role: 'fill', ink } });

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
): BoxElement => veil(inkStrength(ink), style, children, named);

/** A dot of `side` px in the ink or the red. */
export const dot = (side: number, ink: 'ink' | 'red', style: Style = {}): BoxElement =>
  box({ width: side, height: side, shrink: 0, ...style }, [], { meta: { role: 'dot', ink } });

/** A ledger instrument `width` px wide, at the instrument box's aspect. */
export const instrument = (
  width: number,
  kind: LedgerMarkKind,
  value: number | null,
  style: Style = {}
): BoxElement =>
  box({ width, height: (width * MARK_BOX.height) / MARK_BOX.width, shrink: 0, ...style }, [], {
    meta: { role: 'instrument', kind, value },
  });

/** A motif plate over its box. */
export const plate = (kind: MotifKind, style: Style, named: Named = {}): BoxElement =>
  box(style, [], { ...named, meta: { role: 'plate', kind } });

export interface SectionProps {
  readonly id: string;
  readonly surface?: 'paper' | 'paper-2' | 'desk' | 'poster' | 'receipt';
  /** A full-height section: `min-height: 100dvh`. */
  readonly full?: boolean;
  readonly frameHeight?: number;
  readonly style?: Style;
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
    { id: props.id, meta: { role: 'section', surface: props.surface ?? 'paper' } }
  );
