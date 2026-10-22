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
| **Present** (§9) | the GPU scene: layers, crossfades, the pose layer | `runtime/present.ts` | poses (docs/RTD_ANIMATION.md §4) |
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
  readonly rest?: Hover;       // at rest: the standing decoration a state restyles
  readonly hover?: Hover;      // painted (§13.5): fill, ink, underline, edge (start or below)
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
pixels. The **press** stays the presenter's (the site's `:active` as a
pose of the model's pixels, docs/RTD_ANIMATION.md §4), never a painting. The
motion engine poses hover, focus and press within a frame and crossfades
rest and variant.

**Feedback, per the guidelines (§9):** hover, pressed and focus more prominent
than rest. Focus is always posed (parent §9: visible, never suppressed);
the painted focus variant arrives from the keyboard alone (`focus-visible`:
a pointer press poses the press, it paints no ring). A pending choice stays
a hit target and shows its copy; a disabled choice keeps its place in the
focus order and says why on press. Hit targets 44 CSS px. A choice's label
clamps; long, short and empty copy each lay out.

**Stands:** `Meta.choice.states` (the sheet: `rest`, `hover`, `focus`
defaulting to `hover`, `selected`, `disabled`) and `Meta.choice.selected`;
`PaintedState` (`hover`, `focus`) and `Painted {id, state}`; the variant key
`<rest>:s=<state>:<id>` (`variantOf`, `derivedOf`); the guide prints a
painted choice's row, the keyboard focus under the site's ring
(`press.focus`: `--focus-ring-width` outside `--focus-ring-offset`, in the
glyph ink), a selected choice's row at rest, and otherwise its rest row (a
link's standing hair underline, a nav button's heavy rule under it: rows
the hover restyles, as the site's `:hover` restyles its `text-decoration`
and `border-block-end`); the reducer paints the
hover past the dwell, else the focus while `focusVisible`; a disabled choice
keeps its focus place and hit rect, is neither posed nor pressed, and
activates nothing; the section digest reads the sheet and the selected mark,
not the press. `Meta.choice.press` declares the site's `:active` (a fill, a
move by a rule or a scale). A13 and A16 hold; 44 px hit rects.
**Missing:** the casting state (the confirm choice disabled under the
site's submitting copy, §10); composers declaring `selected` and `disabled`
rows (the desk tabs, a closed ballot's confirm) - the sheet prints them once
declared.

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
**No optimism for a cast.** A ballot shows answered only once the server
has recorded it, and shows the option the server returns (a vote already
cast returns the earlier ballot), never the option pressed. `answered` is
held beside `desks`, not inside it, so a refresh that arrives cannot erase
it; the sheet's state (§10) is store state for the same reason: an effect
settles it and two compositions read it.

**Recompose.** A source's change recomposes the page; the render engine
re-renders only frames whose digest changed (the plan's rule), so the cost of
a change is one layout. Bindings (a composer naming its sources, the store
recomposing only those) wait until `stats.layoutMs` breaches A3's gap: the
layout is measured first. The URL carries the state the guidelines say it
should (town, version, look, place).

**Stands:** `engine/data/`: the store as a pure reducer (`reduce`) over
`boot`, `town`, `arrived`, `field`, `clock`, `awake`, `show`, `map` and
`locality`, naming `read`, `cancel` and `recompose` effects; `due` and
`nextWake`. A read's freshness window is its response's shared-cache window
(`windowOf` reads `s-maxage`, else `max-age`: the site's edge names how long
its civic reads hold, 30 s today); several reads together go stale at the
soonest (`soonest`). The clock ticks on the next boundary of the finest unit
the section prints time in (`TIME_UNIT_MS`, `FINEST_TIME_UNIT` in
`civic-format`). A town read arriving after another town was chosen is
dropped; a refresh that fails keeps what the desk printed; a read that
brings the same data recomposes nothing; refreshes go out only while the
page is shown and the device online, and waking catches the clock up.
`app.ts` holds one `DataState`, performs the effects, and keeps one timer
set to the store's next wake. A14 holds.
**Missing:** the sheet's state, the cast and `answered` (§10, step 6d);
bindings (the store recomposes the page; layout stays inside A3).

**Acceptance.** Unit: the store's reducer under every intent; a town chosen
cancels the previous town's reads; a read with nothing new recomposes
nothing. E2E A14: with the clock stepped a day on, the town's desk reprints
its time left and re-keys, and the sections that print no time keep every
key.

---

## 4. The composition engine

**Contract.** The page is the site's section list composed in order:

```ts
type Composer = (ctx: ComposeContext) => BoxElement | null;   // a box with `role: 'section'` meta, or no section yet
interface ComposeContext { t: Theme; frame: FrameSize; input: HomeInput; wide: boolean }  // `input` becomes the store's reads (§3)
const COMPOSERS: Record<HomeSection, Composer>;
const page = HOME_SECTIONS.flatMap((id) => COMPOSERS[id](ctx) ?? []);
```

`HOME_SECTIONS` (`@sync/civic`) is the canvas's page; the readable site
prints each page's running order and marks its census (`sectionsOf`,
docs/HOME_COMPOSER.md §2), and A7 holds the canvas's page to the readable
home's (§13.7). The engine owns the page rules: sheets (100svh with the nav
reserve), the desk sheet and its foot strip, the grid pass (§6),
breakpoints, the slot's versions (§13.12), overlay roots (§10). A composer
owns one section and reads the store through its bindings.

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
the locale, sections spanned for the plan. Its rule for the guidelines:
every text box clamps (`lines`), flex children shrink (`min-w-0` is
`shrink: 1` with `basis: 0`), no measurement in JavaScript outside the
engine.

A box the site scales with `transform: scale()` - the field's readings, its
dust, the score cards, each by its depth - the composer draws at its scale,
and declares `scaled: { by, origin }`: the engine places it as CSS does,
the box its insets hold at `1 / by` of its size, scaled about `origin`
(shares of the box, physical, as `transform-origin`), its contents moving
with it and the flow around it untouched: on each axis it moves by
`(size − size / by) × (f − origin)` from where its insets put it, `f` 1
where they hold its far edge (right, bottom) and 0 its near, so held by the
origin's own corner it stays. The origins are a row
of the shared field table (`DEPTH_ORIGIN`), beside the depth terms.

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
  snap:      { ms: press.motion.durationSnapMs, ease: press.motion.ease },   // hover, focus, press poses
  variant:   { ms: RUNTIME.present.crossfadeMs, ease: 'linear' },            // a state's keyframe in
  keyframe:  { ms: RUNTIME.present.crossfadeMs, ease: 'linear' },            // a newer keyframe in
  reveal:    { ms: press.motion.durationRevealMs, ease: press.motion.easeReveal }, // the dock
  stagger:   { stepMs: ..., ease: press.motion.ease },                        // rows of a section arriving
} as const;
```

with `tween(from, to, elapsed, transition, reducedMotion)` pure. Only the
presenter's warp, palette maps and blend move (§9); nothing repaints for
motion. Every movement is interruptible: live values retarget from where
they are (docs/RTD_ANIMATION.md §4). Reduced motion snaps every transition. A **reveal** is allowed
by A2: a section's frames arriving crossfade in staggered by row, top to
bottom, so a page fills as a column of paper rather than popping.

**Stands:** `engine/motion/`: `TRANSITIONS` (variant, keyframe, reveal,
dwell, snap), each read off the press tokens and the presenter's limits;
`progress`, `tween` and `leaving` (the convex partner of an arrival), each
taking the clock and reduced motion; and the animation engine
(docs/RTD_ANIMATION.md): eases, springs, animations, timelines, staggers,
live values, poses, palette maps, motion sheets and the driver. The
runtime's poses, crossfades and dock slide read the table; no motion
constant is inline.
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

### 8a. Damage: repainting what changed

A change to what a section prints re-keys every frame of the section, and
each repaints whole: 2.0 to 2.6 s for a frame on the dev Mac, several frames
to a section. A count, a time left, a locality face or a town's name waits
seconds behind stale frames. The population is every recompose that leaves
the laid geometry outside the changed boxes where it was: the wall clock's
time left (A14), the desks' counts as reads land, the town stamp, the map
docket's name, a ballot line answered. A locality face is not in it: every
face change moves the desk's rules or the section (RTD_ANIMATION §4).
Browsers answer the same problem with damage regions: repaint the
invalidated rect, composite it over what stands.

**Keys stay honest.** Frames are planned at the section's new digest, as
always: a key names the sketch it was painted from. What a damage changes
is how a missing new key is first filled. Its predecessor - the held
painting the recompose left stale - is the base; it keeps the laid subtree
it was sketched from, its painted origin and its phase, and stale bases
survive further recomposes until their successors land.

**Damage** (`runtime/damage.ts`, pure). The base's subtree and the new one
are walked in pre-order by structural position - child counts, kinds and
ids must agree. For each box whose own digest row changed, the damage root
is its lowest ancestor whose rect holds; if that is the section itself, it
is a reflow and the section repaints whole. The rows compared are the
digest's own (`paintRow`: a box's rect, what its role prints - an
instrument's value, a mark's symbol, a veil's share - and its words), so a
key changes exactly when a damage is found. The damage's extent is the
union of the root's old and new ink as the guide draws it - lines' font
boxes, outlines as their bands, whole-box roles as their boxes
(`paint/inked.ts`, held to the guide by a test that every mark the guide
makes for a box lies in them). A section is patched only while its
planned frames are the base's - the same rects, paint sizes, column cuts
and offset within the grid row - and none is painted at a lowered scale.
A frame cut hard takes patches as any other: its join is its own
painting's either way.

**Repairs, frame by frame.** A frame no extent reaches keeps its base's
painting under its new key with no request at all: its sketch is the
base's, and a request repeats byte for byte. The worker learns the alias,
so a later patch finds its base under either key.

**The patch.** Over the extents, each side is placed on the latent grid at
the smallest of a few compiled shapes (the renderer's smallest side,
doubled, to a side) that has a place for it, nearest centred, with each
edge in a gap of the ink - before and after, the frame's own edge bounding
what counts - so no ink crosses it; the two axes are placed against each
other until neither moves. Each edge inside the frame blends over the bare
paper between it and the nearest ink inside it, up to the feather and no
narrower than a latent cell; one on the frame's edge does not blend. A
patch that reaches the whole frame is a whole repaint. The guide sketches
the patch's rect from the new laid tree at the base's phase and at its own
offset, so it starts from the base's own noise (`noise.py`: one field over
the document, cropped).

**The composite successor.** The worker keeps the keyframes it made, twice
what the presenter holds, a patch as its base and itself. When a patch
lands it lays it over its base, weighted from none at a blending edge to
whole a feather in - a convex blend of two keyframes - and returns the
whole frame under the new key, provisional, at the base's phase. It lands
as any keyframe does and crossfades in over its base. The presenter, its
uniforms and its layers are unchanged. A patch whose base the worker no
longer holds fails, and the frame is painted whole.

**Converging.** A provisional frame is replaced by a whole repaint at its
key, ordered once nothing wanted is missing and before drift; a whole
keyframe lands over a provisional one at any phase, and a patch over
nothing of its key. A patch is ordered as the missing frame it repairs, so
drift waits behind it as behind any missing frame.

**The break-even,** from the bench's fit of a request's time to its area,
T(A) = k·A + s: one patch a frame, over a frame that is held, costs less
than the frame while it is smaller, so a frame takes patches until the
area patched into it since its last whole painting reaches its own; then
it is painted whole.

The pointer, poses and entrances read the new laid tree as they do.

**Measured** (`scripts/patch-bench.mjs`: the app's own render requests
captured through a pass-through socket, then asked of the renderer at :8790
alone; dev Mac, MPS, one step):

| Request | Time |
|---|---|
| Frame 1536 × 1536 | 2.58-2.68 s |
| Frame 1240 × 1536 | 2.05-2.08 s |
| Patch 256 × 128 | 51-59 ms warm, 86-101 ms on a new size |
| Patch 512 × 256 | 164-178 ms |
| Patch 1024 × 512 | 509-568 ms |

A request repeats byte for byte. A patch paints its own realization of the
material over all of its rect, not only near its edge: its luminance departs
from the frame's by 6 to 16 levels inside it and up to 21 in the band
nearest its edge, where two bare crops of one desk painting differ by 8. A
glyph run cut by a hard patch edge prints doubled; under a feather across
bare paper the patch reads as the frame's own painting. Settled at its
frame's window rather than its own, a patch departs as far or further; 64
px of context painted around it and cropped back trims the band nearest
its edge by 15 to 30% at about twice the time, and leaves its inside as it
was. On the page at 1440 × 900 with the model, a source count moving on
the consensus desk patches one 1480 × 256 band of one frame - a sixth of
it, blended 31 px above and 19 px below between the lines around it - and
re-keys the desk's other three frames with no request; the new count
prints crisp, the band's edges unseen.

**Acceptance (A19).** Under A2's stand-in, which paints each patch a third
marker and holds the whole repaint of a patched key until the patch is
read: a routed ballot read that moves a count one up. The first request
for the consensus desk is a patch, on the latent grid, inside its base's
rect, at its base's phase; every later request for the desk is at a
position a patch was sent for - the other frames re-key untouched. On
screen the patch's marker stands whole a feather inside its rect and the
base's outside it, every pixel between on the segment of the two, the
ramp never turning back along the middle row and column. The whole repaint
at the patched key follows and no patch marker remains. A summary that
grows the card past its row reflows the section: no patch is sent for it.
Uploads are ImageBitmaps only, no more than the answers, none dropped.

---

## 9. The presenter

§7 of the parent: layers and convex combinations, with covering frames
crossfading within their stack; and the pose layer (docs/RTD_ANIMATION.md
§4): up to `poses` elements moved and reprinted through palette maps, per
layer, from the palette each layer was painted in.

---

## 10. The overlay engine

**Contract.** An overlay is a root laid in viewport space (parent §13.6),
registered once:

```ts
interface Overlay { id: string; policy: 'fixed' | 'modal'; compose: (ctx) => BoxElement | null; shown: (ctx) => boolean }
const OVERLAYS: readonly Overlay[];   // the dock, the style control, the participation sheet
```

`compose()` walks the registry; which roots stand is read off it, so no
root is special-cased by id. The presenter draws the shown frames in an
explicit stacking order (document, then fixed roots in registry order, then
the modal), not in the order their keyframes arrived: a covering frame is
opaque (§9), so the order decides what shows.

**A fixed root** (the dock, the style control) keeps the page live under it.
**A modal root** (the participation sheet) takes the page while it stands:

- The reducer reads `World.modal` - the modal root composed and shown, taken
  off the laid roots, never off the store, since a recompose lands a frame
  later. While it stands, only its choices are reachable (Tab cycles them),
  `choiceUnder` returns none of the document's, nothing under it is posed or
  hovers, and the wheel, arrows, Page keys, Home, End and a bare Space do
  not scroll. A held Enter or Space does not repeat.
- The reducer owns only `opener`: the choice that opened it. Escape, or a
  press on the scrim, emits a `dismiss` effect; the runtime dispatches
  `close` to the store, which holds whether the sheet stands. One source of
  truth for open.
- **The scrim** is a hit region over the page, a viewport choice that acts
  `close` and paints no frame. Dimming the page under it waits for a partial
  cover in the presenter or a painted variant (after step 7).
- **Focus return** walks a fallback list of ids, as the site's `focusAfter`:
  the opener, then the answered line's choice that replaced it, then the
  section's first choice.
- **Initial focus** lands on the sheet's back choice, never on confirm, and
  a confirm press is refused until the confirm stage's keyframe is on
  screen: hit targets follow the layout at once, pixels follow the model,
  and no vote is cast from a sheet the reader has not seen.

**The participation sheet** - the one act the canvas left the page for - is
the site's participation flow on the canvas. The page's answers are the
choice: an answer pressed opens the sheet at its confirm stage with that
option, and its back choice closes the sheet onto the opener. Its stages:
`confirm` (the ballot's title, the option chosen, confirm and back),
`receipt` (the answered line, the option the server recorded; a vote already
cast shows the earlier ballot under the site's already-cast lead), and
`rejected` (the site's localized message; a terminal rejection disables
confirm under the site's closed copy). While a cast is in flight, confirm is
disabled under the site's submitting copy, and the store refuses a second
cast. The sheet's state and `answered` are store state (§3).

**Casting.** `submitParticipation` (pure, fetch injected, the site's
localized rejection messages), the flow's copy and the pending-choice key
live in `packages/civic`, which both faces import. The canvas posts to the
same route on the same origin with the reader's session cookie, as the site
does: no payment (participation is free), the server's unique ballot per
reader and vote and its rate limit stand behind the store's in-flight
refusal. A rejection that needs a session or a verification writes the
pending choice under the site's key and leaves for the site's sign-in or
verification page with the same return path, where the site's flow resumes
it.

**Parity gaps, named.** The canvas has no viewer read: a guest sees the
confirm copy where the site shows its sign-in copy and gate note, and the
site's score gate is not applied before the post; the server's rejection
routes the guest. A viewer read closes both.

**Stands:** fixed roots, the dock's reveal, the control's fold;
`reachable` limits Tab and the pointer to the roots shown, and to the
document's choices whose frames show (a face not yet arrived answers
nothing, docs/RTD_ANIMATION.md §4).
**Missing:** the registry and the stacking order; the modal policy; the
sheet; focus return; the cast. `activate` dispatches acts in an exhaustive
switch, so an act it does not know is a type error, not a dismissal of the
locality.

**Acceptance.** Unit: the reducer under a modal (Tab cycles its choices,
Escape and the scrim dismiss, nothing under it is hit or scrolled, focus
returns down the fallback list); the store's sheet intents; the cast under
an injected fetch (recorded, already cast, rejected, needs a session, needs
verification, in flight twice). E2E A15: an answer focused and pressed by
Enter opens the sheet; Tab cycles only its choices; confirm is refused until
its keyframe shows; Escape closes it with focus back on the opener; the
page's choices under it are not posed; the test fails on any request to
`/participate`.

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
   its state, focus-visible, selected painted, disabled. A13. The goldens
   re-key once (the digest reads the sheet). Landed.
5. **Data store** (§3): sources, the store, the wall clock, freshness; the
   composers' context reads it. A14. Landed.
6. **Modal overlay** (§10), in four steps, each green on its own:
   - 6a. The overlay registry and the presenter's explicit stacking order.
     Pure refactor; goldens unchanged.
   - 6b. The modal policy and the sheet, its confirm still leaving for the
     topic's page with the option as the answers do today. A15, no writes.
   - 6c. `submitParticipation`, the flow's copy and its pending-choice key
     move into `packages/civic`, with their tests; `apps/web` keeps shims at
     the old paths. Pure move.
   - 6d. The cast: store intents and an effect, unit-tested with an injected
     fetch; A15 fails on any request to `/participate`.
7. **Reveal** (§7): the staggered arrival.
8. **Damage** (§8a): the digest's rows and the diff in `runtime/damage.ts`,
   the guide's ink in `paint/inked.ts`, the worker's paintings and its
   composite, the repairs in the wiring. A19. Landed.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| Plan agent, fresh context, read-only | The engine boundaries, the two clocks, state selection against declaration, the landing order against the frame key, bindings, the engines unnamed, the contract collisions with `Meta`, `Choice`, `variantOf`, §9 and §13.5 of the parent | 2026-09-29 | Incorporated |
| Plan agent, fresh context, read-only | The modal overlay and the participation sheet: the overlay layer, the sheet's state split between store and reducer, the presenter's covering frames, casting from the canvas (moving `submitParticipation`, CSRF, the dev proxy's cookies, payment, duplicate casts, guests), focus return, the landing order | 2026-09-29 | Incorporated |
| Plan agent, fresh context, read-only | Damage: where the base is pinned, drift, the diff's granularity, the presenter and its layers, scheduling, the break-even, the acceptance | 2026-09-30 | Incorporated: honest keys with the base on the held painting, patches as composite successors outside the presenter, stale bases kept across recomposes, the gate on unchanged frame geometry, damage roots by structural walk with ink overhang, drift as convergence and paused while a damage is pending, sizes snapped to warm shapes, the break-even from the time fit, A19; the settle window measured and left to the patch |