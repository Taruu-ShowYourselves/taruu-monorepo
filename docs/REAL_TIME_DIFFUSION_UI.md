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
  of keyframes over a seam or a crossfade, a pose's move of one element's pixels
  and its palette map, the handoff's layers moved and scaled with the site
  layer's shadow over the stage, or the loop layer's palette maps under their
  geometric weights, the fades and the washes (docs/RTD_ANIMATION.md §4) - a palette map being
  an affine map of colour space applied to keyframe pixels toward declared
  inks - each keyframe of a separated look taken through its line print
  first (§13.2a: the palette's paper, or the keyframe's own coverage of the
  one drum its guide names). On a look with a tone the composite is then
  screened: a pixel off the composite's ink grown by the guard and off every
  cut dot is the paper or the ink drum, by the document-anchored tile's
  threshold against the tone of the look's live texture at the row's share;
  every other pixel is the composite. The texture is a model painting of the
  composite, read for its lightness alone. Nothing is uploaded but
  keyframes, the look's textures and the print's tables. No pixel is presented where no keyframe shows, nothing but keyframes is
  uploaded, and before the first keyframe the canvas presents nothing.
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
owns everything that paints and presents: the runtime, the guide sketch, the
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
model px as uniforms. Each fragment maps display → document (scroll, then
the pose layer's warp, in document space so an element straddling a join
moves consistently; docs/RTD_ANIMATION.md §4) and takes a convex combination
of the covering frames: weight 1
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

What moves between keyframes stays the model's pixels: hover, focus and
press as poses (moved and reprinted through palette maps), the crossfade.
Reduced motion lands every pose at once, drops the crossfade and snaps key
and page scrolling.

**States.** Until a frame arrives its region presents nothing (A2) - the page's
loading state is the column filling in, and a section's copy is composed so its
first frame holds its headline. If no keyframe has ever arrived within the
deadline (`deadlineMs × k`, a token) of the first order the surface has
nothing to say and leaves for the readable site (`location.replace('/')`,
docs/ZERO_DOM.md §11). Once one has, the renderer is there: a hold emptied
later - every frame re-keyed by a look, a relayout, stale frames expired -
is a wait, never a leave.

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
  at least 44 CSS px each way, centred (the site's negative-margin idiom); a
  pose moves only the painted body. Hit-testing is the pre-order flatten of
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
  `Choice` rest, hover (posed, then painted past the dwell, §13.5), focus (the
  same, visible), pressed (posed). The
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
| Focus states | Focus poses the choice's own pixels in its focus row and is always visible; never suppressed. |
| Animation | `prefers-reduced-motion` lands poses at once, snaps key and page scrolling, and drops crossfades; only the presenter's warp, palette maps and blend move, nothing repaints. |
| Typography | `…` for truncation, curly quotes in copy, `tabular-nums` where the font has them, balanced headlines, no widows. |
| Content handling | Every text box has a clamp; long, short and empty copy each have a layout test. |
| Navigation and state | The URL carries the section (`#`), the offset (`?y=`), the town (`?m=`) and the tab; Back/Forward/reload restore. |
| Touch and interaction | `touch-action: pinch-zoom` on the canvas (nothing native to pan, zoom stays the user's), hit targets at least 44 CSS px, swipe scrolls, tap activates. |
| Safe areas and layout | The canvas's padding is `env(safe-area-inset-*)` set through the CSSOM at boot and read back once into the document's gutter. |
| Locale and i18n | `Intl` for dates and numbers; `dir` and the floor sample from the locale; the English edition at `/en/zero`. |
| Hover and interactive states | Hover and press are posed within a frame on the site's snap (docs/RTD_ANIMATION.md); both more prominent than rest. |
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
  is the midpoint, the loop layer switched off by its test hooks (A21 measures
  it), uploads only keyframes; A3 the rate under a
  scroll-and-point workload across frame rows while frames arrive and upload;
  A4 scroll, keys, history; A6 the choices' positions against the box tree and
  the hit target of the smallest choice (a colophon link); A8 the look in the
  URL and in every key, chosen and folded at the style control; A9 a look
  drifts once the plan is held - successors land at a stepped phase, the plan
  and the held count do not grow, the rate holds - and the plain look,
  reduced motion and a hidden page do not; A10 a quiet link pointed at past
  the dwell has its hover painted - a variant keyframe of each frame it
  crosses lands, the plan unchanged - and leaving shows the rest at once with
  the variant still held; A11 the nav dock is parked over the opening and
  stands over the town's desk, its links there to point at only while it
  stands, and parks again at the top; A12 the colophon at the foot prints on
  the ink paper - its band reads darker than the paper section above it once
  both its columns land, a plan one frame larger than the layers ordering
  the frames the viewport uncovers as it moves - with its doors' fill hovers,
  the address's red hover, the field and the wordmark as choices. Model-backed
  tests run one at a time.
- **Benches** (`services/diffusion-renderer`): bench23 (§3) and its `offset`
  arm; legibility (OCR where a Hebrew model is installed, glyph contrast per
  ink otherwise) by glyph height.

## 11. The first page: Taruu's homepage

`src/pages/home.ts` composes the readable homepage's order
(`apps/web/src/app/[locale]/page.tsx`): the opening (headline, standfirst,
the mandate sheet; the site's masthead is its pinned dock, an overlay on
both faces (§13.6), never a section in flow); the desks in tabs (the town's open questions,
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
pass, poses, history, reduced motion, the cache, error states, the
worker → the old `apps/web` surface removed and its e2e spec moved.

## 12. Open decisions

- **bench23's third arm**: per-section frames with the noise `offset` against
  one frame, with peak memory at the 1536 side recorded; the overlap band on
  the grid's vertical join (§13.1).
- **bench24 and bench25** (`glyph_weight_bench.py`, the site's palette on
  the wire): every row holds every weight at the floor - contrast 220-250
  across 32-80 px of ink on letterpress, riso and clay, 195 at the floor on
  woodcut, 155 on press, so the four looks print (§13.2). The plates (§13.7)
  are not yet benched.
- **bench26** (`red_drum_bench.py`, in-process): the red drum's gains. A
  stroke decodes to the palette's red at 1.0 as at 1.3 (the kicker
  (204, 56, 19) against (224, 48, 30)); a fill's cell holds the whole latent
  difference and darkens with the gain - (100, 2, 0) at 1.3, (174, 37, 5) at
  0.8, (192, 60, 14) at 0.7, (200, 73, 20) at 0.65 - so the gain is graded by
  coverage, stroke 1.0 to fill 0.7 (§13.3). A knockout's holes decode light
  but warm, (254, 248, 223): the latent cell under a punched stroke holds red
  and paper both. The knockout reads; its paper is not the token's. The fill
  gain is the material's: at letterpress's 0.7 a fill decodes to (201, 77, 29)
  on letterpress, (156, 68, 45) on riso, (125, 40, 16) on press and
  (112, 23, 10) on clay, so each look row's red gain is benched on its own
  paper (`red_drum_bench.py --style`) before the look prints (§13.2).
- **The frame's edge**: every material paints a sheet's edge and creases
  along a frame's border at the grid's frame sizes (a darkened band a few
  latent cells wide, on the plain paper and on the looks alike), so a join
  reads as two sheets meeting even where the tone agrees. Two candidates are
  priced and out. A bleed painted past the frame and cropped, re-benched with
  the settle in place (bench27, `join_band_bench.py`): the bled seam steps
  20.0 at a 64 px bleed and 14.2 at 32 against 2.9 for the hard cut, so the
  bleed still paints its own edge inside the frame and stays rejected. A
  prompt term (bench28, `edge_bench.py`: `seamless`, `continues`, `flat`
  against the row, at control 2, 1 and 0 on a bare letterpress sheet): after
  the settle the border band sits 2-14 levels under the interior on every
  arm, the right edge worst and the spread between arms no wider than between
  two paintings of one arm, so no term flattens it. What remains is the
  band's own width: it is a few latent cells, so a frame's edge lands where a
  rule or a margin already lies (the grid cuts columns where nothing crosses,
  §13.1), and the layout channel's border stroke is the one candidate left.
- **Coverage is binary** (bench29, `faint_bench.py`): a zigzag stroke and a
  figure in the glyph ink at coverages 1, 0.5, 0.25, 0.12 and 0.07 on one
  letterpress sheet, settled; darkest luminance per mark against paper 254 -
  stroke 0, 7, 26, 53, 48; figure 0, 11, 43, 72, 57. A 7% mark prints as
  ink, and every partial mark prints mottled with colour where the full one
  is black. So no mark is drawn at a coverage: the veil is a threshold at
  0.5 (§13.3), a card and a wash are opaque paper, and what the site prints
  under the floor (the dust, the motif plates, an empty instrument's ghost
  strokes) is not printed. A screen - coverage by area, the press's own
  faintness - is the candidate for the plates, priced later.
- **A plate holds** (`plate_bench.py`, bench30): the join's photograph as
  continuous lightness in the glyph channel beside halftones of it at 8, 12
  and 16 px dot pitches, one sheet, letterpress. The continuous plate prints
  as a drawing in the look's ink - the model reads a whole field of tone and
  redraws it (tone correlation 0.966 over a 24 px grid); the halftones print
  as dot fields, their tone held too (0.93-0.97) but mottled with colour
  under the ink. bench29's binary mark is a thin mark; a field of tone is
  held. Plates go in as lightness (§13.7).
- **The drift's step** (`drift_bench.py`, bench31): one sheet, a headline at
  the floor on bare paper, printed at phase 0 and one step on for each step
  of a ladder from 1/128 to 1/4 turn, settled; the mean |Δ| luminance of
  each against the phase-0 print, beside the paper's own grain (mean |L - L
  blurred over a latent cell|). Letterpress, grain 4.07: the bare paper moves
  1.28 at 1/128, 3.19 at 1/32, 3.68 at 1/24, 4.37 at 1/16, 5.95 at 1/4; the
  headline about twice that (6.61 at 1/24). Riso, grain 9.95: 6.77 at 1/32,
  9.26 at 1/16, 10.17 at 1/12. The step that keeps a successor under the
  grain on the tightest paper is 1/24 turn (`drift.phaseStep`, §13.4); riso
  would hold 1/16. Press, clay and woodcut are not yet benched.
- **The ink paper** (`dark_bench.py`, bench32): one sheet - lines at the floor
  and above, a red kicker, a knockout punched and one with its glyphs printed
  over the red, a rule, bare paper - printed with the ink palette (the ink as
  the paper, the paper as the glyph ink) on the paper row, its dark twin and
  the look rows. Light glyphs hold on every row (contrast 231 at 32, 40 and
  56 px of ink against 250 for ink on paper; halo within 1.4 grey levels)
  and the bare paper settles to (25, 24, 22). The paper row's grain collapses
  under the settle (0.46 against 4.96 on paper; the look rows 0.43-0.55); the
  twin's black-card prompt keeps 3.67. The red decodes to a salmon at the
  paper row's gains ((221, 120, 95) on the twin, pink (249, 215, 190) on the
  paper row) and to no better at any gain of the palette's red; a deep red
  laid for the drum does: (60, 0, 0) at stroke 2.4 and fill 2.0 decodes a
  stroke to (230, 45, 50), a punched fill to (244, 26, 55) and a printed one
  to (220, 35, 49) against (224, 48, 30). The twin's `drum` and `red_gain`
  (§13.3); a printed knockout's glyphs come out at (254, 254, 254).
- **The paper row's drum** (`dark_bench.py --light-ladder`, bench33): the
  paper row with the paper palette at four laid glyph inks, four laid reds
  and three red gains, read as A7's colour arm reads a frame - the median
  of every pixel within a token's reach - beside the reddest tenth. The
  glyph cores decode to black at the legibility gain whatever ink is laid
  ((5, 3, 2) to (13, 8, 5) against (25, 24, 22)), so no ink is laid. A red's
  reddest tenth sits on the token at every rung while its median decodes
  darker: the palette's red at the row's gains to (181, 59, 23) on a stroke
  and (190, 64, 21) on a fill; a warm light red (255, 130, 110) at a full
  fill gain nearest, (187, 63, 26) and (199, 61, 25), 40 and 29 under the
  token - a block. What the opening prints in red is smaller.
- **The settle for every ink** (`dark_bench.py --guide`, bench34): the
  guides the canvas sends for the opening's first keyframes, captured off
  the socket (scratch `ref/guidecap.mjs`), printed on the paper row at four
  laid reds and three red gains and read as the arm reads, painted and
  settled. Painted, the red's median sits 54 to 74 under the token at every
  rung - the period, the pin heads and the share bars decode a dark brown
  whatever red is laid, more laid red saturating - and the glyphs 36 to 38
  under theirs. Settled onto the tokens as a shift by coverage (§13.1),
  the red lands within 4, the ink within 1 and the paper within 5 at the
  palette's own red; a lighter laid red lands no nearer. So the paper row
  lays the palette's red and the settle lands every ink; on the screen the
  arm reads (217, 51, 33), (25, 26, 29) and (253, 252, 251) - 8, 7 and 2
  off through the keyframe's JPEG and the presenter's scaling - and
  `PARITY.inkLevels` holds it to twice the widest.
- **The settle as a field**: one gain per frame left a frame shaded across
  itself (a bare corner at (241, 232, 226) against (253, 253, 252)); the paper
  read as a field over an eighth of the frame's short side brings it to
  (250, 248, 246) (§13.1). A gain blows up on a dark ink (a glyph decoded to
  (3, 1, 1) would take ×22 in the blue); the field's distance to the token,
  shifted by coverage, keeps the grain on every ink (bench34).
- **The grid pass** (§6) - when a component needs `fr` tracks; the desks'
  columns (§13.7) are flex with a basis.
- **Cache Storage** for the static sections' keyframes across visits.
- **Exposure**: the poc is not linked from the site; docs/ZERO_DOM.md §11 holds.


## 13. Parity with the readable homepage

The canvas prints the readable homepage at `localhost:3100` - its composition,
type, colours, plates, states and interactions - so a reader of either sees the
same paper. The reference is the readable page itself (screenshots per
section and per hover state, retaken on every parity run), never a memory of
it. The propositions below each land in the layer that owns the concern.

### 13.1 The frame grid

The site's composition above `lg` (two columns on the desks, the mandate sheet
beside the wordmark, three routes across) needs an effective width of at least
1024 CSS px (§4). One 1536 px frame at the floor gives 554; more model pixels
per viewport are the only way up, the model's attention caps a frame near the
1536 side, and bench23 priced tiles: a pass each and a join. So a **viewport**
(CSS px, what the reader sees) and a **frame** (model px, what the model
paints) are two things in `runtime`, and the document is a grid of frames
across and down:

- The document's model width is `min(cssWidth × zoom, across × maxSide)` on
  the latent grid, `across = min(ceil(cssWidth × zoom / maxSide),
  grid.acrossMax)` (a token, 2: two 1536 px frames reach `lg` at any desktop
  width). A phone keeps one frame across at its own width; its viewport is
  taller than a frame, so it is rows as well. The scale `s` is the model width
  over the CSS width; the effective width the model width over `zoom`. The
  viewport's model height is the CSS height times `s`, exact: it is what the
  canvas shows, so the presenter, the scroll and the layout's `100vh` read it
  as it is; only a frame's height keeps to the latent grid. At
  1536 × 960 CSS: 3072 model px across, `s` 2, effective 1074 (`lg`), a
  viewport of four frames, ~5 s of model time a viewport, first viewport
  first.
- **Joins carry nothing.** bench23's third arm (`join_band_bench.py`): two
  paintings of one band disagree by three times the paper's own texture with
  the noise field shared as without it, and glyph edges differ between frames,
  so no band is blended and no glyph, mark or bar crosses a join. A section's
  columns are cut where its box tree has nothing but paper and rules (the
  plan searches the latent grid for such an x within each `maxSide` span,
  nearest the column's gutter); a section with no such cut is painted at a
  **lower frame scale** when its smallest glyph allows it (`ink × scale ≥
  floor`, the display headline of the claim), and a section with neither
  composes narrower - a rule of the page, stated in its golden.
- **Tone.** Two frames disagree in paper tone by ~35 grey levels, one
  frame shades across itself (the model's tone follows the frame's content),
  and a small mark's laid ink decodes short of its token however it is laid
  (bench34: a period, a pin head, a thin bar); the service settles every
  surface frame's three planes onto the inks it prints before encoding
  (`inks.settle`): each plane's tone - the bare paper's, the glyph ink's,
  the red's - is read as a field over an eighth of the frame's short side
  (coarser than any grain, finer than the shading), and every pixel is
  shifted by its field's distance to the token, by the pixel's coverage,
  the planes partitioning a pixel as the look pastes them (a glyph over the
  red is the glyph's). A shift keeps the model's grain on the dark inks
  where a gain would amplify it. The inks are the client's: the request's
  `palette` carries the surface's paper token (`PAPERS` in
  `tokens/materials.ts`, the site's three papers on one material), the
  press ink and the press `red` as its first spot - the red of the site's
  marks, its period, pins, rules and bars; the site's `red-text` and
  `red-ink` have no plane of their own - as Site Diffusion's requests carry
  theirs; a request without one prints the row's. Frames then agree at a
  join to the texture, and every ink on the canvas is the token's - the
  colour arm of A7 (§13.10) measures it.
- **The held set is a byte budget** (`present.budgetBytes`, a token), not a
  count: the presenter allocates `floor(budget / (w × h × 4))` layers of the
  frame size, and `wanted` returns only frames that fit around the viewport,
  so a frame that would not be held is never ordered (no order is ever dropped
  on arrival; `stats.dropped` counts any that is). A layer's bitmap may be
  smaller than the layer (a lower-scale frame, an overlay): the presenter
  carries each layer's painted size and maps the rect onto it.
- Two socket connections, as §7 states: a grid quadruples the transfers a
  viewport needs.

### 13.2 Looks: the site's style prompts as materials

The site's live-style control ("עיצוב חי": off, riso, press, clay, woodcut) is
a **look** on the canvas: a table in `tokens/materials.ts` mapping a look and a
section's surface to a renderer surface style row and a **print**. The
material is the site's style prompt restated as a blank material (a paper
texture edge to edge, nothing printed, as the v2 materials are); the print is
how the keyframe the model paints on it is shown (`LOOK_PRINTS`): the plain
look prints every keyframe line-only through the site's riso separation -
flat paper, the model's letters in the palette's inks - and riso does the
same and screens the live texture's tone over it (§13.2a); press, clay and
woodcut, the site's blend styles, show their material as painted (a blend
composes the page's ink over a material, and the canvas's model already
paints its ink on one). The materials are versioned in
`PROMPTS` (`riso-v1`, `press-v1`, `clay-v1`, `woodcut-v1`) as the rows
`riso-look`, `press-look`, `clay-look`, `woodcut-look` (a surface id and a
site style id each mean one thing on the wire), and a row prints only once
bench24 clears it (`glyph_weight_bench.py --style`: the glyph and the red at
the floor on that paper; bench25 clears all four, §12). The plain look is the
letterpress paper. The look is state the URL reflects (`?look=`, `readLook`
and `writeLook` in `history.ts`; plain is its absence), chosen at the style
control (§13.6) through `acts look`, never stored (the site does not store
it). The looks the control offers are the service's catalogue (`/styles`,
`stylesUrlOf` and `styleLabelsOf` in `@sync/civic`): a catalogue row whose id
is a look prints as a chip with the row's label, and until the catalogue
lands the control is not shown, as on the site. The look is in the frame
key's salt: changing it re-keys every frame, the page repaints viewport
first, and each frame crossfades from the old look to the new as it lands -
the site's 200 ms fade, here per frame over the page's repaint. Every surface
prints on the look's one row (the site's live style restyles the whole page
in one material); the plain look keeps each surface's own.

### 13.2a The separation print

The site's riso is a separation print (docs/SITE_DIFFUSION.md §3a): each
pixel is the paper plus one drum's coverage - the page's line work in its
drum, continuous, and the model's tone at its share screened into whole dots,
cut clear of the type - so its paper is the palette's paper exactly and its
shade is a dot field. The canvas prints each keyframe of a separated look
through **that separation, not a copy of it**: its passes (the midpoint rule,
line and tone, the core, the whole-dot cut, the screen, the coverage), its
CIELAB lightness and its screen tile move from `apps/web/src/lib/site-diffusion`
to a shared package, `@sync/print` - GLSL chunks, a `Separation` runner on a
caller's WebGL2 context, and the CPU reference (`separateCpu`) the passes are
checked against - which the site's `GlPrinter` and the canvas's painter both
run, the web app keeping one-line shims at the old paths. Only the inputs
differ.

- **The ink map is the guide.** The site rasterises its ink map from the DOM's
  boxes; the canvas's guide already names every pixel's ink by its plane, so
  the frame's guide is the map (`inkOf` in the guide contract, the one place
  the plane colours are defined): the glyph ink and the marks print in the
  ink drum, the red in the red drum, a picture's plate is a photograph
  (screened whole, as the site screens an image), bare paper is the ink
  drum's screen. The guide's inks are the site's DOM marks, vouched and
  whole, so the core's guard is the site's for vouched text.
- **The page is the keyframe on its ink.** The site's page is the captured DOM
  and its model the texture; the canvas has one image, so the page the
  separation reads is the keyframe on the guide's ink (grown by the guard)
  and the paper elsewhere, and the model is the keyframe. The site's classify
  then gives, unchanged: on the ink, the line is the model's own letter at
  its own coverage; off it, the line is nought and the tone is the model's
  darkness at the row's share, `(1 - keepLuma)`. So the paper prints flat -
  the model's grain, its seams and its darkened edges fall to scattered dots
  at a tenth of their depth - the letters are the model's in the palette's
  inks, and where the model paints shade it prints a field of whole dots.
- **The palette is the frame's.** Paper and drums are the frame's print
  palette (`printPalette`, the ink paper's swap included). The span is
  signed, `Lpaper - Ldrum` held at least one unit from nought, so a light ink
  on the ink paper prints the same way; on a light paper it is the site's.
- **The screen is the catalogue's riso row** (`screenOf`: cell, keep, the
  ranks as the tile, the texture's contract and width), read by the
  presenter once the catalogue lands; the line print needs none of it, so no
  frame waits on the catalogue and the frame key is the look's alone. The
  cell is in CSS px, as the site's is in its capture's px: the core and the
  dots are kept on the viewport's CSS grid, and the tile is anchored to the
  document, so the dots lie on one lattice across frames and move with the
  page.

**Two stages, as the site's.** The site's riso has two sources: the page,
crisp and changing only when the page does, and the model's texture of the
page as it stands, painted small and often and screened at display rate - so
its dot fields churn while its type holds still. The canvas keeps both.

- **The page: each keyframe printed line-only, in the painter.** The worker
  is the one place that holds a frame's guide and its keyframe (§7). On
  arrival - after a patch is laid over its base - it prints the frame
  through the separation at a keep of one (`printOnInk`): the model's
  letters in the palette's drums on the guide's ink, the palette's paper
  exactly everywhere else, the model's grain, seams and darkened edges gone.
  It keeps each painting's guide beside it (a patch's guide drawn over its
  base's, an alias keeping both), so a patched frame reprints whole. The
  presenter uploads and composites these as it does any keyframe - the
  crossfades, poses, fades, washes and stretches read printed pixels - and
  the composite is the canvas's page. The printed keyframe flags its ink in
  alpha (254 on the guide's ink, 255 on the paper); the composite carries
  the flag, so the page's ink is known exactly on every paper - the desk's,
  the second paper, the ink paper - whatever colour the loops lay over it.
- **The tone: the live texture, screened by the presenter at display rate.**
  The canvas asks the renderer for the look's texture of the viewport as it
  stands (the site's `texture` request: the composite, downsampled to the
  catalogue's texture width, as JPEG; the answer the model's RGB) again as
  soon as the last one lands, on a connection of its own, at the phase of the
  page (§13.4) stepped per request. Each texture is kept with the document
  rect it was asked of, so a scroll moves its tone with the page, and the
  newest two are crossfaded in lightness over the stream's own interval.
  The presenter composites into a target, then runs the site's last passes
  over it every frame: the core (the flagged ink on the CSS grid, grown
  along rows by a cell and by a pixel each way, as the site grows vouched
  marks), the dots pass (per lattice centre, whether any pixel it can print
  lies in the core) and the print pass (off the core and a cut dot, the
  texture's tone at the row's share, `(1 - keepLuma)(Lpaper - L)/span` with
  the page's own paper at the pixel, screened in the ink drum by the tile
  anchored to the document; the composite as it is everywhere else, its
  colour effects kept; nothing on the ink paper, which the site prints
  solid). The composite a texture is asked of is read back through a
  pixel buffer under a fence, never waited on. The screen's cell is the row's, in
  CSS px, so the pitch is the site's at any device ratio.
- **The model's time goes to the texture.** A separated look does not drift
  its keyframes (§13.4): its live diffusion is the texture stream, and the
  renderer is left free to paint it at its rate (about 80 ms a texture on
  the reference machine, so about twelve a second). The stream asks only
  while every wanted keyframe is held and the painter is idle - strictly
  below every wanted frame, as drift was - never while the page is hidden,
  and under reduced motion only when the viewport has moved off the last
  texture, at a still phase. The phase is the wall clock over the site's
  24 s loop (`LIVE_PERIOD_S`), so the churn's speed is the site's whatever
  the service's rate.

**The dotted face and the solid press.** The site's riso rests an answer's
frame in dots and fills a hovered one solid. On the canvas the hover is the
painted variant (§13.5), whose fill the guide inks: a hovered answer prints
in the ink drum, solid, and its resting face prints the model's shade as
dots, both through the one print.

**A22 the print.** Browser, with the stand-in painting a known grain under
known ink and a known texture, on a separated look, at rest (no crossfade,
pose, fade or wash acting): every presented pixel lies on a paper-to-drum
segment of its frame's palette within the presenter's resampling; off the
ink each screen dot is printed whole or cut whole; the dot centres lie on
one document lattice across frame seams, and scrolling moves the dots with
the page; with the texture stream on, the dot field changes at least ten
times a second while the ink does not. The
**print bench** (`print-bench.mjs`) sets the canvas beside the site's riso
at one viewport and town and reports, region by region (the question's
ground, the answers' frames, the bare paper), the off-ink dot coverage and
the dot pitch in CSS px on each: the parity the owner judges by eye, as
numbers. A2's own test runs on a look that prints none, so its markers pass
unscreened.

### 13.3 The red drum

The guide's third channel is the **red ink**: the contract's wire value
(`RED_INK`, yellow) clears B alone, and the service (`inks.py`) splits the
guide into its planes - the layout, the glyph coverage, the red coverage, the
bare paper - composes one look image (the paper, the glyph ink where the
glyphs lie, the red where the drum prints) and injects its latent difference
as it injects the glyphs, each ink at its own gain by latent cell. A gain is
a pair, `stroke` and `fill`, graded by the ink's coverage of the cell: a
stroke's cell holds a diluted difference and needs the boost, a fill's holds
the whole difference and darkens under it (bench26, §12), so the red prints
at stroke 1.0 and fill 0.7 and the glyphs at 1.3 both. One encoder pass. A
**knockout** (paper text on a red fill - the
locate button, the subscribe banner, the pins' counts) is drawn on a scratch
sheet the paint layer is handed (a factory in `DrawContext`'s contract, so
paint stays pure): the fill in the red channel, the glyphs punched out
(`destination-out`), the sheet composited under multiply. Everything the site
sets in red prints in the drum: kickers, the headline's stress, the wordmark's
period, shares, the live flag, doors and buttons, the pins. Rules stay in the
glyph ink; the layout ink keeps the marks, the bars and the plates.

The **ink paper** (the colophon) is the paper row's dark twin,
`letterpress-dark`: the row's prompt restated for black card, printed with
the site's ink as the paper and its paper as the glyph ink (`printPalette`
swaps them for a surface whose paper token is the ink, `inkPaper`). Light
glyphs hold at the floor on the dark latent (bench32, §12: contrast 231
against 250 for ink on paper, no halo), the bare paper settles to the token,
and the twin's own prompt keeps the grain the paper row loses when its cream
is settled to the ink - so the ink paper keeps its row under every look
(`rendererStyle`): the looks are papers. The red does not decode on a dark
latent at the paper row's gains (a salmon at any gain of the palette's red),
so the twin lays its own **drum** for the red - a deep red the decoder brings
near the palette's, `SurfaceStyle.drum` at the row's own `red_gain` - the
server handing the model the drum in the palette's place (`laid_inks`) and
the settle bringing what it decodes to the palette's spot (§13.1). A knockout on the ink paper
keeps the site's paper label: the look lays the glyph ink over the red where
both lie, and the paint layer prints a red fill's glyphs and rules in the
glyph ink multiplied onto the fill (G and B cleared) instead of punching
them (`PaintContext.paperInk`, from the frame's surface: `paperInk`); a
glyph-ink fill - the site's paper input, a hovered door - still punches, to
the ink paper.

A **veil** (`{ role: 'veil', alpha }`) carries the site's opacity on a
subtree - a far reading, the soft and faint inks on a label (`inked`: a veil
at `inkStrength`, the ink's share of the full ink's contrast on the paper).
The model's ink is binary (bench29, §12): a mark at a partial coverage prints
as full ink mottled with colour, down to 7%, so the guide never draws at a
coverage. A veil is a threshold - `VEIL_FLOOR`, 0.5, where bench29 still
reads ink: a subtree at or above it prints whole, in full ink; below it,
nothing. A nested veil is judged on its own share, not the product, so a
printed reading keeps its label and its instrument (a reading at 0.6 with a
label at 0.86 would otherwise lose the label and print a bare figure). So
the guide still carries three inks and the
presenter no alpha, and what the site prints faint the canvas prints or
omits: the readings print (their depth opacities sit above the floor, so the
field's own ground opacity, 0.62, is not applied as a veil - under it every
reading would fall below the floor), the dust and the motif plates do not
(0.16-0.33 and 0.05-0.21). Four more roles: an **instrument** (`ledger-marks`
strokes scaled to the box; a stroke's own opacity is the same threshold, so
an empty instrument's ghost strokes print nothing) and a **plate** (a motif's
pattern over the box), both in the glyph ink; a **dot** in the red or the
ink (a pin head, a bullet); and opaque paper - a **card** (`framed` with
`opaque`, the mandate sheet, the score cards) or a **paper** wash (the
claim's ground; the site's is paper at 74%, which is opaque here for the same
reason) lays its rect in paper under source-over before its outline and its
children, so the field drawn beneath it is gone, as the site's white card and
its paper wash cover the field.

### 13.4 Drift: the live diffusion

The site's riso is alive: its noise phase runs on a 24 s loop
(`SITE_DIFFUSION.driftPeriodS`). On the canvas the **phase is not in the
key**. The page has one phase - a turn on the service's two-field noise loop
(`noise.at_phase`), so frames of one material share the field - and every
order carries it; a held keyframe carries the phase it was painted at. A
frame ordered again at a newer phase is the same key's **successor**: on
arrival the predecessor moves aside under the successor and leaves as it
crossfades in, the pair weighted `(1 - t)`, `t` (§7's convex combination; a
stale keyframe under a new one leaves the same way, so no crossfade ends in a
cut). A successor fades over the frame's own repaint interval - the time
since its predecessor landed, never under a keyframe's crossfade
(`successorFadeMs`) - so one frame is always mid-fade and the drift reads as
breathing. A successor needs a layer beside its predecessor, so the wanted
set leaves one free (`present.spareLayers`), and a predecessor still leaving
when the next lands gives way first.

Drift runs only while a look that prints no separation is on (a separated
look's live diffusion is its texture stream, §13.2a), the document is visible
and motion is not reduced (`drifting`; the gate is read at each order, and a
visibility or motion change pumps). It is **strictly below every wanted
frame**: the pump orders a missing frame first - under the viewport, ahead,
behind - and only with the whole wanted set held asks `driftNext` for the
visible frames (the overlays and the frames under the viewport, nearest the
centre first) held behind the phase; when every one has reached it the phase
steps on and the nearest is ordered at the new one. The step is a benched
token (`drift.phaseStep`, bench31: the widest step whose mean |Δ| over bare
paper stays under the paper's own grain on the tightest paper, 1/24 turn);
the loop period is a derivation, `repaintInterval / phaseStep`
(`loopPeriodS`: at a laptop four frames and the control are visible, each
~1.6 s, so a step is ~7.5 s and a turn ~3 min) - slower than the site's, at
the model's rate. `stats.phase` and
`stats.drifted` (successors landed) expose it to a test.

### 13.5 Hover and press, painted

A pose is immediate feedback (§7, docs/RTD_ANIMATION.md); the site's hover state is a painting - and
a paint-time one, never a composition. A component declares a choice's hover
in its meta (`Hover`: a `fill` in the ink or the red with the subtree punched
to paper, the runs' `ink`, an `underline` under the label's lines, an `edge`
rule at the box's start; any together, stated by the component in the site's
own terms - an underline in ems of the label or as a rule kind - and resolved
to model px by `choice` and `door`). The guide takes a state (`{ hover: id |
null }`) and draws that choice's variant: the fill as a knockout, else the
edge rule, and the ink and underline down its subtree. The frames the choice
crosses (`framesUnder`: the columns it spans, the rows it lies in, in its
space) are planned again under a sibling key (`variantOf`: `…:h=<id>`) - the
same sketch, the state in the order - and held beside the rest frames; the
presenter crossfades the variant in over its rest frame as a convex pair, and
leaving shows the rest at once while the variant stays held for the next
dwell (released as any unwanted frame). A dwell token (`MOTION.hoverDwellMs`,
the site's snap transition, read off the press tokens) gates the order: a
choice pointed at or focused past it has its hover painted; a leave before
it orders nothing. The variants rank below the frames under the viewport and
above the prefetch ahead and behind, and above drift. No layout, no
recompose; a variant follows its rest frame through a recompose and goes
when the rest key does. The painted states are the site's, per component,
from its stylesheet: an answer cell fills with ink and its label knocks out
to paper; the doors fill with the other ink (`NewsButton`: red to ink, ink to
red, outline to ink); a topic link turns red with its 0.08em underline; the
source link red with its hair underline; the masthead's and the quiet links
red; a route's and the join aside's red link turns ink; the Knesset vote
link's rule turns red; the docket's desk link red. What the site paints as a
tint (`--np-paper-box` on a row or a chip, `--np-ink-soft` on a station) is
no state here: the drums print no tint (bench29). The digest carries run
keys, meta roles and the hover, so a stress, a role or a hover change re-keys
as geometry does. The press stays the presenter's press (§7): the site's
`:active` is a translate, not a painting.

### 13.6 Fixed overlays

The nav dock and the style control are fixed on the site and are **overlay
roots** on the canvas: each laid out at the viewport's size as its own tree
(`pages/control.ts` for the control, anchored at the viewport's bottom inline
end as the site's `inset-block-end`, `inset-inline-end` put it), its one frame
sized to its box on the latent grid (`planOverlay`, at a lower scale when the
box is wider than a side), keyed by its box and its digest, always wanted
ahead of the document's frames, painted by the worker from its own tree, its
choices in viewport space (hit-tested first; posed in the viewport's space), its frame drawn by the presenter as a **covering** frame: read
where the pixel is on screen, and where it lies nothing under it is
combined in - still a convex combination, one term. An overlay repainted (the
look chosen, the chips folded) keeps its old frame until the new crossfades
in. The control's chips are the catalogue's looks (§13.2), the pressed one a
filled box with its label punched to paper (`filled`, the knockout of §13.3),
the others hair-framed (`framed`); the toggle folds them (`acts fold`, open
by default from the site's 768 px up) and names the look the page is in; the
status prints "חי" in the red while a look is on.

The **nav dock** (`pages/dock.ts`) is the site's pinned masthead nav in its
overlay mode: laid out at the viewport's size, its box at the viewport's top
edge on opaque paper (`ground`; the site's translucency and blur are not a
combination of keyframes) over the ink rule, the site's height (`NAV_HEIGHT`,
`--np-nav-h`, which the map desk subtracts too) - the small wordmark with its
red period at the start (a choice that opens the page's top), the live pulse
as a red knockout with its dot and the three primary links in the centre, the
founders' door (`NewsButton` sm, a visit) and the sign-in at the end; two rows
on a phone at the taller height, every size the site's from the `DOCK` table.
Its frame is always planned, ahead of the document's frames while it stands
and behind the viewport's while parked. It shows by the site's own test,
shared in `@sync/civic/press/nav-reveal` and read by both faces: the
homepage's reveal sections by id (`NAV_REVEAL`: the town's desk latches the
dock for the rest of the page; the locality desk and the score chapter hold
it only while under it), the dock's height and the site's slack
(`dockRevealed`; the site's three sentinels and the masthead read the same
table and test). A change slides the dock's covering frame with the site's
transition - the reveal duration and the CSS `ease` curve, now press tokens
(`press.motion.durationRevealMs`, `easeReveal`; `--np-dur-reveal`,
`--np-ease-reveal` on the site) sampled by `cubicBezier` - to and from its
parked place a share of its height above the viewport (`translateY(-110%)`);
parked, it is not drawn, its choices are not hit-tested and Tab skips them;
reduced motion snaps. The corner marks (locale, socials, the small wordmark)
are the intro's own stage, not fixed marks of the page, and land with the
intro (§13.7). Not ported: the "more" menu and the account cluster (the
canvas keeps no session), the pulse's animation and its hover.

### 13.7 The sections

Each section is composed from the readable page at `lg`, its copy from the
same modules, its parts named as the site names them:

- **Intro** (`pages/intro.ts`, `opening`, one full-height sheet): the claim
  centred on the beat step - the wordmark with nikud and its red period at
  step^5, the headline at step^3 (stress in the red, 24ch, balanced), the
  standfirst at the step in the soft ink (36ch; `ch` is each face's "0"
  advance, measured at boot) - on its opaque paper wash, yielding the sheet's column
  at `lg` (the site's margin and lift); the **mandate sheet** on the far
  side, a card on its own paper, vertically centred at `lg` and in flow under
  the claim below it: the
  lead in red mono over a rule, the demo stamp as a red knockout when the
  ledger holds no decision, up to six clauses ruled apart (the share in red
  over its unit, the position, ballots and scope in the soft ink, the share
  track as a red fill over a veiled rule) - from `@sync/civic`'s mandate,
  its demonstration and the stage copy; the **ledger field** behind them at
  `lg` only, as the site prints it: the four motif plates (`MOTIF_PATTERNS`,
  the CSS patterns as strokes, the map cut to `MAP_PLATE_CUT`), the dust
  (a red dot and a town name from the active votes, `DUST_SLOTS`), and the
  eight readings in the metric map (`METRIC_SLOTS`, the map's own insets):
  a red pin head and its leader, the label in the soft ink, the instrument
  (`ledger-marks` strokes in the glyph ink, scaled to the box), the figure
  in the display face; each at its slot's depth - size by `METRIC_DEPTH.scale`,
  printed or not by `METRIC_DEPTH.opacity` against the veil floor (§13.3;
  the dust and the plates fall under it). The readings are the site's public
  ledger read once at boot
  (`readField`: the network's counts, the registrations, the active votes
  split by the Knesset scope; the leading town by `civic-score`, the
  site's own rule, moved to `@sync/civic` and imported back). The locale
  switch at the top left (`acts locale`); the brand at the bottom start -
  the small wordmark and the three social rings (`socials.ts`, `visits`).
  Every size is the site's clamp (`fluid`) or rem at the theme's zoom, read
  from `SIZES` with the stylesheet named beside each row. Depth prints as
  size and through the **veil** threshold (below), not as blur.
- **The red drum through the sections** (`primitives.ts`): the site's red is
  a role, not a colour on an element, and the poc prints it by the same
  roles. A **kicker** (`kicker`) is the section's small line in the meta
  face and the red, with the site's square (`.kickerTick`, 0.7em of the
  kicker, an empty red fill) where the stylesheet prints one - the desks,
  the locality desk, the colophon; the join's kicker and route indices carry
  none; a desk's own tab name is a label in the ink. An **accented** headline (`accented`) is the site's `.headline`
  with its `.red` span: the lead in the ink, the accent in the drum (the
  Knesset desk's "בכנסת.", the colophon's second line, the locality desk's
  town). A **door** (`door`) is the site's red button (`NewsButton` red,
  md): a red fill with the label punched to paper, a choice. A meta line's
  parts each take their ink (`metaLine`): the ballot's closing time in the
  red (`.deadline`), the count beside it in the ink; the queue's ordinals in
  the red. Text props take `ink: 'red'` for a whole line in the drum.
- **Consensus desk** (`localDesk`, `deskBody`): the head - the kicker in
  the red (the site's `.kicker` carries no square here), the town as a
  display headline, the deck in the soft ink, the **town band** (`townBand`:
  the towns with open votes from the field read, the busiest first by
  `buildScopes` - the site's rule, moved to `@sync/civic` and imported back -
  the site's `scopeLinks` of them each a choice of that town with its count,
  the reader's own in the ink with the site's rule under it in the red, the
  others in the soft ink, the rest waiting behind "כל הרשויות" as the site's
  `<details>` holds them - here the bold door to every town) - over a heavy
  rule. Then, at `lg`
  and up, two columns as the site's `.next` grid (`DESK_COLUMNS`, 2.2 to 1):
  the **card** (`ballot`, its type and air from the stylesheet's rows,
  `CARD`: the place in the queue with the closing time in the red, the
  title in the display face at the site's fluid size and its tight lead
  (resolved by the page for the frame), the light summary at `--text-lg`
  leaded open, the prompt in bold with its note, the answers as heavy-framed
  equal cells a touch target tall at `--text-xl` that give way together
  (§8's marks by index), a hair rule, the source facts with "נספר" and the
  link off the site, the count of answers here in bold, a hair rule,
  previous / "לכל הפרטים" / next as touch targets, the neighbours over a
  heavy rule) and the **rail** (`queue`: "השאלות של היום" over a rule,
  every question of the day in running order with its index, both at
  `--text-sm` (`RAIL`), the card's in the red); under `lg` the rail follows
  the card. The desk's own section (`DESK_SECTION`) sets its block padding
  and the gap from the head to the card, as the site's `.section` does. The
  card shows the question the reader brought in (`Desks.showing`, per desk):
  a rail entry, previous and next are `acts question`, which recomposes the
  page with that question on the card, in place, as the site's rail does; a
  town change lets the choice go. The card counts its place in the day's
  queue ("1 מתוך 12", `NextQuestion`), and the desk prints no line of every
  open question and no record beneath, as the site's home desk prints
  neither (the record is its own variant there). The desk's sheet is the
  tab block's (`DeskTabs.module.css`, `DESK_TABS_STRIP`): a `--space-3`
  under the dock instead of the sheet's reserve, the content from the top,
  and the **tab strip** flush at its foot - a heavy rule, the two editions
  centred under it as folder tabs, the open one a solid ink block with its
  name in the paper, the resting one a hair outline rounded away from the
  rule, in the soft ink, that opens the other desk (§8: the desk names
  itself, the other is a choice that opens it).
- **Locality desk** (`localityDesk`, on the desk surface between heavy
  rules): the story column - the kicker with its red square, the headline
  (the chosen or detected town in the red) and the lede in the soft ink -
  beside the **panel** (`localityPanel`): a rounded card (`card` with the
  site's card radius; a frame's `radius` prints as one stroke and a rounded
  paper) 20 to 26rem wide at the site's column gap, under the story below
  800 CSS px (`LOCALITY`, the stylesheet's rows). The panel's face follows
  the reader's state: settled - the ink door "להחליף יישוב" (`acts change`,
  which opens the ask again with the town kept) and the quiet country link;
  detected - the red confirm door and the outlined decline; asking - the red
  locate door across the card (or "מאתרים…"), the device's failure in the
  red, "או" between hair rules, the quick picks as hair-ruled pills, the town
  field (its placeholder in the soft ink over its rule, and the site's
  disabled "פתחו את הלוח" as a hair frame with the label let up - the canvas
  takes no typing), the quiet country link, the privacy line let up and
  centred. Doors (`door`) come in the site's variants: a red or ink knockout,
  or the outline.
- **Knesset desk**: as the consensus desk, the national edition (§11) - its
  own kicker with its square and its accented headline, no town band - the
  same card and rail at `lg`.
- **How to join** (`join`, `JOIN` from the stylesheet): centred in a 64rem
  column - the kicker in the red, the headline (16ch), the standfirst in the
  soft ink (46ch), the red door (`join:door`, to sign-up) and the "מהי
  תראו?" link beside it; then the three routes across in a 68rem row (one
  under another below 1000 CSS px), each a rule, its **plate**, the index in
  the red, the label, the body in the soft ink (34ch) and its door in the
  red over a rule. A plate (`picture`) is the site's illustration as
  lightness in the glyph channel: read once at boot with the layout engine
  (`readPictures`: the image fetched on the page's origin, drawn at the
  widest a plate prints, its pixels turned to the guide's ink - red and blue
  full, green the picture's luma) and handed to the painter, which lays it
  over the plate's box as `object-fit: cover` lays the image (`coverCrop`);
  the model holds the field of tone and redraws it in the look's ink
  (bench30). A plate not yet read prints as a hatch block (the statute's
  lines); the page opens without the plates after `RUNTIME.boot.platesWaitMs`.
  The plate's border (26% ink) is under the veil floor and does not print.
- **The claim** (`paper-2`, full height, full-bleed like the site's
  `.chapter`): the score chapter's copy centred - the headline with its stress
  in the red, the note in the soft ink, the door as the chapter's `.cta` (the
  meta face at `sm`, padded in ems, its glyph an en space on) - and the score
  cards from the shared `score-cards` builder (the government's three axes,
  then the three busiest authorities; where nothing is read the demonstration
  stands in, stamped; a measured score wins), read at boot from
  `/api/civic-scores` (the site's `governmentStats` and
  `municipalityCivicStats` over HTTP). Past 1100 CSS px the cards hang at
  `CARD_SLOTS` in the stage band, each scaled and veiled by `CARD_DEPTH` (all
  above the floor), the kicker in the red at the foot; from there down they
  stack under the copy on their own paper, three across, two on a phone with
  the last two folded away. A card: the label in the soft ink with the red
  stamp, the signed score with its arrow (both in the red when the band is
  down), the instrument at its magnitude, the track whose bar runs from the
  drawn zero by the deviation, the scope line. The card's border, the
  track's ground and the stage's radial wash are under the floor.
- **The map desk** (`pages/map-desk.ts`; §11 held it out while it was a live
  visualisation - its pins and figures are copy and choices): one spread a
  viewport less the nav tall under a heavy rule, the reading column
  (20-34rem) at the start and the country beside it, stacked under 800 CSS
  px. The country is a `country` box at the desk frame's aspect
  (`@sync/civic/press/israel-map`: the outline's points, `DESK_FRAME`, the
  1.6 px non-scaling stroke) drawn as one closed stroke in the layout ink;
  its pins come from the shared `mapPins` (`map-pins.ts`: one per town from
  the open votes with option tallies, hottest first, the national rows and
  unplaceable towns left off; the site's `IsraelMapDesk` reads the same
  builder), each a rounded red knockout of `pinRadius` at its projected
  point with the count punched in past one topic, inside a choice the
  layout's 44 px floor wide; the chosen town's pin in the ink, last, its
  name on a plate above it held inside the frame; the legend under a hair.
  The reading: the kicker with its square, the headline, the standfirst in
  the soft ink, the ruled figures (the signups in the red; the ballots only
  once someone has voted), the chosen town's docket on its rounded card
  (name and count in the red, its agenda in hair-ruled rows as far as the
  list's height holds, the ballots at the end, the desk link over its
  hair), and the ranked town list, the chosen row marked by the red rule at
  its start. The town opens on the reader's choice (`acts map` from a pin or
  a row, `desks.map.chosen`), else their home's pin or the nearest active
  town (`homePick`), else the hottest. The site's wheel, drag and button
  zoom are not ported.
- **Colophon** (dark, §13.3): the subscribe half - the kicker with its square,
  the accented headline (its second line red), the live flag as a red band, the
  field label, the field with the red "הירשמו" knockout - over the rule; the
  imprint - paper wordmark, tagline, the red founders door, "כתבו לנו" and the
  address; the three columns of pages; the hair; copyright and credit.

### 13.8 Interactions ported

The catalogue of the site's interactions maps to the canvas as follows:

| Site | Canvas |
|---|---|
| Lenis smooth scroll (1.2 s, expo-out) | The scroll eases with the site's curve and duration (tokens from the provider) |
| Splash rise on load; reveals on scroll (`data-seen`) | Keyframes crossfade in as they land, viewport first; reduced motion snaps |
| Hover tints, underline growth, chip fills | §13.5, the painted variant after the dwell; the hover pose meanwhile |
| Press scale on chips and avatar | The press pose |
| Tabs: click, arrows, Home/End, the tick | `opens`; the tick through the site's chime module (Web Audio, no DOM) |
| Municipality band: drag, wheel, tick | Chips as choices (`acts town`), the tick |
| Desk carousel drift and wheel | Not ported: the desk prints the day's queue in full |
| Swipe-to-vote hold, drag, tint, stamp | Not ported: a vote leaves for the ballot's page, as a click does |
| Share button | `leaves` to the topic |
| Locate radar ping, matched-town cross-fade, pop | `acts locate`; the section recomposes; the pop |
| Map zoom, drag, halo | Pins and rows choose the card's town; zoom not ported |
| Subscribe typewriter placeholder, caret | Not ported: the field prints its label; the form leaves for the site |
| Live-style chips, canvas fade, 24 s drift | §13.2 looks, §13.4 drift |
| Cursor ink ring, crop marks, splash | Not ported: the pointer is the system's; the hover and press poses mark the choice |
| Nav dock reveal on hold sections | §13.6 |

### 13.9 Type

The site sets its headlines at 800-900. bench24 (`glyph_weight_bench.py`)
holds Heebo at 400, 700, 800 and 900 at the floor under glyph injection
(contrast 144-187 across 32-80 px of ink; the 900 at the floor 143.7, within
five of the 400), so `MODEL.weights` is a table by role naming the bench, and
the theme prints each role at the site's weight (the display face 900 for the
wordmark, 800 for headlines, the body face 400, the meta face 700). One
`FONT_FACES` table in `tokens` names the site's three faces and their files -
IBM Plex Sans Hebrew (OFL, the site's meta face) joins the two in
`packages/design-tokens/fonts` as its regular and bold cuts - and the app and
the worker load the faces from it. Secular One is the site's screen-reader-only
heading and does not print.

### 13.10 Tests

- Service (`test_inks.py`, `test_server.py`): the guide's planes and an
  edge's partial coverage; the look image; the graded gain by cell; the
  settle (bare pixels land on the paper, the ink is untouched, the grain and
  an edge's bareness are weighed, a shaded frame flattens, a full-bleed frame
  is returned as painted); the request's palette over the row's inks; the
  look rows' prompt versions and blank prompts.
- Pure: the frame grid (columns cut where nothing crosses, the lower scale
  when the floor allows, rows, keys with the column, the effective width at
  three CSS widths), `wanted` under the byte budget, the overlay plan (one
  frame sized to the box, viewport space, the lower scale past a side), the
  look in the URL, the style control's tree (its anchor per direction, one
  chip per catalogue look, the pressed chip filled, folded behind the
  toggle; goldens he/en; the red where the site prints it - accented
  headlines, the join door, the ballot's closing time, one tick size; the
  desk in two columns at `lg` and stacked on a phone, the band with the
  reader's town, the rail with every question and the card's neighbours,
  showing a question moves the card), the ballot (equal framed cells,
  neutral under permutation, its place and closing time, its neighbours in
  place) and the rail (indices, the card's in the red, each a choice that
  brings its question in, the rest one link away), the scope builder
  (`scopes.test.ts`: counts per town, the busiest first), the locality desk
  (a story beside a rounded card, stacked under 800 CSS px, the face by the
  reader's state), the rounded frame (the card's paper as a filled path, one
  stroke, a pill held to its height), the join routes (three across at a
  laptop with their plates, stacked on a phone), a picture plate (the
  covering crop laid over its box, a hatch block without it; `coverCrop`;
  the guide ink and plate size in `pictures.test.ts`), the
  guide's red runs, frames and knockouts, a kicker's square, an accented
  headline and a door in the drum (the
  scratch sheet, `destination-out`, laid on under multiply; on the ink paper
  a red knockout's words multiplied on in the glyph ink, an ink fill still
  punched), the ink paper's materials (`materials.test.ts`: the twin under
  every look, the swapped palette, the paper as the glyph ink in a
  knockout), the colophon (`home.test.ts`: on the ink surface; the live flag
  and the next vote's line once launched; the field a glyph-ink fill and a
  choice beside the red door, both leaving for the form; the wordmark, the
  founders' door and the address over its red hair rule; the ten pages in
  the site's order; the halves side by side at a laptop, stacked on a
  phone), stress in the
  red, veils (a subtree above the floor whole and in full ink, a nested veil
  on its own share, one under the floor nothing, a pin in the red, an
  instrument's bars, a plate cut then ruled), cards and
  washes (their paper under source-over, over what was drawn, before their
  outline and children), the
  opening (full height; the field, the aside and the yield at a laptop, the
  sheet under the claim and no field at a phone; the stamp only on the
  demonstration; the locale and social choices; an empty field as dashes and
  empty instruments; goldens he/en), the civic field's depth terms and slots,
  the civic score, the catalogue's
  labelled rows, the drift schedule (`drift.test.ts`: the gate - a look, a
  visible page, motion not reduced; a visible frame behind the phase ordered
  at it, nearest first; the phase stepping on once every visible frame has
  reached it; a frame not held left to the wanted order; a successor's fade
  as the frame's own repaint interval, never under the crossfade; the loop
  period), the frames under the viewport nearest first, overlay
  roots in the plan, each section's golden at `lg`, the hover variant (a
  sibling key naming the choice and its rest key back; the frames a box
  crosses in its space; the guide printing the hovered choice as a knockout
  with its label punched, as the red with an underline of 0.08em under the
  line, as a heavy red rule at its start edge, and the rest at rest; the
  ballot's, the rail's, the doors', the routes' and the docket link's hovers
  in their meta), the nav dock (`dock.test.ts`: at the viewport's top on
  paper over a rule at the site's height, its parts in the site's order
  with their targets and hovers, two rows on a phone; goldens he/en), the
  reveal (`nav-reveal.test.ts` in `@sync/civic`: the sentinels as the site
  marks them, a section within the dock and the slack, a latched section
  past, a held one only while under), a cubic Bézier ease against the
  browser's `ease`, the mandate sheet and score cards from their tables, the
  score cards' builder (`score-cards.test.ts`: the demonstration stamped
  where nothing is read, a measured score over its demo, the busiest
  authorities in slot order, a slot and an instrument per card), the claim
  (full height; six cards at a laptop inside the full-bleed stage, clear of
  the copy's centre and its door, every demo stamped, the door punched from
  the red; a measured score unstamped and a down band in the red; four cards
  stacked in two rows under the copy on a phone), the map's pins
  (`map-pins.test.ts`: one per town with its topics hottest first, the
  national and unplaceable rows off, the figures; the reader's town, the
  nearest active one or the hottest opens), the map desk (the reading at the
  start and the country beside it at the frame's aspect, stacked on a phone;
  the hottest town's docket, its pin in the ink with its name above and its
  row marked, pins as choices of the docket over the floor-wide target, the
  count only past one topic, a chosen town's docket and desk link), the
  guide's country (one closed stroke in the layout ink through every point
  of the outline) and a rounded fill (its sheet filled along the rounded
  path, its count punched).
- Browser: **A7 parity** - the readable page's section census against the
  canvas's plan: the site's `[data-section]` roots in flow (each one's
  extent to the next root's top; the opening's stage is two viewports with
  the next section pulled up one; the colophon its own height) against the
  canvas's plan grouped by section (the union of each section's frame
  clips), both at the parity viewport with the fixture town named
  (`?m=`), so both print its desk. The site's desk tab block matches the
  canvas sheet of the tab the site has active and the other tab folds away
  (`DESK_TABS`, `@sync/civic`); the order must agree and each section's
  height within `PARITY.sectionPx` (`tokens/parity.ts`, set from the
  measured residuals). Every `main > section` of the site is a viewport
  sheet (`HomepageExperience.module.css`), so the canvas floors the desks,
  the locality desk, the join, the claim and the map at the frame's height
  with the dock's reserve above their content (`sheet`, `sheetReserve`).
  The **section goldens** (with the model): each face shot section by
  section at the same viewport and town - the site scrolled to each root's
  top, the canvas wheeled to each band's top and held until its frames land
  - into the run's `parity/` folder as `<section>.site.png` beside
  `<section>.canvas.png`, with the census as `census.json`, retaken on
  every run for the review. The **colour arm** (with the model): the
  opening painted at the plain look, every pixel classed to its nearest
  press token within that token's own reach (half the way to its nearest
  neighbour token), each cluster's median held to the token within
  `PARITY.inkLevels`, a row per ink from the paper row's benches; the tokens
  read from `tests/fixtures/press.ts`, a copy held to the palette by its unit
  test; the readings ride the run's report as its `inks` attachment. The
  glyph cores decode to black at the legibility gain whatever ink is laid
  (bench33) and a small red mark decodes a dark brown whatever red is laid
  (bench34), so every plane settles onto its token (§13.1) and the arm
  holds each median within its allowance. Still to land: the arm per look
  and on the ink paper; the look switch
  re-keys and crossfades; the drift succeeds a visible frame's phase when idle and not
  under reduced motion; a dwelt answer's frame gains its `h=` sibling. A2
  holds under the grid; `stats.dropped` stays zero.

### 13.12 The desk's versions

The site prints the local panel in one of ten **versions** of the votes
section (`docs/CIVIC_VOTES_SECTION.md` §5: `VOTE_VARIANTS` in
`@sync/civic/living-consensus/civic-votes`), each a pure composition -
ballots and the time in, blocks out - the homepage taking the one
`CIVIC_VOTES_VARIANT` names and `/votes/preview/<variant>` any of them.
The canvas prints the same versions from the same compositions: the
composition is the site's, the printing is the canvas's, so a version's
order, its neutrality and its copy are decided once.

- **Choosing.** `/zero?v=<variant>` names the version the local desk
  prints, kept in the URL beside `m` and `look` (`runtime/history.ts`:
  `readVersion`, `writeVersion`, validated against `VOTE_VARIANTS`),
  unset for the homepage's own (V1, the card and its queue). No re-key:
  a frame's key carries the digest of its laid boxes (§5), and two
  versions lay different boxes, so a version's frames never join
  another's - and two tallies of one version lay the same boxes, so
  neutrality and the key agree.
- **Printers.** One module per version under `components/votes/`, each a
  pure `(theme, composition, props) → BoxElement` beside `ballot` and
  `queue` (which print V1), on the parts of `components/votes/parts.ts`
  (the site's `parts.tsx`): the answers row at its two sizes, the source
  line, the time left, the topic title, the meta line - so an answer, a
  source and a deadline print alike on every version. A version scopes
  its choices' ids under its own name and the topic's
  (`<desk>:<version>:<vote>:answer:<option>`), since a version sets many
  topics' answers on one desk. The desk body (`pages/home.ts`) composes
  the version the URL names and hands the printer its blocks. A version
  dense with inline answers leaves the frame plan fewer glyph-free
  columns to cut at and smaller ink for the floor (§13.1): its golden
  states its cuts. Digits in cells (V2's time left) set in the meta face
  in cells of one width - the canvas carries no mono face - as `filled`
  knockouts, the red for today's horizon.
- **Invariants** (CIVIC_VOTES_SECTION §3) hold on the canvas as on the
  site: answers in authoring order in one ink style and one size; the
  red on the deadline and the pressed answer only; no tallies before a
  ballot closes; closed ballots in ink bars of one weight. Each printer's
  unit test permutes the tallies and flips the leader and asserts the
  box tree byte-identical.
- **Order of landing**, the five the owner asked for first: V2 the
  closing board (landed: `components/votes/closing-board.ts` - rows
  grouped by horizon, the time left as digit cells punched to paper,
  today's band and cells in the red, answers compact on every row, the
  wide row's columns resolved by the page from the site's rems); V7 the
  record (landed: `components/votes/record.ts` - the city's and the
  Knesset's closures side by side, each opening on the window's figure,
  final counts in authoring order, one ink, equal bars, no winner); V8 this
  or that (two cards and "או"); V10 the noticeboard (notices with a
  perforated foot of answers); V5 the headline ballot. Then V3, V4, V6,
  V9. A version whose site printing leans on the DOM (V4's URL chips,
  V9's visit mark) prints on the canvas with the same state kept where
  the canvas keeps its own (the URL, `history.ts`).
- **Parity.** The A7 goldens take each version: the site's preview
  route beside the canvas at `?v=`, shot at the same viewport and town,
  into `parity/<variant>.site.png` and `parity/<variant>.canvas.png`.
  The census holds for the homepage's own version; a preview route
  prints the masthead, the version and the colophon, so a version's
  height is compared block to block, not section to section.

### 13.11 Sequence

The viewport/frame split, the byte budget and `wanted` under it → the service:
the paper settle, the red drum, the look rows and their bench → the grid
(columns where nothing crosses, the lower scale, rows) → looks, `?look=` and
the overlay roots (style control, corners) → the intro at parity → the red
drum through every section → the desks at `lg` → the locality card → join
with plates → the claim with its cards → the map desk → drift (the same-key
successor) → painted hover and press → the nav dock → the colophon and its
dark row's bench → A7 parity (the census, the sheets, the desks' strip, the
desk's card at the site's type) → the section goldens. Each step commits on
its own with the tests it adds.

## Second-opinion log

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| Plan agent, fresh context, read-only | §1-§12 against docs/ZERO_DOM.md, the zero runtime, the tokens, the renderer, the research | 2026-09-28 | Incorporated |
| Plan agent, fresh context, read-only | The desks on the canvas: tabs, locality acts, the frame plan under recompose, neutrality of the answers, the town default (§7, §8, §11) | 2026-09-28 | Incorporated |
| Plan agent, fresh context, read-only | Parity with the readable homepage (§13): the frame grid and its joins, the byte budget, looks, the red drum and knockouts, drift, painted hover, overlays, plates, weights, A7 | 2026-09-29 | Incorporated |
| Plan agent, fresh context, read-only | The settle for every ink (§13.1, bench34): the layer, a shift over a gain, the planes' partition, the twin's drum as a laid hint | 2026-09-29 | Incorporated |
| Plan agent (second opinion), fresh context, read-only | The separation print (§13.2a): the worker seam, the package, the masked page, the plain look, the live texture stream, the presenter's passes and their cost, the renderer's sharing, the readback, A2 and A22 | 2026-09-30 | Incorporated |
