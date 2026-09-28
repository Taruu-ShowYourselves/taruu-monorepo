# Zero-DOM front: the site drawn by the model

> The surface this document specifies lives in `apps/real-time-diffusion-ui-poc`,
> served at `/zero` through its own dev server, and is composed as web components
> over the site's tokens and copy: docs/REAL_TIME_DIFFUSION_UI.md is the current
> specification. This document holds the research the canvas rests on - the
> renderer, the glyph and mark benches, the invariants - and its file paths name
> the first implementation, which the poc app replaced.

The civic front end as one canvas and nothing else. Every pixel a resident sees -
every word, answer, rule and panel - is a pixel the image model painted, moved or
blended on the device between the model's frames. There is no document content:
no text nodes, no buttons, no hidden semantic layer.

This extends the living-consensus pipeline (`docs/LIVING_CONSENSUS_ARCHITECTURE.md`
§6f): civic data becomes a scene, the scene is laid out, the layout is drawn as a
guide sketch, and the sketch-conditioned model paints the frame. There, text stays
DOM and the model sees only shapes; here the guide carries the glyphs too, and the
canvas is the whole page. The DOM-capture print of `docs/SITE_DIFFUSION.md` (a
diffusion skin over a DOM site) is a different product and is not used here.

Owner decisions, 2026-09-28: literally zero DOM (no semantic layer); text fully
drawn by the model; runs on the owner's Apple M2 Pro, the model making keyframes and
the GPU presenting every frame between them.

## 1. Acceptance

Each item is checked by an automated test (§10).

- **A1 DOM census.** After boot the document holds exactly `html`, `head`, `body`
  and one `canvas`: `head` is empty, `body`'s only child is the canvas, and no text
  node, shadow root or iframe exists. Styling is inline on those elements.
- **A2 Model pixels only.** Every pixel the canvas presents is a bounded
  resampling of model keyframes: a keyframe sampled through the model-to-display
  transform, a crossfade or slide between two keyframes, or a displacement inside
  an element's box that samples the same keyframe and tapers to zero at the box's
  edge. No colour is computed, no guide is uploaded to the GPU, and before the
  first keyframe the canvas presents nothing.
- **A3 Rate.** At least 25 presented frames per second, and no frame gap over
  40 ms, while a resident steps through questions and points and presses, with the
  model rendering concurrently, on the reference machine.
- **A4 Interaction.** Pointer, touch, wheel and keys move between screens, focus
  and activate answers and links, hit-tested against the frame on screen (§6);
  Back, Forward and reload return to the same screen.
- **A5 Civic invariants.** Answers in authoring order (`byAuthoring`), each with a
  neutral symbol by its index (§5); no tally or share of an open ballot anywhere
  on the surface; every answer the same size; a vote is recorded only by the
  existing readable participation flow (§7).

**What the page gives up.** Screen readers, platform focus and zoom, IME and the
mobile soft keyboard (text entry without an editable element exists only through
Chromium's EditContext, and not at all on iOS Safari), autofill, find-in-page,
selection and copy, translation and search indexing. Model-drawn words are images
of text; WCAG 2.0 criteria 1.1.1, 1.3.1, 1.4.5 and 4.1.2 fail, and 1.4.3
(contrast) holds only where the generated pixels are measured to hold it. The
exposure this implies is §11.

## 2. The model's envelope

SDXS-512-DreamShaper with the SDXS sketch ControlNet, one step, fp16 on MPS, the
running service (`services/diffusion-renderer`), median of three warm renders
(`services/diffusion-renderer/scripts/zero_dom_bench.py`; the three largest
rows through the glyph path, `render_glyphs`):

| Frame pixels | Frames measured | Model time |
|---|---|---|
| 37 k | 256 × 144 | 62 ms |
| 83 k | 384 × 216 | 97-101 ms |
| 107-115 k | 448 × 256, 224 × 480 | 116-119 ms |
| 147-150 k | 512 × 288, 264 × 568 | 150-167 ms |
| 199 k | 304 × 656 | 202 ms |
| 256 k | 640 × 400 | 242 ms |
| 276 k | 360 × 768 | 251-256 ms |
| 369 k | 768 × 480 | 324 ms (419 ms round trip) |

Time follows the frame's pixel count, not its shape: a frame's size is a pixel
budget, and its dimensions follow the screen's aspect.

What it draws from a UI guide (Hebrew headline, a line, outlined answers):

- The layout holds at every size: panels, rules and the column survive.
- From a sketch the model draws no legible Hebrew at any glyph size tried (ink
  32-112 model px, weights 400 and 600, ControlNet 1.0-1.3, bench8): its
  ControlNet reads rows of glyphs as slabs, and a prompt asking for letters makes
  it invent large letterforms in empty space. Seeding the start from the guide's
  latent keeps tone and layout and does not make words readable.
- **Glyph-latent injection keeps the letters.** The ControlNet follows the page's
  layout alone (marks, rules - no text) under a paper-only prompt, and the glyphs
  enter as their own latent difference, `E(ink on paper) - E(paper)`, added to the
  model's denoised latent before its decoder. At an ink height of 32 model px and
  gain 1.3 the words read, on the model's paper, with the model's marks around
  them (bench11). Every pixel is still the model decoder's output; the letter
  shapes are the site's font. This is the one-step form of glyph-latent
  conditioning (AnyText, TextDiffuser) and costs one encoder pass per frame.
- Materials: a prompt naming an object - a sheet, a receipt, a poster on a wall -
  paints that object in a scene wherever the guide is empty (curls, crumples, a
  tabletop); asking for the texture edge to edge, top-down, helps at 592 × 336
  (bench13, bench14) and not at 768 × 480, where every paper still grows folds,
  sheets and envelopes and no wording or latent high-pass removes their edges
  (bench17, bench18). The guide's blank layout layer does: held at ControlNet 2.0
  rather than 1.0, a blank sketch keeps the frame one flat material, and the ten
  marks still read as themselves (bench20-22). A lower control invites more
  objects, not fewer. A dark material (chalkboard) loses the glyph difference,
  which is ink on light paper (bench12).
- Rules: a line across the frame in the layout layer reads to the ControlNet
  as an edge, and the model splits the scene along it (a band of another
  material above a rule near the top). A rule the model has no business
  shaping - the day's rail - prints through the glyph layer, like the words.
- Marks: ten neutral marks classify as themselves in every panel position across
  eight noise phases when drawn without a panel outline at two thirds of the
  answer's line (bench7: circle, triangle, diamond, hexagon, double bar,
  semicircle, three dots, wave, vertical bars, lens). A closed outline around a
  small panel is painted as a dark tile; a square, a plus, numerals and letters
  degrade.

Prior work agrees. Model-rendered interfaces (NeuralOS: a desktop at 512 × 384,
18 fps on one H100; Neural Computers, arXiv 2604.06425: 0.54 character accuracy by
OCR) hold layout and fail at text; that study measured 13 px text staying sharp
through the autoencoder and 6 px blurring. No glyph-conditioned text model
(GlyphControl, AnyText2, TextDiffuser-2, Glyph-ByT5-v2) is one-step or reports
Hebrew; drawing the glyphs into the sketch the ControlNet already reads is the
real-time form of the same idea, and is what this design does.

**The limits table** (`lib/zero-dom/limits.ts`, versioned, each row naming the
bench run that measured it) holds these measurements and nothing else decides
them: the pixel budget, the glyph ink floor, the glyph weight, the style and its
ControlNet scale, the symbol table, and the presentation bounds (fade, slide and
displacement). Code derives from it; no size, scale or duration is written
elsewhere.

## 3. Pipeline

```
civic policy (existing)   civicBallots/toCivicBallot, byAuthoring, rankBallots,
                          composeQueue, isOpenAt, civic-format, ClosedBallot/composeRecord
  -> screen    lib/zero-dom/screen.ts    what one screen shows
  -> layout    lib/zero-dom/layout.ts    boxes, lines, type from the model grid
  -> guide     lib/zero-dom/guide.ts     the sketch at model size
  -> channel   shared frame channel      request, frame, echoes
  -> snapshot  lib/zero-dom/snapshot.ts  image + scene + layout + hit map + transform
  -> present   zero/present.ts           WebGL2, bounded resampling only
input -> state (screen, focus, press, transition) -> screen / hit (on the snapshot)
```

What is shared and what is new:

- **Shared, reused as is.** The civic read contract and policy listed above; the
  ballot DTOs; the frame protocol (`frame-protocol.ts`, `protocol.py`);
  `reconnectDelayMs`.
- **Shared, generalised.** A structural drawing contract (`DrawContext`: paths,
  rectangles, fills, strokes, text with a font and direction) exported by
  `lib/living-consensus` and used by its guide and by the zero-DOM guide, the
  browser contexts satisfying it from outside the pure core. The frame channel -
  socket, self-pacing, latest-wins with generation guards, settlement of dropped
  and failed requests, reconnect - extracted from `useDiffusionStream` and
  `components/site-diffusion/texture-channel.ts` into one non-React client both
  use.
- **New.** Screens, layout, guide, snapshot, hit testing, state reducers,
  presenter, host. `SceneVote` stays ballot-blind; the zero-DOM screen reads
  `CivicBallot` through the shared policy and adds only presentation data.

The core (`screen`, `layout`, `guide`, `snapshot`, `hit`, `state`) is pure
TypeScript with no DOM or browser type. Text is measured through an injected
`Measure`.

## 4. Screens

A screen is one viewport: the surface has no continuous scroll. Moving between
screens is a step (swipe, wheel gesture, arrow key, a link), presented as a slide
between two keyframes.

**Identity.** A screen is `<root>.<page>` - the root a vote id or a screen of the
site (`opening`, `knesset`, `locality`, `claim-2`...): the query's `s`, the history
entry a step pushes, and the root of its keyframe's key. Roots are unique across
the site: the day's town is always a municipality (`isTown`), never the national
scope, so a town's ballots and the Knesset's never share an id. A keyframe's key adds everything
the frame depends on - the model frame's size, the limits table's version and a
digest of the page's content - so a changed question, locale, viewport or table
makes a held keyframe stale and the screen is asked for again.

**Pacing.** One request is in flight at a time, so the service's latest-wins slot
never drops a demanded screen for a speculative one. Each request captures its
inputs - screen, model frame, layout generation - when it is prepared; a frame
lands on those inputs or not at all, and a screen being prepared, awaited or
decoded is never asked for twice. Only a request's own revision can end it; a
refusal holds the channel back on the reconnect backoff. The demanded screen goes
first, then the neighbours one and two steps away. A step to a screen whose
keyframe is not yet held changes the state at once; the outgoing keyframe stays
on screen, answers do not activate, and the slide runs when the incoming
keyframe lands. A request unanswered within the limits table's deadline is
settled and asked again. Keyframes on screen or leaving it are never evicted.

| Screen | Shows |
|---|---|
| question | its place, time left and who answered; the question; the prompt; its answers with their marks |
| choices | a variant's index - a horizon's questions, the briefs, a pair, the record's way back to the open questions - each choice opening its screen |
| record | how many topics closed in the window, and how many with no answer at all |
| decided | a closed question with its recorded outcome |

Order and content follow the civic-votes section (`docs/CIVIC_VOTES_SECTION.md`)
through its shared policy; a screen never reads a tally of an open ballot.

**Type from the model grid.** The viewport maps to model px by one uniform scale
`s = sqrt(budget / (W · H))`, lowered when a side would pass the service's limit.
The frame's sides are the scaled viewport rounded up to the 8-px latent grid;
the strip past the viewport is padding the display crops, so both axes keep the
one scale. A glyph's ink height on screen is `inkFloor / s`: at the budget of
368 640 px (768 × 480, the largest 16:10 frame inside the service's longest
side), 67 px on a 1600 × 900 window and 35 px on a 390 × 844 phone - about nine
lines of a desktop screen and fifteen of a phone's. Ink height is measured from
the loaded font's glyph bounds (`actualBoundingBoxAscent` and `Descent` over the
Hebrew alphabet), not taken from the font size.

**Pages.** A screen's place line, its paragraphs, then its answer rows or result
rows fill a page in order; what does not fit starts the next page, which opens
with the place line again. A word wider than the measure breaks between
graphemes. Answers share one size: the most columns in which every answer's
longest word fits beside its mark and the tallest label still fits a page. A
page never splits an answer; answers are never dropped, shrunk below the floor or
scrolled. A screen's answers are all in view as early as any setting allows:
its headline steps down to the floor, then its body (the prompt) gives way,
before either would push an answer a page later. A headline too tall for a page
at its scale sets at the floor; a screen no setting fits is left to the readable
site. Over every page runs the day's
rail: a track across the measure, filled from the reading side as far as the
screen's place in the day - how much of the day is behind, how much ahead;
it says nothing about any answer. A question whose answer no page can hold at the floor is left out of
the surface and stays on the readable site - never cropped.

**The day.** A cover (what is on the table in the town, how many questions are
open), each open question in the civic section's queue order, the record's
summary (how many topics closed in its window and how many with no answer at
all), then its latest closures, each with its results in authoring order as
bars in layout ink - one ink, no winner - or the record's words for a topic
nobody answered. Closed results come from `GET /api/civic-record`, the
section's own read (`closedBallots`, `composeRecord`).

**Versions.** Each version sets one of the civic section's variants
(`docs/CIVIC_VOTES_SECTION.md` §5) as a day of screens, through the section's own
composition (`src/zero/day.ts` over `composeQueue`, `composeHeadlines`,
`composeBoard`, `composeDuel` and the closed record), on one material the model
paints (a surface row, §8), with headlines at a size against the floor. A row of
the limits table's `VERSIONS`; `?v=` picks one, the first is the default.

| Version | Variant | The day | Material | Headline |
|---|---|---|---|---|
| board | V1 Next Question | a cover, the queue one question at a time, then the record | warm cream cotton paper | 1 |
| poster | V5 Headline Ballot | the lead, then the features at half the lead's lift, then the briefs as one screen of choices | pale risograph paper | 1.5 |
| front | V7 What Was Decided | the month's count and a choice into the open questions, the latest closures, then the queue | grey newsprint | 1.25 |
| receipt | V2 Closing Board | one screen per horizon listing its questions with their time left, then each question by deadline | cool white paper | 1 |
| wall | V10 The Noticeboard | the board's cover, then the head of the queue as notices to the town | weathered concrete | 1.5 |
| pick | V8 This or That | one pass through the queue two at a time, sides alternating by round; a round of one asks outright; the pass ends on a screen offering it again | pale risograph paper | 1 |

A screen's choices either answer its ballot (a question screen, §7) or open
another screen of the day; a pick is navigation and is never recorded. A choice
into a question left out of the canvas opens that question's readable page.

**The site around the day.** The surface is the site, not only its votes: a
version's day stands inside the homepage's own order, every word from the copy
the readable site prints (`src/zero/site.ts`), none written for the canvas.

| Part | Screens | Copy |
|---|---|---|
| Opening | the purpose line at the headline's size and the mechanism; no choice - a step down starts the day - so nothing makes the headline give way | `OPENING_COPY` |
| The day | the version's variant (above) | the civic section |
| The national desk | the homepage's second tab: its print run as choices - the readable desk's order (`printRun` over `knessetHeat`, the ranker's hotness where it ranked a topic, a tie by id), cut to no more than there are marks. Each question is a screen off the run, a bill's citation set as the desk sets it: instrument over subject, the clause under it and no prompt (an agenda item was not raised by residents); two amendments to one law are told apart by their clauses. A step goes on through the run and back to the desk. Then what the Knesset decided, as the section's record sets it. Without open questions the desk says why and leaves for its page | `KNESSET_DESK_COPY`, the civic section |
| The locality desk | whose day this is: it asks for the reader's town - or names it once chosen - and offers the device's position and the largest towns (`quickPicksFor`) as choices, each reading that town's day and landing on its start. A position is matched to a town on the device and asked about on a screen off the run before it counts; a failed match says why. The town is the reader's standing choice (`setStoredMunicipality`, shared with the readable desk) and travels in the link as `?m=` | `LOCALITY_DESK_COPY` |
| How to join | the ask and its three routes as choices; each route a screen of its own, off the run, whose one choice leaves for the page the route starts on | `HOW_TO_JOIN_COPY` |
| The argument | the claims the front page prints (`FRONT_PAGE_CHAPTERS`: the score), one screen each, with the chapter's door - the reader's own town's page where they chose one (`chapterDoor`) | `THESIS_BEATS`, `CHAPTER_CTA_COPY` |
| Colophon | the ask not to miss the first vote - the next, once the national launch has passed (`hasLaunched`, the readable colophon's rule) - and the tagline; choices leaving for about, questions, privacy and terms | `COLOPHON_COPY` |

The homepage's live map, its opening's mandate sheet and its live dashboard are
not on the canvas: each is a live visualisation of its own, not copy and choices.

A choice does exactly one thing: it opens a screen of the site, leaves for a page
of the readable site, or acts on the surface itself - reads another town's day,
or asks the device where it is. Copy emphasis (`*text*`) is one grammar, parsed once
(`emphasisParts`); the canvas sets the stressed words in the line's own ink.

**The run.** A day is a run of screens stepped through in order, and screens off
the run, reached only through a choice, each naming where a step forward and a
step back lead. A duel's picked question is off the run: forward goes on to the
next round, back returns to its pair, so the pass is never broken by the topic
that was not picked. The rail counts the run; an off-run screen stands at the
place of the screen it steps back to. A step into a screen no page could hold
goes on to where that screen's own step leads (`laidOutSteps`), so no step goes
nowhere. A
version changes emphasis, order and material, never legibility: a headline
never sets below the floor.

## 5. Answers

Each answer is a place in authoring order, right to left, all of one width,
carrying a mark by its authoring index from the limits table's ten neutral marks
(§2; ten is the vote contract's most options, and a layout refuses a ballot with
more) and its words. A mark names a slot, not a stance: any ballot's first answer
is a circle whatever it says, and no mark carries a correct/incorrect
association. Choosing an answer on the canvas is intent only (§7).

**Input.** Down and Page Down step forward, Up and Page Up back; the arrow keys
along the reading direction and Tab move focus between the screen's answers;
Enter and Space activate the focused answer; Escape clears focus. A wheel
gesture - events with no gap longer than the limits table's idle time - steps at
most once, when its travel passes the table's step. A vertical swipe past the
table's share of the viewport steps and cancels the press it began as. Focus and
hover lift the answer's own pixels; a press presses them in.

## 6. Snapshot and present

**Snapshot.** An accepted frame becomes an immutable snapshot: the decoded image,
the scene identity and screen it depicts, the layout and hit map it was drawn
from, and its model-to-display transform. The presenter shows snapshots; input is
hit-tested against the snapshot on screen, never against the current state's
layout. An activation counts only when the press and the release land on the
same element of the same snapshot, the snapshot depicts the state's current
screen, and no transition is running.

**Present.** One WebGL2 canvas. Per frame: the on-screen snapshot sampled through
its transform; during a step, a slide between the outgoing and incoming snapshots,
each sampled through its own transform; when a new snapshot of the same screen
arrives, a crossfade of bounded duration (limits table); hover and press as a
displacement that samples the same snapshot, bounded and tapered to zero at the
element's box, destination-to-source. Each snapshot is decoded off the main
thread (`createImageBitmap`) and uploaded once into a reused texture; per-frame
work is transforms and draws. The canvas's size comes from a `ResizeObserver`;
the frame loop reads no layout.

**Reduced motion.** Under `prefers-reduced-motion: reduce`, read live, a step
crossfades instead of sliding, and a hover, focus or press displaces the answer
at once instead of easing into it: the state change stays visible, the motion
goes.

**Startup and failure.** The last session's first snapshot of the entry screen is
kept in Cache Storage and presented until a fresh one arrives; with none, the
canvas presents nothing until the first keyframe. When the model is unreachable,
the last snapshot stays, activation is disabled once the snapshot's screen is no
longer the state's, and the channel reconnects on its backoff. On WebGL context
loss, textures are rebuilt from the retained bitmaps. When the town has no open
question, or its open questions cannot be read, the day opens on one
model-painted notice saying which (the section's `unavailable` words, or that
nothing is open), followed by the record. Only a town the reader accepted is
named on a screen: the query is anyone's to write.

## 7. Participation

Voting is free and recorded only by the existing flow: `ParticipationFlow`, with
sign-in and residency verification, through `POST /api/votes/[id]/participate`.
Activating an answer on the canvas re-checks that the question is still open
(`isOpenAt`) and that the keyframe on screen is the current screen's, then
navigates in the same tab to the question's page, where the flow is mounted, with
the answer as `?option=`, the flow's own deep-link contract (`openingChoice`): the
flow validates the
option's membership and shows its readable confirmation before anything is
recorded.

## 8. Model contract

The render request gains, with legacy defaults preserved:

| Field | Meaning |
|---|---|
| `style` | a style row id; validated before the device is acquired; its prompt through the renderer's embedding cache |
| `scene` | the scene identity the guide depicts, echoed |
| `size` | the guide's dimensions, echoed |

`revision` keeps identifying the request. Control is the request's, else the
style's, else the service default. The answer's header carries the style and its
prompt version. The payload stays JPEG, named in the header. A zero-DOM style is a
row of its own (`surfaces.py`) and never passes through Site Diffusion's blend or
separation.

**Three-layer guide.** A surface row with a glyph gain reads its guide as three
layers on one white sheet: the red channel is the layout the ControlNet follows,
the green channel the glyphs and the blue channel the red drum, both injected
as one latent difference at their own gains (§2; docs/REAL_TIME_DIFFUSION_UI.md
§13.3). The client prints the layout in blue, the glyphs in magenta and the red
in yellow, multiplied onto white, so each clears only its own channels. The row
names its gains; the paper the glyphs are encoded on, the ink and the red ride
the request's `palette` (the client's design tokens), else the row's own.

**Phase.** A screen's noise phase is a digest of its identity, so each screen
keeps one look across renders and sizes.

## 9. Host

`app/[locale]/zero/route.ts` answers `GET` with the whole document: a doctype,
inline-styled `html` and `body`, and one module script whose URL carries the
service address and the bundle's content hash. Hebrew is served at `/zero` (the
middleware's bare-path rewrite) and English at `/en/zero`; the screen is query
state (`?s=<root>.<page>`), so reload, Back and Forward need one route. The
municipality is the reader's town - `?m=`, else their standing choice - and the
civic section's first scope (`buildScopes`) without one; a name that is not a
municipality is no town. Boot removes the script, sets the elements' styles through the CSSOM and
appends the canvas; `touch-action: none` on the canvas hands every gesture to the
surface. There is no viewport meta: the canvas fills the layout viewport and the
surface lays out from its client size, so a phone that zooms the page out scales
the whole frame together.

- **Gate.** The handler answers 404 unless `ZERO_DOM_ENABLED` is set, and sends
  `X-Robots-Tag: noindex` when it answers.
- **Headers.** A response-level Content-Security-Policy: `default-src 'none'`,
  scripts and fonts from self, `connect-src` self (the civic read) and the
  renderer's exact origin, no base, forms or frames.
- **Fonts.** The site's Heebo and Assistant files from `apps/web/assets/fonts`,
  served as static assets, loaded with `FontFace` into the window's font set and
  awaited before the first measure.
- **Bundle.** `apps/web/scripts/build-zero.mjs` (esbuild, a direct dev
  dependency) writes the bundle and the font under content hashes, with a
  manifest naming both, into `public/zero-dom/` (ignored by git) before `next dev`
  and `next build`; `pnpm dev:zero` rebuilds on change. The route reads the
  manifest from its own origin.
- **Reachability.** The renderer runs on the owner's machine: the supported
  arrangement is a local Next (or OpenNext preview) beside the local renderer, the
  renderer allowing exactly that origin. A deployed document needs a hosted
  renderer, which this spec does not provide.

## 10. Verification

- **Pure tests.** Screens (content, order, no open tally, overflow), layout (RTL
  lines, the transform, ink floor), hit testing on snapshots, reducers (event
  precedence, repeat suppression, gesture cancel, same-target activation), the
  handoff contract, guide goldens with pinned font files.
- **Service tests.** `style`, `scene` and `size` on a render request; refusal of an
  unknown style before the device; legacy requests unchanged.
- **Browser (Playwright, headed, the reference machine;
  `apps/web/tests/e2e/zero-dom.spec.ts`).** The census after boot
  and after every interaction step; A2 against a stand-in service answering with
  two flat marker keyframes: before the first one the page is a single colour,
  every pixel presented still or mid-step through the production shader is a mix
  of the two markers - within the markers' own spread and one level of rounding
  per channel - and the only texture uploads are the keyframes, as ImageBitmaps;
  the rate workload of A3 with frame gaps and input-to-visible
  latency; reload, Back and Forward in both locales; the locality desk's device
  position asked about, confirmed, and the town's day read, kept in the link and
  in the reader's standing choice; timing and readbacks in separate runs. The
  tests that need the model run one at a time: the service renders one scene at a
  time on one GPU, so windows side by side measure each other.
- **Model.** `zero_dom_bench.py`: the §2 table, symbol recognisability across
  noise phases, and the letters' legibility as a Hebrew OCR's character accuracy
  (Tesseract `heb`) by glyph ink height - tracked, not a gate.

## 11. Exposure

The surface lives on `feat/diffusion-civic-front` at `/zero` and `/en/zero`, gated
off by default, not linked from the site, until the owner decides how residents
reach it.

The obligations that decision meets (primary texts; not legal advice): regulation
35 of the 2013 Service Accessibility Adjustments Regulations requires websites and
applications of covered services, local authorities among them, to meet IS 5568
at level AA (IS 5568 Part 1, 2021: WCAG 2.0 with national changes); section
19נא(ב) of the Equal Rights for Persons with Disabilities Law lets a court award up
to ₪50,000 per breach without proof of damage; regulation 35ו exempts a
technological limitation only with a certified service-accessibility
professional's sign-off, for up to three years, and with an accessible
alternative route. The DOM site is that alternative: the zero-DOM surface is an
additional way in, never the only one.

## 12. Phases

- **Z1 - the day's questions.** Limits table, layout and pages, the two-layer
  guide, glyph-latent surfaces in the service, the surface's channel, presenter,
  host with gate, CSP and fonts; input, hover, focus and press, steps with slides
  and prefetched neighbours, activation into the participation flow. Accept A1,
  A2, A5.
- **Z2 - hardening.** The frame channel shared with `useDiffusionStream` and the
  texture channel; pure reducers for input and presentation with tests; the
  Playwright census, rate and history runs. Accept A3, A4.
- **Z3 - the day.** Queue and decided screens, overflow paging, Cache Storage
  startup, failure states.
- **Z4 - readable letters.** Fine-tune the sketch ControlNet (or a LoRA on it) on
  synthetic renders of Hebrew text - the site's fonts, weights and sizes on the
  styles' papers - scored by the OCR metric; GPU hours on a rented machine with
  the owner's consent.
- **Deferred until profiling asks for them.** The model in Core ML with the tiny
  autoencoder (SDXS-512 reached 22.7 fps on an M3 Ultra that way, arXiv
  2605.16259) and regeneration of changed regions only.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|----------|-------|------|---------|
| Codex (gpt-6-astra, read-only) | The zero-DOM shape: reuse of the living-consensus core, host and deploy, presentation and pixel provenance, model contract, answer identity and civic invariants, type scale, rate budget, literals | 2026-09-28 | Incorporated |
| Codex (gpt-6-astra, read-only) | Re-review: screen identity and history, prefetch and cache misses, marks for every option index, keyframe invalidation, uniform transform, pagination, input precedence, viewport and CSP, model-output tests | 2026-09-28 | Incorporated |
| Codex (gpt-6-astra, read-only) | The versions: the section's variants as days (duel pass semantics, navigation choices and omitted screens), the settings chain and headline scale, reuse of the section's compositions, surface prompts, test coverage | 2026-09-28 | Incorporated |
| Claude architect agent (fresh context, read-only) | The site around the day and the national desk: navigation graph, id uniqueness across scopes, the widened open-ballot reader, the desk's order, bill lines, parity with the homepage (claims, colophon), layering, tests | 2026-09-28 | Incorporated |
