import { describe, expect, it } from 'vitest';
import { layoutParagraph, type Run } from './lines';
import { tableMeasurer } from './measure';
import { visualRuns } from './bidi';

/** Every letter half an em, a space a quarter: widths are arithmetic. */
const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const font = { family: 'Heebo', weight: 400, sizePx: 10 };
const run = (text: string, key = 'body'): Run => ({ text, font, key });

describe('visual runs', () => {
  it('keeps a Hebrew line as one right-to-left run', () => {
    expect(visualRuns('שלום עולם', 'rtl')).toEqual([{ start: 0, end: 9, level: 1 }]);
  });

  it('places embedded Latin in reading order inside a Hebrew line', () => {
    const text = 'דסק THE KNESSET כאן';
    const runs = visualRuns(text, 'rtl');
    // Visually left to right: the last Hebrew word, the Latin, the first Hebrew
    // word; a space between scripts takes the paragraph's level.
    expect(runs.map((r) => text.slice(r.start, r.end))).toEqual([' כאן', 'THE KNESSET', 'דסק ']);
    expect(runs.map((r) => r.level % 2)).toEqual([1, 0, 1]);
  });
});

describe('a paragraph', () => {
  it('fills lines greedily at UAX 14 opportunities', () => {
    // "aaaa bbbb cccc": 4 letters = 20px, a space 2.5px.
    const lines = layoutParagraph(
      [run('aaaa bbbb cccc')],
      { direction: 'ltr', maxWidth: 45 },
      measurer
    );
    expect(lines.map((l) => l.runs.map((r) => r.text).join(''))).toEqual(['aaaa bbbb', 'cccc']);
    expect(lines[0]!.width).toBe(42.5);
  });

  it('breaks a word wider than the measure between graphemes', () => {
    const lines = layoutParagraph([run('abcdefgh')], { direction: 'ltr', maxWidth: 15 }, measurer);
    expect(lines.map((l) => l.runs[0]!.text)).toEqual(['abc', 'def', 'gh']);
  });

  it('honours a hard break', () => {
    const lines = layoutParagraph([run('ab\ncd')], { direction: 'ltr', maxWidth: 100 }, measurer);
    expect(lines.map((l) => l.runs.map((r) => r.text).join(''))).toEqual(['ab', 'cd']);
  });

  it('places a styled run at its visual place in a Hebrew line', () => {
    const lines = layoutParagraph(
      [run('רוב '), run('אזרחי', 'stress'), run(' בונה מנדט')],
      { direction: 'rtl', maxWidth: 1000 },
      measurer
    );
    const [line] = lines;
    expect(line!.runs.map((r) => [r.key, r.text])).toEqual([
      ['body', ' בונה מנדט'],
      ['stress', 'אזרחי'],
      ['body', 'רוב '],
    ]);
    // Runs sit left to right without gaps.
    line!.runs.reduce((x, r) => {
      expect(r.x).toBeCloseTo(x);
      return x + r.width;
    }, 0);
  });

  it('clamps to a line count and ends with an ellipsis that fits', () => {
    const lines = layoutParagraph(
      [run('aaaa bbbb cccc dddd')],
      { direction: 'ltr', maxWidth: 45, lines: 1 },
      measurer
    );
    expect(lines).toHaveLength(1);
    const text = lines[0]!.runs.map((r) => r.text).join('');
    expect(text.endsWith('…')).toBe(true);
    expect(lines[0]!.width).toBeLessThanOrEqual(45);
  });

  it('balances a headline so the last line is not a widow', () => {
    const text = 'aaaa bbbb cccc dddd eeee';
    const loose = layoutParagraph([run(text)], { direction: 'ltr', maxWidth: 95 }, measurer);
    const balanced = layoutParagraph(
      [run(text)],
      { direction: 'ltr', maxWidth: 95, balance: 0.5 },
      measurer
    );
    expect(loose).toHaveLength(2);
    expect(balanced).toHaveLength(2);
    expect(balanced[1]!.width).toBeGreaterThan(loose[1]!.width);
  });
});
