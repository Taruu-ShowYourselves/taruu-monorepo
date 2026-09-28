import { describe, expect, it } from 'vitest';
import {
  answerAt,
  DoesNotFit,
  modelFrame,
  questionPages,
  screenPages,
  wrap,
  type TypeMetrics,
} from './layout';
import { ANSWER_SYMBOLS, VERSIONS, ZERO_DOM_LIMITS } from './limits';

const { model, type } = ZERO_DOM_LIMITS;

/** Every glyph as wide as half the font size: layout arithmetic without a font. */
const metrics: TypeMetrics = { fontPx: 45, width: (text) => text.length * 22.5 };

const options = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `o${index}`, label: `תשובה ${index + 1}` }));

describe('modelFrame', () => {
  it.each([
    [1600, 900],
    [390, 844],
    [1280, 683],
  ])('holds the pixel budget at the viewport aspect for %ix%i', (width, height) => {
    const frame = modelFrame(width, height);
    expect(frame.width % model.grid).toBe(0);
    expect(frame.height % model.grid).toBe(0);
    expect(Math.max(frame.width, frame.height)).toBeLessThanOrEqual(model.maxSide);
    expect(frame.content.width * frame.content.height).toBeLessThanOrEqual(model.pixelBudget + 1);
    expect(frame.width).toBeGreaterThanOrEqual(frame.content.width);
    expect(frame.height).toBeGreaterThanOrEqual(frame.content.height);
    expect(frame.content.width / frame.content.height).toBeCloseTo(width / height, 6);
  });
});

describe('wrap', () => {
  it('breaks between words, and inside a word only when it is wider than the measure', () => {
    expect(wrap('אחת שתיים שלוש', 10 * 22.5, metrics.width)).toEqual(['אחת שתיים', 'שלוש']);
    expect(wrap('ארוכהארוכהארוכה', 5 * 22.5, metrics.width)).toEqual(['ארוכה', 'ארוכה', 'ארוכה']);
  });
});

describe('questionPages', () => {
  const frame = modelFrame(1440, 900);
  const content = (count: number, title = 'צמחים רעילים שתולים על מדרכות ציבוריות') => ({
    kicker: 'שאלה 1 מתוך 12',
    title,
    options: options(count),
  });

  it.each([2, 3, 5, 10])(
    'places all %i answers once, in authoring order, one mark each',
    (count) => {
      const pages = questionPages(content(count), frame, metrics);
      const placed = pages.flatMap((page) => page.answers);
      expect(placed.map((answer) => answer.optionId)).toEqual(options(count).map((o) => o.id));
      expect(placed.map((answer) => answer.symbol)).toEqual(ANSWER_SYMBOLS.slice(0, count));
      const sizes = new Set(placed.map(({ box }) => `${box.width}x${box.height}`));
      expect(sizes.size).toBeLessThanOrEqual(new Set(placed.map(({ box }) => box.height)).size);
      expect(new Set(placed.map(({ box }) => box.width)).size).toBe(1);
    }
  );

  it('keeps every line and answer inside the frame and opens every page with the kicker', () => {
    const long = Array.from({ length: 30 }, (_, index) => `מילה${index}`).join(' ');
    const pages = questionPages(content(10, long), frame, metrics);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.lines[0].text).toBe('שאלה 1 מתוך 12');
      for (const line of page.lines)
        expect(line.baseline).toBeLessThanOrEqual(frame.content.height);
      for (const { box } of page.answers) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(frame.content.height);
      }
    }
  });

  const answersPage = (count: number) => {
    const page = questionPages(content(count), frame, metrics).find(
      ({ answers }) => answers.length
    );
    if (!page) throw new Error('no answers placed');
    return page;
  };

  it('sets each row of answers right to left', () => {
    for (const { answers } of questionPages(content(5), frame, metrics)) {
      for (const y of new Set(answers.map(({ box }) => box.y))) {
        const xs = answers.filter(({ box }) => box.y === y).map(({ box }) => box.x);
        expect([...xs].sort((a, b) => b - a)).toEqual(xs);
      }
    }
  });

  it('wraps a place line wider than the page', () => {
    const narrow = modelFrame(390, 844);
    const kicker = 'שאלה 1 מתוך 12 · רעננה רעננה רעננה';
    const pages = questionPages({ ...content(3), kicker }, narrow, metrics);
    const right = narrow.content.width;
    for (const line of pages[0].lines) {
      expect(metrics.width(line.text)).toBeLessThanOrEqual(line.right);
      expect(line.right).toBeLessThanOrEqual(right);
    }
  });

  it('gives every answer of a ballot one size, whatever its label', () => {
    const uneven = {
      kicker: 'שאלה 1 מתוך 12',
      title: 'שאלה',
      options: [
        { id: 'a', label: 'כן' },
        { id: 'b', label: 'לא' },
        { id: 'c', label: 'רק אם העירייה תפרסם את כל החוזים' },
      ],
    };
    const placed = questionPages(uneven, frame, metrics).flatMap(({ answers }) => answers);
    expect(new Set(placed.map(({ box }) => `${box.width}x${box.height}`)).size).toBe(1);
  });

  it('breaks a word wider than the measure between graphemes', () => {
    const lines = wrap('א'.repeat(30), 10 * 22.5, metrics.width);
    expect(lines.every((line) => metrics.width(line) <= 10 * 22.5)).toBe(true);
    expect(lines.join('')).toBe('א'.repeat(30));
  });

  it('refuses an answer taller than a page instead of cropping it', () => {
    const tall = {
      ...content(2),
      options: [{ id: 'a', label: 'מילה '.repeat(200) }, ...options(1)],
    };
    expect(() => questionPages(tall, modelFrame(390, 844), metrics)).toThrow(DoesNotFit);
  });

  it('refuses a ballot with more answers than neutral marks', () => {
    expect(() => questionPages(content(ANSWER_SYMBOLS.length + 1), frame, metrics)).toThrow(
      RangeError
    );
  });

  it('hit-tests an answer by its box', () => {
    const page = answersPage(3);
    const [first] = page.answers;
    const { box } = first;
    expect(answerAt(page, box.x + box.width / 2, box.y + box.height / 2)).toBe(first);
    expect(answerAt(page, box.x - 1, box.y - type.inkFloor * 10)).toBeNull();
  });
});

describe('screenPages headline', () => {
  const title = Array.from({ length: 12 }, (_, index) => `כותרת${index}`).join(' ');

  it.each(VERSIONS.map(({ id, titleScale }) => [id, titleScale] as const))(
    'sets the %s headline at %f times the floor, inside the frame, at the measure',
    (_, titleScale) => {
      for (const frame of [modelFrame(1440, 900), modelFrame(390, 844)]) {
        const pages = screenPages(
          { header: 'שאלה 1 מתוך 12', title, titleScale, body: [] },
          frame,
          metrics
        );
        const lines = pages.flatMap((page) => page.lines);
        const headline = lines.filter((line) => line.text.startsWith('כותרת'));
        expect(headline.length).toBeGreaterThan(0);
        expect(headline.map((line) => line.text).join(' ')).toBe(title);
        for (const line of headline) {
          expect(line.scale).toBe(titleScale);
          expect(metrics.width(line.text) * line.scale).toBeLessThanOrEqual(frame.content.width);
        }
        for (const line of lines) {
          expect(line.scale).toBeGreaterThanOrEqual(1);
          expect(line.baseline).toBeLessThanOrEqual(frame.content.height);
        }
      }
    }
  );
});

describe('screenPages headline and answers', () => {
  it('sets the headline at the floor rather than part it from its answers', () => {
    const frame = modelFrame(1440, 900);
    const title = Array.from({ length: 4 }, (_, index) => `כותרת${index}`).join(' ');
    const content = { header: 'שאלה 1', title, body: ['מה עמדתך?'], answers: options(3) };
    const floor = screenPages({ ...content, titleScale: 1 }, frame, metrics);
    expect(floor[0].answers.length).toBeGreaterThan(0);
    const large = screenPages({ ...content, titleScale: 3 }, frame, metrics);
    const ends = large.reduce(
      (last, { lines }, at) => (lines.some((line) => line.text.startsWith('כותרת')) ? at : last),
      -1
    );
    expect(large.findIndex(({ answers }) => answers.length > 0)).toBe(ends);
  });

  it('lets the body give way before the answers move a page later', () => {
    const frame = modelFrame(1440, 900);
    const body = [Array.from({ length: 30 }, (_, index) => `מילה${index}`).join(' ')];
    const content = { header: 'שאלה 1', title: 'קצר', body, answers: options(3) };
    const pages = screenPages(content, frame, metrics);
    expect(pages[0].answers.length).toBeGreaterThan(0);
    expect(pages[0].lines.some(({ text }) => text.startsWith('מילה'))).toBe(false);
  });

  it('shows every answer of a phone ballot on one page with its question', () => {
    const pages = screenPages(
      {
        header: 'שאלה 1 מתוך 12 · נסגר בעוד 16 שעות',
        title: 'צמחים רעילים שתולים על מדרכות ציבוריות',
        titleScale: 1.5,
        body: ['תושבים העלו את זה. מה עמדתך?'],
        answers: options(3),
      },
      modelFrame(390, 844),
      metrics
    );
    const holding = pages.filter(({ answers }) => answers.length);
    expect(holding).toHaveLength(1);
    expect(holding[0].answers).toHaveLength(3);
  });

  it('keeps a large headline when its answers still share its page', () => {
    const pages = screenPages(
      { header: 'שאלה 1', title: 'קצר', titleScale: 1.5, body: [], answers: options(2) },
      modelFrame(1440, 900),
      metrics
    );
    expect(pages).toHaveLength(1);
    expect(pages[0].lines.find(({ text }) => text === 'קצר')?.scale).toBe(1.5);
  });
});

describe('screenPages rail', () => {
  const { layout } = ZERO_DOM_LIMITS;

  it.each([
    [1, 12],
    [6, 12],
    [12, 12],
  ])('fills %i of %i from the reading side, over every page, above the header', (at, of) => {
    const frame = modelFrame(390, 844);
    const long = Array.from({ length: 40 }, (_, index) => `מילה${index}`).join(' ');
    const pages = screenPages(
      { header: 'שאלה', body: [long], progress: { at, of } },
      frame,
      metrics
    );
    expect(pages.length).toBeGreaterThan(1);
    const margin = type.inkFloor * layout.margin;
    const inner = frame.content.width - 2 * margin;
    for (const page of pages) {
      const [track, fill] = page.rail;
      expect(track).toMatchObject({ x: margin, width: inner });
      expect(fill.x + fill.width).toBeCloseTo(frame.content.width - margin, 6);
      expect(fill.width).toBeCloseTo((inner * at) / of, 6);
      const railEnds = Math.max(track.y + track.height, fill.y + fill.height);
      expect(page.lines[0].baseline - type.inkFloor).toBeGreaterThan(railEnds);
    }
  });

  it('draws no rail without a place in the day', () => {
    const [page] = screenPages({ header: 'שאלה', body: ['קצר'] }, modelFrame(1440, 900), metrics);
    expect(page.rail).toEqual([]);
  });
});

describe('screenPages on a short frame', () => {
  // Wide enough that the service's longest side sets the scale: 128 model px
  // tall at 1200 x 200, 153.6 at 1200 x 240 - a floor headline fits, a 1.5 one does not.
  const frame = modelFrame(1200, 240);

  it('refuses a screen whose headline fits no page even at the floor', () => {
    expect(() =>
      screenPages(
        { header: 'שאלה', title: 'כותרת', titleScale: 1.5, body: [] },
        modelFrame(1200, 200),
        metrics
      )
    ).toThrow(DoesNotFit);
  });

  it('sets a headline too tall for its scale at the floor', () => {
    const pages = screenPages(
      { header: 'שאלה', title: 'כותרת', titleScale: 1.5, body: [] },
      frame,
      metrics
    );
    for (const page of pages) {
      for (const line of page.lines) {
        expect(line.baseline).toBeLessThanOrEqual(frame.content.height);
      }
    }
    const headline = pages.flatMap(({ lines }) => lines).find(({ text }) => text === 'כותרת');
    expect(headline?.scale).toBe(1);
  });
});
