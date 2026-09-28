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
  Math.min(model.maxSide, Math.max(model.grid, Math.ceil(side / model.grid) * model.grid));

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

/** One line of text, right-aligned at `right`, sitting on `baseline`. */
export interface TextLine {
  readonly text: string;
  readonly right: number;
  readonly baseline: number;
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
}

export interface QuestionContent {
  /** The screen's heading line: the question's place in the day. */
  readonly kicker: string;
  readonly title: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
}

/** Greedy word wrap; a word wider than the measure keeps a line of its own. */
export function wrap(text: string, maxWidth: number, width: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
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

interface Grid {
  readonly columns: number;
  readonly panelWidth: number;
  readonly labelWidth: number;
  readonly mark: number;
}

/** The most columns in which every answer's longest word still fits beside its mark. */
function answerGrid(
  content: QuestionContent,
  inner: number,
  pitch: number,
  gap: number,
  metrics: TypeMetrics
): Grid {
  const mark = pitch;
  const longest = Math.max(
    ...content.options.flatMap((option) => option.label.split(/\s+/).map(metrics.width))
  );
  const fits = (columns: number) => (inner - (columns - 1) * gap) / columns >= mark + gap + longest;
  const columns = Math.max(
    1,
    [...Array(content.options.length).keys()]
      .map((index) => index + 1)
      .filter(fits)
      .pop() ?? 1
  );
  const panelWidth = (inner - (columns - 1) * gap) / columns;
  return { columns, panelWidth, labelWidth: panelWidth - mark - gap, mark };
}

/**
 * A question's pages. Lines and answer rows fill a page in order; what does
 * not fit starts the next page, which opens with the kicker again. Every answer
 * is placed, in authoring order, right to left, all of one size; none is
 * dropped, shrunk or split across pages.
 */
export function questionPages(
  content: QuestionContent,
  frame: ModelFrame,
  metrics: TypeMetrics
): Page[] {
  if (content.options.length > ANSWER_SYMBOLS.length) {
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

  const grid = answerGrid(content, inner, pitch, gap, metrics);
  const panelPad = (pitch / layout.symbol - pitch) / 2;
  const rows: { lines: string[][]; height: number }[] = [];
  for (let start = 0; start < content.options.length; start += grid.columns) {
    const lines = content.options
      .slice(start, start + grid.columns)
      .map((option) => wrap(option.label, grid.labelWidth, metrics.width));
    const height = Math.max(...lines.map((label) => label.length)) * pitch + 2 * panelPad;
    rows.push({ lines, height });
  }

  const pages: Page[] = [];
  let lines: TextLine[] = [];
  let answers: AnswerPlace[] = [];
  let y = margin;
  const line = (text: string) => {
    lines.push({ text, right, baseline: y + baselineIn });
    y += pitch;
  };
  const kicker = wrap(content.kicker, inner, metrics.width);
  const turn = () => {
    pages.push({ lines, answers });
    lines = [];
    answers = [];
    y = margin;
    kicker.forEach(line);
  };

  kicker.forEach(line);
  for (const text of wrap(content.title, inner, metrics.width)) {
    if (y + pitch > bottom) turn();
    line(text);
  }
  y += gap;
  rows.forEach((row, rowIndex) => {
    if (y + row.height > bottom && answers.length + lines.length > kicker.length) turn();
    row.lines.forEach((label, column) => {
      const index = rowIndex * grid.columns + column;
      const option = content.options[index];
      const x = right - column * (grid.panelWidth + gap) - grid.panelWidth;
      const box = { x, y, width: grid.panelWidth, height: row.height };
      const markSide = grid.mark * layout.symbol;
      const markTop = y + panelPad + (pitch - markSide) / 2;
      answers.push({
        optionId: option.id,
        symbol: ANSWER_SYMBOLS[index],
        box,
        mark: { x: x + grid.panelWidth - markSide, y: markTop, width: markSide, height: markSide },
        lines: label.map((text, at) => ({
          text,
          right: x + grid.panelWidth - grid.mark - gap,
          baseline: y + panelPad + at * pitch + baselineIn,
        })),
      });
    });
    y += row.height + gap;
  });
  pages.push({ lines, answers });
  return pages;
}

/** The answer under a point in model px, or null. */
export function answerAt(page: Page, x: number, y: number): AnswerPlace | null {
  return (
    page.answers.find(
      ({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
    ) ?? null
  );
}
