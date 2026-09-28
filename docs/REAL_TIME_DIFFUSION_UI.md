# Real-time diffusion UI: web practice on one canvas

The zero-DOM front (docs/ZERO_DOM.md) proved the pipeline: a guide sketch, a
one-step diffusion model painting it, the GPU presenting every frame between
keyframes, no document content at all. It composed the civic section as a day of
screens - a bespoke screen composer, not the web.

This document sets the next shape: the same pipeline as a **web UI system**. A
declarative component tree, a real layout engine, the site's design tokens and
type scale, spatial placement by rules, a document that scrolls - everything a
web page is, except that the only thing on the page is what the model painted.
It lives in its own app, `apps/real-time-diffusion-ui-poc`, and its first page is
Taruu's homepage at `/zero`.

Owner decisions carried over (2026-09-28): literally zero DOM beyond the one
canvas; text drawn by the model (glyph-latent injection); runs on the owner's
M2 Pro. New (2026-09-28): the system is secluded in its own app; it is built as
web design practice - components, layout, tokens, typography - only the paint is
diffusion.

## 1. Acceptance

Each item is checked by an automated test (§10).

- **A1 DOM census.** After boot the document holds exactly `html`, `head`, `body`
  and one `canvas`; `head` is empty, `body`'s only child is the canvas, no text
  node, shadow root or iframe exists.
- **A2 Model pixels only.** Every pixel presented is a bounded resampling of model
  keyframes - a keyframe through the model-to-display transform, a convex blend
  of keyframes over a seam or a crossfade, or a displacement inside one element's
  box that tapers to zero at its edge. No colour is computed, nothing but
  keyframes is uploaded, and before the first keyframe the canvas presents
  nothing.
- **A3 Rate.** At least 25 presented frames per second and no frame gap over
  40 ms while a resident scrolls, points and presses, the model painting and
  keyframes arriving and uploading concurrently, on the reference machine.
- **A4 Interaction.** Wheel, touch, keys and pointer scroll the document, focus
  and activate controls, hit-tested against the box tree of the frame on screen;
  the URL carries the scroll position and state; Back, Forward and reload
  return to the same place.
- **A5 Civic invariants.** As docs/CIVIC_VOTES_SECTION.md §3: answers in
  authoring order with neutral marks by index, no open tally anywhere, one
  participation path (the readable site's flow).
- **A6 Web parity.** The page is composed from components that take the same
  copy modules and design tokens the readable site prints (`@sync/design-tokens`,
  the press palette, the `*.copy.ts` modules); the type scale is the site's 1.2
  minor third; layout is the site's spacing scale; RTL is native. The Web
  Interface Guidelines rules that apply to a canvas hold (§9): reduced motion,
  visible focus, hit targets, URL state, `Intl` formatting, wrapping and
  truncation rules, loading/empty/error states, measured contrast.

## 2. The move

`apps/real-time-diffusion-ui-poc` (package `@sync/real-time-diffusion-ui-poc`)
owns everything that paints and presents: the runtime that was
`apps/web/src/zero` and `apps/web/src/lib/zero-dom`, the guide sketch, the
channel to the renderer, the presenter. `apps/web` keeps what is the readable
site's: the civic data reads (`/api/civic-ballots`, `/api/civic-record`) and the
pages. What both need and neither owns - the copy modules, the locale config,
the civic compositions (`ballot`, `civic-format`, `printRun`, `launch`,
`locality`, the thesis beats) - moves to a workspace package **`@sync/civic`**
(`packages/civic`, source-exported like `@sync/design-tokens`, depending on
`@sync/shared` and `@sync/design-tokens`), with one-line re-export shims left at
the old `apps/web` paths so the site's importers are untouched. The move is in
two steps: the copy modules and the small libraries first, the living-consensus
core when the desk lands. Apps never depend on apps.

**One origin.** The poc's dev server is a reverse proxy in front of the Next dev
server: it answers `/zero`, `/en/zero` (the zero-DOM document: the CSP,
`noindex`, one module script) and `/zero-dom/*` (the bundle and the fonts)
itself and forwards everything else, requests and WebSocket upgrades alike.
The CSP is the zero-DOM one with `'wasm-unsafe-eval'` in `script-src` (the
layout engine is wasm; the directive permits wasm compilation and nothing
else), `worker-src 'self'`, and `data:` in `connect-src` for the layout
engine's inline wasm (no network opens through it). The canvas therefore shares the site's
origin - `localStorage` (the stored town), cookies, `connect-src 'self'`, and
every `leaves` choice lands on a real page. The web app sends no CORS headers
and does not start to. The web app's `/zero` route and `build-zero` script go.

The renderer service (`services/diffusion-renderer`) keeps its surface styles as
the materials; the one change it takes is §3's noise `offset`.

```
apps/real-time-diffusion-ui-poc/
  DESIGN.md              the design language, for people and agents (§4)
  server/                the dev server: one-origin proxy, document, bundle, font
  src/
    tokens/              the site's tokens -> the canvas theme (zoom, materials)
    text/                measurement, bidi, line breaking, text layout
    layout/              the box tree: flex layout (Yoga) and the grid pass
    components/          element factories, primitives, Taruu components
    paint/               box tree -> guide sketch per frame (two inks)
    pages/               home.ts: the homepage, composed
    runtime/             channel, presenter, frame plan, scroll, hit-testing, history
    app.ts               boot
  tests/e2e/             browser acceptance (A1-A6)
```

Layering is one direction: `tokens <- text <- layout <- components <- paint <-
pages <- runtime <- app`. Everything below `runtime` is pure (no DOM, no
browser type; measurement and the layout engine are injected) and runs in
vitest on Node; a page is a pure composition of copy and data into an element
tree. Imports inside the app are relative; the layer rule is an ESLint rule.

## 3. The model's envelope, restated for a web page

The renderer paints one frame in one step, in time close to linear in its pixel
count (324 ms for 768 × 480, docs/ZERO_DOM.md §2), up to a longest side of
`DIFFUSION_MAX_SIDE` (1536). Glyphs read at an ink height of 32 model px and not
below (the **floor**). A page has one uniform model-to-display scale `s` (model
px per CSS px), so the smallest readable font on the page is
`floor / (inkRatio · s)` CSS px, where `inkRatio` is the font's Hebrew ink
height over its em (Heebo: measured at boot, ~0.72).

**A viewport is one frame.** `s` is the largest scale at which the viewport
fits the side limit (`min(maxSide / width, maxSide / height)`), so a 1440 × 900
viewport is a 1536 × 960 frame at `s` 1.07, its smallest font ~42 CSS px, and
its model time ~1.4 s. bench23 settled this against tiling (the same prompt,
noise phase, ControlNet 2.0 and paper material; a 1472 × 896 page of Heebo at
the floor; one frame against four 768 × 480 tiles with a 64 px overlap band
blended linearly, on the M2 Pro, warmed):

| | Model time | Seam band, mean \|Δ\| on paper | Paper texture (mean local \|Δ\|) | Glyph contrast |
|---|---|---|---|---|
| One 1472 × 896 frame | 1287 ms | - | 22 | 135 |
| 2 × 2 tiles, 64 px overlap | 1471 ms (4 × ~368) | 45 | 28 | 149 away from a seam, 111 on one |

One frame is faster (1.32 M px at 3.6 × the 768 × 480 area cost 4.0 × its
time), the SD-512 model does not drift at a 1536 side - the glyphs are crisp
and the paper reads as one sheet - and there is no seam. Tiles pay for four
passes, and a seam's two paintings differ by 1.6 × the material's own texture,
so a blend across the band ghosts every glyph that crosses it (the contrast drop
above). Peak memory at the 1536 side was not measured; the render completed on
the reference machine with the service's default settings.

**The page's frames.** A document taller than a viewport is painted as a column
of viewport-sized frames, planned **per section** (§7): a section's height is
rounded up to whole frames and its frames are keyed by the section's own
content digest, so late data (a ballot list that grows) repaints one section,
not the page. The homepage is seven sections and so at least seven frames: ~10 s
of serialized model time for the whole page on the reference machine, painted
first-viewport first - the page's loading state. A keyframe is prefetched,
never a presented frame, so its cost is a delay before a region can be shown,
not a frame gap.

Where two frames of one material meet, two paintings of one texture meet.
bench23 shows two noise phases disagree by 1.6 × the texture, so the presenter
does not blend them; the join is a hard edge, placed on a section boundary. The
fix is in the service and is small: sample the noise from one document-sized
field and crop it per frame (`offset`, in model px, in the render request,
echoed back), so the band's noise is identical in both frames and the material
agrees across the join (MultiDiffusion's premise). With `offset` landed the
presenter blends across an overlap band on the latent grid; bench23's third arm
measures that band against the material's variance. Frame origins and bands
sit on the 8 px latent grid.

## 4. Design system

`DESIGN.md` at the app root states the design language in the DESIGN.md
convention (a plain-text design system for people and agents): overview,
colours, typography, layout, elevation and shapes, components, do's and
don'ts, responsive behaviour, known gaps. It is derived from what the readable
site already holds and cites it; it invents no value.

**One source.** The press language - the `--np-*` palette, fonts, rules, radii,
the container, the motion curve - is a typed table,
`packages/design-tokens/src/press.ts`; `apps/web/src/styles/tokens.css` is its
hand-written CSS face (its comments carry the contrast reasoning) and a parity
test in `apps/web` parses the `--np-*` declarations and asserts they equal the
table. The type scale's rule is `typeScale` in
`packages/design-tokens/src/typography.ts` (`ratio` 1.2, `base` 16, the step of
every named size); the px table is derived from it and tested against it. No
token format or generator: the site's steps are fixed rems, not fluid, and a
generator would invent a dimension the site does not have.

**Zoom.** The canvas reads every token at one derived factor,
`zoom = floorFontPx / typeScale.base` - the font size whose Hebrew ink is the
floor (§3) over the site's 16 px rem. A size, a gap, a rule, a radius, a
container and a breakpoint on the canvas is the site's value × `zoom`; the
width the layout sees is the **effective width**, `viewport / zoom`. One rule,
one meaning per token name: `2xl` is 1.2³ × the base on both surfaces. The
consequences are stated, not hidden: at a 1440 × 900 viewport, `zoom` is 2.6
and the effective width 554 CSS px - under `sm` - so the homepage on the canvas
is the site's one-column layout with 42 px body type and its headlines three
steps above (hierarchy is a relative rule, `headline ≥ body + 3 steps`, never a
re-labelling). Steps the site sets under `base` (`xs`, `sm`) clamp to the floor,
as the site clamps its smallest print at 13 px (docs/CIVIC_VOTES_SECTION.md §3).
The asymmetric composition above `md` appears when a machine affords more model
pixels per viewport.

**Tokens** (`src/tokens`): one pure module -

- `model.ts`: the envelope (floor, weight, grid, side limit, ms per pixel), each
  row naming its bench.
- `scale.ts`: `zoom`, the font at a step, spacing rows, leading - all from the
  design-tokens tables at `zoom`.
- `materials.ts`: a surface (`paper`, `paper-2`, `desk`, `poster`, `receipt`)
  is a renderer surface style row; an ink (`ink`, `soft`, `faint`, `red`,
  `blue`, `green`) is a press colour by role. A component asks for a surface
  and an ink by name, never a hex (an ESLint rule).
- Weight is 400 (bold glyphs merge, docs/ZERO_DOM.md §2) until a bench clears
  500-600 at the floor.

Every number the canvas uses is a token row or a derivation; a literal in a
component is a defect, and `no-magic-numbers` holds in `components`, `layout`
and `paint`.

## 5. Typography

`src/text` lays out text without a DOM:

- **Measurement** is injected (`Measurer.width(text, font)`, ascent and descent
  per font); the browser supplies `OffscreenCanvas.measureText` in the paint
  worker, tests supply a deterministic table measurer, and one sanity test
  runs `opentype.js` over the Heebo file. The floor font size is found once at
  boot from the ink sample (as today); the English edition measures a Latin
  sample.
- **Bidi**: paragraphs are Hebrew (RTL) with embedded Latin and digits
  (`THE KNESSET DESK`, `01`, `2026`); embedding levels and each line's visual
  order come from `bidi-js` (UAX #9), so mixed lines order as the browser
  orders them, and a styled run inside a line (an emphasis, an ink) lands at
  its visual place. Hebrew needs no shaping; runs are measured whole, since the
  browser kerns across a run.
- **Line breaking** by UAX #14 opportunities (`linebreak`), greedy fill, a word
  wider than the measure broken between graphemes (`Intl.Segmenter`).
- **Type**: font size from the step, line height from the token, letter
  spacing from the token, measure capped at the site's `max-w-[65ch]`
  equivalent (a `measure` token in ems), `text-wrap: balance` for headlines
  (the last line no shorter than a share of the measure; the share a token),
  no widows of one word.
- **Emphasis**: the copy's `*text*` grammar (`emphasisParts`, one parser shared
  with the readable site) sets stressed runs with an **underline rule in the
  glyph ink** - the ink the model already keeps. A second ink for glyphs (the
  press red) needs a second glyph channel in the guide contract, its own gain in
  the service and a contrast bench; until then every glyph prints in the one
  ink (§12).
- **Truncation**: a component states `lines` (a clamp) and the text layout ends
  the last line with `…`; nothing overflows its box.
- **Numbers and dates** print through `Intl` (the site's `civic-format`).

## 6. Layout

`src/layout` turns an element tree into a **box tree**: every element with its
computed box in CSS px, its children, its text lines. The engine is
`yoga-layout` 3.2 (flexbox with `gap`, `box-sizing`, `Direction.RTL`, measure
functions; the engine under React Native, Satori and PixiJS layout), loaded
once with `loadYoga` and **injected** like the measurer - no top-level await
in our modules; tests load it in `beforeAll`. A CSS-subset style object per
element (`display`, `flexDirection`, `justify`, `align`, `gap`, `padding`,
`margin`, `width`, `height`, `minHeight`, `maxWidth`, `flex`, `position:
absolute` for overlays) drives it. A Yoga tree is built per layout and freed in
`finally` after the box tree is copied out (its heap is the wasm's); measure
functions are pure, cached by text, font and available width, and never throw
into the wasm; RTL direction flips axes and edges, and text order is the bidi
step's.

Grid is a track-sizing pass of our own over Yoga subtrees: columns fixed or
`fr` (an `auto` column would need a second measuring pass), `span`, rows `auto`
by laying each child out at its column width as its own Yoga root, column
order flipped for RTL. The one engine shipping grid costs five times Yoga from a
single vendor.

Units are the tokens' at `zoom` (spacing rows, `%`, `vw`, `vh`, `dvh`). Text
elements measure through `src/text`. The box tree is pure data: paint draws it,
hit-testing searches it, tests assert on it.

Rules the layout keeps: containers at the site's `--np-container` and gutter;
a full-height section is `min-height: 100dvh`, never `height: 100vh`; asymmetric
composition above `md` in effective width, one column under it (the taste
skill's variance dial, 8); no three-equal-cards row; grid over flex arithmetic.

## 7. The document, scrolling, frames

A page is a **document**: one box tree as tall as its content, laid out once per
effective width. The presenter shows the viewport's window of it and scrolls
continuously (wheel, touch, keys, `scrollTo`), as a web page does - not a day
of screens.

**The frame plan** (pure, in `runtime`): per section, the section's height in
model px rounded up to whole viewport-frames on the latent grid; each frame a
keyframe keyed by the section's content digest, the material, the frame size
and the locale. Frames under the viewport are asked for first, then ahead of
the scroll direction, then behind. A resize (debounced by a token) re-lays and
re-keys; until the new frames land the old ones are presented scaled by the
width ratio (a transform A2 allows). Static sections (the opening, how to
join, the claim, the colophon) are cached in Cache Storage under their key so a
cold start shows something.

**The presenter** samples the frames under the viewport from a `sampler2DArray`
(one layer per held frame, at most sixteen), with the frame rects in document
model px as uniforms. Each fragment maps display → document (scroll, then the
lift, in document space so an element straddling a join displaces
consistently) and takes a convex combination of the covering frames: weight 1
inside a frame, a linear ramp across an overlap band (zero-width until §3's
`offset` lands), a crossfade to a frame's newer keyframe as two layers with
weights `(1 − t)`, `t`. A convex combination of keyframes is what A2 permits.
Held frames are budgeted in bytes, not count.

**The worker.** Guide painting (2D canvas at frame size, `convertToBlob`) and
the channel to the renderer run in a Worker with an `OffscreenCanvas`; the main
thread keeps input, `requestAnimationFrame` and the presenter, so a frame's
sketch and encode never take the main thread past A3's gap. The CSP adds
`worker-src 'self'`. Two socket connections let one frame's transfer and decode
overlap the next's render (the service serializes the GPU).

**Recompose.** Data arriving (a desk's ballots, its record), a town chosen, a
position matched: each recomposes the page once, at the next frame. A frame's
key names its sketch - the section, its place, the frame size, the section's
offset within the latent grid row, its material, its content digest - so an
unchanged section's keyframes survive a recompose re-pointed to where the
section now sits, and a keyframe painted a recompose ago is accepted while its
key is still in the plan. A changed section's keyframes go stale: shown shifted
to the section's new rows, clipped to the rows it still spans, until the new
keyframe lands and crossfades in (a convex combination, A2), then released.
Rows neither covers present nothing; nothing is stretched. The reader keeps
their place through a recompose as through a resize (the section and the
offset into it).

What moves between keyframes stays the model's pixels: the lift on hover and
focus, the press, the crossfade. Reduced motion snaps the lift, drops the
crossfade and snaps key and page scrolling.

**States.** Until a frame arrives its region presents nothing (A2) - the page's
loading state is the column filling in, and a section's copy is composed so its
first frame holds its headline. If no keyframe arrives within the deadline
(`deadlineMs × k`, a token) the surface has nothing to say and leaves for the
readable site (`location.replace('/')`, docs/ZERO_DOM.md §11).

**URL.** The section as a `#hash` (the web's idiom) and the offset within it in
floor-rems (`?y=`, resize-proof), written by a throttled `replaceState` on
scroll idle; `pushState` on a choice's activation; the town (`?m=`, one of the
municipalities or nothing). The tab needs no state of its own: the two desks are
two places on the page, and the hash names the one the reader is at.

## 8. Components

`src/components` is the component model:

- Elements are frozen records made by typed factories (`box(props, children)`,
  `text(props)`, `stack(...)`), and components are functions of props returning
  elements - the web's shape with exact TypeScript inference and no transform.
  A JSX runtime over the same factories is a later convenience, not a
  foundation.
- **Primitives**: `Box`, `Stack` (row/column with gap), `Grid`, `Text`,
  `Heading` (step, balance), `Rule`, `Mark` (the ten neutral marks, reserved for
  answers), `Choice` (a hit target with a label and, for an answer, a mark;
  what an answer or a link is on the canvas), `Spacer`, `Section` (full-height,
  container, gutter).
- A `Choice` carries a **stable id** (its target) so focus survives re-layout
  and resize, and a **hit rect** apart from its painted box: the box grown to
  at least 44 CSS px each way, centred (the site's negative-margin idiom); the
  lift displaces only the painted box. Hit-testing is the pre-order flatten of
  choices in document CSS px, searched in reverse paint order after pointer →
  viewport → document; focus order is that flatten; Tab to a choice below the
  viewport scrolls it into view. A press and a release count only on the same
  choice, on a frame that is held and of the current section digest.
- **Taruu components**, each taking the readable site's copy module and tokens:
  `Masthead` (wordmark, edition, nav as choices without marks), `Hero` (the
  opening: headline with emphasis, standfirst, the mandate sheet beside it as a
  `Ledger` of closed results), `Desk` (the town's open questions: a `Ballot`
  with its answers, the list of the day's questions), the desk tabs as two
  places on the page (the desk the reader is at names itself as a kicker, the
  other is a choice that opens it - never a choice that scrolls to itself;
  without a town the local tab opens the locality desk), `LocalityDesk` (the
  town, the device's position, quick picks; a matched position asks before it
  counts, and `cancel` lets it go),
  `HowToJoin` (the ask and its three routes), `Claim` (a thesis chapter with
  its door), `Colophon` (the ask to stay, the pages). A `Desk` consumes the
  compositions' outputs (`byAuthoring`, `composeQueue`, `printRun`), never raw
  ballot rows.
- Every component has its states: loading (the region unpainted, A2), empty
  (the copy's empty state), error (the copy's `unavailable`), and for a
  `Choice` rest, hover (lift), focus (lift, visible), pressed (press). The
  words the canvas showed for teaching and empty desks (`SURFACE_WORDS`) become
  the civic section's own copy in `civic-votes/copy.ts`; nothing is written for
  the canvas alone.
- A choice does one thing: opens a place on the document (scrolls), leaves for
  a page of the readable site, or acts on the surface (a town, the device's
  position, letting a matched position go) - the `opens | leaves | acts`
  grammar of docs/ZERO_DOM.md.
- A ballot's answers are equal cells (the option count up to four across, a
  cell never narrower than a word) in authoring order, marks by index; the ten
  marks name ten slots and a ballot past them carries its labels alone. No
  size, place or order reads a tally (docs/CIVIC_VOTES_SECTION.md §3).

## 9. Web Interface Guidelines on a canvas

The Vercel Web Interface Guidelines (the `web-design-guidelines` skill's rules)
are the checklist; each rule maps to the canvas as follows, and the mapping is
the review's rubric.

| Rule family | On the canvas |
|---|---|
| Accessibility (semantics, labels, keyboard) | No DOM semantics exist (owner decision; docs/ZERO_DOM.md §11 exposure). Keyboard: Tab/Shift-Tab move focus between choices in document order, Enter/Space activate, arrows and Page keys scroll, Escape clears focus. |
| Focus states | Focus lifts the choice's own pixels and is always visible; never suppressed. |
| Animation | `prefers-reduced-motion` snaps lifts, key and page scrolling, and drops crossfades; only the presenter's transform and blend move, nothing repaints. |
| Typography | `…` for truncation, curly quotes in copy, `tabular-nums` where the font has them, balanced headlines, no widows. |
| Content handling | Every text box has a clamp; long, short and empty copy each have a layout test. |
| Navigation and state | The URL carries the section (`#`), the offset (`?y=`), the town (`?m=`) and the tab; Back/Forward/reload restore. |
| Touch and interaction | `touch-action: pinch-zoom` on the canvas (nothing native to pan, zoom stays the user's), hit targets at least 44 CSS px, swipe scrolls, tap activates. |
| Safe areas and layout | The canvas's padding is `env(safe-area-inset-*)` set through the CSSOM at boot and read back once into the document's gutter. |
| Locale and i18n | `Intl` for dates and numbers; `dir` and the floor sample from the locale; the English edition at `/en/zero`. |
| Hover and interactive states | Hover lifts; active presses; both more prominent than rest. |
| Content and copy | The site's copy modules, unchanged; nothing written for the canvas. |
| Forms, images, hydration | Not applicable: the canvas holds no form or image and hydrates nothing. |

Design taste (the `taste-skill` dials at variance 8, motion 6, density 4):
asymmetric hero where the effective width allows, one accent (the press red),
no pure black (the press ink), no cards where a rule or space groups, no emoji,
no glows, no gradient text.

## 10. Tests

- **Pure tests** (vitest, Node): tokens (the px table against the scale rule,
  `zoom`, spacing at `zoom`, materials; the press parity test in `apps/web`),
  text (bidi runs, breaks, clamps, balance), layout goldens (the box tree of
  each component at three effective widths, Hebrew and English,
  snapshot-tested), the homepage's composition (order, copy parity,
  neutrality: permuting an open ballot's counts changes no box), the frame plan
  (which frames a viewport needs, in what order, keyed how).
- **Browser acceptance** (Playwright, headed, the reference machine;
  `tests/e2e/`): A1 census, plus a static census of the bundle for
  `createElement` and `innerHTML` beyond the one canvas; A2 marker keyframes in
  a checkerboard through a stand-in renderer (a socket server the test owns,
  named as the document's service - the painter's socket opens in the worker,
  past the page's request routing) so every pixel is a mix and a join's centre
  is the midpoint, uploads only keyframes; A3 the rate under a
  scroll-and-point workload across frame rows while frames arrive and upload;
  A4 scroll, keys, history; A6 the choices' positions against the box tree and
  the hit target of the smallest choice (a colophon link). Model-backed tests
  run one at a time.
- **Benches** (`services/diffusion-renderer`): bench23 (§3) and its `offset`
  arm; legibility (OCR where a Hebrew model is installed, glyph contrast per
  ink otherwise) by glyph height.

## 11. The first page: Taruu's homepage

`src/pages/home.ts` composes the readable homepage's order
(`apps/web/src/app/[locale]/page.tsx`): Masthead; the opening (headline,
standfirst, the mandate sheet); the desks in tabs (the town's open questions,
the Knesset's); the locality desk; how to join; the score claim with its door;
the colophon. The live map and the event dashboard are not composed: each is a
live visualisation, not copy and choices (docs/ZERO_DOM.md §4).

Data: the town's and the Knesset's open ballots and records through the web
API (same origin), read on the main thread and cancelled together when the
town changes; the town from `?m=`, else the stored choice, else none - then
the page holds no town desk and the locality desk asks. A busiest scope is not
assumed: only a town the reader accepted is named. The order keeps the locality
desk's own words true: the town's desk, the locality desk, the Knesset's.

Sequence, earliest end-to-end and least throwaway: the scaffold (the proxy
server, the document, the bundle; `channel`, `present`, the limits ported;
A1 green) → tokens and the parity test → text → layout with goldens → paint →
runtime (frame plan, presenter, scroll, hit-test, URL; A2, A3) → the static
sections of the homepage at `/zero` → `@sync/civic` and the desks → the grid
pass, lift and press, history, reduced motion, the cache, error states, the
worker → the old `apps/web` surface removed and its e2e spec moved.

## 12. Open decisions

- **Noise `offset`** in the render request (§3): the service change and
  bench23's third arm, with peak memory at the 1536 side recorded.
- **A second glyph ink** (the press red) - a second glyph channel in the guide,
  its gain in the service, a contrast bench at the floor.
- **Raising the type weight** above 400 for headlines - a bench at the floor.
- **Font files**: `Heebo[wght].ttf` and `Assistant[wght].ttf` live in
  `apps/web/assets/fonts`; both apps read them, so they belong in
  `packages/design-tokens/fonts`.
- **Exposure**: the poc is not linked from the site; docs/ZERO_DOM.md §11 holds.

## Second-opinion log

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| Plan agent, fresh context, read-only | §1-§12 against docs/ZERO_DOM.md, the zero runtime, the tokens, the renderer, the research | 2026-09-28 | Incorporated |
| Plan agent, fresh context, read-only | The desks on the canvas: tabs, locality acts, the frame plan under recompose, neutrality of the answers, the town default (§7, §8, §11) | 2026-09-28 | Incorporated |
