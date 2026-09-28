/**
 * Paragraph layout without a DOM (docs/REAL_TIME_DIFFUSION_UI.md §5): styled
 * runs -> lines of placed runs. Greedy fill over UAX #14 opportunities, a word
 * wider than the measure broken between graphemes, a clamp that ends the last
 * line with an ellipsis, balance for headlines. Pure; measurement is injected.
 */

import { visualRuns, type Direction } from './bidi';
import { breakOpportunities, trimEnd } from './breaks';
import type { FontSpec } from './font';
import type { Measurer } from './measure';

/** A run of one style in a paragraph; `key` is the style's name, opaque here. */
export interface Run<Key = string> {
  readonly text: string;
  readonly font: FontSpec;
  readonly key: Key;
}

/** A run as it sits on a line: `x` from the line's visual left, in px. */
export interface PlacedRun<Key = string> extends Run<Key> {
  readonly x: number;
  readonly width: number;
  /** Odd: drawn right to left. */
  readonly level: number;
}

export interface Line<Key = string> {
  readonly runs: readonly PlacedRun<Key>[];
  readonly width: number;
  /** The paragraph's logical range this line holds. */
  readonly start: number;
  readonly end: number;
}

export interface ParagraphOptions {
  readonly direction: Direction;
  readonly maxWidth: number;
  /** At most this many lines; the last ends with `ellipsis`. */
  readonly lines?: number;
  readonly ellipsis?: string;
  /**
   * Headline balance: the narrowest measure that keeps the line count, so the
   * last line is no shorter than `balance` of the first.
   */
  readonly balance?: number;
}

export const ELLIPSIS = '…';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

interface Flat<Key> {
  readonly text: string;
  /** Each UTF-16 unit's run. */
  readonly runOf: readonly number[];
  readonly runs: readonly Run<Key>[];
  readonly first: Run<Key>;
}

const flatten = <Key>(first: Run<Key>, runs: readonly Run<Key>[]): Flat<Key> => ({
  text: runs.map((run) => run.text).join(''),
  runOf: runs.flatMap((run, index) => Array.from<number>({ length: run.text.length }).fill(index)),
  runs,
  first,
});

/** The run a unit belongs to. */
const styleAt = <Key>(flat: Flat<Key>, index: number): Run<Key> =>
  flat.runs[flat.runOf[index] ?? 0] ?? flat.first;

/** The width of a logical range, measured run by run (a browser kerns within a run). */
function rangeWidth<Key>(flat: Flat<Key>, start: number, end: number, measurer: Measurer): number {
  let width = 0;
  let at = start;
  while (at < end) {
    const run = flat.runOf[at];
    if (run === undefined) break;
    let to = at;
    while (to < end && flat.runOf[to] === run) to += 1;
    width += measurer.width(flat.text.slice(at, to), styleAt(flat, at).font);
    at = to;
  }
  return width;
}

/** The end of the longest prefix of [start, end) that fits, at least one grapheme. */
function fitGraphemes<Key>(
  flat: Flat<Key>,
  start: number,
  end: number,
  maxWidth: number,
  measurer: Measurer
): number {
  let fit = start;
  for (const { index, segment } of graphemes.segment(flat.text.slice(start, end))) {
    const to = start + index + segment.length;
    if (fit > start && rangeWidth(flat, start, to, measurer) > maxWidth) break;
    fit = to;
  }
  return fit;
}

/** Logical line ranges by greedy fill. */
function breakLines<Key>(
  flat: Flat<Key>,
  maxWidth: number,
  measurer: Measurer
): { start: number; end: number }[] {
  const lines: { start: number; end: number }[] = [];
  const opportunities = breakOpportunities(flat.text);
  let start = 0;
  let last: number | null = null;
  const width = (end: number) =>
    rangeWidth(flat, start, start + trimEnd(flat.text.slice(start, end)).length, measurer);
  for (const { at, required } of opportunities) {
    if (width(at) > maxWidth) {
      if (last === null) {
        // One piece wider than the measure: break it between graphemes.
        let cut = start;
        while (cut < at && width(at) > maxWidth) {
          cut = fitGraphemes(flat, start, at, maxWidth, measurer);
          if (cut >= at) break;
          lines.push({ start, end: cut });
          start = cut;
        }
        last = null;
        if (required) {
          lines.push({ start, end: at });
          start = at;
        } else last = at;
        continue;
      }
      lines.push({ start, end: last });
      start = last;
      last = null;
      if (width(at) > maxWidth) {
        let cut = start;
        while (cut < at && width(at) > maxWidth) {
          cut = fitGraphemes(flat, start, at, maxWidth, measurer);
          if (cut >= at) break;
          lines.push({ start, end: cut });
          start = cut;
        }
      }
    }
    if (required) {
      lines.push({ start, end: at });
      start = at;
      last = null;
    } else last = at;
  }
  if (start < flat.text.length || lines.length === 0) lines.push({ start, end: flat.text.length });
  return lines;
}

/** A logical range as placed runs in visual order, split at style boundaries. */
function place<Key>(
  flat: Flat<Key>,
  start: number,
  end: number,
  direction: Direction,
  measurer: Measurer
): Line<Key> {
  const placed: PlacedRun<Key>[] = [];
  let x = 0;
  for (const run of visualRuns(flat.text, direction, start, end)) {
    const rtl = run.level % 2 === 1;
    // Split the bidi run at style boundaries, in visual (left-to-right) order.
    const pieces: { start: number; end: number }[] = [];
    let at = run.start;
    while (at < run.end) {
      let to = at;
      while (to < run.end && flat.runOf[to] === flat.runOf[at]) to += 1;
      pieces.push({ start: at, end: to });
      at = to;
    }
    if (rtl) pieces.reverse();
    for (const piece of pieces) {
      const style = styleAt(flat, piece.start);
      const text = flat.text.slice(piece.start, piece.end);
      const width = measurer.width(text, style.font);
      placed.push({ text, font: style.font, key: style.key, x, width, level: run.level });
      x += width;
    }
  }
  return { runs: placed, width: x, start, end };
}

function clampLast<Key>(
  flat: Flat<Key>,
  line: { start: number; end: number },
  maxWidth: number,
  ellipsis: string,
  measurer: Measurer
): { start: number; end: number; ellipsis: string } {
  const { font } = styleAt(flat, Math.max(line.start, line.end - 1));
  const tail = measurer.width(ellipsis, font);
  let end = line.end;
  while (
    end > line.start &&
    rangeWidth(
      flat,
      line.start,
      trimEnd(flat.text.slice(line.start, end)).length + line.start,
      measurer
    ) +
      tail >
      maxWidth
  ) {
    end -= 1;
  }
  return {
    start: line.start,
    end: line.start + trimEnd(flat.text.slice(line.start, end)).length,
    ellipsis,
  };
}

/** A paragraph's lines at a measure. */
export function layoutParagraph<Key>(
  runs: readonly Run<Key>[],
  options: ParagraphOptions,
  measurer: Measurer
): readonly Line<Key>[] {
  const [first] = runs;
  if (!first) return [];
  const flat = flatten(first, runs);
  let ranges = breakLines(flat, options.maxWidth, measurer);
  if (options.balance !== undefined && ranges.length > 1) {
    // The narrowest measure that keeps the line count.
    const count = ranges.length;
    let low = 0;
    let high = options.maxWidth;
    for (let i = 0; i < 12 && high - low > 1; i += 1) {
      const mid = (low + high) / 2;
      const trial = breakLines(flat, mid, measurer);
      if (trial.length === count) {
        high = mid;
        ranges = trial;
      } else low = mid;
    }
  }
  const limit = options.lines ?? Infinity;
  const lines: Line<Key>[] = [];
  ranges.slice(0, limit).forEach((range, index) => {
    const clamped = ranges.length > limit && index === limit - 1;
    const end = range.start + trimEnd(flat.text.slice(range.start, range.end)).length;
    if (!clamped) {
      lines.push(place(flat, range.start, end, options.direction, measurer));
      return;
    }
    const ellipsis = options.ellipsis ?? ELLIPSIS;
    const cut = clampLast(flat, { start: range.start, end }, options.maxWidth, ellipsis, measurer);
    const tailRun = styleAt(flat, Math.max(cut.start, cut.end - 1));
    const withTail: Run<Key>[] = [];
    let at = cut.start;
    while (at < cut.end) {
      const run = flat.runOf[at];
      let to = at;
      while (to < cut.end && flat.runOf[to] === run) to += 1;
      withTail.push({ ...styleAt(flat, at), text: flat.text.slice(at, to) });
      at = to;
    }
    withTail.push({ ...tailRun, text: ellipsis });
    const flatTail = flatten(tailRun, withTail);
    const placed = place(flatTail, 0, flatTail.text.length, options.direction, measurer);
    lines.push({ ...placed, start: cut.start, end: cut.end });
  });
  return lines;
}

/** The widest line. */
export const paragraphWidth = (lines: readonly Line[]): number =>
  lines.reduce((widest, line) => Math.max(widest, line.width), 0);
