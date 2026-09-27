import { describe, expect, it } from 'vitest';
import {
  CURSOR,
  inkCursor,
  boxAtRest,
  boxOf,
  boxSpringAt,
  markBox,
  markness,
  ringAround,
  splashAt,
  springStep,
  stepBox,
} from './cursor';

describe('springStep', () => {
  it('settles on the target without overshooting, at any frame time', () => {
    for (const dt of [1 / 240, 1 / 60, 1 / 10]) {
      let state = { position: 0, velocity: 0 };
      let furthest = 0;
      for (let i = 0; i < 400; i += 1) {
        state = springStep(state, 100, CURSOR.ringOmega, dt);
        furthest = Math.max(furthest, state.position);
      }
      expect(furthest).toBeLessThanOrEqual(100 + 1e-6);
      expect(state.position).toBeCloseTo(100, 3);
    }
  });

  it('holds still at the target', () => {
    expect(springStep({ position: 5, velocity: 0 }, 5, CURSOR.ringOmega, 0.016)).toEqual({
      position: 5,
      velocity: 0,
    });
  });
});

describe('box morph', () => {
  it('moves a ring onto an element box and comes to rest there', () => {
    const target = markBox({ x: 200, y: 100, width: 120, height: 40 }, false);
    let state = boxSpringAt(ringAround({ x: 10, y: 10 }));
    for (let i = 0; i < 120; i += 1) state = stepBox(state, target, CURSOR.ringOmega, 1 / 60);
    expect(boxAtRest(state, target)).toBe(true);
    expect(boxOf(state).width).toBeCloseTo(target.width, 1);
  });

  it('caps a long frame so a stall never jumps the ring', () => {
    const target = ringAround({ x: 500, y: 500 });
    const stalled = stepBox(boxSpringAt(ringAround({ x: 0, y: 0 })), target, CURSOR.ringOmega, 5);
    const capped = stepBox(
      boxSpringAt(ringAround({ x: 0, y: 0 })),
      target,
      CURSOR.ringOmega,
      CURSOR.maxStepS
    );
    expect(boxOf(stalled)).toEqual(boxOf(capped));
  });
});

describe('marks', () => {
  it('open around the element and close in on press', () => {
    const element = { x: 0, y: 0, width: 50, height: 20 };
    const open = markBox(element, false);
    const pressed = markBox(element, true);
    expect(open.width).toBeGreaterThan(pressed.width);
    expect(pressed.width).toBeGreaterThanOrEqual(element.width);
  });

  it('read a resting ring as ring and a wide box as marks', () => {
    expect(markness(ringAround({ x: 0, y: 0 }))).toBe(0);
    expect(markness({ x: 0, y: 0, width: 400, height: 40 })).toBe(1);
  });
});

describe('splashAt', () => {
  it('spreads and fades, then is gone', () => {
    const splash = { at: { x: 0, y: 0 }, startedMs: 1000 };
    const early = splashAt(splash, 1050);
    const late = splashAt(splash, 1000 + CURSOR.splashMs * 0.9);
    expect(early && late && late.radius > early.radius && late.alpha < early.alpha).toBe(true);
    expect(splashAt(splash, 1000 + CURSOR.splashMs)).toBeNull();
  });
});

describe('inkCursor', () => {
  const palette = { ink: '#191816', paper: '#f7f6f2', accent: '#e0301e' };

  it('is a centred ink dot that falls back to the system cursor', () => {
    const value = inkCursor('default', palette);
    expect(value).toMatch(/^url\("data:image\/svg\+xml,.+"\) \d+ \d+, default$/);
    expect(decodeURIComponent(value)).toContain('fill="#191816"');
  });

  it('takes the accent over something pressable', () => {
    expect(decodeURIComponent(inkCursor('pointer', palette))).toContain('fill="#e0301e"');
    expect(inkCursor('pointer', palette).endsWith(', pointer')).toBe(true);
  });
});
