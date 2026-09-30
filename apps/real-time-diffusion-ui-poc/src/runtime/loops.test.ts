import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { LEDGER_METRICS } from '@sync/civic/press/field';
import { metaOf, theme } from '../components';
import { steps } from '../engine/motion/easing';
import { loopAt } from '../engine/motion/loop';
import { layout, walk, type Laid } from '../layout';
import { prints } from '../paint/contract';
import { sheerHides, sheersOf } from '../paint/sheer';
import { NO_DESKS } from '../pages/desks';
import { homePage } from '../pages/home';
import { NO_FIELD } from '../pages/intro';
import { tableMeasurer } from '../text';
import { easeOfTiming, loopsOf } from './loops';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});

const veilAlpha = (box: Laid): number => {
  const meta = metaOf(box.element);
  return meta?.role === 'veil' ? meta.alpha : 1;
};

describe('loops', () => {
  it('reads the pin pulse of each printed ledger reading on a wide opening, each reading 130 ms behind the one before', () => {
    const t = theme('he', 0.7);
    // A laptop's viewport, in model px: the field stands at lg and up.
    const frame = { width: Math.round(1440 * t.zoom), height: Math.round(900 * t.zoom) };
    const page = homePage(t, frame, {
      locale: 'he',
      desks: NO_DESKS,
      field: NO_FIELD,
      mandate: [],
      version: null,
    });
    const laid = layout(page.root, { width: frame.width, direction: 'rtl' }, yoga, measurer);
    const pulses = loopsOf(laid).filter(({ id }) => id.endsWith(':pulse'));
    // A reading whose depth puts it under the print floor has no head, and no pulse; nor has
    // one whose head the claim's sheer leaves under the floor.
    const sheers = sheersOf(laid);
    const printed = [...walk(laid)].filter(
      (box) => box.element.id?.startsWith('field:') && metaOf(box.element)?.role === 'veil'
    );
    expect(pulses.length).toBe(
      printed.filter((box) => prints(veilAlpha(box)) && !sheerHides(sheers, box.children[0]!))
        .length
    );
    expect(pulses.length).toBeGreaterThan(0);
    const order = LEDGER_METRICS.map(({ key }) => `field:${key}:pulse`);
    pulses.forEach((pulse) => {
      expect(pulse.space).toBe('document');
      expect(pulse.loop.delayMs).toBe(order.indexOf(pulse.id) * 130);
      expect(pulse.wash.shape).toBe('shadow');
      expect(pulse.wash.tint).toBe('red');
      expect(pulse.ground.accent).not.toBe(pulse.ground.back);
      // Under the reading's own veil and the field's 0.62, declared once on the field.
      expect(pulse.opacity).toBeGreaterThan(0);
      expect(pulse.opacity).toBeLessThan(0.62 + 1e-9);
      // Spread from the head at 0.26, gone by 70%.
      expect(loopAt(pulse.loop, pulse.loop.delayMs)).toMatchObject({ spread: 0, alpha: 0.26 });
      const out = loopAt(pulse.loop, pulse.loop.delayMs + 0.7 * pulse.loop.ms);
      expect(out.alpha).toBe(0);
      expect(out.spread).toBeGreaterThan(pulse.wash.radius);
    });
    expect(new Set(pulses.map(({ section }) => section)).size).toBe(1);
  });

  it('makes a CSS timing function an ease: a Bézier, or steps with their jump', () => {
    expect(easeOfTiming([0, 0, 1, 1])(0.3)).toBeCloseTo(0.3, 3);
    const stepped = easeOfTiming({ steps: 2, jump: 'none' });
    expect([0.2, 0.7].map(stepped)).toEqual([0.2, 0.7].map(steps(2, 'none')));
  });
});
