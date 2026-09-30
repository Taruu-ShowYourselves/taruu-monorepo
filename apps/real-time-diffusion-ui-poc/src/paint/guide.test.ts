import { press } from '@sync/design-tokens';
import { DESK_FRAME, ISRAEL_OUTLINE } from '@sync/civic/press/israel-map';
import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  accented,
  box,
  card,
  choice,
  column,
  country,
  door,
  dot,
  filled,
  framed,
  ground,
  instrument,
  kicker,
  paragraph,
  picture,
  plate,
  rule,
  runsOf,
  sheer,
  text,
  theme,
  veil,
  withId,
} from '../components';
import { layout, walk } from '../layout';
import { tableMeasurer } from '../text';
import { GLYPH_INK, MARK_INK, PAPER, RED_INK, type DrawContext, type Sheet } from './contract';
import { drawGuide } from './guide';
import { inkRects, inks } from './inked';
import type { Plate } from './pictures';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});

interface Call {
  readonly op: string;
  readonly ink: string;
  readonly composite: string;
  readonly args: readonly unknown[];
}

/** Scratch sheets: each its own recorder, the image a token naming it. */
function sheets(): {
  sheet: (w: number, h: number) => Sheet;
  made: { calls: Call[]; size: number[] }[];
} {
  const made: { calls: Call[]; size: number[] }[] = [];
  return {
    made,
    sheet: (width, height) => {
      const { context, calls } = recorder();
      made.push({ calls, size: [width, height] });
      return { context, image: { sheet: made.length } as unknown as CanvasImageSource };
    },
  };
}

/** A context that remembers what was drawn in which ink, under which composite. */
function recorder(): { context: DrawContext; calls: Call[] } {
  const calls: Call[] = [];
  const state = { fillStyle: '', strokeStyle: '', composite: 'source-over' };
  const record =
    (op: string) =>
    (...args: unknown[]) => {
      calls.push({ op, ink: state.fillStyle, composite: state.composite, args });
    };
  const context = {
    arc: record('arc'),
    beginPath: record('beginPath'),
    clip: record('clip'),
    closePath: record('closePath'),
    fill: record('fill'),
    fillRect: record('fillRect'),
    fillText: record('fillText'),
    lineTo: record('lineTo'),
    moveTo: record('moveTo'),
    stroke: record('stroke'),
    drawImage: record('drawImage'),
    save: record('save'),
    restore: record('restore'),
    translate: record('translate'),
    get globalCompositeOperation() {
      return state.composite as GlobalCompositeOperation;
    },
    set globalCompositeOperation(value: GlobalCompositeOperation) {
      state.composite = value;
    },
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(value: string | CanvasGradient | CanvasPattern) {
      state.fillStyle = typeof value === 'string' ? value : '';
    },
    get strokeStyle() {
      return state.strokeStyle;
    },
    set strokeStyle(value: string | CanvasGradient | CanvasPattern) {
      state.strokeStyle = typeof value === 'string' ? value : '';
    },
    lineWidth: 1,
    lineJoin: 'miter' as CanvasLineJoin,
    font: '',
    direction: 'ltr' as CanvasDirection,
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
  };
  return { context, calls };
}

describe('the guide', () => {
  const t = theme('he', 0.72);
  const page = column({ gap: t.space(4), width: 800 }, [
    paragraph(t, 'רוב *אזרחי* בונה מנדט', { id: 'p' }),
    rule(t, 'rule'),
    choice(t, 'כן', { id: 'yes', target: { kind: 'leaves', path: '/votes/1' }, symbol: 'circle' }),
  ]);

  it('prints words and rules in the glyph ink, stress in the red, marks in the layout ink', () => {
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    const texts = calls.filter((c) => c.op === 'fillText');
    expect(texts.length).toBeGreaterThan(0);
    // The site's `.stress` is its red: the stressed run prints in the drum, the rest in the ink.
    expect(new Set(texts.map((c) => c.ink))).toEqual(new Set([GLYPH_INK, RED_INK]));
    const rects = calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK);
    // The rule alone: a stressed run carries no underline.
    expect(rects.length).toBe(1);
    const strokes = calls.filter((c) => c.op === 'stroke');
    expect(strokes.length).toBe(1);
    expect(calls.find((c) => c.op === 'arc')?.ink).toBe(MARK_INK);
  });

  it('draws only what the frame holds, shifted to the frame', () => {
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    const frame = { x: 0, y: laid.rect.height + 100, width: 800, height: 500 };
    drawGuide(context, laid, frame, {
      measurer,
      direction: 'rtl',
      zoom: t.zoom,
      sheet: sheets().sheet,
    });
    expect(calls.filter((c) => c.op === 'fillText')).toHaveLength(0);
    expect(calls.find((c) => c.op === 'translate')?.args).toEqual([-0, -frame.y]);
  });

  it('starts a Hebrew line at the box edge on the reading side', () => {
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    const p = laid.children[0]!;
    const line = p.lines![0]!;
    const last = line.runs[line.runs.length - 1]!;
    const drawn = calls.filter((c) => c.op === 'fillText').find((c) => c.args[0] === last.text)!;
    // The rightmost run ends at the content box's right edge.
    expect((drawn.args[1] as number) + last.width).toBeCloseTo(p.content.x + p.content.width, 3);
  });

  it('prints a red knockout’s words in the glyph ink over the fill on the ink paper, and still punches an ink fill', () => {
    const font = t.font(0, 'meta');
    const band = filled('red', { padding: t.space(2) }, [
      text(runsOf('ההצבעה פתוחה', font), { lineHeight: t.lineHeight(font) }),
      rule(t, 'hair'),
    ]);
    const field = filled('ink', { padding: t.space(2) }, [
      text(runsOf('כתובת אימייל', font), { lineHeight: t.lineHeight(font) }),
    ]);
    const laid = layout(
      column({ gap: t.space(2), width: 800 }, [band, field]),
      { width: 800, direction: 'rtl' },
      yoga,
      measurer
    );
    const { context } = recorder();
    const scratch = sheets();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: scratch.sheet, paperInk: 'glyph' }
    );
    const [red, ink] = scratch.made;
    // The red fill: its words and its rule multiplied on in the glyph ink (G and B cleared: a glyph on the red).
    const printed = red!.calls.filter(
      (c) => c.op === 'fillText' || (c.op === 'fillRect' && c.ink !== RED_INK)
    );
    expect(printed.length).toBeGreaterThan(0);
    expect(printed.every((c) => c.composite === 'multiply' && c.ink === GLYPH_INK)).toBe(true);
    // The ink fill still punches its label to the paper - the ink paper itself.
    const punched = ink!.calls.filter((c) => c.op === 'fillText');
    expect(punched.every((c) => c.composite === 'destination-out' && c.ink === PAPER)).toBe(true);
  });

  it('prints a red run in the drum, a frame as four rules, and a knockout on a scratch sheet', () => {
    const font = t.font(0, 'meta');
    const chip = framed(t, 'hair', { padding: t.space(2) }, [
      text(runsOf('כבוי', font), { lineHeight: t.lineHeight(font) }),
    ]);
    const pressed = filled('ink', { padding: t.space(2) }, [
      text(runsOf('דפוס ריסו', font), { lineHeight: t.lineHeight(font) }),
      rule(t, 'hair'),
    ]);
    const kicker = text(runsOf('עיצוב חי', font, 'red'), { lineHeight: t.lineHeight(font) });
    const laid = layout(
      column({ gap: t.space(2), width: 800 }, [kicker, chip, pressed]),
      { width: 800, direction: 'rtl' },
      yoga,
      measurer
    );
    const { context, calls } = recorder();
    const scratch = sheets();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: scratch.sheet }
    );
    const texts = calls.filter((c) => c.op === 'fillText');
    // The kicker in the red, the chip's label in the glyph ink; the knockout's words are not on the guide.
    expect(texts.map((c) => [c.args[0], c.ink])).toEqual([
      ['עיצוב חי', RED_INK],
      ['כבוי', GLYPH_INK],
    ]);
    const chipBox = laid.children[1]!.rect;
    const edges = calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK);
    expect(edges).toHaveLength(4);
    expect(edges[0]!.args).toEqual([chipBox.x, chipBox.y, chipBox.width, t.rule('hair')]);
    // One sheet the size of the fill: the fill under source-over, the words
    // and the rule punched under destination-out, the sheet laid on the guide.
    const pressedBox = laid.children[2]!.rect;
    expect(scratch.made).toHaveLength(1);
    const sheet = scratch.made[0]!;
    expect(sheet.size).toEqual([Math.ceil(pressedBox.width), Math.ceil(pressedBox.height)]);
    expect(sheet.calls.find((c) => c.op === 'fillRect')).toMatchObject({
      ink: GLYPH_INK,
      composite: 'source-over',
      args: [0, 0, pressedBox.width, pressedBox.height],
    });
    const punched = sheet.calls.filter(
      (c) => c.composite === 'destination-out' && (c.op === 'fillText' || c.op === 'fillRect')
    );
    expect(punched.filter((c) => c.op === 'fillText').map((c) => c.args[0])).toEqual(['דפוס ריסו']);
    expect(punched.filter((c) => c.op === 'fillRect')).toHaveLength(1);
    expect(new Set(punched.map((c) => c.ink))).toEqual(new Set([PAPER]));
    const laidOn = calls.find((c) => c.op === 'drawImage')!;
    expect(laidOn.composite).toBe('multiply');
    expect(laidOn.args).toEqual([{ sheet: 1 }, pressedBox.x, pressedBox.y]);
  });

  it('prints a kicker with its square, an accented headline and a door in the red drum', () => {
    const page = column({ gap: t.space(2), width: 800 }, [
      kicker(t, 'המהדורה המקומית', { tick: true, id: 'kicker' }),
      accented(t, 'על סדר היום', 'בכנסת.', { step: 3, id: 'head' }),
      door(t, 'להתחבר ולהצביע', { id: 'door', target: { kind: 'leaves', path: 'sign-up' } }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    const scratch = sheets();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: scratch.sheet }
    );
    // The kicker's words in the red, the headline's lead in the ink and its accent in the red.
    const inkOf = new Map(calls.filter((c) => c.op === 'fillText').map((c) => [c.args[0], c.ink]));
    expect(inkOf).toEqual(
      new Map([
        ['המהדורה המקומית', RED_INK],
        ['על סדר היום', GLYPH_INK],
        [' בכנסת.', RED_INK],
      ])
    );
    // Two scratch sheets: the square (a red fill, nothing punched) and the door (its label punched to paper).
    expect(scratch.made).toHaveLength(2);
    const [tick, doorSheet] = scratch.made;
    const kickerFont = t.font(0, 'meta');
    const tickBox = laid.children[0]!.children[0]!.rect;
    expect(tickBox.width).toBeCloseTo(kickerFont.sizePx * 0.7, -1);
    expect(tick!.size).toEqual([Math.ceil(tickBox.width), Math.ceil(tickBox.height)]);
    expect(tick!.calls.filter((c) => c.op === 'fillRect').map((c) => c.ink)).toEqual([RED_INK]);
    expect(tick!.calls.filter((c) => c.op === 'fillText')).toHaveLength(0);
    expect(doorSheet!.calls.find((c) => c.op === 'fillRect')).toMatchObject({
      ink: RED_INK,
      composite: 'source-over',
    });
    expect(
      doorSheet!.calls
        .filter((c) => c.op === 'fillText' && c.composite === 'destination-out')
        .map((c) => [c.args[0], c.ink])
    ).toEqual([['להתחבר ולהצביע', PAPER]]);
  });

  it('prints a veiled subtree whole above the floor, nested veils on their own share, and none below it; instruments and plates in the glyph ink', () => {
    const font = t.font(0, 'meta');
    const page = column({ width: 800 }, [
      veil(0.6, {}, [
        text(runsOf('רשויות', font), { lineHeight: t.lineHeight(font) }),
        instrument(96, 'bars', 207),
        dot(12, 'red'),
      ]),
      veil(0.6, {}, [
        veil(0.6, {}, [text(runsOf('תווית', font), { lineHeight: t.lineHeight(font) })]),
        veil(0.3, {}, [text(runsOf('אבק', font), { lineHeight: t.lineHeight(font) })]),
      ]),
      plate('map', { width: 200, height: 100 }),
      plate('statute', { width: 200, height: 100 }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    // The label at the full glyph ink; a nested veil above the floor prints, one below it not - each on its own share.
    const texts = calls.filter((c) => c.op === 'fillText');
    expect(texts.map((c) => [c.args[0], c.ink])).toEqual([
      ['רשויות', GLYPH_INK],
      ['תווית', GLYPH_INK],
    ]);
    // The bars: seven filled rects in the glyph ink, each at full ink.
    const bars = calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK);
    expect(bars.length).toBeGreaterThanOrEqual(7);
    // The pin: one arc filled in the red.
    expect(calls.find((c) => c.op === 'fill')?.ink).toBe(RED_INK);
    // The map plate is cut before its grid; the statute's lines are rects in the glyph ink.
    const clipAt = calls.findIndex((c) => c.op === 'clip');
    expect(clipAt).toBeGreaterThan(-1);
    const lines = calls.filter(
      (c, index) => index > clipAt && c.op === 'fillRect' && c.ink === GLYPH_INK
    );
    expect(lines.length).toBeGreaterThan(8);
  });

  it("rounds a frame the site rounds: the card's paper as a filled path, its outline as one stroke, a pill held to its height", () => {
    const font = t.font(0, 'meta');
    const page = column({ width: 800, gap: t.space(2) }, [
      card(
        t,
        'rule',
        { padding: t.space(4) },
        [text(runsOf('לוח', font), { lineHeight: t.lineHeight(font) })],
        {
          radius: t.radius('card'),
        }
      ),
      framed(
        t,
        'hair',
        { padding: t.space(2), alignSelf: 'start' },
        [text(runsOf('חיפה', font), { lineHeight: t.lineHeight(font) })],
        {
          radius: t.radius('pill'),
        }
      ),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    // The card's paper is a path filled under source-over, not a rect; the page's cover stays a rect.
    const covers = calls.filter(
      (c) =>
        (c.op === 'fillRect' || c.op === 'fill') && c.ink === PAPER && c.composite === 'source-over'
    );
    expect(covers.map((c) => c.op)).toEqual(['fillRect', 'fill']);
    // Two strokes in the glyph ink, one per rounded frame; no rule rects for them.
    const strokes = calls.filter((c) => c.op === 'stroke');
    expect(strokes).toHaveLength(2);
    expect(calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK)).toHaveLength(0);
    // The pill's corner arcs use half its height, not the token's 9999.
    const pill = laid.children[1]!.rect;
    const arcs = calls.filter((c) => c.op === 'arc');
    const pillArcs = arcs.slice(-4);
    expect(new Set(pillArcs.map((c) => Math.round((c.args[2] as number) * 100) / 100))).toEqual(
      new Set([Math.round(((pill.height - t.rule('hair')) / 2) * 100) / 100])
    );
  });

  it('lays a picture plate over its box from the covering crop, and a hatch block without it', () => {
    const page = column({ width: 800 }, [
      picture('/press/routes/a.webp', { width: 600, height: 150 }),
      picture('/press/routes/missing.webp', { width: 600, height: 150 }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const plate = { width: 1200, height: 896 } as unknown as Plate;
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      {
        measurer,
        direction: 'rtl',
        zoom: t.zoom,
        sheet: sheets().sheet,
        pictures: new Map([['/press/routes/a.webp', plate]]),
      }
    );
    const box = laid.children[0]!.rect;
    const drawn = calls.filter((c) => c.op === 'drawImage');
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.args).toEqual([plate, 0, 298, 1200, 300, box.x, box.y, box.width, box.height]);
    expect(drawn[0]!.composite).toBe('multiply');
    // The missing plate prints as the statute's set lines in the glyph ink, inside its own box.
    const second = laid.children[1]!.rect;
    const lines = calls.filter(
      (c) =>
        c.op === 'fillRect' &&
        c.ink === GLYPH_INK &&
        (c.args[1] as number) >= second.y &&
        (c.args[1] as number) < second.y + second.height
    );
    expect(lines.length).toBeGreaterThan(3);
  });

  it('strokes the country through every point of the outline in the layout ink, and fills a rounded pin along its path with the count punched', () => {
    const font = t.font(0, 'meta');
    const pin = filled(
      'red',
      { width: 40, height: 40, align: 'center', justify: 'center' },
      [text(runsOf('7', font), { lineHeight: t.lineHeight(font) })],
      { radius: 20 }
    );
    const laid = layout(
      column({ width: 800 }, [country({ width: 234, height: 694 }), pin]),
      { width: 800, direction: 'rtl' },
      yoga,
      measurer
    );
    const { context, calls } = recorder();
    const scratch = sheets();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: scratch.sheet }
    );
    // One closed stroke: a move, a line to every other point, then the close and the stroke.
    const strokeAt = calls.findIndex((c) => c.op === 'stroke');
    expect(strokeAt).toBeGreaterThan(0);
    const path = calls.slice(0, strokeAt);
    expect(path.filter((c) => c.op === 'moveTo')).toHaveLength(1);
    expect(path.filter((c) => c.op === 'lineTo')).toHaveLength(ISRAEL_OUTLINE.length - 1);
    expect(path.filter((c) => c.op === 'closePath')).toHaveLength(1);
    expect(context.strokeStyle).toBe(MARK_INK);
    // The first point lands at the frame's origin scaled to the box; every point inside the box.
    const countryBox = laid.children[0]!.rect;
    const scale = countryBox.width / DESK_FRAME.width;
    const first = path.find((c) => c.op === 'moveTo')!.args as number[];
    expect(first[0]).toBeCloseTo(
      countryBox.x + (ISRAEL_OUTLINE[0]!.x - DESK_FRAME.minX) * scale,
      5
    );
    for (const c of path.filter((c) => c.op === 'lineTo')) {
      const [x, y] = c.args as number[];
      expect(x).toBeGreaterThanOrEqual(countryBox.x - 1);
      expect(x).toBeLessThanOrEqual(countryBox.x + countryBox.width + 1);
      expect(y).toBeGreaterThanOrEqual(countryBox.y - 1);
      expect(y).toBeLessThanOrEqual(countryBox.y + countryBox.height + 1);
    }
    // The pin's sheet is filled along a rounded path (four arcs), not a rect; its count punched.
    expect(scratch.made).toHaveLength(1);
    const sheet = scratch.made[0]!;
    expect(
      sheet.calls.filter((c) => c.op === 'fillRect' && c.composite === 'source-over')
    ).toHaveLength(0);
    expect(sheet.calls.filter((c) => c.op === 'arc' && c.composite === 'source-over')).toHaveLength(
      4
    );
    expect(sheet.calls.find((c) => c.op === 'fill')).toMatchObject({
      ink: RED_INK,
      composite: 'source-over',
    });
    expect(
      sheet.calls.filter((c) => c.op === 'fillText' && c.composite === 'destination-out')
    ).toHaveLength(1);
  });

  it('prints the hovered choice in its hover - a fill with its label punched, an ink with an underline, an edge rule - and the rest at rest', () => {
    const font = t.font(0, 'meta');
    const page = column({ gap: t.space(4), width: 800 }, [
      choice(t, 'כן', {
        id: 'answer',
        target: { kind: 'leaves', path: '/votes/1' },
        hover: { fill: { ink: 'ink' } },
      }),
      choice(t, 'לנושא', {
        id: 'link',
        target: { kind: 'leaves', path: '/votes/1' },
        role: 'meta',
        hover: { ink: 'red', underline: { em: 0.08 } },
      }),
      choice(t, 'שורה', {
        id: 'row',
        target: { kind: 'leaves', path: '/votes/1' },
        hover: { edge: { rule: 'heavy', ink: 'red' } },
      }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const frame = { x: 0, y: 0, width: 800, height: 2000 };
    const paint = { measurer, direction: 'rtl' as const, zoom: t.zoom, sheet: sheets().sheet };
    const texts = (calls: Call[]) =>
      calls.filter((c) => c.op === 'fillText').map((c) => [c.args[0], c.ink]);

    // At rest every label prints in the glyph ink, nothing filled or ruled.
    const rest = recorder();
    drawGuide(rest.context, laid, frame, paint);
    expect(texts(rest.calls)).toEqual([
      ['כן', GLYPH_INK],
      ['לנושא', GLYPH_INK],
      ['שורה', GLYPH_INK],
    ]);
    expect(rest.calls.filter((c) => c.op === 'fillRect' && c.ink !== PAPER)).toHaveLength(0);

    // The answer hovered: a knockout on a scratch sheet, its label punched; the others at rest.
    const scratch = sheets();
    const answer = recorder();
    drawGuide(
      answer.context,
      laid,
      frame,
      { ...paint, sheet: scratch.sheet },
      { painted: { id: 'answer', state: 'hover' } }
    );
    expect(texts(answer.calls)).toEqual([
      ['לנושא', GLYPH_INK],
      ['שורה', GLYPH_INK],
    ]);
    expect(scratch.made).toHaveLength(1);
    expect(scratch.made[0]!.calls.find((c) => c.op === 'fillRect')).toMatchObject({
      ink: GLYPH_INK,
      composite: 'source-over',
    });
    expect(
      scratch.made[0]!.calls.filter((c) => c.op === 'fillText').map((c) => [c.args[0], c.ink])
    ).toEqual([['כן', PAPER]]);

    // The link hovered: its label in the red with an underline of 0.08em under the line.
    const link = recorder();
    drawGuide(link.context, laid, frame, paint, { painted: { id: 'link', state: 'hover' } });
    expect(texts(link.calls)).toEqual([
      ['כן', GLYPH_INK],
      ['לנושא', RED_INK],
      ['שורה', GLYPH_INK],
    ]);
    const linkBox = laid.children[1]!.children[0]!;
    const underline = link.calls.find((c) => c.op === 'fillRect' && c.ink === RED_INK)!;
    const weight = font.sizePx * 0.08;
    expect(underline.args[3]).toBeCloseTo(weight);
    const lineHeight = (linkBox.element as { lineHeight: number }).lineHeight;
    expect(underline.args[1]).toBeCloseTo(linkBox.content.y + lineHeight - weight);
    expect(underline.args[2]).toBeCloseTo(linkBox.lines![0]!.width);

    // The row hovered: a heavy red rule at its start edge (the right, reading right to left).
    const rowHover = recorder();
    drawGuide(rowHover.context, laid, frame, paint, { painted: { id: 'row', state: 'hover' } });
    const rowBox = laid.children[2]!.rect;
    const edge = rowHover.calls.find((c) => c.op === 'fillRect' && c.ink === RED_INK)!;
    expect(edge.args).toEqual([
      rowBox.x + rowBox.width - t.rule('heavy'),
      rowBox.y,
      t.rule('heavy'),
      rowBox.height,
    ]);
    expect(texts(rowHover.calls)[2]).toEqual(['שורה', GLYPH_INK]);

    // The link focused by the keyboard: its hover row, under the site's ring
    // in the glyph ink - the ring's width outside its offset, in site px.
    const focused = recorder();
    drawGuide(focused.context, laid, frame, paint, { painted: { id: 'link', state: 'focus' } });
    expect(texts(focused.calls)[1]).toEqual(['לנושא', RED_INK]);
    const ring = focused.calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK);
    expect(ring).toHaveLength(4);
    const linkRect = laid.children[1]!.rect;
    const out = (press.focus.ring + press.focus.offset) * t.zoom;
    expect(ring[0]!.args).toEqual([
      linkRect.x - out,
      linkRect.y - out,
      linkRect.width + 2 * out,
      press.focus.ring * t.zoom,
    ]);
    // A pointer's hover prints no ring.
    expect(link.calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK)).toHaveLength(0);
  });

  it("prints a choice's rest row at rest, and its state over it: a standing underline, a rule under it", () => {
    const paint = { measurer, direction: 'rtl' as const, zoom: t.zoom, sheet: sheets().sheet };
    const page = column({ width: 800 }, [
      // `.topicLink`: a hair underline in the ink, to the red at the rule's weight on hover.
      choice(t, 'לנושא', {
        id: 'link',
        target: { kind: 'leaves', path: 'x' },
        rest: { underline: { rule: 'hair' } },
        hover: { underline: { rule: 'rule', ink: 'red' } },
      }),
      // `.navButton`: a heavy rule under it, the label and the rule to the red on hover.
      choice(t, 'הבא', {
        id: 'nav',
        target: { kind: 'leaves', path: 'y' },
        rest: { edge: { rule: 'heavy', ink: 'ink', side: 'below' } },
        hover: { ink: 'red', edge: { rule: 'heavy', ink: 'red', side: 'below' } },
      }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const frame = { x: 0, y: 0, width: 800, height: 400 };
    const [link, nav] = laid.children;
    const texts = (calls: Call[]) =>
      calls.filter((c) => c.op === 'fillText').map((c) => [c.args[0], c.ink]);
    const at = recorder();
    drawGuide(at.context, laid, frame, paint);
    const rects = (calls: Call[], ink: string) =>
      calls.filter((c) => c.op === 'fillRect' && c.ink === ink).map((c) => c.args);
    // At rest: the hair underline and the heavy rule under the nav, both in the ink.
    expect(rects(at.calls, GLYPH_INK)).toEqual([
      [expect.any(Number), expect.any(Number), expect.any(Number), t.rule('hair')],
      [
        nav!.rect.x,
        nav!.rect.y + nav!.rect.height - t.rule('heavy'),
        nav!.rect.width,
        t.rule('heavy'),
      ],
    ]);
    expect(rects(at.calls, RED_INK)).toEqual([]);
    // The link hovered: its underline in the red at the rule's weight, its label still ink.
    const hovered = recorder();
    drawGuide(hovered.context, laid, frame, paint, { painted: { id: 'link', state: 'hover' } });
    expect(rects(hovered.calls, RED_INK)).toEqual([
      [expect.any(Number), expect.any(Number), expect.any(Number), t.rule('rule')],
    ]);
    expect(texts(hovered.calls)[0]).toEqual(['לנושא', GLYPH_INK]);
    // The nav hovered: its rule and its label in the red.
    const navHovered = recorder();
    drawGuide(navHovered.context, laid, frame, paint, { painted: { id: 'nav', state: 'hover' } });
    expect(rects(navHovered.calls, RED_INK)).toEqual([
      [
        nav!.rect.x,
        nav!.rect.y + nav!.rect.height - t.rule('heavy'),
        nav!.rect.width,
        t.rule('heavy'),
      ],
    ]);
    expect(texts(navHovered.calls)[1]).toEqual(['הבא', RED_INK]);
    expect(link).toBeDefined();
  });

  it("leaves an entrance's rows unprinted for its before frame, subtree and all", () => {
    const font = t.font(0, 'meta');
    const line = (copy: string) => text(runsOf(copy, font), { lineHeight: t.lineHeight(font) });
    const page = column({ width: 800 }, [
      withId(column({}, [withId(line('כותרת'), 'lead:title')]), 'lead'),
      withId(line('שורה'), 'row'),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const frame = { x: 0, y: 0, width: 800, height: 400 };
    const paint = { measurer, direction: 'rtl' as const, zoom: t.zoom, sheet: sheets().sheet };
    const whole = recorder();
    drawGuide(whole.context, laid, frame, paint);
    const copies = (calls: typeof whole.calls) =>
      calls.filter((c) => c.op === 'fillText').map((c) => c.args[0]);
    expect(copies(whole.calls)).toEqual(['כותרת', 'שורה']);
    const before = recorder();
    drawGuide(before.context, laid, frame, paint, { painted: null, unprinted: ['lead'] });
    expect(copies(before.calls)).toEqual(['שורה']);
  });

  it('lays a card and a wash on their own paper, over what the field drew', () => {
    const font = t.font(0, 'meta');
    const page = column({ width: 800 }, [
      dot(12, 'red'),
      card(t, 'rule', { padding: t.space(2) }, [
        text(runsOf('הדגמה', font), { lineHeight: t.lineHeight(font) }),
      ]),
      ground({ width: 100, height: 40 }, []),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    const covers = calls.filter((c) => c.op === 'fillRect' && c.composite === 'source-over');
    // The frame's paper first, then the card's, then the wash's, all opaque.
    const cardBox = laid.children[1]!.rect;
    const washBox = laid.children[2]!.rect;
    expect(covers.map((c) => [c.ink, ...c.args])).toEqual([
      [PAPER, 0, 0, 800, 2000],
      [PAPER, cardBox.x, cardBox.y, cardBox.width, cardBox.height],
      [PAPER, washBox.x, washBox.y, washBox.width, washBox.height],
    ]);
    // The pin drawn before the card, the card's outline and label after its paper, all under multiply.
    const pinAt = calls.findIndex((c) => c.op === 'fill');
    const coverAt = calls.findIndex(
      (c, index) =>
        index > 0 && c.op === 'fillRect' && c.ink === PAPER && c.composite === 'source-over'
    );
    const labelAt = calls.findIndex((c) => c.op === 'fillText');
    expect(pinAt).toBeLessThan(coverAt);
    expect(coverAt).toBeLessThan(labelAt);
    expect(calls[labelAt]?.composite).toBe('multiply');
  });

  it('lays no paper for a sheer, and prints what it covers only where it leaves it at or above the floor', () => {
    const wash = { alpha: 0.74, feather: { x: 0.13, y: 0.15 } };
    const pin = (top: number, left: number) =>
      dot(12, 'red', { position: 'absolute', inset: { top, left } });
    const page = box({ width: 800, height: 400 }, [
      // At the sheer's edge (shown at 0.84) and in its core (0.26); one painted after it.
      pin(10, 394),
      pin(194, 394),
      sheer(wash, { position: 'absolute', inset: { all: 0 } }, []),
      pin(194, 200),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 400 },
      { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
    );
    const covers = calls.filter((c) => c.op === 'fillRect' && c.composite === 'source-over');
    expect(covers.map((c) => c.args)).toEqual([[0, 0, 800, 400]]);
    const pins = calls.filter((c) => c.op === 'arc').map((c) => [c.args[0], c.args[1]]);
    expect(pins).toEqual([
      [400, 16],
      [206, 200],
    ]);
  });

  it('names the boxes that ink as the guide inks them: every box drawn alone inks iff it says so', () => {
    const font = t.font(0, 'meta');
    const label = (words: string) => text(runsOf(words, font), { lineHeight: t.lineHeight(font) });
    const page = column({ width: 800, gap: t.space(2) }, [
      paragraph(t, 'רוב *אזרחי* בונה מנדט', { id: 'p' }),
      rule(t, 'rule'),
      choice(t, 'כן', {
        id: 'yes',
        target: { kind: 'leaves', path: '/votes/1' },
        symbol: 'circle',
      }),
      kicker(t, 'המהדורה המקומית', { tick: true, id: 'kicker' }),
      door(t, 'להתחבר ולהצביע', { id: 'door', target: { kind: 'leaves', path: 'sign-up' } }),
      filled('red', { padding: t.space(2) }, [label('ההצבעה פתוחה')]),
      card(t, 'rule', { padding: t.space(4) }, [label('לוח')], { radius: t.radius('card') }),
      veil(0.6, {}, [label('רשויות'), instrument(96, 'bars', 207), dot(12, 'red')]),
      veil(0.3, {}, [label('אבק')]),
      plate('map', { width: 200, height: 100 }),
      country({ width: 234, height: 694 }),
      column({ height: 40 }, []),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const drawn = [...walk(laid)].map((box) => {
      const { context, calls } = recorder();
      drawGuide(
        context,
        { ...box, children: [] },
        { x: 0, y: 0, width: 800, height: 4000 },
        { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
      );
      const inked = calls
        .slice(1)
        .some(
          (c) =>
            ['fillText', 'fill', 'stroke', 'drawImage'].includes(c.op) ||
            (c.op === 'fillRect' && c.ink !== PAPER)
        );
      return { inked, says: inks(box) };
    });
    expect(drawn.filter(({ inked }) => inked).length).toBeGreaterThan(8);
    expect(drawn.filter(({ inked }) => !inked).length).toBeGreaterThan(2);
    for (const { inked, says } of drawn) expect(says).toBe(inked);
  });

  it('bounds what each box inks: every mark the guide makes for a box drawn alone lies in its ink rects', () => {
    const font = t.font(0, 'meta');
    const label = (words: string) => text(runsOf(words, font), { lineHeight: t.lineHeight(font) });
    const page = column({ width: 800, gap: t.space(2) }, [
      paragraph(t, 'רוב *אזרחי* בונה מנדט', { id: 'p', step: 4 }),
      rule(t, 'rule'),
      choice(t, 'כן', {
        id: 'yes',
        target: { kind: 'leaves', path: '/votes/1' },
        symbol: 'circle',
      }),
      kicker(t, 'המהדורה המקומית', { tick: true, id: 'kicker' }),
      door(t, 'להתחבר ולהצביע', { id: 'door', target: { kind: 'leaves', path: 'sign-up' } }),
      filled('red', { padding: t.space(2) }, [label('ההצבעה פתוחה')]),
      framed(t, 'rule', { padding: t.space(4) }, [label('לוח')]),
      card(t, 'rule', { padding: t.space(4) }, [label('לוח')], { radius: t.radius('card') }),
      veil(0.6, {}, [label('רשויות'), instrument(96, 'bars', 207), dot(12, 'red')]),
      plate('map', { width: 200, height: 100 }),
      country({ width: 234, height: 694 }),
    ]);
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const tolerance = 1;
    const inside =
      (rects: readonly { x: number; y: number; width: number; height: number }[]) =>
      (x: number, y: number) =>
        rects.some(
          (r) =>
            x >= r.x - tolerance &&
            x <= r.x + r.width + tolerance &&
            y >= r.y - tolerance &&
            y <= r.y + r.height + tolerance
        );
    let checked = 0;
    for (const box of walk(laid)) {
      const { context, calls } = recorder();
      drawGuide(
        context,
        { ...box, children: [] },
        { x: 0, y: 0, width: 800, height: 4000 },
        { measurer, direction: 'rtl', zoom: t.zoom, sheet: sheets().sheet }
      );
      const at = inside(inkRects(box, measurer, 'rtl'));
      // The context's translation, as drawGuide and the instruments save and move it.
      const saved: (readonly [number, number])[] = [];
      let origin: readonly [number, number] = [0, 0];
      for (const call of calls.slice(1)) {
        const n = call.args.filter((arg): arg is number => typeof arg === 'number');
        if (call.op === 'save') saved.push(origin);
        if (call.op === 'restore') origin = saved.pop() ?? [0, 0];
        if (call.op === 'translate') origin = [origin[0] + (n[0] ?? 0), origin[1] + (n[1] ?? 0)];
        const points: (readonly [number, number])[] =
          call.op === 'fillRect' && call.ink !== PAPER
            ? [
                [n[0] ?? 0, n[1] ?? 0],
                [(n[0] ?? 0) + (n[2] ?? 0), (n[1] ?? 0) + (n[3] ?? 0)],
              ]
            : call.op === 'fillText' || call.op === 'moveTo' || call.op === 'lineTo'
              ? [[n[0] ?? 0, n[1] ?? 0]]
              : call.op === 'arc'
                ? Array.from({ length: 9 }, (_, k): readonly [number, number] => {
                    const [cx = 0, cy = 0, r = 0, from = 0, to = 0] = n;
                    const angle = from + ((to - from) * k) / 8;
                    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
                  })
                : call.op === 'drawImage'
                  ? [[n[0] ?? 0, n[1] ?? 0]]
                  : [];
        for (const [px, py] of points) {
          const [x, y] = [px + origin[0], py + origin[1]];
          checked += 1;
          expect({ box: box.element.id ?? box.element.kind, op: call.op, in: at(x, y) }).toEqual({
            box: box.element.id ?? box.element.kind,
            op: call.op,
            in: true,
          });
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
