# Site Diffusion — real-time restyle of the whole site

## 1. Proposition

Every page of the site can be shown through a real-time image model: the page
the reader is using is captured as it renders, restyled frame by frame into a
chosen material, and the restyled frame is shown over it. The real page stays
underneath and fully live — every click, scroll, link, form and screen-reader
path goes to it. The restyle is a display layer, never the interface.

Reference: Ryan Stephen, "playing with realtime diffusion ui" (X, 2026-06-16) —
a live browser (Google Maps, Are.na) re-rendered as clay every frame: structure
locked 1:1 to the UI, texture regenerated continuously, images turned into
sculpted objects of the same content, interaction on the real UI.

## 2. Requirements

| # | Requirement |
|---|-------------|
| R1 | Site-wide: one layer, mounted once, covers every route. |
| R2 | Structure lock: layout, positions and reading order of the frame match the live page; scrolling, dialogs and navigation appear in the next frame. |
| R2a | Every element is shown through the model: page content and everything the page opens over itself — dialogs and menus. Drawn plainly: the style control, the ink cursor, and the geo gate (its promise is that location never leaves the device). |
| R3 | The real DOM stays authoritative: the overlay never takes pointer, focus or accessibility-tree presence. |
| R4 | Switchable styles, live. A style is a data row, not code. |
| R5 | The default style (`riso`) is the house print — the recipe every generated plate on the site is made with (`agents/knesset-ranker/src/art.ts`): risograph screenprint, ink and pillarbox red on newsprint, coarse halftone, civic linocut. `press`, `woodcut` and `clay` are alternatives. |
| R5a | Print lock (`riso`): the service prints every pixel as paper plus a coverage of one drum — black ink or a spot ink — all read from the design tokens. Colours that carry meaning (red accent, green = בעד, blue = editor's note) print on their own drum because the DOM says so; nothing else gains colour. Display scaling, JPEG and crossfades blend neighbouring mixtures; they introduce no new hue. |
| R6 | Opt-in per reader, off under `prefers-reduced-motion` unless chosen explicitly, and off entirely without the gate. |
| R7 | No feedback: the layer never captures itself. |
| R8 | Any failure (no capture support, service down, permission refused) leaves the plain site. |
| R9 | Private screens never leave the device: account, identity, payment and administration routes are never captured, and the reader is told the page picture is sent before they grant capture. |
| R10 | The overlay stays on while the window scrolls and never shows a page that is not there: each frame is drawn against the page as it stands now — the flow shifted by the scroll since capture, anchored surfaces where they are now. A resize or a new route clears it until a frame of the new layout lands; a stalled service reveals the live page. |
| R11 | Pointer and focus answer at display rate, in the palette: an ink cursor, crop marks around what the pointer or keyboard focus is on, an ink splash on press. Drawn outside the capture and excluded from it (`cursor: 'never'`), so never restyled or fed back; still under reduced motion, with no trail or splash; native under coarse pointers and forced colours. |
| R12 | Display rate: on the reference machine the restyled site prints at ≥ 25 fps display and fresh-capture rate, whatever the model's own rate, with a measured input-to-print latency budget: a hover, a keystroke, a scroll or a dialog opening is in print within the capture pipeline's own latency, never a model round trip. |

## 3. Pipeline

```
site root element ──Element Capture (restrictTo)──▶ MediaStreamTrack
   ▲ real DOM, live                                  │ video frames (tab compositor, no cursor)
   │                                                 ▼
   │                                   display-sized JPEG + palette (tokens)
   │                                   + ink map (DOM) + style
   │                                                 │ ws: [len][{type:'restyle',…}][jpeg]
   │                                                 ▼
   │                                   diffusion-renderer service
   │                                     copy at model width → edges → sketch
   │                                     SDXS one step + sketch ControlNet,
   │                                     style prompt (cached embeds), looping noise
   │                                     upscale → Lab blend with the page
   │                                     separated styles: drums from the ink map,
   │                                     line work at page resolution, screen
   │                                                 │ ws: [len][{type:'frame',revision}][jpeg]
   │                                                 ▼
   └──── fixed overlay canvas (pointer-events: none), crossfade ◀──┘
            ink cursor canvas above it (outside the capture)
```

**Capture.** `getDisplayMedia({ preferCurrentTab: true })` on the reader's
click, then `track.restrictTo(RestrictionTarget.fromElement(siteRoot))`
(Element Capture): only the site root's own pixels — the overlay and the style
control live outside it, so they are never captured (R7). The site root is a
wrapper around the page children in `app/[locale]/layout.tsx`, rendered only
when the gate is on, with `isolation: isolate` (Element Capture requires its
target to form a stacking context). The root carries the page background and fills at least the viewport:
Element Capture sends the element's own pixels only, so a transparent or short
root would come back as a stretched strip. A browser without Element Capture
gets the plain site (R8) — no crop-only fallback, since a crop would include
the overlay. A capture that cannot be restricted to the root is stopped, never
used; an acquisition that completes after the reader turned the style off, or
after unmount, is released.

**Route policy** (`lib/site-diffusion/policy.ts`, R9). `PRIVATE_SECTIONS` —
admin, dashboard, onboarding, payments, settings, sign-in, sign-up,
space-admin, verification — is a data table keyed by the first path segment
after the locale. Navigating to one stops the capture in a layout effect,
before the new route paints; the control is not offered there. The share
prompt's status line states that the page picture goes to the style service.

**Frames.** Sent at the page's display width up to `frameMaxWidth` (no side
past `frameMaxSide`): the service downsizes a copy to the model's width for the
model alone and blends and separates at the frame's resolution, so type keeps
the page's own sharpness. Self-paced, latest-wins, at most `maxInFlight` requests in flight,
the living-consensus stream contract (`frame-protocol.ts`, the service's
`LatestSlot`/`Device`): a replaced request is answered `dropped`, stale
generations and revisions are discarded, bitmaps are closed. A revision is
numbered when its snapshot is taken, so capture order — not encode order —
decides which frame is newest. A request unanswered after `frameTimeoutMs` is
given up.

**Motion** (R10, `lib/site-diffusion/motion.ts`). Each sent revision keeps
its pose: the captured area, the window scroll its pixels were captured at
(looked up in a short scroll history at the frame's presentation time), and
the boxes of the outermost anchored surfaces — `position: fixed` or `sticky`,
found by the same walk as the ink map. At every paint, and once per display
frame while the window scrolls, the frame is drawn in pieces:

- the flow: the whole frame shifted by the scroll since capture, clipped
  around where each anchored surface was;
- each anchored surface: its pixels from the frame, drawn at its box now —
  a fixed dock stays put, a sticky masthead moves as it moves;
- content scrolled into view past the frame's edge shows live until the next
  frame covers it (within one render).

Hit targets stay aligned with what is drawn for the window and every anchored
surface; inner scrollers (the dock slider, a dialog body) catch up with the
next frame.

**Freshness** (R10). A snapshot is taken only of a new captured video frame
when the engine reports them (`requestVideoFrameCallback`, which fires only
for a composited video); otherwise a snapshot's pixels are taken to be one
capture period old. A resize or a route change is a new layout: it hides the
overlay synchronously, a route change also clears both crossfade buffers, and
only a frame whose pixels were presented after the change shows it again, cut
in rather than faded. A revision unanswered after `frameTimeoutMs` is given up
for good — if it lands later it is not shown — and a stalled or closed service
hides the overlay (R8).

**Everything through the model** (R2a). Surfaces that portal out of the page
(Radix `Dialog`, `AlertDialog`, `DropdownMenu`) portal into one stable host
inside the site root, through `usePortalContainer()` — null without Site
Diffusion, so they fall back to `body`. The root is a stacking context and the
display canvas sits directly above it, so the frame covers every captured
surface and the live DOM under it takes every click. The geo gate stays
outside the root and is never captured. While a modal dialog is open the
style control, being outside it, is inert like the rest of the page.

**Cursor** (R11, `components/site-diffusion/CursorInk.tsx`, motion and the
cursor images in `lib/site-diffusion/cursor.ts`). Two parts:

- CSS ink cursors on the root, built from the tokens: the arrow becomes an
  ink dot haloed in paper, the hand an accent dot. Text, resize and drag
  cursors stay the system's.
- A decorative canvas above everything, outside the root, `pointer-events:
  none`, `aria-hidden`, driven by refs and one demand-driven animation frame —
  no React state per pointer event.

| Signal | Mark |
|--------|------|
| Pointer motion | An ink ring trailing the pointer on a critically damped spring. |
| Hover on something pressable | The ring becomes accent crop marks around the element's box. |
| Keyboard focus (`:focus-visible`, including focus the page moves) | Accent crop marks around the focused element, independent of hover. |
| Press | The marks close onto the element; an accent splash expands from the press and fades. |

Pressable = the nearest `a[href]`, enabled `button` / `input` / `select` /
`textarea`, `summary`, `label[for]`, the ARIA widget roles a reader can press,
or `[tabindex]` not `-1`. Sizes, rates and durations are one table (`CURSOR`).
Under reduced motion the marks snap and there is no splash; under a coarse
pointer or forced colours the system cursor and native focus stand alone.

**One stream per device.** While the site is restyled, inner renderers that
use the same service (the living-consensus field and front pages) yield
through `SiteRestyleContext`: the site frame already restyles their pixels.

**Styles** (`services/diffusion-renderer/.../styles.py`). One table, served at
`GET /styles` so the picker lists what the service can render:

| Field | Meaning |
|-------|---------|
| `id`, `label` | Stable key; reader-facing name (he/en). |
| `prompt` | Style-only prompt; never civic content. |
| `control` | How hard the frame follows the page's edges (ControlNet scale). |
| `keep_luma` | Share of the page's own lightness in the shown frame (0 generated … 1 page). |
| `keep_chroma` | Share of the page's own colour (Lab a/b) in the shown frame. |
| `chroma_headroom` | How much more colourful (Lab chroma) than the page a pixel may become. |
| `separation` | Print the result through the palette and ink map (below). |
| `halftone_cell` | Separated styles: distance between halftone dots, frame px. |

| Style | control | keep_luma | keep_chroma | chroma_headroom |
|-------|---------|-----------|-------------|-----------------|
| `riso` (default; separated, halftone cell 6) | 1.0 | 0.9 | 1.0 | 0 |
| `press` | 1.1 | 0.55 | 1.0 | 0 |
| `woodcut` | 1.0 | 0.35 | 0.9 | 6 |
| `clay` | 0.9 | 0.15 | 0.5 | 18 |

`press` keeps all of the site's colour and over half its lightness: the model
contributes ink and paper texture only, so the page stays the original UI (R5).
The chroma bound caps colourfulness, not hue: grey newsprint stays near grey
at every style, while a heavier material may shift a coloured element's hue
within its own chroma (clay can turn the site red toward purple). The bound
holds in Lab to within the RGB/JPEG round trip (about 2 units). Lab a/b are
signed; Pillow's LAB buffer stores them as int8 and the blend decodes them as
such.

**Separation** (`riso`, R5a). Each request carries two things the service
cannot know:

- The palette, read by the client from the tokens: paper `--np-paper-2`, ink
  `--np-ink`, and one spot ink per family — accent (`--np-red`, `-dark`,
  `-ink`), assent (`--np-green`, `-ink`), note (`--np-blue`, `-ink`). The first
  token of a family is the colour it prints in; the rest are its shades on the
  page. The service holds no colours.
- The ink map (`lib/site-diffusion/ink-scan.ts`, `ink-map.ts`): from the DOM,
  boxes in frame pixels, in paint order. An opaque background sets its box's
  drum — its spot family, else black — where that differs from the drum
  around it or where it floats (a dialog panel over a red band resets to
  black); own text or an SVG shape in a spot colour sets its box to that spot.
  Colours match tokens exactly (translucent colours never match). Photographs
  (`img`, `video`, `picture`, `canvas`) are listed as image boxes; background
  images (paper grain, art plates under type) are not. The
  map also carries the frame's origin in the document. The walk re-reads the
  DOM only when it has changed, at most every `inkMapScanMs`; boxes are
  re-measured per snapshot; at most `inkMapMaxBoxes`, meaning before images.

The service rasterises the map into a drum per pixel. Inside a spot box, what
is closer in lightness to black ink than to the spot prints black — dark type
on a red button stays type. Coverage is darkness toward the pixel's drum.
Line work keeps the page's own continuous coverage (anti-aliasing included).
The model's texture is screened over it in black ink only — spot ink goes
only where the design put it — and knocked out within one screen cell of the
page's own ink, on the cell grid, so type stays clean and no dot is cut in
half; image boxes are screened whole.
The screen is a ranked clustered-dot threshold tile (45°, two dots per 2·cell
tile, thresholds (rank + ½)/T²): coverage 0 prints nothing, 1 prints solid,
and between them the printed share tracks the tone to within one tile pixel.
The tile is anchored at the document origin, so dots do not crawl as the page
scrolls. Out = paper + coverage × (drum − paper).

Limits: `::before`/`::after` rules and gradients are not in the map (they
print black); an element's box is coarser than its glyphs, so a spot-coloured
word marks its whole line box — the paper inside it stays paper.

**Display.** One fixed canvas over the viewport, `pointer-events: none`,
`aria-hidden`, at `--z-default` directly after the site root. The root is a
stacking context at the page's own level, so the canvas paints over all of it
— dialogs and menus included, since they portal inside it — and under what
stays outside: the geo gate, the style control and the ink cursor. Frames
crossfade (`DiffusionLayer`); a stale overlay hides without a fade.

## 3a. Throughput: two clocks

Measured on the reference machine (M2 Pro, MPS, fp16), one restyle frame at
1600 × 900, served serially:

| Model width | Model | Separation (numpy, CPU) | Serial rate |
|---|---|---|---|
| 512 | 147 ms | 102 ms | ≈ 4 fps |
| 256 | 69 ms | 101 ms | ≈ 6 fps |

A round trip per displayed frame cannot meet R12. Separation is a
deterministic function of the page, the ink map and the palette; only the
model's contribution needs the model. So `riso` runs on two clocks. The other
styles keep the service path: a scalar lightness cannot carry their generated
chroma.

R12 is measured as three numbers, never as one: display fps (the print
canvas's rAF), fresh-capture fps (new video frames consumed per second), and
input-to-print latency (pointer event to the first printed frame containing
its effect, from `requestVideoFrameCallback` metadata). Capture is requested
at the display rate.

### Phase A: local print (model-free)

A WebGL2 pass prints the live capture at display rate. Without a model
texture it prints with `keep_luma = 1` (the page's lightness alone); phase B
mixes the model in. It runs in a dedicated GL canvas beside
`DiffusionLayer`, which keeps its 2D context for the service path.

- **Inputs.**
  - The capture video, uploaded with `texImage2D` into reused texture storage,
    once per new frame (rVFC), before drawing. There is no CPU readback, and
    consumed `VideoFrame`s are closed.
  - The ink map as a two-channel texture: drum index and photographic mask.
    It is rasterised from ordered, outward-rounded rectangles with nearest
    sampling. Candidate elements are cached, geometry is refreshed with each
    capture frame, and semantic colours are re-read on mutation, hover/focus
    changes and layout changes, not on the 500 ms scan.
  - The palette as uniforms.
  - Python's ranked threshold tile, uploaded exactly (it is not recomputed in
    GLSL).
- **Passes.**
  1. Lightness: CIELAB L, matching `lightness()`.
  2. Drum and midpoint rule: strict `<`; coverage uses
     `max(paperL − drumL, 1)`.
  3. Line and tone.
  4. Knockout: an OR block reduction to the cell grid, a 3 × 3 block
     dilation with zero padding, and composition.
  5. Screen: strict `>`; the top-left of the tile is anchored to the document
     origin, as the knockout grid is.
  6. Output: paper + coverage × drum in encoded RGB.

  Photographs screen `max(tone, line)` and bypass knockout; spot regions keep
  continuous line coverage.
- **Reference.** `restyle.separate()` stays the definition. Golden tests
  freeze lossless page fixtures and compare the drum, photo, knockout and
  screen masks exactly, and the RGB output within one byte. Fixtures cover
  midpoint equality, threshold endpoints, odd sizes, several origins,
  antialiased Hebrew, overlapping boxes and DPR 1/2. Correctness runs in
  headless Chromium; latency, feedback and failure runs on the reference
  machine with real capture.
- **Privacy.** In phase A the capture never leaves the device, so the
  disclosure reads "printing stays on this device". With phase B textures it
  names the reduced picture that is sent.
- **Failure.** A capture or GL failure hides the print canvas at once and the
  plain site shows (R8). Element Capture's `restrictTo` must succeed before any
  frame is consumed. The print canvas and the ink cursor stay siblings outside
  the site root (R7).

**Shared constants.** The screen's ranked tile is the one thing a GPU could
compute differently: `Math.cos` breaks ties in the ranking differently from
numpy for some cells. So the service owns the ranks (`screen.py`), and every
separated style publishes `print: {cell, keepLuma, ranks, contract,
textureWidth}` in the `/styles` catalogue. The client turns ranks into thresholds and never recomputes them.
The sRGB → linear table is computed in float64 and rounded once, so Python and
JS hold identical entries.

**Verification.** `scripts/export_print_goldens.py` writes lossless fixtures
and every intermediate plane `separate_planes()` exposes. `separateCpu` (the
TS reference) matches every plane exactly and the RGB within one byte. The
GPU printer matches the same fixtures with a worst difference of 0 bytes, run
in headless Chromium on both SwiftShader and Metal (M2 Pro).

**Measured (offline).** One print at 1600 × 900, with upload and sync, takes
5.7 ms on the M2 Pro (Metal) and 50 ms on SwiftShader.

**Measured (live, unattended).** `tests/e2e/site-print-rate.spec.ts` opens
the real site in stable Chrome with `--auto-accept-this-tab-capture` standing
in for the tab-share click, picks the printed style, moves the pointer and
scrolls for twelve seconds after a warm-up, and asserts R12 against
`printRateFloorFps`. It reads the `data-*` numbers `?print-debug` publishes on
its `<output>`, and skips without a GPU or a reachable service. On the
reference machine (Chrome 153, M2 Pro, Metal, 1600 × 900), medians:

| Display | Fresh capture | Input → print | Model texture |
|---|---|---|---|
| 60 fps | 60 fps | 44 ms (arrival clock) | 18 / s |

**Known limits.**
- The ink map's geometry is read at print time while its pixels are from
  capture time, so during a fast scroll colour regions can lead the content by
  one frame's scroll.
- Semantic colours are re-read on hover, focus, transition end and mutation,
  at most once per frame. The cost on very large DOMs is unmeasured.
- Frames come from `MediaStreamTrackProcessor` where present; the video-element
  path is the fallback.

### Phase B: model lightness (versioned contract)

A texture clock runs beside the print clock, and neither waits for the other.
The print clock prints every captured frame at display rate. The texture clock
keeps the newest model texture that still fits the page, and each print mixes
its lightness in.

- **Wire.** The request is `{type: 'texture', revision, style, phase,
  contract}` plus a JPEG of the captured frame at `textureWidth`, in the
  capture's aspect. The answer is `{type: 'frame', kind: 'texture', contract,
  revision, promptVersion, latencyMs}` plus a PNG of the model's RGB at the model's own size,
  unseparated. The service never sends lightness: the reference enlarges RGB
  before taking L, and enlarging L instead differs measurably.
- **Catalogue.** Every separated style's print row carries `contract` (the
  service's `PRINT_CONTRACT`) and `textureWidth`. A client asks for textures
  only when `contract` equals its own `printContract`; any other client stays
  on phase A. A request the service refuses by shape (an `error` naming no
  revision) closes the texture channel, and the page's own lightness prints.
- **Contract v2.** One resampling serves every implementation
  (`contract.upscale_bilinear`, `print-upscale.ts`, the GL model pass): bilinear
  on pixel centres in float32. The source position of output pixel `p` is
  `(p + ½) · f32(source / target) − ½`, clamped to `[0, source − 1]`; the
  neighbours are `floor` and `min(floor + 1, source − 1)`; each axis
  interpolates as `a · (1 − f) + b · f`; the result is rounded once to 8 bits,
  half to even. PIL's `BILINEAR` is not the contract: its fixed-point passes
  round per axis and cannot be reproduced on a GPU. The service's own `riso`
  restyle enlarges with the same function, so both print paths agree.
- **Pacing.** Latest wins. At most `textureMaxInFlight` (2) requests are being
  encoded or awaited. The service keeps only the newest waiting request and
  answers the one it replaced with `dropped`. A request unanswered after
  `frameTimeoutMs` is given up for good. Reconnects back off as on the service
  path.
- **Placement.** Each texture keeps its frame's pose: the visible area, the
  scroll at capture, and the anchored surfaces. At print time `warpOf`
  (`model-warp.ts`) turns `placementOf` into viewport → model mappings for the
  frame being printed, at that frame's capture scroll with anchored surfaces
  where they are now:
  - the flow is shifted by the scroll since;
  - each anchored surface is sampled from where it was;
  - the places those surfaces left are excluded.

  The GL model pass samples every print pixel through those mappings with the
  contract's bilinear and writes an RG32F plane (lightness, present). A frame
  with more than `printMaxAnchors` (8) anchored surfaces contributes no model
  lightness.
- **Zero contribution.** Where no mapping lands (past the texture frame's
  edge, or where an anchored surface was), the page's own lightness prints. A
  resize or a route change makes every texture captured before it stale,
  including those still in flight. A texture whose frame was captured more
  than `textureMaxAgeMs` (1 s) ago contributes nothing. Scrolling inside an
  element is not tracked; the age limit and the next texture bound it.
- **Mix.** Where the model is present, classify prints
  `shown = keepLuma · L_page + (1 − keepLuma) · L_model`. `keepLuma` is the
  catalogue row's value (0.9 for `riso`) while a fresh texture is present, and
  1 otherwise. Drum choice and the line plane read the page's own lightness, so
  type, spot colour and knockout never move with the model.
- **Crossfade.** The printer holds two texture slots. A landing texture takes
  the slot the newest one is not in and fades in over it in lightness, over
  `crossfadeMs`, before the screen — never as whole printed frames. Under
  reduced motion it cuts, and the noise phase holds at 0.
- **Width.** The texture rate is the whole service cost per texture: sketch,
  one model step and PNG encode (`scripts/bench_texture.py`, a 1600 × 900 page,
  medians of 12 after 3 warm-ups, M2 Pro, MPS, fp16):

  | Texture width | Model size | Model | Per texture | Rate |
  |---|---|---|---|---|
  | 256 | 256 × 144 | 51 ms | 53 ms | 18.9 / s |
  | 384 | 384 × 216 | 77 ms | 81 ms | 12.4 / s |
  | 512 | 512 × 288 | 115 ms | 119 ms | 8.4 / s |

  `textureWidth` is 256 (`DIFFUSION_TEXTURE_WIDTH`). It is the fastest width,
  and on a frame of at most `frameMaxWidth` (1600 px) one model pixel spans
  6.25 frame px, about one `riso` halftone cell (6 px). A wider texture adds
  detail finer than the screen prints, at a 10 % share, for less than half the
  rate.
- **Privacy.** While `riso` prints with textures, a reduced picture of the page
  (`textureWidth` px wide) leaves the device. The disclosure and the
  permission prompt say so before capture (R9). Private routes are never
  captured.
- **Verification.** The goldens add four texture cases, each with its model
  frame stored losslessly:
  - `keepLuma` 0.9 at cell 6;
  - `keepLuma` 0 at cell 6;
  - `keepLuma` 0.5 at cell 3;
  - `keepLuma` 0.9 at DPR 2.

  The checks against them:
  - `upscaleBilinear` matches `upscale_bilinear` byte for byte.
  - `separateCpu` matches every mask exactly and the RGB within one byte.
  - The GL printer, through `warpOf`'s identity warp, matches every case with
    a worst difference of 0 on SwiftShader and Metal (M2 Pro).
  - A warp scrolled past the frame prints exactly the model-free print.
  - A crossfade at 0 and at 1 prints exactly the previous and the current
    texture alone.

  Live texture rate is read from `?print-debug` or the print canvas's
  `data-texture-fps`.

## 4. Model

Local: SDXS-512-DreamShaper with the SDXS sketch ControlNet, one step, fp16 on
MPS — the same weights the living-consensus field uses, so one service serves
both. Structure comes from the sketch (the page's luminance edges), not from
img2img, so layout is locked without the smear low-strength img2img leaves.
Measured on an M2 Pro at 512 px: about 110–125 ms per frame steady state
(≈ 8 fps); the first frame of a style adds prompt-embed computation once.

Production candidate: FLUX.2 klein 4B (Apache-2.0) on a hosted GPU; CoreML
conversion of SDXS is the local path past 10 fps. Constraints: ≥ 8 fps at
512 px, commercial-use licence, structure lock at every style.

## 5. Gate and rollout

`SITE_DIFFUSION_URL`, read on the server in the locale layout and parsed by
`parseRestyleUrl`: `wss://`, or `ws://` on a loopback host; no credentials, no
fragment. Anything else → no wrapper, no control, no layer.

Preview-only. Blockers before any hosted exposure:

- Admission control: the service's `Origin` check is not access control. A
  hosted service needs short-lived, per-reader admission tokens issued by the
  site, plus per-connection and global request limits in front of the device.
- Content fidelity: at 512 px with generated lightness mixed in, the model does
  not guarantee glyphs, numbers or photographs stay faithful (§6).

## 6. Open questions

- Content fidelity: `press` keeps 55 % of the page's lightness, `clay` 15 %;
  neither guarantees faithful glyphs or figures. Candidate: composite the live
  DOM's text and controls over generated material regions, then validate
  Hebrew and numbers visually per style.

## 7. Second-opinion log

| Reviewer | Scope | Date | Outcome |
|----------|-------|------|---------|
| Codex (gpt-5, read-only) | Capture, layout wrap, stream pacing, blend, gate, service endpoints | 2026-09-27 | Incorporated |
| Codex (gpt-5, read-only) | Whole-site restyle shape: portal host, motion, riso separation, ink cursor | 2026-09-27 | Incorporated |
| Codex (gpt-5, read-only) | Two-clock throughput: WebGL2 separation, texture contract, golden tests | 2026-09-28 | Incorporated |
