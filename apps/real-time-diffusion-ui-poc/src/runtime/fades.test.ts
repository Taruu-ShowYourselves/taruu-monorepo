import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  box,
  ground,
  inked,
  instrument,
  runsOf,
  sheer,
  text,
  theme,
  veil,
  type Fade,
} from '../components';
import { layout, type Element } from '../layout';
import { VEIL_FLOOR } from '../paint/contract';
import { NO_DESKS } from '../pages/desks';
import { homePage } from '../pages/home';
import { NO_FIELD } from '../pages/intro';
import { tableMeasurer } from '../text';
import { CSS_TIMING } from '../tokens';
import { sheersOf } from '../paint/sheer';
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
    const shown = shownFades(fades, [], () => [255, 255, 255], laid.rect, 8, {
      entries: 32,
      sheers: 1,
      labels: 3,
      gate: { from: 64, to: 128 },
    });
    const [gaugeCell, stillCell] = shown.shown.cells;
    expect(gaugeCell!.entry).not.toBe(stillCell!.entry);
    expect(shown.pulses[gaugeCell!.entry]!.map(({ id }) => id)).toEqual(['gauge']);
    expect(shown.pulses[stillCell!.entry]).toEqual([]);
    expect(shown.pulses).toHaveLength(shown.shown.entries.length);
  });

  it('lists again under a sheer every rect painted before it that it meets, in order and marked, and none it leaves under the floor; what paints after covers them', () => {
    const wash = { alpha: 0.74, feather: { x: 0.13, y: 0.15 } };
    const laid = laidOf([
      // Near the sheer's edge, faded and plain; in its core, a line it leaves under the floor.
      at(4, [veil(0.6, {}, [line('edge')])]),
      box({ position: 'absolute', inset: { top: 200, left: 0 }, width: 60 }, [line('plain')]),
      box({ position: 'absolute', inset: { top: 190, left: 150 }, width: 100 }, [line('core')]),
      sheer(wash, { position: 'absolute', inset: { all: 0 } }, []),
      at(10, [line('over')]),
    ]);
    const fades = fadesOf(laid, measurer, 'ltr', 8);
    const marked = fades.filter(({ sheer: under }) => under === 1);
    expect(marked.map(({ alpha }) => alpha)).toEqual([0.6, 1]);
    // No rect in the core, and none for the sheer itself.
    expect(fades.some(({ rect }) => rect.x > 100 && rect.y > 150 && rect.y < 250)).toBe(false);
    expect(fades.some(({ rect }) => rect.width === 400 && rect.height === 400)).toBe(false);
    // The claim's line over them covers after them.
    const last = fades.at(-1)!;
    expect(last).toMatchObject({ alpha: 1, sheer: 0 });
    expect(fades.indexOf(last)).toBeGreaterThan(fades.indexOf(marked.at(-1)!));
    // A marked rect always takes an entry, whatever its share.
    const sheers = sheersOf(laid).list;
    const shown = shownFades(fades, sheers, () => [255, 255, 255], laid.rect, 8, {
      entries: 32,
      sheers: 1,
      labels: 3,
      gate: { from: 64, to: 128 },
    });
    const cells = shown.shown.cells.filter(({ sheer: under }) => under === 1);
    expect(cells).toHaveLength(2);
    for (const { entry } of cells) expect(entry).toBeGreaterThan(0);
    expect(shown.shown.sheers).toEqual([{ rect: sheers[0]!.rect, ...wash }]);
  });

  it("takes an instrument's shared stroke opacity into its α, and gives a shimmering one a table entry of its own with its labels", () => {
    const laid = laidOf([
      at(0, [instrument(96, 'bars', 267)]),
      at(50, [instrument(96, 'dots', 267, {}, { id: 'swarm', shimmer: true })]),
      at(100, [instrument(96, 'dots', 1200, {}, { shimmer: true })]),
      // A score card's instrument keeps still: its filled dots' 0.9 joins its α.
      at(150, [instrument(96, 'dots', 1200)]),
    ]);
    const fades = fadesOf(laid, measurer, 'ltr', 8);
    expect(fades.map(({ alpha }) => alpha)).toEqual([0.85, 1, 1, 0.9]);
    expect(fades.map(({ label }) => label?.id ?? null)).toEqual([
      null,
      'swarm',
      'instrument@0,100',
      null,
    ]);
    const shown = shownFades(fades, [], () => [255, 255, 255], laid.rect, 8, {
      entries: 32,
      sheers: 1,
      labels: 1,
      gate: { from: 64, to: 128 },
    });
    const [, swarm, other] = shown.shown.cells;
    expect(swarm!.entry).not.toBe(other!.entry);
    // One label held, the other past the labels' size, counted.
    expect(shown.shown.labels.map(({ entry }) => entry)).toEqual([swarm!.entry]);
    expect(shown.labels).toEqual(['swarm']);
    expect(shown.dropped).toBe(1);
    expect(shown.shown.labels[0]!.glyph.box).toEqual(fades[1]!.rect);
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
