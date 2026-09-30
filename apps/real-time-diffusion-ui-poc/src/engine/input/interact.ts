/**
 * The interaction engine (docs/RTD_ENGINES.md §6): device events become
 * intents, a pure reducer folds each intent into the interaction state - the
 * pointer, the focus and how it arrived, the press, the dwell and the hover
 * it paints, the scroll - and names the effects the runtime performs. No
 * event, canvas or clock is read here; the frame clock arrives as a tick.
 * The keyboard and pointer rules of docs/REAL_TIME_DIFFUSION_UI.md §8-§9:
 * Tab and Shift-Tab through the choices reachable in document order,
 * scrolling one into view; Enter and Space activate the focused choice;
 * Escape clears focus; arrows, Page keys, Home and End scroll; a press and a
 * release count on the same choice alone, and a pointer that travels is a
 * scroll, not a press.
 */

import type { Painted } from '../../components';
import type { Choice } from '../../runtime/hit';
import { choiceAt, nextChoice } from '../../runtime/hit';
import { jumpTo, scrollBy, scrollTo, settle, type Scroll, AT_REST } from '../../runtime/scroll';

/** A point on the canvas, CSS px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A pointer down: which pointer, the choice it began on, where it is, whether it has scrolled. */
export interface Pressing {
  readonly pointer: number;
  readonly choice: string | null;
  readonly y: number;
  readonly scrolled: boolean;
}

/** The choice pointed at or focused, since when (the frame clock). */
export interface Dwell {
  readonly id: string;
  readonly since: number;
}

export interface Interaction {
  readonly pointer: Point | null;
  readonly focus: string | null;
  /** The focus arrived by the keyboard: its painted variant shows (`focus-visible`). */
  readonly focusVisible: boolean;
  readonly pressing: Pressing | null;
  readonly dwell: Dwell | null;
  /** The choice painted in a state - its hover past the dwell, its focus from the keyboard - and since when. */
  readonly painted: Painted | null;
  readonly paintedAt: number;
  readonly scroll: Scroll;
  /** The way the reader last scrolled: what the render engine orders ahead of. */
  readonly direction: 1 | -1;
  readonly scrolledAt: number;
  /** The URL carries the place; false from a scroll until the idle write. */
  readonly urlWritten: boolean;
}

export const AT_START: Interaction = {
  pointer: null,
  focus: null,
  focusVisible: false,
  pressing: null,
  dwell: null,
  painted: null,
  paintedAt: 0,
  scroll: AT_REST,
  direction: 1,
  scrolledAt: 0,
  urlWritten: true,
};

export type Key =
  | 'ArrowDown'
  | 'ArrowUp'
  | 'PageDown'
  | 'PageUp'
  | ' '
  | 'Home'
  | 'End'
  | 'Tab'
  | 'Enter'
  | 'Escape';

const KEYS: ReadonlySet<string> = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  ' ',
  'Home',
  'End',
  'Tab',
  'Enter',
  'Escape',
]);

export const isKey = (key: string): key is Key => KEYS.has(key);

export type Intent =
  | { readonly kind: 'point'; readonly at: Point }
  | { readonly kind: 'leave' }
  | { readonly kind: 'press'; readonly pointer: number; readonly at: Point }
  /** A pointer moving while down: a touch that travels scrolls the page. */
  | { readonly kind: 'drag'; readonly pointer: number; readonly at: Point; readonly touch: boolean }
  | { readonly kind: 'cancel'; readonly pointer: number }
  | { readonly kind: 'release'; readonly pointer: number; readonly at: Point }
  /** A wheel turn, CSS px. */
  | { readonly kind: 'wheel'; readonly css: number }
  | { readonly kind: 'key'; readonly key: Key; readonly shift: boolean }
  /** The runtime moves the page: a place restored, a section opened, a resize. */
  | { readonly kind: 'go'; readonly y: number; readonly jump: boolean }
  /** The frame clock: the scroll settles, the dwell matures, the URL write comes due. */
  | { readonly kind: 'tick'; readonly now: number; readonly dt: number };

/** What the reducer reads of the page and the runtime's tokens. Pure values, per step. */
export interface World {
  readonly choices: readonly Choice[];
  /** Whether a choice can be reached: an overlay root's only while it shows. */
  readonly reachable: (choice: Choice) => boolean;
  /**
   * The document point under a viewport point (model px) at a scroll: what
   * is drawn there - the scroll added, or through a stacking the presenter
   * draws (docs/RTD_ANIMATION.md §4). Absent, the scroll added.
   */
  readonly documentAt?: (x: number, y: number, scroll: number) => { x: number; y: number };
  /** Model px per CSS px. */
  readonly scale: number;
  /** The viewport, model px tall, and CSS px tall. */
  readonly viewportHeight: number;
  readonly viewportCssHeight: number;
  /** The scroll's floor: the document's height less the viewport's. */
  readonly max: number;
  readonly reducedMotion: boolean;
  readonly tokens: {
    readonly arrowCss: number;
    readonly pageShare: number;
    readonly dragShare: number;
    readonly scrollMs: number;
    readonly urlIdleMs: number;
    readonly hoverDwellMs: number;
  };
}

export type Effect =
  | { readonly kind: 'activate'; readonly id: string }
  /** The frames wanted changed: the render engine orders again. */
  | { readonly kind: 'pump' }
  | { readonly kind: 'writeUrl' };

export interface Step {
  readonly state: Interaction;
  readonly effects: readonly Effect[];
}

const toModel = (world: World, css: number) => css * world.scale;

/** The topmost reachable choice under a canvas point: an overlay root's first, then the document's. */
export function choiceUnder(state: Interaction, at: Point | null, world: World): Choice | null {
  if (!at) return null;
  const over = choiceAt(
    world.choices.filter((choice) => choice.space === 'viewport' && world.reachable(choice)),
    toModel(world, at.x),
    toModel(world, at.y)
  );
  if (over) return over;
  const x = toModel(world, at.x);
  const y = toModel(world, at.y);
  const onPage = world.documentAt?.(x, y, state.scroll.y) ?? { x, y: y + state.scroll.y };
  return choiceAt(
    world.choices.filter((choice) => choice.space === 'document' && world.reachable(choice)),
    onPage.x,
    onPage.y
  );
}

/** The choice the reader is on: pointed at, else focused; and whether it is pressed. */
export function liveChoice(
  state: Interaction,
  world: World
): {
  readonly choice: Choice | null;
  readonly hovered: boolean;
  readonly pressed: boolean;
  /** A disabled choice neither lifts nor presses; a press that became a touch scroll presses nothing. */
  readonly disabled: boolean;
} {
  const hovered = choiceUnder(state, state.pointer, world);
  const focused =
    state.focus === null ? null : (world.choices.find(({ id }) => id === state.focus) ?? null);
  const choice = hovered ?? focused;
  const disabled = choice?.states?.disabled === true;
  return {
    choice,
    hovered: hovered !== null,
    pressed:
      !disabled &&
      choice !== null &&
      state.pressing?.choice === choice.id &&
      !state.pressing.scrolled,
    disabled,
  };
}

const samePainted = (a: Painted | null, b: Painted | null): boolean =>
  a === b || (a !== null && b !== null && a.id === b.id && a.state === b.state);

const scrolled = (state: Interaction, scroll: Scroll, delta: number, now: number): Interaction => ({
  ...state,
  scroll,
  direction: delta >= 0 ? 1 : -1,
  scrolledAt: now,
  urlWritten: false,
});

const still = (state: Interaction): Step => ({ state, effects: [] });

/** One intent folded in. */
export function interact(state: Interaction, intent: Intent, world: World, now = 0): Step {
  switch (intent.kind) {
    case 'point':
      return still({ ...state, pointer: intent.at });
    case 'leave':
      return still({ ...state, pointer: null });
    case 'press': {
      const pointed = { ...state, pointer: intent.at };
      return still({
        ...pointed,
        pressing: {
          pointer: intent.pointer,
          choice: choiceUnder(pointed, intent.at, world)?.id ?? null,
          y: intent.at.y,
          scrolled: false,
        },
      });
    }
    case 'drag': {
      const pointed = { ...state, pointer: intent.at };
      const { pressing } = state;
      if (pressing?.pointer !== intent.pointer || !intent.touch) return still(pointed);
      const travel = pressing.y - intent.at.y;
      if (
        !pressing.scrolled &&
        Math.abs(travel) <= world.tokens.dragShare * world.viewportCssHeight
      )
        return still(pointed);
      return still(
        scrolled(
          { ...pointed, pressing: { ...pressing, scrolled: true, y: intent.at.y } },
          jumpTo(state.scroll.target + toModel(world, travel), world.max),
          travel,
          now
        )
      );
    }
    case 'cancel':
      return still(
        state.pressing?.pointer === intent.pointer ? { ...state, pressing: null } : state
      );
    case 'release': {
      const began = state.pressing;
      if (began?.pointer !== intent.pointer) return still(state);
      const released = { ...state, pressing: null };
      if (began.scrolled) return still(released);
      const choice = choiceUnder(released, intent.at, world);
      if (choice?.id !== began.choice || choice.states?.disabled) return still(released);
      // A pointer's activation focuses without the ring: the focus arrived by hand.
      return {
        state: { ...released, focus: choice.id, focusVisible: false },
        effects: [{ kind: 'activate', id: choice.id }],
      };
    }
    case 'wheel':
      return still(
        scrolled(
          state,
          scrollBy(state.scroll, toModel(world, intent.css), world.max),
          intent.css,
          now
        )
      );
    case 'go':
      return still({
        ...state,
        scroll: intent.jump
          ? jumpTo(intent.y, world.max)
          : scrollTo(state.scroll, intent.y, world.max),
      });
    case 'key':
      return keyed(state, intent.key, intent.shift, world, now);
    case 'tick':
      return ticked(state, intent.now, intent.dt, world);
  }
}

function keyed(state: Interaction, key: Key, shift: boolean, world: World, now: number): Step {
  const page = world.viewportHeight * world.tokens.pageShare;
  const arrow = toModel(world, world.tokens.arrowCss);
  const by = (delta: number) =>
    still(scrolled(state, scrollBy(state.scroll, delta, world.max), delta, now));
  const activate = (): Step => {
    const choice = world.choices.find(({ id }) => id === state.focus);
    return choice && !choice.states?.disabled
      ? { state, effects: [{ kind: 'activate', id: choice.id }] }
      : still(state);
  };
  switch (key) {
    case 'ArrowDown':
      return by(arrow);
    case 'ArrowUp':
      return by(-arrow);
    case 'PageDown':
      return by(shift ? -page : page);
    case ' ':
      return state.focus !== null ? activate() : by(shift ? -page : page);
    case 'PageUp':
      return by(-page);
    case 'Home':
      return still(scrolled(state, scrollTo(state.scroll, 0, world.max), -1, now));
    case 'End':
      return still(scrolled(state, scrollTo(state.scroll, world.max, world.max), 1, now));
    case 'Tab': {
      const next = nextChoice(world.choices.filter(world.reachable), state.focus, shift ? -1 : 1);
      const focused = { ...state, focus: next?.id ?? null, focusVisible: next !== null };
      // A choice below or above the viewport comes into view, centred.
      if (
        next?.space === 'document' &&
        (next.rect.y < state.scroll.target ||
          next.rect.y + next.rect.height > state.scroll.target + world.viewportHeight)
      ) {
        const y = next.rect.y - world.viewportHeight / 2 + next.rect.height / 2;
        return still(
          scrolled(focused, scrollTo(state.scroll, y, world.max), y - state.scroll.target, now)
        );
      }
      return still(focused);
    }
    case 'Enter':
      return activate();
    case 'Escape':
      return still({ ...state, focus: null, focusVisible: false });
  }
}

function ticked(state: Interaction, now: number, dt: number, world: World): Step {
  const effects: Effect[] = [];
  const scroll = settle(state.scroll, dt, world.tokens.scrollMs, world.reducedMotion);
  let next: Interaction = { ...state, scroll };
  if (!state.urlWritten && now - state.scrolledAt > world.tokens.urlIdleMs) {
    next = { ...next, urlWritten: true };
    effects.push({ kind: 'writeUrl' });
  }
  // A moving viewport wants other frames.
  if (scroll.y !== state.scroll.y) effects.push({ kind: 'pump' });
  // The hover, painted past the dwell for a choice the site paints one on,
  // leaving shows the rest frames at once (§13.5); else the focus, painted
  // while it arrived by the keyboard (docs/RTD_ENGINES.md §2).
  const { choice, hovered } = liveChoice(next, world);
  const dwell =
    choice?.id !== state.dwell?.id ? (choice ? { id: choice.id, since: now } : null) : state.dwell;
  const dwelled =
    dwell && hovered && choice?.states?.hover && now - dwell.since >= world.tokens.hoverDwellMs
      ? dwell.id
      : null;
  const painted: Painted | null = dwelled
    ? { id: dwelled, state: 'hover' }
    : next.focusVisible && next.focus !== null
      ? { id: next.focus, state: 'focus' }
      : null;
  next = { ...next, dwell };
  if (!samePainted(painted, state.painted)) {
    next = { ...next, painted, paintedAt: now };
    effects.push({ kind: 'pump' });
  }
  return { state: next, effects };
}
