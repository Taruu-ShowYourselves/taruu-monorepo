import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { choice, column, paragraph, rule, theme } from '../components';
import { layout } from '../layout';
import { tableMeasurer } from '../text';
import { GLYPH_INK, MARK_INK, type DrawContext } from './contract';
import { drawGuide } from './guide';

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
  readonly args: readonly unknown[];
}

/** A context that remembers what was drawn in which ink. */
function recorder(): { context: DrawContext; calls: Call[] } {
  const calls: Call[] = [];
  const state = { fillStyle: '', strokeStyle: '' };
  const record =
    (op: string) =>
    (...args: unknown[]) => {
      calls.push({ op, ink: state.fillStyle, args });
    };
  const context = {
    arc: record('arc'),
    beginPath: record('beginPath'),
    closePath: record('closePath'),
    fill: record('fill'),
    fillRect: record('fillRect'),
    fillText: record('fillText'),
    lineTo: record('lineTo'),
    moveTo: record('moveTo'),
    stroke: record('stroke'),
    save: record('save'),
    restore: record('restore'),
    translate: record('translate'),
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
    globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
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

  it('prints words, rules and underlines in the glyph ink and marks in the layout ink', () => {
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    drawGuide(
      context,
      laid,
      { x: 0, y: 0, width: 800, height: 2000 },
      { measurer, direction: 'rtl', zoom: t.zoom }
    );
    const texts = calls.filter((c) => c.op === 'fillText');
    expect(texts.length).toBeGreaterThan(0);
    expect(new Set(texts.map((c) => c.ink))).toEqual(new Set([GLYPH_INK]));
    const rects = calls.filter((c) => c.op === 'fillRect' && c.ink === GLYPH_INK);
    // The rule and the underline under the stressed run.
    expect(rects.length).toBe(2);
    const strokes = calls.filter((c) => c.op === 'stroke');
    expect(strokes.length).toBe(1);
    expect(calls.find((c) => c.op === 'arc')?.ink).toBe(MARK_INK);
  });

  it('draws only what the frame holds, shifted to the frame', () => {
    const laid = layout(page, { width: 800, direction: 'rtl' }, yoga, measurer);
    const { context, calls } = recorder();
    const frame = { x: 0, y: laid.rect.height + 100, width: 800, height: 500 };
    drawGuide(context, laid, frame, { measurer, direction: 'rtl', zoom: t.zoom });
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
      { measurer, direction: 'rtl', zoom: t.zoom }
    );
    const p = laid.children[0]!;
    const line = p.lines![0]!;
    const last = line.runs[line.runs.length - 1]!;
    const drawn = calls.filter((c) => c.op === 'fillText').find((c) => c.args[0] === last.text)!;
    // The rightmost run ends at the content box's right edge.
    expect((drawn.args[1] as number) + last.width).toBeCloseTo(p.content.x + p.content.width, 3);
  });
});
