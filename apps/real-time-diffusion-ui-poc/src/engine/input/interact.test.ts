import { describe, expect, it } from 'vitest';
import type { Choice } from '../../runtime/hit';
import {
  AT_START,
  choiceUnder,
  interact,
  liveChoice,
  type Interaction,
  type World,
} from './interact';

const choice = (
  id: string,
  y: number,
  hover = true,
  overlay?: string,
  disabled = false
): Choice => ({
  id,
  target: { kind: 'opens', section: id },
  space: overlay ? 'viewport' : 'document',
  rect: { x: 100, y, width: 200, height: 40 },
  body: { x: 100, y, width: 200, height: 40 },
  hit: { x: 100, y, width: 200, height: 44 },
  painting: { back: 'paper', fore: 'ink', accent: 'red', knockout: 'paper' },
  press: null,
  states: hover || disabled ? { ...(hover ? { hover: { ink: 'red' } } : {}), disabled } : null,
  ...(overlay ? { overlay } : {}),
});

const a = choice('a', 100);
const b = choice('b', 2000, false);
const chip = choice('chip', 10, true, 'dock');
const world = (shown = true): World => ({
  choices: [a, b, chip],
  reachable: (c) => c.overlay === undefined || shown,
  scale: 2,
  viewportHeight: 1800,
  viewportCssHeight: 900,
  max: 6000,
  reducedMotion: false,
  tokens: {
    arrowCss: 40,
    pageShare: 0.9,
    dragShare: 0.02,
    scrollMs: 120,
    urlIdleMs: 250,
    hoverDwellMs: 120,
  },
});

const run = (intents: Parameters<typeof interact>[1][], w = world(), from = AT_START) =>
  intents.reduce<{ state: Interaction; effects: string[] }>(
    (acc, intent, i) => {
      const step = interact(acc.state, intent, w, 1000 + i);
      return {
        state: step.state,
        effects: [
          ...acc.effects,
          ...step.effects.map((e) => e.kind + ('id' in e ? `:${e.id}` : '')),
        ],
      };
    },
    { state: from, effects: [] }
  );

describe('pointing and pressing', () => {
  it('finds the choice under a canvas point, an overlay root first, and only while it shows', () => {
    expect(choiceUnder(AT_START, { x: 100, y: 60 }, world())?.id).toBe('a');
    expect(choiceUnder(AT_START, { x: 100, y: 15 }, world())?.id).toBe('chip');
    expect(choiceUnder(AT_START, { x: 100, y: 15 }, world(false))?.id).toBeUndefined();
    // A scrolled document brings a lower choice under the same point.
    const scrolled = { ...AT_START, scroll: { y: 1900, target: 1900 } };
    expect(choiceUnder(scrolled, { x: 100, y: 60 }, world())?.id).toBe('b');
  });

  it('finds no document choice that is not reachable: a face not yet shown answers nothing', () => {
    const hidden: World = { ...world(), reachable: (c) => c.id !== 'a' };
    expect(choiceUnder(AT_START, { x: 100, y: 60 }, hidden)).toBeNull();
    expect(liveChoice({ ...AT_START, pointer: { x: 100, y: 60 } }, hidden).hovered).toBe(false);
  });

  it('finds what is drawn under the point where the document is drawn through a stacking', () => {
    // A layer drawn 1900 model px lower than it scrolls: the point finds `a` no longer, `b` there.
    const lowered: World = {
      ...world(),
      documentAt: (x, y, scroll) => ({ x, y: y + scroll + 1900 }),
    };
    expect(choiceUnder(AT_START, { x: 100, y: 60 }, lowered)?.id).toBe('b');
    // An overlay root is over it all the same.
    expect(choiceUnder(AT_START, { x: 100, y: 15 }, lowered)?.id).toBe('chip');
  });

  it('activates on a release over the choice the press began on, focusing it without the ring', () => {
    const same = run([
      { kind: 'press', pointer: 1, at: { x: 100, y: 60 } },
      { kind: 'release', pointer: 1, at: { x: 120, y: 62 } },
    ]);
    expect(same.effects).toEqual(['activate:a']);
    expect(same.state.focus).toBe('a');
    expect(same.state.focusVisible).toBe(false);
    const other = run([
      { kind: 'press', pointer: 1, at: { x: 100, y: 60 } },
      { kind: 'release', pointer: 1, at: { x: 100, y: 15 } },
    ]);
    expect(other.effects).toEqual([]);
    const cancelled = run([
      { kind: 'press', pointer: 1, at: { x: 100, y: 60 } },
      { kind: 'cancel', pointer: 1 },
      { kind: 'release', pointer: 1, at: { x: 100, y: 60 } },
    ]);
    expect(cancelled.effects).toEqual([]);
  });

  it('turns a touch that travels into a scroll, and then releases nothing', () => {
    const dragged = run([
      { kind: 'press', pointer: 2, at: { x: 100, y: 60 } },
      { kind: 'drag', pointer: 2, at: { x: 100, y: 20 }, touch: true },
      { kind: 'release', pointer: 2, at: { x: 100, y: 20 } },
    ]);
    expect(dragged.effects).toEqual([]);
    expect(dragged.state.scroll.target).toBe(80);
    expect(dragged.state.urlWritten).toBe(false);
    // Held and scrolling, the touch shows no press on the choice it began on.
    const scrolling = run([
      { kind: 'press', pointer: 2, at: { x: 100, y: 60 } },
      { kind: 'drag', pointer: 2, at: { x: 100, y: 20 }, touch: true },
    ]);
    expect(liveChoice(scrolling.state, world()).pressed).toBe(false);
    // A mouse that moves while down does not scroll.
    const moved = run([
      { kind: 'press', pointer: 3, at: { x: 100, y: 60 } },
      { kind: 'drag', pointer: 3, at: { x: 100, y: 20 }, touch: false },
    ]);
    expect(moved.state.scroll.target).toBe(0);
  });
});

describe('the keyboard', () => {
  it('moves focus through the reachable choices in order with the ring, scrolling one into view', () => {
    const tabbed = run([{ kind: 'key', key: 'Tab', shift: false }]);
    expect(tabbed.state.focus).toBe('a');
    expect(tabbed.state.focusVisible).toBe(true);
    const again = run([{ kind: 'key', key: 'Tab', shift: false }], world(), tabbed.state);
    expect(again.state.focus).toBe('b');
    // b sits below the viewport: the scroll centres it.
    expect(again.state.scroll.target).toBe(2000 - 900 + 20);
    const third = run([{ kind: 'key', key: 'Tab', shift: false }], world(), again.state);
    expect(third.state.focus).toBe('chip');
    const hidden = run([{ kind: 'key', key: 'Tab', shift: false }], world(false), again.state);
    expect(hidden.state.focus).toBe('a');
    const back = run([{ kind: 'key', key: 'Tab', shift: true }], world(), tabbed.state);
    expect(back.state.focus).toBe('chip');
  });

  it('activates the focused choice on Enter and Space, pages on Space with none, clears on Escape', () => {
    const focused = run([{ kind: 'key', key: 'Tab', shift: false }]).state;
    expect(run([{ kind: 'key', key: 'Enter', shift: false }], world(), focused).effects).toEqual([
      'activate:a',
    ]);
    expect(run([{ kind: 'key', key: ' ', shift: false }], world(), focused).effects).toEqual([
      'activate:a',
    ]);
    const paged = run([{ kind: 'key', key: ' ', shift: false }]);
    expect(paged.state.scroll.target).toBe(1620);
    const cleared = run([{ kind: 'key', key: 'Escape', shift: false }], world(), focused).state;
    expect(cleared.focus).toBeNull();
    expect(cleared.focusVisible).toBe(false);
  });

  it('scrolls by arrows, pages, Home and End, keeping the direction and the URL due', () => {
    const down = run([{ kind: 'key', key: 'ArrowDown', shift: false }]);
    expect(down.state.scroll.target).toBe(80);
    expect(down.state.direction).toBe(1);
    const end = run([{ kind: 'key', key: 'End', shift: false }]);
    expect(end.state.scroll.target).toBe(6000);
    const home = run([{ kind: 'key', key: 'Home', shift: false }], world(), end.state);
    expect(home.state.scroll.target).toBe(0);
    expect(home.state.direction).toBe(-1);
    const up = run([{ kind: 'key', key: 'PageUp', shift: false }], world(), end.state);
    expect(up.state.scroll.target).toBe(6000 - 1620);
    expect(up.state.urlWritten).toBe(false);
  });
});

describe('the tick', () => {
  it('settles the scroll, writes the URL once idle, and paints the hover past the dwell', () => {
    const w = world();
    const wheeled = interact(AT_START, { kind: 'wheel', css: 100 }, w, 1000).state;
    expect(wheeled.scroll.target).toBe(200);
    const early = interact(wheeled, { kind: 'tick', now: 1100, dt: 16 }, w);
    expect(early.effects.map((e) => e.kind)).toEqual(['pump']);
    expect(early.state.urlWritten).toBe(false);
    const idle = interact(
      { ...early.state, scroll: { y: 200, target: 200 } },
      { kind: 'tick', now: 1300, dt: 16 },
      w
    );
    expect(idle.effects.map((e) => e.kind)).toEqual(['writeUrl']);
    expect(idle.state.urlWritten).toBe(true);
    // Pointing at a choice starts its dwell; past the dwell its hover is painted, once.
    const pointed = interact(AT_START, { kind: 'point', at: { x: 100, y: 60 } }, w).state;
    const started = interact(pointed, { kind: 'tick', now: 2000, dt: 16 }, w);
    expect(started.state.dwell).toEqual({ id: 'a', since: 2000 });
    expect(started.state.painted).toBeNull();
    const matured = interact(started.state, { kind: 'tick', now: 2130, dt: 16 }, w);
    expect(matured.state.painted).toEqual({ id: 'a', state: 'hover' });
    expect(matured.state.paintedAt).toBe(2130);
    expect(matured.effects.map((e) => e.kind)).toEqual(['pump']);
    const held = interact(matured.state, { kind: 'tick', now: 2200, dt: 16 }, w);
    expect(held.effects).toEqual([]);
    // Leaving shows the rest at once.
    const left = interact({ ...held.state, pointer: null }, { kind: 'tick', now: 2300, dt: 16 }, w);
    expect(left.state.painted).toBeNull();
    expect(left.effects.map((e) => e.kind)).toEqual(['pump']);
    expect(liveChoice(matured.state, w)).toEqual({
      choice: a,
      hovered: true,
      pressed: false,
      disabled: false,
    });
  });

  it('reads the pressed state off the press on the live choice', () => {
    const w = world();
    const pressed = run([{ kind: 'press', pointer: 1, at: { x: 100, y: 60 } }], w).state;
    expect(liveChoice(pressed, w).pressed).toBe(true);
    const focusedOnly = { ...AT_START, focus: 'b' };
    expect(liveChoice(focusedOnly, w)).toEqual({
      choice: b,
      hovered: false,
      pressed: false,
      disabled: false,
    });
  });
});

describe('the painted state', () => {
  it('paints the focus from the keyboard alone, and a pointer press paints no ring', () => {
    const w = world();
    const tabbed = interact(AT_START, { kind: 'key', key: 'Tab', shift: false }, w, 1000);
    const shown = interact(tabbed.state, { kind: 'tick', now: 1016, dt: 16 }, w);
    expect(shown.state.painted).toEqual({ id: 'a', state: 'focus' });
    expect(shown.effects.map((e) => e.kind)).toEqual(['pump']);
    // Escape clears the focus and its painting.
    const cleared = interact(shown.state, { kind: 'key', key: 'Escape', shift: false }, w, 1032);
    expect(
      interact(cleared.state, { kind: 'tick', now: 1048, dt: 16 }, w).state.painted
    ).toBeNull();
    // A pointer's activation focuses without the ring: no focus variant follows.
    const pressed = run([
      { kind: 'press', pointer: 1, at: { x: 100, y: 60 } },
      { kind: 'release', pointer: 1, at: { x: 100, y: 60 } },
    ]);
    const after = interact(
      { ...pressed.state, pointer: null },
      { kind: 'tick', now: 2000, dt: 16 },
      w
    );
    expect(after.state.focus).toBe('a');
    expect(after.state.painted).toBeNull();
  });

  it('prefers the hover under the pointer to the focus, and returns to the focus on leaving', () => {
    const w = world();
    const focused = interact(AT_START, { kind: 'key', key: 'Tab', shift: false }, w, 1000).state;
    const pointed = interact(focused, { kind: 'point', at: { x: 100, y: 15 } }, w, 1000).state;
    const dwelt = interact(pointed, { kind: 'tick', now: 1000, dt: 16 }, w).state;
    const matured = interact(dwelt, { kind: 'tick', now: 1130, dt: 16 }, w).state;
    expect(matured.painted).toEqual({ id: 'chip', state: 'hover' });
    const left = interact({ ...matured, pointer: null }, { kind: 'tick', now: 1146, dt: 16 }, w);
    expect(left.state.painted).toEqual({ id: 'a', state: 'focus' });
  });

  it('keeps a disabled choice in the focus order and under the pointer, but activates nothing', () => {
    const off = choice('off', 100, true, undefined, true);
    const w: World = { ...world(), choices: [off, b] };
    const tabbed = interact(AT_START, { kind: 'key', key: 'Tab', shift: false }, w, 1000).state;
    expect(tabbed.focus).toBe('off');
    expect(interact(tabbed, { kind: 'key', key: 'Enter', shift: false }, w, 1000).effects).toEqual(
      []
    );
    const pressed = run(
      [
        { kind: 'press', pointer: 1, at: { x: 100, y: 60 } },
        { kind: 'release', pointer: 1, at: { x: 100, y: 60 } },
      ],
      w
    );
    expect(pressed.effects).toEqual([]);
    const held = run([{ kind: 'press', pointer: 1, at: { x: 100, y: 60 } }], w).state;
    expect(liveChoice(held, w)).toMatchObject({ choice: off, pressed: false, disabled: true });
  });
});
