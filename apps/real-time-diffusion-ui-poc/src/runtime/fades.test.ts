import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, ground, inked, runsOf, text, theme, veil, type Fade } from '../components';
import { layout, type Element } from '../layout';
import { VEIL_FLOOR } from '../paint/contract';
import { NO_DESKS } from '../pages/desks';
import { homePage } from '../pages/home';
import { NO_FIELD } from '../pages/intro';
import { tableMeasurer } from '../text';
import { CSS_TIMING } from '../tokens';
import { fadesOf, shownFades } from './fades';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const font = { family: 'Heebo', weight: 400, sizePx: 20 };
const line = (copy: string) => text(runsOf(copy, font), { lineHeight: 30 });
const at = (top: number, children: readonly Element[]) =>
  box({ position: 'absolute', inset: { top, left: 0 }, width: 400 }, children);
const laidOf = (children: readonly Element[]) =>
  layout(
    box({ width: 400, height: 400 }, children),
    { width: 400, direction: 'ltr' },
    yoga,
    measurer
  );

describe('the fades', () => {
  it('lends a printed veil its share over its ink, padded, and cuts it where later ink or paper covers it', () => {
    const laid = laidOf([
      at(0, [veil(0.6, {}, [veil(0.8, {}, [line('far mark')])])]),
      // Later ink over the mark, and a paper over it further down: covers.
      at(10, [line('over')]),
      at(0, [ground({ height: 20, width: 40 }, [])]),
      // Later ink clear of every fade: no cover.
      at(300, [line('clear')]),
      // Under the floor: nothing prints, nothing fades.
      at(200, [veil(VEIL_FLOOR / 2, {}, [line('never')])]),
    ]);
    const fades = fadesOf(laid, measurer, 'ltr', 8);
    const faded = fades.filter(({ alpha }) => alpha < 1);
    expect(faded).toHaveLength(1);
    expect(faded[0]!.alpha).toBeCloseTo(0.48);
    expect(faded[0]!.ink).toBeNull();
    expect(faded[0]!.rect.x).toBe(-8);
    expect(faded[0]!.ground.back).toBe('paper');
    const covers = fades.slice(1);
    expect(covers.map(({ alpha }) => alpha)).toEqual([1, 1]);
    expect(covers[1]!.rect).toEqual({ x: 0, y: 0, width: 40, height: 20 });
    expect(fades.some(({ rect }) => rect.y >= 300)).toBe(false);
  });

  it('gives an ink veil its ink over its glyphs, under the opacities over it', () => {
    const laid = laidOf([at(0, [veil(0.5, {}, [inked('faint', {}, [line('label')])])])]);
    const [label] = fadesOf(laid, measurer, 'ltr', 8);
    expect(label).toMatchObject({ alpha: 0.5, ink: 'faint' });
  });

  it('carries an animated fade over its region: an entry of its own at full share, its loop beside it', () => {
    const pulse: Fade = {
      kind: 'fade',
      id: 'gauge',
      alpha: 1,
      loop: {
        ms: 1000,
        delayMs: 0,
        timing: CSS_TIMING.easeInOut,
        alternate: false,
        base: { alpha: 1 },
        frames: [{ at: 0.5, values: { alpha: 0.5 } }],
      },
    };
    const laid = laidOf([
      at(0, [veil(0.6, {}, [box({}, [line('gauge')], { motion: { fade: pulse } })])]),
      at(100, [veil(0.6, {}, [line('still')])]),
    ]);
    const fades = fadesOf(laid, measurer, 'ltr', 8);
    const [gauge, still] = fades;
    expect(gauge!.pulses.map(({ id }) => id)).toEqual(['gauge']);
    expect(gauge!.alpha).toBeCloseTo(0.6);
    expect(still!.pulses).toEqual([]);
    const shown = shownFades(fades, () => [255, 255, 255], laid.rect, 8, 32, { from: 64, to: 128 });
    const [gaugeCell, stillCell] = shown.shown.cells;
    expect(gaugeCell!.entry).not.toBe(stillCell!.entry);
    expect(shown.pulses[gaugeCell!.entry]!.map(({ id }) => id)).toEqual(['gauge']);
    expect(shown.pulses[stillCell!.entry]).toEqual([]);
    expect(shown.pulses).toHaveLength(shown.shown.entries.length);
  });

  it("reads the opening's field at the ledger's 0.62 times each reading's own share, and the claim over it as it is", () => {
    const t = theme('he', 0.7);
    const frame = { width: Math.round(1440 * t.zoom), height: Math.round(900 * t.zoom) };
    const page = homePage(t, frame, {
      locale: 'he',
      desks: NO_DESKS,
      field: NO_FIELD,
      mandate: [],
      version: null,
    });
    const laid = layout(page.root, { width: frame.width, direction: 'rtl' }, yoga, measurer);
    const fades = fadesOf(laid, measurer, 'rtl', 8);
    const stage = fades.filter(({ rect }) => rect.y + rect.height <= frame.height * 2);
    const field = stage.filter(({ alpha }) => alpha < 0.62 + 1e-9);
    expect(field.length).toBeGreaterThan(8);
    for (const { alpha } of field) expect(alpha).toBeGreaterThan(0.2);
    expect(stage.some(({ alpha }) => alpha === 1)).toBe(true);
    // The printed gauges pulse as wholes, each under its own fade.
    const gauges = new Set(fades.flatMap(({ pulses }) => pulses.map(({ id }) => id)));
    expect(gauges.size).toBeGreaterThan(0);
    for (const id of gauges) expect(id).toMatch(/^field:(facebookGroups|peopleInvolved):gauge$/);
  });
});
