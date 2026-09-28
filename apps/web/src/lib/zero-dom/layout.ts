/**
 * Where one zero-DOM screen's pixels go (docs/ZERO_DOM.md §4): the model frame
 * for a viewport, and the pages a question fills at the model's type size.
 *
 * Pure: no DOM or browser type. Everything is in model px; the display maps
 * model px to viewport px by one uniform scale (`ModelFrame.scale`).
 */

import { ANSWER_SYMBOLS, ZERO_DOM_LIMITS, type AnswerSymbol } from './limits';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The model frame a viewport is drawn at. */
export interface ModelFrame {
  /** Model px per viewport px, both axes. */
  readonly scale: number;
  /** The frame's sides: the latent grid, at most the service's side limit. */
  readonly width: number;
  readonly height: number;
  /** The viewport in model px; the frame past it is padding the display crops. */
  readonly content: { readonly width: number; readonly height: number };
}

const { model, type, layout } = ZERO_DOM_LIMITS;

const toGrid = (side: number) =>
  Math.min(model.maxSide, Math.max(model.minSide, Math.ceil(side / model.grid) * model.grid));

/** The frame whose pixel count is the budget, at the viewport's aspect. */
export function modelFrame(viewportWidth: number, viewportHeight: number): ModelFrame {
  const byBudget = Math.sqrt(model.pixelBudget / (viewportWidth * viewportHeight));
  const scale = Math.min(byBudget, model.maxSide / viewportWidth, model.maxSide / viewportHeight);
  const content = { width: viewportWidth * scale, height: viewportHeight * scale };
  return { scale, width: toGrid(content.width), height: toGrid(content.height), content };
}

/** Text measurement at the surface's type size, injected by the host. */
export interface TypeMetrics {
  /** The font size whose Hebrew ink is the ink floor. */
  readonly fontPx: number;
  readonly width: (text: string) => number;
}

/** One line of text, right-aligned at `right`, sitting on `baseline`, at `scale` times the floor. */
export interface TextLine {
  readonly text: string;
  readonly right: number;
  readonly baseline: number;
  readonly scale: number;
}

export interface AnswerPlace {
  readonly optionId: string;
  readonly symbol: AnswerSymbol;
  /** The answer's whole box: what a press lands on. */
  readonly box: Box;
  readonly mark: Box;
  readonly lines: readonly TextLine[];
}

export interface Page {
  readonly lines: readonly TextLine[];
  readonly answers: readonly AnswerPlace[];
  /** Result bars, drawn in layout ink: the model paints them. */
  readonly bars: readonly Box[];
  /**
   * The day's rail, drawn in glyph ink: printed like the words, never a shape
   * for the model to follow - a line across the frame reads to it as an edge
   * and splits the scene (docs/ZERO_DOM.md §2).
   */
  readonly rail: readonly Box[];
}

export interface AnswerOption {
  readonly id: string;
  readonly label: string;
}

/** A closed ballot's result row: its answer, its printed figure, its share 0-1. */
export interface ResultRow {
  readonly label: string;
  readonly figure: string;
  readonly share: number;
}

/** What one screen says; the layout decides where it goes. */
export interface ScreenContent {
  /** Opens every page of the screen: its place in the day. */
  readonly header: string;
  /** The screen's headline, set at `titleScale` times the floor. */
  readonly title?: string;
  readonly titleScale?: number;
  /** Paragraphs after the title, in order. */
  readonly body: readonly string[];
  readonly answers?: readonly AnswerOption[];
  readonly results?: readonly ResultRow[];
  /** The screen's 1-based place in the day, drawn as the rail over each page. */
  readonly progress?: { readonly at: number; readonly of: number };
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A word wider than the measure, broken between graphemes into pieces that fit. */
function breakWord(word: string, maxWidth: number, width: (text: string) => number): string[] {
  const pieces: string[] = [];
  let piece = '';
  for (const { segment } of graphemes.segment(word)) {
    if (piece && width(piece + segment) > maxWidth) {
      pieces.push(piece);
      piece = segment;
    } else piece += segment;
  }
  if (piece) pieces.push(piece);
  return pieces;
}

/** Greedy word wrap; a word wider than the measure is broken between graphemes. */
export function wrap(text: string, maxWidth: number, width: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => (width(word) > maxWidth ? breakWord(word, maxWidth, width) : [word]));
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A screen's content that no page can hold at the type floor. */
export class DoesNotFit extends RangeError {}

interface Grid {
  readonly columns: number;
  readonly panelWidth: number;
  readonly labelWidth: number;
  readonly mark: number;
  /** Every answer's height: the longest label's lines, padded. */
  readonly height: number;
  readonly labels: readonly string[][];
}

/**
 * The answer grid: the most columns in which every answer's longest word fits
 * beside its mark and the common answer height still fits under `room`. Long
 * answers get fewer, wider columns; null when not even one column fits.
 */
function answerGrid(
  options: readonly AnswerOption[],
  inner: number,
  pitch: number,
  gap: number,
  room: number,
  metrics: TypeMetrics
): Grid | null {
  const mark = pitch;
  const pad = (pitch / layout.symbol - pitch) / 2;
  const longest = Math.max(
    ...options.flatMap((option) => option.label.split(/\s+/).map(metrics.width))
  );
  for (let columns = options.length; columns >= 1; columns -= 1) {
    const panelWidth = (inner - (columns - 1) * gap) / columns;
    const labelWidth = panelWidth - mark - gap;
    if (columns > 1 && labelWidth < longest) continue;
    const labels = options.map((option) => wrap(option.label, labelWidth, metrics.width));
    const height = Math.max(...labels.map((label) => label.length)) * pitch + 2 * pad;
    if (height <= room) return { columns, panelWidth, labelWidth, mark, height, labels };
  }
  return null;
}

/**
 * A screen's pages. The header, the body's lines, then answer rows or result
 * rows fill a page in order; what does not fit starts the next page, which
 * opens with the header again. Every answer is placed, in authoring order,
 * right to left, all of one width; none is dropped, shrunk or split across
 * pages. Results print in authoring order too, each with a bar as long as its
 * share - no winner is marked.
 *
 * A headline too tall for a page at its scale sets at the floor. A screen's
 * answers are all in view as early as any setting of it allows: its
 * headline steps down to the floor, and then its body gives way, before either
 * would push an answer a page later - emphasis first, then instructions, never
 * the answers. Among settings that complete the answers equally early, the
 * fuller one is kept.
 */
export function screenPages(
  content: ScreenContent,
  frame: ModelFrame,
  metrics: TypeMetrics
): Page[] {
  const answered = Boolean(content.answers?.length);
  const settings: ScreenContent[] = [
    content,
    { ...content, titleScale: 1 },
    ...(answered ? [{ ...content, titleScale: 1, body: [] }] : []),
  ];
  // A setting no page can hold is passed over; with none left, the refusal stands.
  const set: Page[][] = [];
  let refusal: DoesNotFit | null = null;
  for (const setting of settings) {
    try {
      set.push(setPages(setting, frame, metrics));
    } catch (error) {
      if (!(error instanceof DoesNotFit)) throw error;
      refusal ??= error;
    }
  }
  if (!set.length) throw refusal ?? new DoesNotFit('no setting of the screen fits a page');
  if (!answered) return set[0];
  const complete = (pages: Page[]) =>
    pages.reduce((last, { answers }, at) => (answers.length ? at : last), -1);
  const earliest = Math.min(...set.map(complete));
  return set.find((pages) => complete(pages) === earliest) ?? set[0];
}

function setPages(content: ScreenContent, frame: ModelFrame, metrics: TypeMetrics): Page[] {
  const options = content.answers ?? [];
  if (options.length > ANSWER_SYMBOLS.length) {
    throw new RangeError(`a ballot has at most ${ANSWER_SYMBOLS.length} answers on this surface`);
  }
  const ink = type.inkFloor;
  const pitch = ink * type.leading;
  const margin = ink * layout.margin;
  const gap = ink * layout.gap;
  const right = frame.content.width - margin;
  const inner = frame.content.width - 2 * margin;
  const bottom = frame.content.height - margin;
  // The baseline sits one ink height below the line's top, centred in its pitch.
  const baselineIn = (pitch + ink) / 2;

  // The rail: a track across the measure, filled from the reading side as far
  // as the screen's place in the day.
  const rail: Box[] = [];
  if (content.progress) {
    const { at, of } = content.progress;
    const fill = ink * layout.rail.fill;
    const track = ink * layout.rail.track;
    const width = inner * Math.min(1, Math.max(0, at / Math.max(1, of)));
    rail.push({ x: margin, y: margin + (fill - track) / 2, width: inner, height: track });
    if (width > 0) rail.push({ x: right - width, y: margin, width, height: fill });
  }
  const top = rail.length ? margin + ink * layout.rail.fill + gap : margin;

  const pages: Page[] = [];
  let lines: TextLine[] = [];
  let answers: AnswerPlace[] = [];
  let bars: Box[] = [];
  let y = top;
  const line = (text: string, scale = 1) => {
    lines.push({ text, right, baseline: y + baselineIn * scale, scale });
    y += pitch * scale;
  };
  const header = wrap(content.header, inner, metrics.width);
  const turn = () => {
    pages.push({ lines, answers, bars, rail });
    lines = [];
    answers = [];
    bars = [];
    y = top;
    header.forEach((text) => line(text));
  };
  /** Room for `height` more, turning the page when this one holds more than its header. */
  const room = (height: number) => {
    if (y + height > bottom && lines.length + answers.length > header.length) turn();
  };

  if (top + (header.length + 1) * pitch > bottom) {
    throw new DoesNotFit('the header leaves no room on a page at the type floor');
  }
  header.forEach((text) => line(text));
  if (content.title) {
    const scale = content.titleScale ?? 1;
    y += gap;
    const scaled = (text: string) => metrics.width(text) * scale;
    for (const text of wrap(content.title, inner, scaled)) {
      room(pitch * scale);
      if (y + pitch * scale > bottom) {
        throw new DoesNotFit('a headline line is taller than a page holds at its scale');
      }
      line(text, scale);
    }
  }
  for (const paragraph of content.body) {
    y += gap;
    for (const text of wrap(paragraph, inner, metrics.width)) {
      room(pitch);
      line(text);
    }
  }

  if (options.length) {
    y += gap;
    const grid = answerGrid(
      options,
      inner,
      pitch,
      gap,
      bottom - margin - header.length * pitch - gap,
      metrics
    );
    if (!grid) throw new DoesNotFit('an answer is taller than a page at the type floor');
    const { height, labels } = grid;
    const panelPad = (pitch / layout.symbol - pitch) / 2;
    labels.forEach((label, index) => {
      const column = index % grid.columns;
      if (column === 0) {
        if (index > 0) y += height + gap;
        room(height);
      }
      const x = right - column * (grid.panelWidth + gap) - grid.panelWidth;
      const markSide = grid.mark * layout.symbol;
      answers.push({
        optionId: options[index].id,
        symbol: ANSWER_SYMBOLS[index],
        box: { x, y, width: grid.panelWidth, height },
        mark: {
          x: x + grid.panelWidth - markSide,
          y: y + panelPad + (pitch - markSide) / 2,
          width: markSide,
          height: markSide,
        },
        lines: label.map((text, at) => ({
          text,
          right: x + grid.panelWidth - grid.mark - gap,
          baseline: y + panelPad + at * pitch + baselineIn,
          scale: 1,
        })),
      });
    });
    y += height + gap;
  }

  for (const result of content.results ?? []) {
    const texts = wrap(`${result.label} · ${result.figure}`, inner, metrics.width);
    const bar = ink * layout.bar;
    room(texts.length * pitch + bar + gap);
    texts.forEach((text) => line(text));
    const width = inner * Math.min(1, Math.max(0, result.share));
    if (width > 0) bars.push({ x: right - width, y, width, height: bar });
    y += bar + gap;
  }

  pages.push({ lines, answers, bars, rail });
  return pages;
}

export interface QuestionContent {
  /** The screen's heading line: the question's place in the day. */
  readonly kicker: string;
  readonly title: string;
  readonly options: readonly AnswerOption[];
}

/** An open question's pages: its place, its title, its answers. */
export const questionPages = (content: QuestionContent, frame: ModelFrame, metrics: TypeMetrics) =>
  screenPages(
    { header: content.kicker, title: content.title, body: [], answers: content.options },
    frame,
    metrics
  );

/** The answer under a point in model px, or null. */
export function answerAt(page: Page, x: number, y: number): AnswerPlace | null {
  return (
    page.answers.find(
      ({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
    ) ?? null
  );
}
