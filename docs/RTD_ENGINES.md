# The engines of the real-time diffusion UI

**Status:** proposition. Extends docs/REAL_TIME_DIFFUSION_UI.md (§7 the document,
§8 components, §9 the guidelines, §13 parity); nothing here changes the
acceptance A1–A12. **Owner:** `apps/real-time-diffusion-ui-poc`.

The canvas is one `<canvas>`, every pixel the model's. What runs it today is
one page module and one runtime module, each over a thousand lines, with the
engines a modern UI needs folded inside them. This document names those
engines, gives each a contract and a home, states what of it already stands,
and orders the landing. The measure is the owner's: a component gets its
feedback and interaction for free; data changes reach the screen without a
hand in the page; a new section is a composer registered against the site's
section list, not a paragraph of `home.ts`.

The rules that bind every engine: pure and typed (a function of its inputs,
testable without a browser); no DOM (docs/ZERO_DOM.md); every literal a token
with provenance; the Web Interface Guidelines mapped as §9 maps them; the
site's copy modules, never the canvas's own words.

---

## 1. The pipeline

```
data ──► compose ──► layout ──► plan ──► render ──► present
  ▲          ▲                    ▲                     ▲
  │          │                    │                     │
input ──► interaction ────────────┴──── motion ─────────┘
```

Two clocks run it: the **wall clock** is a data source (time left, "counted
19 days ago", the launch); the **frame clock** is an intent the interaction
and motion engines fold each tick. The interaction engine *selects* a
choice's live state (dwell, focus, press); the component engine *declares*
what each state prints; the render engine *keys* the state's variant; the
motion engine moves between them.

| Engine | Owns | Home today | Home proposed |
|---|---|---|---|
| **Component** (§2) | pure components, their states, their feedback | `components/primitives.ts`, `components/meta.ts` | `components/` (states added to the contract) |
| **Data** (§3) | sources, reads, freshness, the clock, optimism | `runtime/data.ts`, `Desks` in `app.ts` | `engine/data/` |
| **Composition** (§4) | the page as an ordered list of section composers, sheets, grids, versions | `pages/home.ts` (1,686 lines) | `pages/sections/*.ts` + `engine/compose/` |
| **Layout** (§5) | the box tree, text, RTL, measurement | `layout/`, `text/` | unchanged |
| **Interaction** (§6) | pointer, keys, touch → intents; focus, press, dwell | `runtime/hit.ts` + handlers in `app.ts` | `engine/input/` |
| **Motion** (§7) | transitions, tweens, reduced motion, reveal | `RUNTIME.present.*`, `tokens/motion.ts`, ad-hoc in `app.ts` | `engine/motion/` |
| **Render** (§8) | the frame plan, guides, the channel, keyframes, caches | `runtime/frames.ts`, `painter.ts`, `channel.ts`, `drift.ts` | `engine/render/` |
| **Present** (§9) | the GPU scene: layers, crossfades, lift | `runtime/present.ts` | unchanged |
| **Overlay** (§10) | fixed roots, sheets, focus traps, Escape | §13.6 in `app.ts` | `engine/overlay/` |
| **Route** (§11) | URL ↔ state | `runtime/history.ts` | unchanged |

`app.ts` becomes the wiring: it owns no rule of its own.

---

## 2. The component engine

**Contract.** A component is `(theme, props) → Element`, frozen records from
typed factories (§8 of the parent). Every interactive component is a `choice`
with a stable id, a target (`opens | leaves | acts`), and a **state sheet**:

```ts
type Painted = 'hover' | 'focus' | 'selected' | 'pending';
interface StateSheet {
  readonly hover?: Hover;      // painted (§13.5): fill, ink, underline, edge
  readonly focus?: Hover;      // defaults to hover
  readonly selected?: Hover;   // a tab, a chip, an answered option
  readonly pending?: string;   // the loading copy, ending in "…"
  readonly disabled?: boolean; // hit-tested, refused with its copy; keeps its place in the focus order
}
```

`Meta.choice` carries `states: StateSheet`, `hover` being its first row
(today `hover?: Hover`; `Choice.hover`, the guide's `hover`, the tick and
`digestOf` read it, and move with it). A painted state is a **variant
keyframe** of the frames the choice crosses (as hover is, §13.5), keyed
`:s=<state>:<id>` by the render engine, so every state is the model's
pixels. The **press** stays the presenter's press (a translate of the
model's pixels, parent §13.5), never a painting. The motion engine tweens
the lift, the press and the crossfade between rest and variant.

**Feedback, per the guidelines (§9):** hover, pressed and focus more prominent
than rest. Focus always lifts (parent §9: visible, never suppressed); the
painted focus variant arrives from the keyboard alone (`focus-visible`: a
pointer press lifts and presses, it paints no ring). A pending choice stays
a hit target and shows its copy; a disabled choice keeps its place in the
focus order and says why on press. Hit targets 44 CSS px. A choice's label
clamps; long, short and empty copy each lay out.

**Stands:** `Meta.choice.states` (the sheet: `hover`, `focus` defaulting to
`hover`, `selected`, `disabled`) and `Meta.choice.selected`; `PaintedState`
(`hover`, `focus`) and `Painted {id, state}`; the variant key
`<rest>:s=<state>:<id>` (`variantOf`, `variantNamed`); the guide prints a
painted choice's row, the keyboard focus under the site's ring
(`press.focus`: `--focus-ring-width` outside `--focus-ring-offset`, in the
glyph ink), and a selected choice's row at rest; the reducer paints the
hover past the dwell, else the focus while `focusVisible`; a disabled choice
keeps its focus place and hit rect, neither lifts nor presses, and activates
nothing; the section digest reads the sheet and the selected mark. A13
holds; lift and press in the presenter, 44 px hit rects.
**Missing:** `pending` (the loading copy ending in "…", with the data
engine's optimistic answer, §3); composers declaring `selected` and
`disabled` rows (the desk tabs, an answered option) - the sheet prints them
once declared.

**Acceptance.** Unit: a choice's sheet yields the variant guide per state and
a byte-identical tree across states that do not change layout. E2E A13: a
choice hovered, focused by Tab, selected and pending each present their own
keyframe (the pixels of the variant differ from rest inside the box and match
outside); a pointer press presses and paints no ring.

---

## 3. The data engine

**Contract.** Typed **sources**, a **store**, and **bindings**.

```ts
type Source = 'locality' | 'local' | 'national' | 'field' | 'scores' | 'catalogue' | 'clock';
interface Store {
  read<S extends Source>(source: S): Value<S>;
  subscribe(sources: readonly Source[], onChange: () => void): () => void;
  dispatch(intent: DataIntent): void;   // choose town, answer, locate, refresh
}
```

Reads are cancellable per scope (as `readDesk` is), a failure is a state
(`unavailable`), a read in flight is `loading`. **Freshness:** a source
declares its window (the site's edge-cache window for the civic reads); the
engine refreshes on the window, on `visibilitychange` to visible, and on
`online`. **The clock** is a source: it ticks on the minute so time left,
"counted 19 days ago" and the closing board's cells move without a reload.
**Optimism:** an answer chosen marks the ballot `answered` in the store before
the page leaves for the site, so the choice shows `selected` at once (the
site's `answered` state), and a refresh reconciles. A destructive act never
completes optimistically (§9: confirm or undo).

**Recompose.** A source's change recomposes the page; the render engine
re-renders only frames whose digest changed (the plan's rule), so the cost of
a change is one layout. Bindings (a composer naming its sources, the store
recomposing only those) wait until `stats.layoutMs` breaches A3's gap: the
layout is measured first. The URL carries the state the guidelines say it
should (town, version, look, place).

**Stands:** `readDesk`, cancellation per town, `Desks` state, recompose on
arrival, the URL.
**Missing:** the store and subscriptions (state is `let` variables in
`app.ts`); the wall clock as a source (`now` is set once per read); freshness
windows and visibility refresh; the optimistic answered state.

**Acceptance.** Unit: the store's reducer under every intent; a clock tick
recomposes and re-keys only the sections whose print read it. E2E A14: with
the clock stepped across a minute, the board's cell and the card's "closes
in" reprint and only the desk's frames are re-ordered; a town chosen cancels
the previous town's reads; an answer chosen shows selected before navigation.

---

## 4. The composition engine

**Contract.** The page is the site's section list composed in order:

```ts
type Composer = (ctx: ComposeContext) => BoxElement | null;   // a box with `role: 'section'` meta, or no section yet
interface ComposeContext { t: Theme; frame: FrameSize; input: HomeInput; wide: boolean }  // `input` becomes the store's reads (§3)
const COMPOSERS: Record<HomeSection, Composer>;
const page = HOME_SECTIONS.flatMap((id) => COMPOSERS[id](ctx) ?? []);
```

`HOME_SECTIONS` (`@sync/civic`) is the order on both faces (§13.7). The
engine owns the page rules: sheets (100svh with the nav reserve), the desk
sheet and its foot strip, the grid pass (§6), breakpoints, the slot's
versions (§13.12), overlay roots (§10). A composer owns one section and reads
the store through its bindings.

**Stands:** the section list; the registry (`COMPOSERS` in `pages/home.ts`)
with one file per section (`pages/sections/`) and the page rules they share
(`pages/rules.ts`); the context object.
**Missing:** the store behind the context (§3); a composer's own test of its
section alone.

**Acceptance.** Unit: the page's section ids equal `HOME_SECTIONS` for every
data state; a composer removed leaves the others' goldens unchanged. E2E:
A7 as it stands.

---

## 5. The layout engine

Yoga over the box tree, text measured and broken in the text engine, RTL from
the locale, sections spanned for the plan. Stands; unchanged. Its rule for
the guidelines: every text box clamps (`lines`), flex children shrink
(`min-w-0` is `shrink: 1` with `basis: 0`), no measurement in JavaScript
outside the engine.

---

## 6. The interaction engine

**Contract.** Device events become **intents**, a pure reducer folds intents
into an interaction state, and the state names what to present:

```ts
type Intent =
  | { kind: 'point'; at: Point } | { kind: 'leave' }
  | { kind: 'press'; pointer: number; at: Point } | { kind: 'drag'; pointer: number; at: Point; touch: boolean }
  | { kind: 'cancel'; pointer: number } | { kind: 'release'; pointer: number; at: Point }
  | { kind: 'wheel'; css: number } | { kind: 'key'; key: Key; shift: boolean }
  | { kind: 'go'; y: number; jump: boolean }      // the runtime moves the page: a place restored, a section opened, a resize
  | { kind: 'tick'; now: number; dt: number };    // the frame clock
interface Interaction { pointer; focus: string | null; focusVisible: boolean; pressing: Pressing | null; dwell: Dwell | null; painted: string | null; paintedAt: number; scroll: Scroll; direction: 1 | -1; scrolledAt: number; urlWritten: boolean }
interface World { choices; reachable: (choice: Choice) => boolean; scale; viewportHeight; viewportCssHeight; max; reducedMotion; tokens }  // what the reducer reads of the page, per step
const interact: (state: Interaction, intent: Intent, world: World, now: number) => { state: Interaction; effects: Effect[] };
const liveChoice: (state: Interaction, world: World) => { choice: Choice | null; hovered: boolean; pressed: boolean };
```

Effects are what the runtime performs: `activate`, `pump` (the frames wanted
changed), `writeUrl`; the state sheet adds `paintState(id, state)`. The
scroll is interaction state, so the runtime's own moves are intents too
(`go`), and the reducer alone writes it. Hit-testing (`hit.ts`) stays pure. The
reducer selects the live state of every choice: pointed, dwelt (its painted
hover), focused and how (keyboard or pointer), pressed. The keyboard:
Tab/Shift-Tab in document order among the roots shown, Enter/Space activate,
Escape clears focus and closes an overlay, arrows and Page keys scroll,
Home/End. Touch: `touch-action: pinch-zoom` on the canvas (parent §9: zoom
stays the reader's); a swipe scrolls, a tap activates, a drag never selects.

**Stands:** `engine/input/interact.ts`: the reducer over every intent,
`liveChoice` (the choice the reader is on, hovered or focused, pressed),
`focusVisible` (Tab sets it, a pointer's activation clears it), effects as
data; `app.ts` turns events into intents and performs the effects, and holds
one `Interaction` in place of its scroll, pointer, focus, press and dwell
variables. Unit-tested under the intent sequences below.
**Missing:** Escape closing an overlay (§10); the painted-state effect (§2).

**Acceptance.** Unit: the reducer under every intent sequence (hover, dwell,
press-release on the same and another choice, Tab wrap, Escape). E2E A4 and
A6 as they stand; A13 for the states.

---

## 7. The motion engine

**Contract.** Every movement names a **transition** from one table:

```ts
const TRANSITIONS = {
  lift:      { ms: press.motion.durationSnapMs, ease: press.motion.ease },   // hover/focus lift
  press:     { ms: press.motion.durationSnapMs, ease: press.motion.ease },
  variant:   { ms: RUNTIME.present.crossfadeMs, ease: 'linear' },            // a state's keyframe in
  keyframe:  { ms: RUNTIME.present.crossfadeMs, ease: 'linear' },            // a newer keyframe in
  reveal:    { ms: press.motion.durationRevealMs, ease: press.motion.easeReveal }, // the dock
  stagger:   { stepMs: ..., ease: press.motion.ease },                        // rows of a section arriving
} as const;
```

with `tween(from, to, elapsed, transition, reducedMotion)` pure. Only the
presenter's transform and blend move (§9: transform and opacity); nothing
repaints for motion. Every tween is interruptible (it follows its target
each tick). Reduced motion snaps every transition. A **reveal** is allowed
by A2: a section's frames arriving crossfade in staggered by row, top to
bottom, so a page fills as a column of paper rather than popping.

**Stands:** `engine/motion/`: `TRANSITIONS` (lift, press, variant,
keyframe, reveal, dwell, snap), each read off the press tokens and the
presenter's limits; `progress`, `tween`, `leaving` (the convex partner of an
arrival) and `follow` (an exponential approach, interruptible by
construction), each taking the clock and reduced motion. The runtime's lift,
crossfades and dock slide read the table; no motion constant is inline.
**Missing:** the stagger (step 7).

**Acceptance.** Unit: `tween` at 0, mid, end, reduced. E2E A3 (the rate) and
A9 (drift) as they stand; A13's variant crossfade timed within the table.

---

## 8. The render engine

The frame plan (§7 of the parent), guide painting in the worker, the channel,
keyframe ordering (viewport first, then ahead, then behind), drift (§13.4),
the byte budget, Cache Storage for static sections. **Stands** in four
modules. **Proposed:** one façade `render(plan, priorities) → keyframes` with
the ordering rule and the caches inside it, so the wiring holds no queue of
its own; a **state variant** is a plan entry like any other (the component
engine names it, the render engine paints it).

---

## 9. The presenter

Unchanged (§7 of the parent): layers, convex combinations, the lift. It
gains nothing but the transitions' outputs.

---

## 10. The overlay engine

**Contract.** An overlay is a root laid in viewport space (§13.6) with a
**policy**: `fixed` (the dock, the style control) or `modal` (a sheet). A
modal traps focus in its choices, closes on Escape and on its scrim, returns
focus to the choice that opened it, and contains its scroll. The site's
participation dialog - the one act the canvas still leaves the page for -
becomes a modal overlay: the ballot's answers, the confirmation, the pending
state, the answered line.

**Stands:** fixed roots, the dock's reveal, the control's fold; which roots
stand is interaction state (§6), so Tab reaches a root's choices only while it
shows.
**Missing:** the policy; the modal; focus return.

**Acceptance.** E2E A15: a modal opened by Enter traps Tab, closes on Escape
with focus back on its opener, and the frames under it do not lift.

---

## 11. The route engine

`history.ts`: section, offset, town, look, version. Stands. The data
engine's intents write it; the interaction engine's effects push it.

## 11a. The engines a modern UI needs that no one asked for

Named here so each has an owner; each is small.

- **Viewport policy**: resize debounce, the scale held while frames re-key,
  the reader's place kept (§7 of the parent) - stands in `app.ts` unnamed;
  moves to `engine/viewport/`.
- **Focus preservation**: focus is an id, so it survives a recompose; a
  focused choice whose section changed height scrolls back into view after
  the recompose (the guidelines' scroll-margin, on the canvas).
- **Pictures**: the plates and pictures read once with the layout engine
  (`runtime/pictures.ts`, `paint/plates.ts`), with the boot's wait and the
  hatch block on failure - an engine with its own cache.
- **Caches**: Cache Storage for the static sections' keyframes (§7 of the
  parent), keyed as the plan keys them; owned by the render engine.
- **Diagnostics**: `__rtd` stats, the renderer watch, `layoutMs`, and the one
  error boundary the surface has - no keyframe within the deadline leaves for
  the readable site; a lost worker or socket is a wait with a reason in the
  stats, never a blank without one.
- **Locale**: `Intl` for every date, number and plural (the copy modules do
  this); `dir` and the floor from the locale; the salt carries the locale.

---

## 12. Landing order

Each step lands green on the unit and e2e suites and leaves the goldens
unchanged unless the step is about pixels.

1. **Composition registry** (§4): `pages/sections/<id>.ts`, `COMPOSERS`, the
   context object over today's input; `home.ts` is the registry. Landed;
   goldens held (a frame's key carries the laid tree's digest, not a file).
2. **Interaction reducer** (§6): `engine/input/interact.ts` with its tests;
   `app.ts` feeds it events and performs effects. Pure refactor; A4, A6 hold.
   The prerequisite of every painted state. Landed; A4, A6, A10 held.
3. **Motion table** (§7): `TRANSITIONS`, `tween`; the presenter's inline
   constants read from it. Pure refactor; A3, A9 hold. Landed; A3 counts
   from the first keyframe crossfaded in (the browser's first content frame
   is presented at its own one-time cost).
4. **State sheet** (§2): `states` on the choice meta, the variant key with
   its state, focus-visible, selected and pending painted, disabled. A13. The
   goldens re-key once (the digest reads the sheet). Landed with hover,
   focus, selected and disabled; `pending` lands with the data store (step 5).
5. **Data store** (§3): sources, subscriptions, the wall clock, freshness,
   the optimistic answer; the composers' context reads it. A14.
6. **Modal overlay** (§10): the participation sheet on the canvas. A15.
7. **Reveal** (§7): the staggered arrival.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| Plan agent, fresh context, read-only | The engine boundaries, the two clocks, state selection against declaration, the landing order against the frame key, bindings, the engines unnamed, the contract collisions with `Meta`, `Choice`, `variantOf`, §9 and §13.5 of the parent | 2026-09-29 | Incorporated |
