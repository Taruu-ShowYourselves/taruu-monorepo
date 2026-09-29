import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { delay, keyframes, numberTween, reflectNumber, repeat, speed, spring } from './animation';
import {
  backIn,
  bounceOut,
  elasticOut,
  linearPoints,
  parseEase,
  powerIn,
  steps,
  type Ease,
} from './easing';
import { mixColour, mixNumber, rgbOfHex } from './mix';
import { perceptual, springAt } from './spring';
import { stagger } from './stagger';
import {
  add,
  animePosition,
  EMPTY_TIMELINE,
  label,
  motionAt,
  nest,
  sample,
  startOf,
} from './timeline';
import { at, retarget, valueOf } from './value';

const REST = { restDelta: 0.01, restSpeed: 0.01 } as const;
const parsed = (name: string): Ease => {
  const ease = parseEase(name);
  if (!ease) throw new Error(`unparsed: ${name}`);
  return ease;
};

describe('the eases', () => {
  it('meet their ends and their known midpoints', () => {
    expect(parsed('power2.out')(0.5)).toBeCloseTo(0.875, 6); // cubic out: 1 - 0.5^3
    expect(parsed('power1.in')(0.5)).toBeCloseTo(0.25, 6);
    expect(parsed('power2.inOut')(0.25)).toBeCloseTo(0.0625, 6);
    for (const name of [
      'power3.out',
      'sine.inOut',
      'expo.out',
      'circ.in',
      'back.out(1.7)',
      'elastic.out(1, 0.3)',
      'bounce.out',
    ]) {
      expect(parsed(name)(0), name).toBeCloseTo(0, 6);
      expect(parsed(name)(1), name).toBeCloseTo(1, 6);
    }
  });

  it('overshoots where the curve says: back past its end, elastic around it', () => {
    expect(Math.min(...[0.1, 0.2, 0.3].map(backIn()))).toBeLessThan(0);
    const elastic = elasticOut();
    expect(Math.max(...[0.1, 0.15, 0.2].map(elastic))).toBeGreaterThan(1);
    // Bounce never leaves [0, 1].
    for (let t = 0; t <= 1; t += 0.01) {
      expect(bounceOut(t)).toBeGreaterThanOrEqual(0);
      expect(bounceOut(t)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it("reads every library's spelling of the same curve the same", () => {
    const cubicOut = parsed('power2.out');
    for (const name of ['cubic.out', 'outCubic', 'cubicOut', 'out(3)']) {
      for (const t of [0.1, 0.4, 0.8]) expect(parsed(name)(t), name).toBeCloseTo(cubicOut(t), 9);
    }
    const back = parsed('back.inOut(2)');
    expect(parsed('inOutBack(2)')(0.3)).toBeCloseTo(back(0.3), 9);
    expect(parsed('backInOut(2)')(0.3)).toBeCloseTo(back(0.3), 9);
    expect(parsed('easeOut')(0.5)).toBeCloseTo(parsed('cubicBezier(0, 0, 0.58, 1)')(0.5), 9);
    // anime.js's outIn: fast, level through the middle, fast again.
    const outIn = parsed('outIn(3)');
    expect(outIn(0.5)).toBeCloseTo(0.5, 9);
    expect(outIn(0.25)).toBeCloseTo(parsed('out(3)')(0.5) / 2, 9);
    expect(parsed('outInQuad')(0.75)).toBeCloseTo(0.5 + parsed('inQuad')(0.5) / 2, 9);
    // GSAP: a bare family is its out (ScrollTrigger's scrub is `expo`).
    for (const family of ['expo', 'power2', 'back', 'sine']) {
      expect(parsed(family)(0.3), family).toBeCloseTo(parsed(`${family}.out`)(0.3), 9);
    }
    expect(parseEase('wobble.sideways')).toBeNull();
    expect(parseEase('out(x)')).toBeNull();
  });

  it('steps and CSS linear() hold their points', () => {
    const four = steps(4);
    expect([0, 0.2, 0.26, 0.99, 1].map(four)).toEqual([0, 0, 0.25, 0.75, 1]);
    expect(steps(4, 'start')(0)).toBe(0.25);
    const points = linearPoints([0, [0.9, 0.5], 1]);
    expect(points(0.25)).toBeCloseTo(0.45, 9);
    expect(points(0.75)).toBeCloseTo(0.95, 9);
    expect(powerIn(2)(0.5)).toBe(0.25);
  });
});

describe('the spring', () => {
  const physics = { stiffness: 100, damping: 10, mass: 1, velocity: 0, ...REST };

  it('comes to rest on its target, overshooting when underdamped and not when critically damped', () => {
    const under = springAt(0, 100, physics);
    const peak = Math.max(...Array.from({ length: 1000 }, (_, ms) => under(ms).value));
    expect(peak).toBeGreaterThan(100);
    const critical = springAt(0, 100, { ...physics, damping: 2 * Math.sqrt(100) });
    const top = Math.max(...Array.from({ length: 2000 }, (_, ms) => critical(ms).value));
    expect(top).toBeLessThanOrEqual(100 + 1e-9);
    const settled = spring(0, 100, physics);
    expect(settled.duration).toBeGreaterThan(0);
    expect(settled.at(settled.duration)).toBe(100);
    expect(under(settled.duration + 10)).toEqual({ value: 100, velocity: 0, done: true });
  });

  it("starts with the velocity it is given, in the value's own units per second", () => {
    const thrown = springAt(0, 0, { ...physics, velocity: 500 });
    expect(thrown(0).velocity).toBeCloseTo(500, 6);
    expect(thrown(20).value).toBeGreaterThan(0);
  });

  it('maps a visual duration and a bounce to stiffness and damping as Motion does', () => {
    const { stiffness, damping, mass } = perceptual(300, 0.25);
    const root = (2 * Math.PI) / (0.3 * 1.2);
    expect(stiffness).toBeCloseTo(root * root, 6);
    expect(damping).toBeCloseTo(2 * 0.75 * Math.sqrt(stiffness), 6);
    expect(mass).toBe(1);
    // No bounce: critically damped, no overshoot.
    const flat = springAt(0, 1, { ...perceptual(300, 0), velocity: 0, ...REST });
    expect(
      Math.max(...Array.from({ length: 1000 }, (_, ms) => flat(ms).value))
    ).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('the animations', () => {
  it('tween, delay, speed and keyframes sample as pure functions of time', () => {
    const tween = numberTween(0, 100, { duration: 200 });
    expect([tween.at(-10), tween.at(50), tween.at(200), tween.at(900)]).toEqual([0, 25, 100, 100]);
    const later = delay(tween, 100);
    expect([later.duration, later.at(100), later.at(200)]).toEqual([300, 0, 50]);
    const fast = speed(tween, 2);
    expect([fast.duration, fast.at(50)]).toEqual([100, 50]);
    const frames = keyframes([0, 100, 50], { duration: 1000, times: [0, 0.8, 1] }, mixNumber);
    expect(frames.at(400)).toBeCloseTo(50, 9);
    expect(frames.at(900)).toBeCloseTo(75, 9);
  });

  it('repeats as a loop, a reverse and a mirror, with a delay between passes', () => {
    const eased = numberTween(0, 100, { duration: 100, ease: powerIn(2) });
    const loop = repeat(eased, { count: 2 });
    expect([loop.duration, loop.at(150), loop.at(300)]).toEqual([300, 25, 100]);
    const reverse = repeat(eased, { count: 1, type: 'reverse' });
    // Backwards the curve retraces itself: at a quarter of the way back it is where it was at three quarters.
    expect(reverse.at(125)).toBeCloseTo(eased.at(75), 9);
    const mirror = repeat(eased, { count: 1, type: 'mirror' }, reflectNumber);
    // Mirrored the ease reads forwards between the swapped ends.
    expect(mirror.at(125)).toBeCloseTo(100 - eased.at(25), 9);
    expect(() => repeat(eased, { count: 1, type: 'mirror' })).toThrow(RangeError);
    const gap = repeat(eased, { count: 1, delay: 50 });
    expect([gap.duration, gap.at(120)]).toEqual([250, 100]);
    expect(gap.at(160)).toBeCloseTo(1, 9);
    expect(repeat(eased, { count: Infinity }).duration).toBe(Infinity);
  });
});

describe('the timeline', () => {
  const tween = numberTween(0, 1, { duration: 100 });

  it("reads anime.js's and Motion's positions as the same places", () => {
    // One animation at 100..200 on a timeline that ends at 300.
    const t = add(add(EMPTY_TIMELINE, 'a', numberTween(0, 1, { duration: 300 })), 'b', tween, 100);
    expect(startOf(t, animePosition('<'), 50)).toBe(200);
    expect(startOf(t, animePosition('<<'), 50)).toBe(100);
    expect(startOf(t, animePosition('<<+=25'), 50)).toBe(125);
    expect(startOf(t, animePosition('<-=25'), 50)).toBe(175);
    expect(startOf(t, motionAt('<'), 50)).toBe(100);
    expect(startOf(t, motionAt('<+0.05'), 50)).toBe(150);
    expect(startOf(t, motionAt('+0.05'), 50)).toBe(250);
    expect(startOf(t, motionAt('-0.05'), 50)).toBe(150);
    expect(startOf(t, motionAt(0.4), 50)).toBe(400);
  });

  it("places by GSAP's grammar: the end, the previous start and end, offsets, shares and labels", () => {
    const a = add(EMPTY_TIMELINE, 'x', tween);
    expect(startOf(a, undefined, 100)).toBe(100);
    expect(startOf(a, '<', 100)).toBe(0);
    expect(startOf(a, '>', 100)).toBe(100);
    expect(startOf(a, '<50', 100)).toBe(50);
    expect(startOf(a, '>-25', 100)).toBe(75);
    expect(startOf(a, '<25%', 100)).toBe(25);
    expect(startOf(a, '+=40', 100)).toBe(140);
    expect(startOf(a, '-=40', 100)).toBe(60);
    expect(startOf(a, '-=50%', 200)).toBe(0);
    const labelled = label(a, 'mid', 50);
    expect(startOf(labelled, 'mid', 100)).toBe(50);
    expect(startOf(labelled, 'mid+=30', 100)).toBe(80);
    expect(() => startOf(labelled, 'nowhere', 100)).toThrow(RangeError);
    expect(() => startOf(labelled, '<<?', 100)).toThrow(RangeError);
  });

  it('samples each track from its latest started animation, and nests a child as a unit', () => {
    let tl = add(EMPTY_TIMELINE, 'x', tween);
    tl = add(tl, 'y', numberTween(0, 10, { duration: 100 }), '<50');
    tl = add(tl, 'x', numberTween(1, 0, { duration: 100 }));
    expect(tl.duration).toBe(250);
    expect(sample(tl, 25)).toEqual(new Map([['x', 0.25]]));
    expect(sample(tl, 100)).toEqual(
      new Map([
        ['x', 1],
        ['y', 5],
      ])
    );
    expect(sample(tl, 200).get('x')).toBeCloseTo(0.5, 9);
    const parent = nest(add(EMPTY_TIMELINE, 'z', tween), label(tl, 'inner', 10), '+=20');
    expect(parent.duration).toBe(120 + 250);
    expect(parent.labels.get('inner')).toBe(130);
  });
});

describe('the stagger', () => {
  it('spreads by each or by amount from the start, the centre, the end and the edges', () => {
    expect(stagger(4, { each: 100 })).toEqual([0, 100, 200, 300]);
    expect(stagger(4, { amount: 300, from: 'end' })).toEqual([300, 200, 100, 0]);
    expect(stagger(5, { each: 50, from: 'center' })).toEqual([100, 50, 0, 50, 100]);
    expect(stagger(5, { each: 50, from: 'edges' })).toEqual([0, 50, 100, 50, 0]);
    expect(stagger(3, { each: 10, from: 1, start: 5 })).toEqual([15, 5, 15]);
  });

  it('measures a grid by distance, or along one axis, and bends by an ease', () => {
    const grid = stagger(6, { each: 100, grid: [2, 3], axis: 'x' });
    expect(grid).toEqual([0, 100, 200, 0, 100, 200]);
    const radial = stagger(4, { amount: 100, grid: [2, 2] });
    expect(radial[3]).toBeCloseTo(100, 9);
    expect(radial[1]).toBeCloseTo(100 / Math.SQRT2, 9);
    const eased = stagger(3, { amount: 100, ease: powerIn(2) });
    expect(eased).toEqual([0, 25, 100]);
  });

  it('orders a random stagger by its seed: the same seed, the same order', () => {
    const one = stagger(8, { each: 10, from: 'random', seed: 7 });
    expect(stagger(8, { each: 10, from: 'random', seed: 7 })).toEqual(one);
    expect([...one].sort((a, b) => a - b)).toEqual([0, 10, 20, 30, 40, 50, 60, 70]);
  });
});

describe('the live value', () => {
  const physics = { stiffness: 300, damping: 20, mass: 1, ...REST };

  it('follows a new target from where it is, carrying its velocity into the spring', () => {
    const rising = retarget(at(0), 1, 0, { type: 'spring', physics });
    const midway = valueOf(rising, 40);
    expect(midway).toBeGreaterThan(0);
    // Turned back mid-rise: it starts where it was, still rising for a moment.
    const back = retarget(rising, 0, 40, { type: 'spring', physics });
    expect(valueOf(back, 40)).toBeCloseTo(midway, 9);
    expect(valueOf(back, 45)).toBeGreaterThan(midway);
    // The same target holds the track; instant lands at once.
    expect(retarget(back, 0, 60, { type: 'spring', physics })).toBe(back);
    expect(valueOf(retarget(back, 5, 60, { type: 'instant' }), 60)).toBe(5);
  });

  it('holds where it is through a delay, then moves', () => {
    const tween = { type: 'tween', duration: 100, ease: (t: number) => t, delay: 50 } as const;
    const late = retarget(at(0), 1, 0, tween);
    expect(valueOf(late, 40)).toBe(0);
    expect(valueOf(late, 100)).toBeCloseTo(0.5, 9);
    expect(valueOf(late, 150)).toBe(1);
    const sprung = retarget(at(0), 1, 0, { type: 'spring', physics, delay: 50 });
    expect(valueOf(sprung, 50)).toBe(0);
    expect(valueOf(sprung, 80)).toBeGreaterThan(0);
  });
});

describe('the colour mix', () => {
  it('mixes in OKLab: the ends exact, the middle lighter than an sRGB average of ink and red', () => {
    const ink = rgbOfHex(press.colors.ink)!;
    const red = rgbOfHex(press.colors.red)!;
    expect(mixColour(ink, red, 0)).toEqual(ink);
    expect(mixColour(ink, red, 1)).toEqual(red);
    const middle = mixColour(ink, red, 0.5);
    const naive = ink.map((c, i) => (c + (red[i] ?? 0)) / 2);
    expect(middle[0] + middle[1] + middle[2]).toBeGreaterThan(naive[0]! + naive[1]! + naive[2]!);
    expect(rgbOfHex('red')).toBeNull();
  });
});
