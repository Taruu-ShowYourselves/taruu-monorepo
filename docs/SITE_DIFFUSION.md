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
(looked up in a short scroll history at the frame's presentation time), the
boxes of the outermost anchored surfaces — `position: fixed` or `sticky`,
found by the same walk as the ink map — and every scroll container's
scrollport and scroll (§3a, phase D). At every paint, and once per display
frame while the window scrolls, the frame is drawn in pieces:

- the flow: the whole frame shifted by the scroll since capture, clipped
  around where each anchored surface was;
- each scroll container that scrolled since: nothing over its scrollport now,
  then its content from the frame, moved by its own scroll and its box's
  motion — content scrolled into view shows live;
- each anchored surface: its pixels from the frame, drawn at its box now —
  a fixed dock stays put, a sticky masthead moves as it moves;
- content scrolled into view past the frame's edge shows live until the next
  frame covers it (within one render).

Pieces are drawn in paint order: containers in the flow, then each anchored
surface followed by the containers inside it. Hit targets stay aligned with
what is drawn for the window, every anchored surface and every scroll
container.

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
within its own chroma (clay can turn the site red toward purple). The blend
works in float32 CIELAB as the print contract defines it (§3a, phase C), so
the bound holds up to the final 8-bit encode, and the page's own marks print
unchanged.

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
only where the design put it — and knocked out of the type by whole dots
(phase H): out of each text line's box and each control, a cell past a
line's ends, and one pixel around the page's own ink, so the pattern runs up
to the type and no dot is cut in half; image boxes are screened whole.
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
deterministic function of the page, the ink map and the palette, and so is
every other style's blend once the model's frame is in hand; only the model's
contribution needs the model. So every style runs on two clocks:
`riso` separates (phases A and B), and `press`, `clay` and `woodcut` blend the
model's colour in Lab around the page's own marks (phase C), from material the
service prepares to agree with the page (phase E), with each mark's ground kept
in its own print (phases F and G).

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
  4. Knockout (phase H): the core — the DOM's marks grown along rows by a
     cell, OR the page's ink grown by its guard, rows then columns, zero
     outside the frame — and a pass over the screen's dot lattice that cuts
     every dot with a printable pixel in the core; composition reads the core
     and its pixel's dot.
  5. Screen: strict `>`; the top-left of the tile is anchored to the document
     origin, as the knockout's dot lattice is.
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
separated style publishes `print: {kind: 'separate', cell, keepLuma, ranks,
contract, textureWidth}` in the `/styles` catalogue (phase C adds the blend
row). The client turns ranks into thresholds and never recomputes them.
The sRGB → linear table is computed in float64 and rounded once, so Python and
JS hold identical entries.

**Verification.** `scripts/export_print_goldens.py` writes lossless fixtures
and every intermediate plane `separate_planes()` exposes. `separateCpu` (the
TS reference) matches every plane exactly and the RGB within one byte. The
GPU printer matches the same fixtures with a worst difference of 0 bytes, run
in headless Chromium on both SwiftShader and Metal (M2 Pro).

**Measured (offline).** One print at 1600 × 900, with upload and sync, takes
1.3–1.7 ms on the M2 Pro (Metal) and 34 ms on SwiftShader, with the service
idle.

**Measured (live, unattended).** `tests/e2e/site-print-rate.spec.ts` opens
the real site in stable Chrome with `--auto-accept-this-tab-capture` standing
in for the tab-share click. For every style the catalogue prints on the
device, it picks the style by its `data-style-id`, moves the pointer and
scrolls for twelve seconds after a warm-up, and asserts R12:

- display and fresh-capture rate at least `printRateFloorFps`;
- a finite input-to-print latency;
- for a textured style, material in the print (textures landing) and an
  input-to-print latency below the model's measured round trip (a texture's
  frame captured, to the texture landing): an input never waits for the model.

It reads the `data-*` numbers `?print-debug` publishes on its `<output>`. The
catalogue is read before any browser starts, and the run skips without
`SITE_DIFFUSION_URL`, a reachable service, a printed style, a GPU or the
style control. On the reference machine (Chrome 153, M2 Pro, Metal,
1600 × 900, the service generating textures on MPS), medians:

| Style | Print | Display | Fresh capture | Input → print | Textures landed | Model round trip |
|---|---|---|---|---|---|---|
| `riso` | separate | 60 fps | 60 fps | 38 ms | 18 / s | 130 ms |
| `press` | blend | 60 fps | 60 fps | 38 ms | 18 / s | 133 ms |
| `clay` | blend | 60 fps | 60 fps | 36 ms | 18 / s | 132 ms |
| `woodcut` | blend | 60 fps | 60 fps | 33 ms | 19 / s | 128 ms |

Input-to-print latency runs on the arrival clock (the capture's own stamps
are not on the page clock in this Chrome).

**Known limits.**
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
  unseparated; for a blend style, the model's RGB prepared as material (phase
  E). The service never sends lightness: the reference enlarges RGB
  before taking L, and enlarging L instead differs measurably.
- **Catalogue.** Every print row carries `contract` (the service's
  `PRINT_CONTRACT`) and `textureWidth`. A client asks for textures only when
  `contract` equals its own `printContract`; any other client prints a
  separation without textures (phase A) and leaves a blend to the service
  path. A request the service refuses by shape (an `error` naming no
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
  scroll, the anchored surfaces and the scroll containers, all as they stood
  when its frame was captured. At print time `warpOf` (`model-warp.ts`) turns
  `placementOf` into viewport → model mappings for the frame being printed, as
  the page stood when that frame was captured (phase D):
  - the flow is shifted by the scroll since;
  - each scroll container that scrolled since maps its content where it was,
    and nothing where content scrolled into view;
  - each anchored surface is sampled from where it was;
  - the places those surfaces left are excluded.

  The GL model pass samples every print pixel through those mappings with the
  contract's bilinear and writes an RG32F plane (lightness, present). A frame
  with more than `printMaxAnchors` (8) anchored surfaces, or more than
  `printMaxScrolled` (4) scroll containers scrolled since, contributes no
  model lightness.
- **Zero contribution.** Where no mapping lands (past the texture frame's
  edge, or where an anchored surface was), the page's own lightness prints. A
  resize or a route change makes every texture captured before it stale,
  including those still in flight. A texture whose frame was captured more
  than `textureMaxAgeMs` (1 s) ago contributes nothing.
- **Mix.** The model pass writes the layers' lightness and their coverage
  (below). Where coverage is whole, classify prints
  `shown = keepLuma · L_page + (1 − keepLuma) · L_model`; where it is partial,
  `shown = L_page + coverage · (mixed − L_page)`, fading toward the page's own
  lightness. `keepLuma` is the catalogue row's value (0.9 for `riso`). Drum
  choice and the line plane read the page's own lightness, so type, spot colour
  and knockout never move with the model.
- **Crossfade.** The printer holds two texture slots. A landing texture takes
  the slot the newest one is not in and fades in over it, over `crossfadeMs`,
  before the screen — never as whole printed frames. The weights are
  coverage-weighted: the current layer weighs `mix` where it is present, the
  previous `1 − mix` where it is present, and their sum is the coverage, so
  where one slot has no pixels the print fades toward the page, never toward
  the other slot. A texture that lands while a fade runs waits for it to end
  (the newest waiting only), so the material moves in back-to-back fades and
  never jumps; textures land at the texture rate, the material changes at most
  once per `crossfadeMs`. When the layers shown change with no new capture (a
  landing, a fade, a texture growing too old), the last captured frame prints
  again. Under reduced motion it cuts, and the noise phase holds at 0.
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
- **Privacy.** While a style prints with textures, a reduced picture of the
  page (`textureWidth` px wide) leaves the device. The disclosure and the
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

### Phase C: blend print (every style)

`press`, `clay` and `woodcut` print on the device as `riso` does, on the same
two clocks. The print clock composites every captured frame at display rate;
the texture clock supplies the model's material through phase B's texture
(same wire, `textureWidth` 256, about 18 per second, warped by `warpOf`). The
print is not a separation: it is the page, with the model's material laid over
everything but the page's own marks, in CIELAB.

- **Composite.** Per frame pixel, with `generated` the texture enlarged by the
  contract's bilinear and sampled through the warp:
  - `styled` is the style's reading (`restyle.mixed_lab`):
    `L = (1 − keepLuma) · L_model + keepLuma · L_page`,
    `ab = (1 − keepChroma) · ab_model + keepChroma · ab_page`, with the chroma
    bounded by the page's own chroma plus `chromaHeadroom`;
  - in the core (below) the page prints as kept: its ink byte for byte, its
    ground in its own print (phases F and G; without a paper, the page's bytes);
  - elsewhere `kept + amount · (styled − kept)` in Lab, encoded to 8 bits once,
    with `amount = coverage · (1 − weight)`.

  L, a and b are the service's scale (L 0–255, a/b signed around grey); the
  shares are the catalogue row's.
- **Marks: what a reader is meant to see as drawn.** The threshold is WCAG
  2.x success criterion 1.4.11, non-text contrast 3:1: below it a control's
  outline or an icon is not expected to be seen at all. Contrast is read on
  ITU-R 601 luma in integers (Pillow's L conversion), each luma taken as the
  grey it prints at. `CONTRAST_PARTNERS` holds, for every luma, the least luma
  3:1 lighter: 256 integers, float64 on the float32 linear table. A pixel is a
  mark when either test holds:
  - its 3 × 3 neighbourhood (edges held) spans 3:1 — both sides of every edge,
    whatever the colours;
  - it contrasts 3:1 with the palette's paper — the whole of a glyph, a rule or
    a filled control, however thick.

  Without a known paper the edge test alone marks the page.
- **Reach.** One model pixel spans `s = frame / model` frame px per axis
  (from the landed texture's own size). The enlarged model draws its version
  of an edge within that pixel, so the page keeps half of it each side of a
  mark and material fades in across one whole one:
  - the core radius is `r = ⌈s / 2⌉`: every pixel within `r` of a mark (a box)
    prints as the page, byte for byte;
  - the feather radius is `f = ⌈s⌉`: outside the core, the page's weight is the
    share of core pixels within `f`, an integer count times the float32
    reciprocal of the window's area.

  At 1600 × 900 over a 256 × 144 texture, `r` is 4 px and `f` is 7 px on both
  axes. A pixel outside the core is never itself counted, so its weight stays
  below 1.
- **Arithmetic.** Every implementation lands on the same byte because the
  contract leaves nothing to a device's own rounding:
  - Lab steps are float32 sums and products in a fixed order, divisions by
    constants are products with float32 reciprocals, and the matrices, white
    point and reciprocals are frozen once (the inverse matrix in float64,
    rounded once).
  - Roots use sums and products alone. GLSL ES 3.00 (§4.5.1) bounds the error
    of `pow`, `sqrt` and division, it does not fix their result, while a
    float32 sum or product rounds the same way everywhere. So a root is a
    Newton iteration for `x^(−1/n)`: the seed is the float whose bits are
    `((n + 1) · ONE) div n − bits(x) div n`, and each step is
    `y · ((n + 1 − x · yⁿ) · (1/n))`. The step count is derived from the
    seed's worst error (the bit pattern read as log2 is low by at most
    0.086), iterated until below float32's half ulp: 4 for both the cube root
    and the inverse square root. The cube root is `(x · y) · y`, and a length
    is `square · square^(−1/2)`, 0 below the smallest normal float. They stay
    within 4 ulps of the true roots. `riso`'s lightness uses the same root.
  - Linear light becomes 8 bits by table: byte `b`'s upper edge is the linear
    value of sRGB `(b + ½)/255`, float64 rounded once to float32, and a value
    encodes to the number of edges strictly below it (`contract.encode`, a
    binary search on the GPU). Output dithering is off.
- **Passes.** Five, with integer planes until the compose:
  1. marks (R8), from the frame bytes and the partners table;
  2. the core along rows (`r_x`), then 3. along columns (`r_y`), both R8;
  4. core counts along rows (`f_x`, R32F);
  5. compose onto the canvas: counts summed along columns, the model layers
     sampled through the warp (phase B's `MODEL_WARP` chunk, shared with the
     separation's model pass), Lab, the encode search.

  Without a model layer the compose pass copies the page byte for byte.
- **Contract.** `PRINT_CONTRACT` is 5 (phase G), and every catalogue row
  carries a discriminated `print`:
  - `{kind: 'separate', cell, keepLuma, ranks, contract, textureWidth}`;
  - `{kind: 'blend', keepLuma, keepChroma, chromaHeadroom, contract,
    textureWidth}`.

  A row without `kind` is a separation (v2's shape), and an unknown kind is
  not printed. A blend prints on the device only with a texture under the
  client's own contract; any other client sends it to the service path. The
  service admits texture requests for every style. A client under another
  contract reads the rows as foreign: it prints `riso` model-free (phase A)
  and sends the other styles to the service path.
- **Service path.** A device that cannot print (no WebGL2, no float render
  targets, a shader that fails) sends the page to the service, whose `blend`
  is the same function: the same marks, reach, Lab and encode, over its own
  model frame. The two compositors agree byte for byte for identical decoded
  page and model inputs. The inputs differ (the service path sends JPEG and
  generates at the model's own width), so the two paths' prints are not
  claimed identical end to end.
- **Privacy.** A printed style sends only the reduced texture frame. The
  disclosure is composed from the catalogue and said before capture (R9):
  - styles print on this device, and a reduced picture of the page goes to the
    style service for their texture (without textures: the picture stays);
  - a style this device cannot print sends the page picture to the style
    service continuously;
  - account, payment and identity pages are never captured.

  The permission prompt's status line names what the chosen style sends.
- **Verification.**
  - The goldens add five blend cases, each storing the page, the model frame
    and every plane `blend_planes` exposes (generated, marks, core, weight,
    RGB): `press` and `clay` on a page with type, rules and a filled control;
    `woodcut` on a sparse page; `clay` without a paper; `press` with a model
    frame the page's own size. They also store the Lab constants, the encode
    edges, the contrast partners, and 4 099-point samples of both roots.
  - `blendCpu` (the TS reference) matches every plane and the RGB exactly.
    The roots match bit for bit, and so does every grey's lightness.
  - The GL printer matches every blend case on SwiftShader and Metal (M2 Pro);
    phase F gives the current counts. The core prints the page as kept
    exactly; a print without a model, or with the texture scrolled away, is
    the page exactly; a crossfade at 0 and at 1 is each layer alone. Every
    separation case stays exact on both.
- **Measured (offline).** One blend print at 1600 × 900 with a 256 × 144
  texture, with upload and sync, takes 1.9–2.3 ms on the M2 Pro (Metal) and
  145–153 ms on SwiftShader (phase D's passes included), beside the
  separation's 1.2–1.3 ms and 38 ms on the same bench.
- **Measured (live).** Every style holds R12 (phase A's table): 60 fps
  display and fresh capture, input-to-print 33–38 ms against a model round
  trip of 128–133 ms. Screenshots of the site with the print off and on
  (1600 × 900, the front page and the votes section) keep every headline,
  body line, figure and percentage as the page's own pixels in each style; the
  core's ground, up to `r` px around type, is phases F and G's.
- **Known limits.**
  - What the page draws without holding it as text or a control — lettering
    in a picture or a canvas, generated content (`::before`, `::after`) —
    is a mark only where its pixels reach 3:1 against their neighbours or the
    paper; contrast is read on luma alone. Phase D adds the DOM's own text and
    controls.
  - A glyph removed from the page keeps its generated trace in the material
    until the next texture lands and fades in.

### Phase D: DOM marks and nested motion

The pixel test finds what contrasts; the DOM knows what is text and what is a
control. Phase D prints both as marks, reads every box where it stood when the
printed frame's pixels were captured, follows scrolling inside elements, and
fades material in at every edge where a texture maps nothing. Marks and the
feather apply to every blend style on both print paths; a separation gains the
capture-time ink map and the nested-scroll warp of its model lightness.

- **DOM marks.** The ink map's walk (`ink-scan.ts`) also collects:
  - text: each element's own non-blank text nodes, measured per print as the
    text's line boxes — `Range.getClientRects()` over the node's contents,
    through one reused `Range`. These are the font's advance boxes, not glyph
    ink: a mark covers the line's letters, not only their strokes;
  - controls: native `button`, `input` (not hidden), `select`, `textarea`,
    the ARIA widget roles a reader operates (button, checkbox, radio, switch,
    slider, tab, option, menuitem, menuitemcheckbox, menuitemradio, combobox,
    textbox, searchbox, spinbutton) and editable content, measured as their
    border box — a disabled control prints as the page whatever its contrast;
  - occluders: every element inside an anchored surface (fixed or sticky)
    with an opaque background, measured as its border box.

  A subtree that paints nothing is not read at all — no ink, marks,
  scrollers or anchored surfaces: `opacity: 0`, or a clip that leaves no
  area of its border box (`clippedAway`: an `inset()` clip-path whose
  opposite edges meet — `inset(50%)`, a collapsed reveal — or `clip: rect()`
  with no area on an absolutely positioned box). Any other clip shape counts
  as showing. Each box is clipped by the scrollports of its overflow-clipping
  ancestors — a text's own element among them; a fixed surface starts afresh.
  Boxes are read field by field: a `DOMRect`'s fields are accessors.
- **Paint order.** The boxes form one list: the page's flow first, then each
  anchored surface in document order, within it in document order (a
  surface's occluder precedes the marks inside it). Rasterised in that order —
  a mark box sets 1, an occluder box sets 0 — the plane is OR'd into the pixel
  marks before the core grows. Text behind a dialog or under a sticky
  masthead leaves no protected shape on it, and the dialog's own text is
  protected again. z-index is not read.
- **Budget.** Marks are a list of their own, at most `inkMapMaxBoxes` after
  culling to the frame; over it the list keeps its tail, the topmost surfaces.
  A box keeps the page's pixels, so a wrong box is never a wrong reading of
  the page, but it is material the print does not show.
- **Geometry at capture time** (`motion.ts`, `page-motion.ts`). Every box —
  ink map regions, photographs, DOM marks, the clips around them, anchored
  surfaces and scrollports — is measured at print time and moved back to where
  it stood when the printed frame's pixels were captured:
  - the walk records the chain each node moves with: the window's scroll, or
    the outermost anchored surface it is in, then every overflow-clipping
    element between (a text's own element included);
  - a capture-phase `scroll` listener keeps a short history of the window's
    scroll and of every element's (programmatic scrolls of `overflow: hidden`
    included), and each print samples the anchored surfaces' boxes;
  - a box's displacement between two times is its anchored surface's (or the
    window scroll's), plus every element's scroll change along its chain.

  Corrections apply to raw boxes, before clipping and culling; the ink map's
  origin uses the capture-time scroll. History recovers scrolling and an
  anchored surface's own motion — stuck or not, sticking and unsticking — but
  not a change of layout or text, which leads by at most one frame. A frame's
  capture time is its capture stamp when the engine gives one on the page
  clock, else its arrival less one capture period (`captureTimeOf`), so
  geometry is as exact as that time. Scroll deltas are CSS px: a transform on
  a scroll container is not read.
- **Nested scroll in the warp.** A texture layer is warped from its frame's
  capture time to the printed frame's. `placementOf` adds pieces for every
  scroll container whose scroll changed between the two, in paint order with
  the anchored surfaces' patches — a container in the flow before them, one
  inside a surface after that surface's patch; the last piece a pixel falls in
  decides it:
  - a blank piece over the container's scrollport now, clipped by its
    ancestors' scrollports, which maps nothing;
  - a piece over that scrollport now ∩ the scrollport then moved by the
    content's displacement (its box's displacement less its scroll change),
    sampling the content where it was. Content scrolled into view stays
    unmapped.

  A container that had an anchored surface over or inside its scrollport when
  the texture's frame was captured gets the blank piece only. A frame with more
  than `printMaxScrolled` (4) containers scrolled since contributes no
  material. The service path draws its frames with the same pieces.
- **Feather at unmapped edges.** A layer's support is where it maps a pixel
  after every piece. Per layer, `keep = core ∪ (unmapped grown by f)`, and the
  page's weight is the share of `keep` within `f`, as at marks. So material
  rises from 1/(2f + 1) beside an unmapped pixel to whole 2f + 1 px in, at
  warp holes, blank pieces and the texture frame's edge alike. Each layer
  contributes its crossfade weight times what its own feather leaves, and the
  colour mixes by crossfade weight: a layer fading in over a hole changes the
  print in proportion to its weight. An identity warp maps every frame pixel,
  so `keep` is the core and phase C's definition holds unchanged.
- **Passes (blend).** Eight: DOM boxes (R8) → marks (pixel test OR boxes) →
  core rows → core columns → unmapped (RG8, a channel per layer) → grown rows
  → grown columns OR core (`keep`) → counts along rows (RG32F) → compose.
- **Exactness.** Every boundary is an integer: a warp rectangle becomes the
  range of frame pixels whose centres fall in it, computed once in float64 on
  the CPU (`rangeOf`), and the GPU and the CPU reference (`print-warp.ts`)
  compare integers. Marks, the core, presence and `keep` are exact on every
  backend. Sampling positions and the Lab compose stay float32, and the CPU
  reference rounds every step as written; GLSL ES 3.00 (§4.5.1) lets a
  compiler fuse and reorder float operations. SwiftShader does neither and
  equals the reference on every case; Metal (through ANGLE) folds uniform
  subexpressions, so a non-dyadic warp can land a bilinear value on the
  other side of a half and print one byte apart at an isolated pixel.
- **Service path.** The catalogue says what a restyle request may carry:
  `requests: {maxHeaderBytes, maxMapBoxes, marks}`. A client sends
  `inkMap.marks` (`[on, x, y, width, height]`, paint order) only to a service
  that advertises them, trimmed from the head to fit `maxHeaderBytes`; a
  service that advertises nothing gets the header it always did.
  `maxHeaderBytes` is derived from the parser's own bounds: the envelope plus
  every list full of its longest box. `PRINT_CONTRACT` stays 3: the texture
  wire and every phase C case are unchanged, marks are an additive request
  field, and a blend with no mark boxes is phase C's blend.
- **Verification.**
  - The goldens add a blend case with DOM marks over faint meta type, a
    disabled control and coloured text at the paper's luma, with an occluder
    clearing part of them; `blendCpu` matches every plane exactly.
  - The GL harness adds warped cases against the CPU reference: the base
    shifted past the frame's edge, a hole, a scroll container's blank and
    content pieces overlapping, non-dyadic scales and offsets, a partial
    crossfade; it compares the presence, `keep` and core planes on their own
    and the RGB. On SwiftShader all 185 comparisons have a worst difference
    of 0. On Metal (M2 Pro) presence, `keep`, core and every golden and
    dyadic case are 0; two non-dyadic warped RGB cases differ by one byte at
    one pixel of 7,872 — one a sampling position folded by the compiler, one
    in the Lab compose.
  - Live (the site in Chrome, 1600 × 900 and 390 × 844): in view, the front
    page holds 103 mark boxes and the votes previews 308–333; scrolling the
    `.towns` strip by 87 px places every mark inside it back by exactly
    87 px at the earlier capture time. With `press`, text line boxes print
    97–99 % of their pixels within 8/255 of the page on the votes preview
    (95–97 % on the front page, whose intro animates between shots); the rest
    are coloured-type fringes of the capture format (below).

  **Measured.** On the phase C bench (M2 Pro, Metal) a blend print with a
  full list of 1,024 mark boxes takes 1.9 ms, and one crossfading two layers
  warped around a hole and two scrolled strips (five pieces) 2.0 ms, within
  the plain blend's 1.9–2.3 ms. On the page, the walk takes 6–11 ms (at most
  every `inkMapScanMs`) and measuring the marks about 1 ms per print. R12
  holds for every style (phase A's table).
- **Known limits.**
  - Paint order is the flow, then anchored surfaces; z-index, negative
    stacking and `position: absolute` surfaces are not read, so an absolute
    panel over text does not clear that text's marks.
  - Occlusion is by opaque background only; a translucent backdrop over text
    leaves the text protected, as it is still seen.
  - A container with an anchored surface over it gets no material while it
    scrolls, until the next texture.
  - A mark keeps the captured frame's pixels. Chrome's tab capture delivers
    I420 (BT.709, limited range): chroma at half resolution, so saturated
    type — red meta text, white on a red button — keeps a coloured fringe the
    page does not have.
  - Rules, borders and icons are marks only through the pixel test: dimmed
    below 3:1 (under a modal backdrop, say) they become material.

### Phase E: material agrees with the page

The model reads the page through its sketch — the page's luminance edges at
`textureWidth` — and follows it loosely: its ink correlates with the page's at
0.10–0.19 (§6). Where the page is blank it invents lettering, rules, cells and
whole objects, and a blend lays them over the paper, where they read as
ghosted copies of the type. R2 locks the print's structure to the page, so a
blend's material carries the model's structure only where the page has that
structure, and elsewhere the page itself in the model's tone. The rule runs on
the service, where textures are made: before a blend style's texture is
encoded, and before the service path's own blend. The client prints what it
receives, as in phase C.

- **Material.** Per model pixel, with `page` the frame the model was given,
  read on the model's grid (its snapped size, scaled as the model's sketch
  was, Lanczos), and `model` its RGB:
  - each frame's dominant tone `t` is its per-channel lower median (counted
    over 8-bit values): the paper wherever paper is most of the frame;
  - the departures `P = page − t_page` and `M = model − t_model` are signed,
    per channel;
  - the agreement `w` is structural similarity (Wang, Bovik, Sheikh &
    Simoncelli 2004, eq. 13) of `P` and `M` over a box window, with each
    factor clamped at 0 on its own — tone `(2 μP μM + C1) / (μP² + μM² + C1)`
    times structure `(2 σPM + C2) / (σP² + σM² + C2)` — and the least of the
    three channels;
  - the fallback `F = clamp(page + (t_model − t_page), 0, 255)` is the page
    shifted into the model's tone;
  - the material is `⌊F + w · (model − F) + ½⌋`, 8 bits, at the model's size.
- **Derivations.** `C1 = (0.01 · 255)²` and `C2 = (0.03 · 255)²` are the
  paper's stabilisers for 8-bit images. Its window is a Gaussian of σ = 1.5
  px; the box of the same variance, `(n² − 1) / 12 = σ²`, is
  `n = √(12σ² + 1) ≈ 5.3` px wide, and the window is the odd box within it,
  5 × 5 (radius 2). Window sums are int32 (25 squares of 8-bit departures
  fit); the statistics are float64. No size, weight or threshold is tuned.
- **Why each piece.**
  - Departures from each frame's own tone: a model that repaints the paper
    (clay's sage, woodcut's mauve) still agrees wherever it draws the page's
    structure.
  - Separate clamps: departures are signed, and a negative tone factor times a
    negative structure factor is two contraries, not agreement — dark type on
    light paper against light type on dark paper scores 0.
  - The least channel: a stroke in colour alone, at the page's luma, is still
    a stroke.
  - Structure is compared where it stands: a stroke the model draws one pixel
    off the page's is a second stroke — doubled lettering — and a one-pixel
    rule drawn one pixel off scores 0.
  - The fallback is the page, not flat paper: where the model loses the
    page's own structure, material still carries it, in the model's tone —
    under the feather and in the faint marks the print does not protect.
- **Considered.**
  - Guided filtering (He, Sun & Tang) with the page as guide, the fast
    stand-in FastPhotoStyle (Li et al. 2018) uses to lock stylised output to
    its content, makes the material a local linear function of the page. On
    blank paper it returns the model's window mean, so an invented object
    larger than the window survives as tone: at radius 8 model px, 17–79 %
    of blank pixels stay ghosted on the frames below.
  - A band split (tone kept, detail gated) fails the same way: the model's
    inventions on these pages are objects, and they live in the low band.
  - Masking the page's marks out of `P` changes no measured number.
- **Placement and contract.** `restyle.material` (numpy) is applied in
  `render_sync` to a blend style's texture and to the service path's frame
  before `blend`. A separation (`riso`) is unchanged: it reads the model's
  lightness through its own screen at 10 %, a knockout clears its type, and
  screening would turn a shifted tone into full-contrast dots. The client's
  TS and GLSL are unchanged. `PRINT_CONTRACT` stays 3: the texture wire (a
  PNG at the model's size) and every existing golden are unchanged; the
  texture is the model's RGB prepared as material.
- **Verification.**
  - Service tests: material is the model wherever the model is the page;
    lines of type and an object invented on blank paper print within one
    level of the model's tone; a stroke in colour alone is removed; a
    contrary structure and a rule drawn one pixel off get no weight; where
    the model loses the page's type the page prints in the model's tone; a
    lone speck survives at most `2√C2`; material takes the model's snapped
    size (256 × 552 from a 256 × 554 page); a blend texture served is
    `material(model, page)` and a separation's is the model's raw frame; the
    service's own blend lays material.
  - The goldens add `blend-material`: a `press` print of material made from a
    model that invented two lines of type and an object on blank paper.
    `blendCpu` matches every plane exactly; the GL harness compares 191
    planes and prints, all with a worst difference of 0 on SwiftShader and on
    Metal (M2 Pro), the six of this case among them.
  - Offline, on textures the live service made for the site's frames
    (the page's own frames, printed by `blend_planes` with the DOM's marks).
    A pixel is blank when the page is flat there (a 7 × 7 luma span of at
    most 2) outside every text node's box; *dark* is the share of blank
    pixels the print darkens by more than 24 luma below its blank median,
    *any* the share with a channel more than 24 off the blank median colour
    (light and colour artefacts, and the core's white boxes, included). The
    floor is the same print with `w = 0`, the fallback alone; *kept* is how
    much of the model's departure from the fallback the material keeps.

    | Frame | Style | Dark %, before → after | Any %, before → after (floor) | Kept % |
    |---|---|---|---|---|
    | front, 1600 × 900 | press | 24.9 → 0.4 | 24.9 → 0.4 (0.4) | 1.6 |
    | front, 1600 × 900 | clay | 24.2 → 0.4 | 44.0 → 12.1 (12.2) | 1.0 |
    | front, 1600 × 900 | woodcut | 27.4 → 0.4 | 71.1 → 12.0 (12.1) | 0.6 |
    | votes, 1600 × 900 | press | 43.7 → 4.0 | 43.7 → 4.0 (4.0) | 3.1 |
    | votes, 1600 × 900 | clay | 23.0 → 4.0 | 45.6 → 36.1 (37.4) | 2.5 |
    | votes, 1600 × 900 | woodcut | 8.6 → 4.0 | 85.0 → 22.3 (23.3) | 2.0 |
    | front, 390 × 844 | press | 29.6 → 0.5 | 30.8 → 0.5 (0.5) | 1.6 |
    | front, 390 × 844 | clay | 23.6 → 0.5 | 49.4 → 3.5 (3.4) | 1.5 |
    | front, 390 × 844 | woodcut | 27.4 → 0.0 | 58.6 → 6.3 (6.3) | 0.7 |
    | votes, 390 × 844 | press | 12.7 → 2.1 | 36.1 → 2.3 (2.3) | 2.1 |
    | votes, 390 × 844 | clay | 22.8 → 2.1 | 56.6 → 7.1 (7.1) | 1.7 |
    | votes, 390 × 844 | woodcut | 21.2 → 2.1 | 43.3 → 7.5 (7.4) | 0.6 |

    After equals the floor on every row (within 1.3 points): what remains
    is the fallback's, the page in the model's tone around phase C's core,
    not the model's.
  - Live (the site in Chrome, the gate dismissed; before is the service
    without the rule, after with it, same pages, each print against its own
    page shot):

    | Frame | Style | Dark %, before → after | Any %, before → after |
    |---|---|---|---|
    | front, 1600 × 900 | press | 29.0 → 0.4 | 29.1 → 0.4 |
    | front, 1600 × 900 | clay | 19.5 → 0.4 | 68.9 → 12.6 |
    | front, 1600 × 900 | woodcut | 37.1 → 0.4 | 77.2 → 12.0 |
    | votes, 1600 × 900 | press | 44.8 → 3.8 | 79.7 → 3.8 |
    | votes, 1600 × 900 | clay | 24.1 → 3.8 | 56.7 → 38.7 |
    | votes, 1600 × 900 | woodcut | 33.4 → 3.8 | 85.9 → 41.8 |
    | front, 390 × 844 | press | 28.7 → 0.5 | 28.8 → 0.6 |
    | front, 390 × 844 | clay | 14.5 → 0.5 | 54.4 → 10.5 |
    | front, 390 × 844 | woodcut | 28.0 → 0.5 | 61.4 → 11.8 |
    | votes, 390 × 844 | press | 29.8 → 2.1 | 29.8 → 2.1 |
    | votes, 390 × 844 | clay | 34.0 → 2.1 | 63.0 → 18.4 |
    | votes, 390 × 844 | woodcut | 20.4 → 2.1 | 48.9 → 19.3 |

    The invented lettering, rules and objects are gone at every size and
    style. What *any* still counts on clay and woodcut is phase C's core: the
    page's paper within `r` of each mark against a toned material, which
    phase F prints in the material's tone; on the votes preview, blank paper
    is 5 % of the frame and lies mostly between marks.

  **Measured.** On the service (M2 Pro, numpy) the rule takes 5–6 ms per
  texture at 256 × 144 and 21–22 ms at 256 × 552 (phone), beside the model's
  110–125 ms per frame. The client's print is phase C's, unchanged: on Metal
  (M2 Pro) a blend print takes 2.3 ms, 2.0 ms with a full list of mark boxes
  and 2.1 ms crossfading two warped layers. R12, by the e2e spec's procedure
  at 1600 × 900 against the service with the rule:

  | Style | Display fps | Capture fps | Input to print | Texture fps | Texture lag |
  |---|---|---|---|---|---|
  | riso | 60 | 60 | 35 ms | 19 | 131 ms |
  | press | 60 | 60 | 36 ms | 17 | 140 ms |
  | clay | 60 | 60 | 37 ms | 17 | 139 ms |
  | woodcut | 60 | 60 | 34 ms | 18 | 137 ms |

  Every input is in print within the capture pipeline, before the model's
  round trip, and every blend prints the model's material.
- **Known limits.**
  - Material is the model's tone and what it draws in place. On these pages
    the model's departure from the fallback is almost all invented structure,
    and 0.6–3.1 % of it is kept: the styles differ by tone and by their Lab
    rows, and the model's scenes do not print. More material comes with the
    model following the page (§6).
  - The dominant tone is the paper only where paper is most of the frame: a
    frame more than half dark ground, or a model that floods more than half
    its frame with an invented object, moves it. Separate channel medians can
    name a colour neither frame has.
  - Agreement is a property of a window, not of a pixel: faint structure
    passes. A lone speck on blank paper survives by at most 15 of 255 levels
    (a 21-level speck); structure well above `√C2` does not.
  - The fallback clamps: a page whose ground shifts past 0 or 255 in a
    channel loses its tonal differences there (a dark page under a light
    model, saturated surfaces).
  - A texture carries the page as captured: text removed from the page stays
    in the fallback until the next texture replaces it.

### Phase F: the paper around marks in the material's tone

Phase C's core prints the page within `r` of every mark, so on a toned
material each line of text and each control sits in a box of the page's own
paper: live, 91–99 % of that paper stands more than 24 levels off the print's
ground on clay and woodcut. R2 keeps the page's type, not its paper. So the
page is *kept* before it is blended — its ink byte for byte, its paper in the
paper's print — and the core prints the page as kept, the feather moves from
it toward the style's reading, and the far field is phase C's expression from
it.

- **The paper's print.** What blank paper prints where the material is its
  tone: the far field's own expression, `rgb_of(paper + 1 · (mixed_lab(tone,
  paper) − paper))`, with `tone` the material's tone over that paper (phase
  E's per-channel lower median; phase G measures it per ground).
- **The move.** Per channel of linear light, a scaling toward one end, as
  white-point adaptation scales each channel (von Kries): toward black where
  the print is no lighter than the paper, `c · q / p` — black stays, the paper
  lands on its print, every channel keeps its ratio to the paper; toward white
  where it is lighter, the same in `1 − c`, so white stays (phase G). A
  channel at the end it would be scaled from (0 toward black, 1 toward white)
  scales from the other end; values clip to [0, 1].
- **The share.** How much of the move a pixel takes, per luma, in 256ths
  (`keep_table`): 0 where it reads as a mark (3:1, WCAG's flare) against the
  page's paper and against the print — on the dark side the darker of the two
  edges, on the light side the lighter — and 256 at the paper. Between, the
  share that lands a grey of the paper's colour on the straight line from the
  ink's edge (kept) to the print: `Y (1 − s (1 − q/p)) = e + (Y − e)(q − e) /
  (p − e)` gives `s = t · p / Y`, `t` the straight ramp from the edge to the
  paper, whatever the print `q`; toward white `s = t · (1 − p) / (1 − Y)`.
  Rounded half up once.
- **Why each piece.**
  - A mark against both papers keeps its bytes: R2 holds for type that stays
    type on the print.
  - Ink that would fade into the print deepens along the line instead: grey
    meta type on white is 1.6 : 1 against clay's print if kept, 2.3 : 1 moved;
    a deep red keeps its hue and gains contrast (2.1 → 2.7 : 1).
  - The scaling keeps every channel's ratio to the paper, so a colour moves
    with the paper and never collapses into it: over an 86³ grid of colours,
    every colour at 1.5 : 1 or more against the page's paper stays at 1.2 : 1
    or more against the print on press, clay, woodcut and a dark paper; greys
    keep their order.
  - The print is the far field's expression, so blank paper inside a box and
    outside it print alike.
- **Considered.** A shift of linear light (`c + s · (q − p)`) drives a dark
  channel to 0 — a red at a share of 15/256 turns (218, 0, 0) — and a map
  pinned at both black and white holds a saturated channel at 255, so a pure
  green sits at the print's luminance (2 % of the grid collapses under
  1.2 : 1). A share linear in luminance lets a near-paper tint cross the print.
- **Exactness.** Shares are integers; the move is integer arithmetic on phase
  G's fixed-point grid, its tables built in float64 on the float32 linear
  table in one fixed order of operations, so no GPU float arithmetic touches
  the page as kept.
- **Layers (the client).** A pixel's case follows its crossfade weights, as
  compose picks its model: the current layer alone, the previous alone, or
  both. Each case's print is the far-field expression at that case — its tone
  at the case's amount (`w0`, `w1`), or the two tones mixed as the models are
  mixed, at `w0 + w1`. At a warp's hole the kept paper follows the material
  present: per layer `p = ⌊(256 (N − n) + ⌊N/2⌋) / N⌋`, `n` the pixels in the
  feather window near where the layer maps nothing and `N` the window's area;
  the case's presence is `p₀`, `p₁`, or `(W₀ p₀ + W₁ p₁ + 128) >> 8` with
  `W₀ = round(256 · mix)`; the share moved by is `(share · presence + 128) >>
  8`. On the GPU the keep target is RGBA8 (RG: what each feather keeps, BA:
  what lies near where each layer maps nothing) and the row counts RGBA32F;
  the shares and the move are phase G's rows.
- **Contract 4.** Phase F's version: a blend texture's answer carries its
  material's tone, and a client under 4 drops a blend texture without one. A
  client under contract 3 reads the rows as foreign (phase C) and sends blends
  to the service path. Contract 5 (phase G) supersedes it.
- **Verification.**
  - Service tests: ink at mark contrast keeps its bytes and blank paper lands
    on the print inside the core, across the feather and beyond it; without a
    paper the core is the page; shares are 0 at both edges and 256 at the
    paper, and ordered between; the move keeps the page at share 0, lands the
    paper on its print, keeps order per channel, darkens a saturated green
    with the paper and pins white on dark paper; the colour grid above; a
    blend texture's answer carries `tone` equal to its material's dominant
    tone, a separation's none.
  - Goldens: every blend case with a paper carries the tone, the print, every
    luma's share and the page as kept; `blend-thresholds` (greys either side
    of the edges, a red, a pale yellow near the paper's luma, white above the
    paper) and `blend-dark-paper` are added, and tone tables for four papers
    (a clay print, a print lighter than the paper, a dark paper, channels at 0
    and 255) as sampled rows and a SHA-256 of the whole (phase G's moves).
    Separation cases and the blend without a paper are byte-identical to
    contract 3's.
    `blendCpu` and `blendLayersCpu` match every plane and table exactly.
  - GL harness, 333 checks: SwiftShader worst difference 0. Metal (M2 Pro):
    the 209 integer planes and cores worst 0; 7 prints differ by one level
    on 1–2 pixels each, all in the Lab compose (§6).
- **Measured (live).** The site in Chrome with the gate dismissed; before is
  contract 3 (phase E), after contract 4, each print against its own page
  shot. *White* is the share of paper inside text boxes more than 24 levels
  off the ground on any channel — the frame's median print of blank paper, or
  (local) the median within ±1 tile of 64 px, where an unmapped band prints
  as the page's paper; *offset* the median channel distance of that paper
  from the ground; *ink* the share of ink at 3:1 against the page's paper
  within 8 levels of the page (the capture's own fringe included), over all
  such ink and over ink at 3:1 against both papers.

  | Frame | Style | White % | White, local % | Offset | Ink, both % | Ink, all % |
  |---|---|---|---|---|---|---|
  | front, 1600 × 900 | press | 0.0 → 0.0 | 0.0 → 0.0 | 13 → 4 | 90 → 90 | 90 → 90 |
  | front, 1600 × 900 | clay | 95.4 → 0.0 | 69.0 → 0.0 | 112 → 15 | 100 → 100 | 90 → 55 |
  | front, 1600 × 900 | woodcut | 95.2 → 0.0 | 66.3 → 0.0 | 90 → 11 | 100 → 100 | 90 → 57 |
  | votes, 1600 × 900 | press | 4.0 → 2.2 | 4.2 → 2.1 | 11 → 3 | 97 → 95 | 97 → 95 |
  | votes, 1600 × 900 | clay | 98.7 → 1.9 | 82.7 → 2.0 | 97 → 15 | 99 → 98 | 97 → 66 |
  | votes, 1600 × 900 | woodcut | 99.4 → 1.8 | 82.7 → 2.0 | 116 → 16 | 99 → 98 | 97 → 64 |
  | front, 390 × 844 | press | 0.0 → 0.0 | 0.0 → 0.0 | 21 → 4 | 85 → 85 | 85 → 85 |
  | front, 390 × 844 | clay | 91.3 → 0.0 | 91.3 → 0.0 | 117 → 16 | 100 → 100 | 85 → 56 |
  | front, 390 × 844 | woodcut | 91.8 → 0.1 | 91.8 → 0.0 | 132 → 18 | 100 → 100 | 85 → 53 |
  | votes, 390 × 844 | press | 1.3 → 0.7 | 1.4 → 0.9 | 21 → 3 | 94 → 94 | 94 → 94 |
  | votes, 390 × 844 | clay | 99.8 → 37.0 | 54.1 → 0.9 | 102 → 13 | 98 → 96 | 93 → 66 |
  | votes, 390 × 844 | woodcut | 99.7 → 37.0 | 54.1 → 0.9 | 123 → 17 | 99 → 96 | 93 → 55 |

  The boxes are gone at every size and style; on the phone's votes frame the
  37 % is paper at the frame's foot, where no layer maps and blank paper
  prints as the page's too. Ink at mark contrast against both papers keeps its
  bytes as before; the rest of *ink, all* is ink under 3:1 against the print,
  deepened by design.

  R12, by the e2e spec's procedure at 1600 × 900 (Metal, M2 Pro), two runs:

  | Style | Display fps | Capture fps | Input to print | Texture fps | Texture lag |
  |---|---|---|---|---|---|
  | riso | 60 | 60 | 35–36 ms | 19 | 134 ms |
  | press | 60 | 60 | 36–37 ms | 16–17 | 142–143 ms |
  | clay | 60 | 60 | 37 ms | 17 | 141–142 ms |
  | woodcut | 60 | 60 | 34–37 ms | 17 | 140 ms |

  A channel plane builds in 0.2 ms; the keep and print of a case in
  0.02 ms and 0.005 ms.
- **Known limits.**
  - Exactness is narrowed to ink at mark contrast against both papers:
    fainter ink, antialiased edges and colours near the paper's luma move by
    their share; a colour off the paper's hue lands near the line, not on it;
    rounding shares to 256ths can reorder two neighbouring levels by one.

### Phase G: each mark on its own ground

Phase F reads every pixel of the page as ink over one paper, the palette's
(`--np-paper-2`, 247 246 242), and moves that paper to one print per texture.
The page's type sits on other grounds. The body is white under the site's
grain overlay, captured at 251 251 250: lighter than the palette's paper, so
a pixel of it takes 239/256 of the move and lands 10–13 levels light of the
print. A card, a tint or a filled control misses by its own distance from the
palette's paper, and a surface far from it (a dark band, a saturated button)
reads as ink and keeps its bytes while its light type takes the paper's move.
Live, the paper kept around marks stands 11–18 levels off the blank paper
printed beside it on clay and woodcut, and the offset is the same in every
64 px tile of a frame (tile grounds agree within 1–2 levels): it is the paper
named for the page, not the material varying across it.

So each pixel is read as ink over the ground it actually sits on, and that
ground moves to its own print: the far field's expression for that ground
under the material over it. Marks, the core, the feather and the far field
are phase C's, D's and F's; phase G changes what the page is kept as.

- **Grounds.** The ink scan's walk (phase D) records, in paint order — the
  flow first, then each anchored surface, as the DOM's marks — every box that
  paints under its content: a background colour that is not transparent, or a
  background image. A ground is keyed by what it paints; one that shows what
  is under it (a translucent colour, an image, an element's opacity below 1)
  keys that ground's key into its own. A box painting the key of the ground
  around it adds none unless it is lifted (fixed, absolute, sticky), as drums
  do. A photograph (`IMG`, `VIDEO`, `CANVAS`, `PICTURE`) is a box of no
  ground. Each box moves with its outside and is placed where it stood when a
  frame was captured, as marks are; a pixel belongs to the box that covers its
  centre (edges rounded to the nearest pixel, not outward as marks are).
- **The ground plane.** A frame's ground boxes, rasterised in paint order into
  8 bits: 0 the root (what no box covers — the document's own ground), `i` the
  `i`-th distinct key in the frame's list, 255 no ground. A frame's keys past
  254 read as the root.
- **Tones, measured.** A ground's colour is what the capture shows — the
  body's `#FFFFFF` captures at 251 251 250 under the grain, and no CSS value
  names that — so both tones of a ground are measured, by phase E's rule: the
  per-channel lower median, on the model's grid, over the ground's pixels that
  are neither edge marks (`contract.marks` without a paper: the 3 × 3 contrast
  test) nor on its boundary (a pixel whose 3 × 3 of the plane is not all its
  own ground reads both grounds, and neither's tone).
  - The ground plane on the model's grid is the frame's boxes by footprint:
    a grid pixel `x` covers the frame's span `[x W / w, (x + 1) W / w)` (per
    axis, for a frame `W` and a grid `w` wide), and takes a ground only where
    that whole span is the ground. In paint order, each box first marks the
    grid pixels it touches (`⌊s w / W⌋` to `⌈e w / W⌉` for a box over `[s,
    e)`) that hold another ground as no ground, then sets those it covers
    wholly (`⌈s w / W⌉` to `⌊e w / W⌋`) to its own; integers throughout. A
    grid pixel whose footprint mixes grounds is averaged across them by the
    downscale, so it measures neither.
  - `p`, the page's tone of each ground: over the page as the model reads it —
    on the client, the texture frame (the model-width copy sent for the
    texture, the browser's downscale, before its JPEG), read back from a
    canvas kept on the CPU (`willReadFrequently`); on the service path, the
    page averaged to the model's size, each grid pixel the mean of the frame
    pixels it covers (a box filter, which rings at no edge).
  - `m`, the material's tone of each ground: over the material, each material
    pixel read at its nearest pixel of that grid (the same rule, from the
    material's size to the grid's), counted where that grid pixel is.
  - A texture's request keeps the frame's grounds, keys and texture-frame
    bytes as they were when it was sent; when the texture lands, it measures
    once over them and its material, and keeps its `p` and `m` by ground key.
    A display frame's ground reads `p` from the measurement of its key sent
    latest, and each layer's own `m`; a key a layer did not measure takes a
    fallback from that layer's whole-frame tones, `clamp(p + (T_material −
    T_frame), 0, 255)`, `T` each frame's lower median. A key no measurement has
    seen reads as the root, whose tones fall back to the whole frames'. A
    layout change (a route, a resize) forgets every measurement.
- **The print of a ground.** Phase F's expression, per ground and case:
  `q = paper_print(m, p)`, the far field of a pixel of that ground under a
  model of its material, at the case's amount; a crossfade's case 2 mixes the
  layers' `m` in Lab as compose mixes their models, at `w0 + w1`. The print
  is the far field's, whichever side of its ground it lands on: a dark band
  under a light material prints light, as blank paper of the band's colour
  would, and the move's end (below) keeps the band's type on its own side of
  that print.
- **The move's end.** Phase F's von Kries scaling, per channel of linear
  light, fixes the end the print moves away from: toward black (`c · q / p`)
  where the print is no lighter than its ground, toward white (`1 − (1 − c)(1
  − q) / (1 − p)`) where it is lighter, so no channel of a grey of the
  ground's colour clips. The share follows the same end (`t · p / Y` toward
  black, `t · (1 − p) / (1 − Y)` toward white).
- **Shares.** Phase F's `keep_table(p, q)`, per ground and case: ink at mark
  contrast against the ground and its print keeps its bytes, the ground takes
  the whole move, and a grey of the ground's colour between lands on the line
  from the ink's edge to the print. A pixel of no ground takes none. Presence
  at holes scales the share as in phase F.
- **The move, in integers.** Phase F's move on a fixed-point grid, so every
  implementation (numpy, JS, GLSL ES 3.00 `highp int`) computes the same bytes
  by integer arithmetic:
  - `G = 31 − 1 − KEEP_BITS = 22`: the finest grid whose moves fit int32
    (`2^G · 2^KEEP_BITS + 2^(KEEP_BITS − 1) < 2^31`);
  - `LIN[b] = ⌊LINEAR[b] · 2^G + ½⌋`, float64 on the float32 table;
  - per ground, case and channel, `MAP[b] = ⌊clip(mapped(b), 0, 1) · 2^G +
    ½⌋`, `mapped` the scaling above in float64 in one order of operations;
  - a byte at share `s` moves to `v = (LIN[b] · (256 − s) + MAP[b] · s + 128)
    >> 8` and encodes to the count of `EDGE[j] = ⌊ENCODE_EDGES[j] · 2^G + ½⌋`
    below `v`: `c = COARSE[v >> B]`, plus one when `c < 255` and `EDGE[c] <
    v`. `B = 10` is the largest power of two within the least gap between
    edges on the grid (1,273, at black), so a bucket holds at most one edge;
    `COARSE` has `2^(G − B) + 1 = 4,097` entries, `COARSE[k]` the edges below
    `k · 2^B`.

  Share 0 returns every byte (each `LIN[b]` encodes to `b`), and share 256
  lands the ground on its print. Against a float64 move the grid lands 0.008 %
  of entries one byte apart (where the value lies within a grid step of an
  edge).
- **Why each piece.**
  - Grounds from the DOM: the scan already reads every box's paint and phase
    D already places boxes per frame; the page's own structure says where one
    ground ends, where no pixel test can (a card one level off the body).
  - Tones measured: CSS names the colour before the grain and before the
    capture's chroma subsampling; the lower median names what the print is
    compared with. On the live front page, at both sizes, the grid's lower
    median over non-edge pixels equals the display frame's blank median.
  - Material measured per ground: over a page ground at departure `μP` from
    the page's tone, a flat model at departure `μM` agrees by `N / (N + d²)`,
    `d = μM − μP`, `N = 2 μP² + 2 μP d + C1`, and moves the material from
    phase E's fallback by `d` times that. On the root (`μP = 0`) that is at
    most `√C1 / 2`, 1.3 levels; on a ground 4 levels off the page's tone it
    reaches 7–8, and on a dark band most of the model's colour passes. One
    relation from the root cannot name it.
  - Grounds on the grid by footprint: at 1600 × 900 a grid pixel of the
    256 × 144 texture frame spans 6.25 frame pixels a side, and the downscale
    averages its footprint. A grid pixel read at its centre alone can name a ground
    the pixel's colour is not: a one-pixel column of another ground in every
    footprint, which the centre misses, tints them all. The footprint names
    only pixels whose colour is the ground's.
  - The print as the far field's, on either side: the kept paper is the blank
    paper printed beside it, which is the whole of the offset's measure. A
    print held back to its ground's side lands off the far field by the
    shift, on exactly the grounds whose material crosses them.
  - The move's end by the print's direction: a scaling toward black clips
    every channel above `p / q` when the print is lighter, and a grey of the
    ground's colour lands short of the line and across the print. With the
    end by direction, over every grey ground and grey print (65,536 pairs,
    256 greys each), no grey lands across its print, and every grey at mark
    contrast against both, on the same side of each, keeps its byte. A ground
    printed across its side takes its type with it: light type on a dark band
    under a light material stays lighter than the band's light print, in
    order.
  - Greys of a ground's colour (its linear light scaled toward black and
    toward white) keep their side of the print for every blend style over
    neutral grounds, near-neutral grounds and saturated grounds, under random
    materials; a style bounds a neutral ground's print to its chroma
    headroom.
  - Integers for the move: GLSL ES 3.00 lets a compiler fuse and reorder float
    operations (§6); an int32 product and shift is the same everywhere. The
    grid replaces phase F's byte planes (768 × 771 bytes, 0.2 ms to build, per
    print), whose cost and memory grow with every ground and every frame of a
    crossfade.
  - Marks stay the frame's alone (phase C, against the palette's paper): a
    measured tone moves what the core is kept as, never where the core is, so
    a landing texture cannot move a mark's boundary. A dark band or a filled
    control is core throughout and prints flat in its ground's print.
- **Considered.**
  - One measured root ground: it names the body's colour and takes most of
    the offset, but cards, tints, filled controls and dark bands stay read
    against the body; one ground is this phase with one key.
  - Grounds from the image alone, each core pixel taking its nearest non-core
    pixel's colour (jump flooding): DOM-free, but the ground becomes a colour
    per pixel, whose print is a Lab evaluation per pixel on the GPU (not exact
    on Metal, §6) and whose move has no finite table.
  - Ground colours from computed style: off by the grain everywhere, and by
    the capture's chroma on saturated surfaces, where a few levels of input
    move the far field by more.
  - Tones measured at display resolution (a full-size readback of each
    texture's frame, or GPU histograms read back asynchronously): exact grain
    statistics, at a readback of 5.8 MB per texture at 1600 × 900 against the
    256 × 144 texture frame the client already holds.
  - Tones measured on the service, with the grounds sent in the texture
    request: the client holds both the texture frame and the landed texture,
    so the texture wire carries neither boxes nor tones.
  - Marks read against each pixel's ground: a dark band's interior would
    become far field and carry the material, but the core would follow each
    measurement.
  - A print held on its ground's side (a ground type absorbs on printing in
    a colour type still absorbs on): keeps a ground's type dark on a light
    print by a rule of its own, and lands the print off the far field; the
    move's end by direction keeps the type on its side of either print.
  - The ground plane sampled nearest on the grid: one frame pixel a grid
    pixel, which names a ground for pixels whose footprint mixes two.
- **Exactness.** The ground plane, the edge marks, the tones (counted
  histograms), the print, the shares and the move are integers or
  float64 on float32 tables in one order, built on the CPU; the GPU samples
  the ground plane and the rows and computes int32 products, sums and shifts.
  On the GPU the ground plane is R8 (read as `int(round(r · 255))`), drawn
  with blending and dithering off; the shares and maps are `R32I` rows
  (`RED_INTEGER`, `INT`, nearest, `texelFetch` through `highp isampler2D`), a
  row per ground index and case: 256 shares and 768 map entries. `LIN`,
  `EDGE` (255 edges and a sentinel) and `COARSE` (256 × 17) are built once.
  A printer builds rows only for the grounds a frame holds and its layers'
  cases, keeps them by `(p, q)`, and uploads a row only when it changes. The
  page as kept is exact on every backend; the Lab far field is phase C's.
- **Contract 5.** `PRINT_CONTRACT` is 5 on both sides. A blend texture's answer
  carries no tone: the client measures both. The catalogue's `requests` adds
  `grounds: true`; a restyle request's ink map to such a service (the service
  path) carries `grounds: [[i, x, y, width, height], …]` in paint order (`i` 0
  the root, 1–254 a ground, 255 none; at most `maxMapBoxes`), trimmed from the
  head with the marks to fit `maxHeaderBytes`; the service rasterises them,
  measures `p` over the page averaged to the model's size and `m` over its
  material, and prints. A request without grounds reads its frame as one root
  ground; one without a palette prints phase C's blend. A client under
  contract 4 reads the rows as foreign and sends blends to the service path; a
  contract 4 texture request is refused.
- **Verification.**
  - Service tests: the grid's `LIN` encodes back to every byte; the bucketed
    encode equals counting edges over all 4,194,305 grid values; the move on
    the grid is the float move within a byte and differs on under 0.1 % of
    entries; the ground plane paints in order and reads nearest; a ground's
    tone is its lower median off edge marks and photographs; unmeasured
    grounds read as the root and materials fall back by the shift; over grey
    grounds and prints, no grey crosses its print and ink at mark contrast
    against both, on the same side of each, keeps its byte; a ground printed
    across its side takes its type with it, in order; greys of a ground's
    colour keep their side of every blend style's print over neutral,
    near-neutral and saturated grounds; a grid pixel takes a ground only where
    its whole footprint is that ground; on a page of a
    white body under grain, a tinted card, a dark band with light type, a red
    control with white type and a photograph, each ground's tones are its
    own, blank ground in the core lands exactly on its print, ink keeps its
    bytes, and the photograph keeps its bytes; a frame without grounds is one
    root ground; the parser takes grounds in paint order and refuses bad ones;
    the header limit counts a full list of them.
  - Goldens: every blend case with a paper carries its ground plane and each
    ground's tones, print and shares; `blend-grounds` (clay) and
    `blend-grounds-woodcut` print the page above; the grid's tables; four
    moves as their maps, sampled rows and a SHA-256 of every share's bytes;
    one measurement of a frame, its plane and a material a pixel off the
    grid's size each way, with its footprint plane and the tones measured
    and resolved; two footprint planes (the page above, and boxes clipped at
    the frame, nested, sub-pixel and of no ground on a grid of a non-integer
    ratio). Separation
    cases and the blend without a paper are byte-identical to contract 4's.
    `blendCpu`, `blendLayersCpu` and the measurement match exactly.
  - GL harness on SwiftShader and Metal: the ground plane, cores and the page
    as kept worst 0; the Lab compose as phase F's.
  - Live: phase F's white-box metrics, before (contract 4) and after, on the
    front page and the votes preview at 1600 × 900 and 390 × 844, press, clay
    and woodcut, with the offset also taken against the local ground; R12
    twice.
- **Measured.**
  - Live, by phase F's procedure and metrics (the site in Chrome with the gate
    dismissed, each print against its own page shot); before is contract 4,
    after contract 5 with the restyle routed to its service. *Offset* is the
    median channel distance of the paper kept inside text boxes from the
    frame's median print of blank paper; *offset, local* from the median
    within ±1 tile of 64 px.

    | Frame | Style | White % | White, local % | Offset | Offset, local | Ink, both % | Ink, all % |
    |---|---|---|---|---|---|---|---|
    | front, 1600 × 900 | press | 0.0 → 0.0 | 0.0 → 0.0 | 4 → 1 | 3 → 1 | 90 → 91 | 90 → 90 |
    | front, 1600 × 900 | clay | 0.0 → 0.0 | 0.0 → 0.0 | 15 → 1 | 14 → 1 | 100 → 100 | 55 → 55 |
    | front, 1600 × 900 | woodcut | 0.0 → 0.0 | 0.0 → 0.0 | 11 → 1 | 11 → 1 | 100 → 100 | 58 → 59 |
    | votes, 1600 × 900 | press | 2.2 → 2.2 | 2.1 → 2.1 | 3 → 1 | 2 → 1 | 96 → 92 | 96 → 92 |
    | votes, 1600 × 900 | clay | 1.9 → 1.8 | 2.0 → 1.8 | 15 → 1 | 13 → 1 | 98 → 98 | 66 → 66 |
    | votes, 1600 × 900 | woodcut | 1.8 → 1.8 | 2.0 → 1.8 | 16 → 1 | 13 → 1 | 98 → 98 | 64 → 64 |
    | front, 390 × 844 | press | 0.0 → 0.0 | 0.0 → 0.0 | 4 → 0 | 4 → 0 | 85 → 84 | 85 → 84 |
    | front, 390 × 844 | clay | 0.0 → 0.0 | 0.0 → 0.0 | 16 → 1 | 16 → 1 | 100 → 100 | 56 → 56 |
    | front, 390 × 844 | woodcut | 0.1 → 0.0 | 0.0 → 0.0 | 18 → 2 | 18 → 1 | 100 → 100 | 53 → 54 |
    | votes, 390 × 844 | press | 0.7 → 0.7 | 0.9 → 0.9 | 3 → 1 | 3 → 1 | 94 → 92 | 94 → 92 |
    | votes, 390 × 844 | clay | 37.0 → 37.0 | 0.9 → 0.9 | 13 → 2 | 12 → 0 | 96 → 96 | 66 → 65 |
    | votes, 390 × 844 | woodcut | 37.0 → 37.0 | 0.9 → 0.9 | 17 → 1 | 16 → 1 | 96 → 96 | 55 → 56 |

    Kept paper stands 0–2 levels from the blank paper printed beside it at
    every size and style. *Ink, both* is counted against the palette's paper
    and the root's print; the points it moves on press's votes frames are all
    inside the red controls (the news button, the live-results link), whose
    fill is now a ground of its own: the fill lands on its print and its dark
    type, 2.6 : 1 against the red, is under mark contrast there and moves by
    its share. White type on the controls keeps its bytes.
  - R12, by the e2e spec's procedure at 1600 × 900 (Metal, M2 Pro), two runs:

    | Style | Display fps | Capture fps | Input to print |
    |---|---|---|---|
    | riso | 60 | 60 | 35 ms |
    | press | 60 | 60 | 37–38 ms |
    | clay | 60 | 60 | 37 ms |
    | woodcut | 60 | 60 | 33 ms |

    A measurement of one texture's grounds (edge marks, interior, histograms
    over the 256 × 144 grid and its material) runs once when the texture
    lands. Per request the client reads back its texture frame (about 2 ms,
    16–17 a second); per display frame the printer rasterises the ground
    plane and uploads only the cases whose `(p, q)` changed, one sub-image
    per texture.
  - GL harness, 445 results: SwiftShader worst 0; Metal worst 1 on 28 RGB
    results of the Lab far field, as phase F's. The ground plane, cores and
    the page as kept are worst 0 on both.
  - Tests: service 109; web 206 in 17 files (site-diffusion), `tsc` and
    ESLint clean.
- **Known limits.**
  - Grounds are the DOM's painting boxes: a canvas, an SVG shape, a
    pseudo-element and a rounded corner are read against the ground under
    them; paint order is phase D's (flow, then anchored surfaces).
  - A ground's tone is its lower median on the model's grid: a gradient or an
    art plate across a ground prints at its median and its pixels away from it
    take a partial share; type too faint on the grid to be an edge mark joins
    the median of a text-dense ground.
  - A ground no grid pixel measures (a chip a few grid pixels tall, all edge
    and boundary) reads as the root, as does a ground first scrolled into view
    until a texture that saw it lands.
  - Grain lighter than its ground takes a share under 256 (the light side's
    ramp) and prints up to 5 levels lighter than the print, as it is lighter
    on the page.
  - A dark band or a filled control is core throughout, so the far field
    does not reach it: it prints flat in its ground's print, which follows the
    material over it (on clay a red control prints maroon).
  - The side guarantee is exact for greys of a ground's own colour and for
    neutral greys on neutral grounds. A neutral grey on a coloured ground can
    land across the ground's print: by up to 7 levels on near-neutral grounds
    (clay's, over the site's tints), up to 136 on saturated ones.
  - Phase F's colour floor (1.5 : 1 against the paper stays 1.2 : 1 against
    the print, over an 86³ grid) is verified on phase F's papers, not per
    ground.
  - The client reads back each request's texture frame on the CPU; the
    capture frame's upload is phase A's.
  - Photographs keep their bytes in the core, as the page does.

### Phase H: the screen runs up to the type

On a separation (`riso`) the model's tone at its 10 % share screens into
fields of dots over the page's faint structure — the front page's map, the
masthead strip, the rows of a card list. Knocked out on the screen's cell
grid (a 6 px block with any ink, grown a block each way), the clear paper
stands 6–17 px off a glyph on grid-aligned edges; the hero paragraph's line
boxes are 6.2 px apart, so its lines merge and every line, paragraph and card
row sits in a clean rectangle cut out of the dot field. The blends (press,
clay, woodcut) show no such edge: their material on blank paper is flat by
phase E (high-pass energy in rings around text about 0.5 levels), so the
population is the separation's knockout alone.

Phase H knocks the screen out of the type itself, by whole dots, and leaves
everything else of the separation as it is: the drums, line and tone, the
screen and its anchor, photographs and spot drums.

- **The core.**
  - The DOM's marks (phase D, `dom_marks` / `rasteriseMarks` / the GL dom
    pass): each text line's box (`Range.getClientRects`: the line's advance
    by the font's ascent and descent, which holds Hebrew points, Latin
    diacritics and punctuation) and each control's border box, occluders
    clearing in paint order.
  - Grown along rows by one cell: past a line's end a dot then stands as far
    from the text as from the screen's next dot, and reads as screen rather
    than as the line's full stop or ellipsis. Not grown down the column: the
    rows between lines (6.2 px in the hero paragraph) stay open to the screen.
  - OR the page's ink (line coverage above the screen's first level) grown by
    the guard, a square, zero outside the frame: one pixel where the DOM's
    marks vouch for the text, one cell where the marks are absent or clipped.
  - White space can be a text node of its own: a word space between two
    inline pieces (`<b>a</b> <i>b</i>`), or a space alone in a wrapper
    (`<span>&emsp;</span>`). The scan measures every non-empty text node and
    keeps the line boxes with area, so such a space is in its line's box like
    every other word space, and white space the layout collapses adds none.
- **Dots.** The screen's spot function peaks at `(0, 0)` and `(cell, cell)` of
  every `2·cell` tile, so its dot centres are the lattice `{(i·cell, j·cell) :
  i + j even}` in the tile's anchored coordinates (`x + origin mod 2·cell`), a
  square lattice turned 45°. A pixel belongs to its nearest centre in L1 — the
  diamond `|dx| + |dy| ≤ cell` — and a pixel on a diamond's edge to the upper
  of its two centres (`screen.screen_dots`). Below half coverage every dot the
  screen grows lies inside its own diamond (checked for cells 1–12).
- **Reach.** Off ink the page is at most the first level darker than the
  paper and the model at worst black, so the most tone the separation puts
  on black ink there is `keep · first + (1 − keep) · paperL / max(paperL −
  inkL, 1)` (`restyle.off_ink_tone`), with the style's `keepLuma` — a
  crossfade or partial coverage mixes such frames and stays below it. A rank
  `r` can print off ink when `r / N ≤ top` (`screen.screen_reach`): half a
  level separates the bound from the first rank left out, far more than any
  float32 rounding of a tone. For riso (keep 0.9, cell 6) 16 of 144 ranks are
  reachable: dots of 7 and 9 pixels, the two peaks' shares of the ranking.
- **The cut.** A dot is cut, whole, when any of its reachable pixels lies in
  the core; clear = not core and not cut. Unreachable pixels never print off
  ink, so they cut nothing. The knockout reads the page, the DOM and the
  style, never the model's tone: it does not move as textures land.
- **Why each piece.**
  - Line boxes: the prototypes on the live front page with the page's ink
    alone as the core (a dot cut only where it would touch a glyph) put dots
    in word spaces and beside punctuation, where they read as interpuncts, a
    semicolon, and in Hebrew as vowel points. The line box is the text's own
    typographic extent, measured by the browser.
  - Whole dots: half a dot against a glyph reads as a fragment of it.
  - No growth by the blend's reach (`⌈s / 2⌉`, 4 px at desktop): it closes
    the rows between lines. The blends keep that reach against the model's
    own lettering; on riso the model's tone within 1–4 px of line boxes is
    2.4 % against 2.2 % far (front, 1600 × 900), 4.4 % against 2.8 % (front,
    390 × 844) and lower near boxes on the votes frame — at a 10 % share
    screened to 1–2 px dots, a density change, not a ghost.
  - The guard's fallback: a client over its mark budget (`inkMapMaxBoxes`,
    the service's header bytes) sends the topmost marks and says so; the text
    under them is guarded by a cell around its ink, measured from the glyph.
- **Considered.**
  - Overprint (cut only dots on ink pixels): dots between letters.
  - A feather (tone scaled down over a model pixel around the core): its halo
    closes the rows between lines again, and soft rectangles return.
  - Glyph silhouettes tighter than the line box: they reopen exactly the
    spaces where dots read as marks.
  - Reach as a threshold compare in float64: a float32 tone can exceed the
    exact bound by an ulp where a threshold lies on it; ranks with half a
    level to spare are integers everywhere.
  - A reach texture on the GPU: the tile already holds `(r + ½) / N`, whose
    rank is `⌊N · t⌋`.
- **Pattern continuity (the metric).** Over blank paper off ink and on the
  black drum, the dots printed in a band at Chebyshev distance `d` from the
  type (the DOM's marks OR the page's ink), divided by the dots the screen
  prints in that band with no knockout at all, same page and texture: 1 is a
  pattern that runs on as if the type were not there, 0 a band cleared.
  Bands `1 px – c`, `c – 2c`, `2c – 3c`; *near* is `1 px – 3c`. On live
  shots, where no unsuppressed print exists, a band's dots are normalised
  instead by the far-field density (`d ≥ 3c`) of each 64 px tile.
- **Exactness.** Ranks, lattice cells, integer boxes and a boolean guard: no
  float enters the cut but the first level, which the three implementations
  already share (`line > f32(½ / (2·cell)²)`). On the GPU the core is R8
  (the dom pass, a row pass over the marks, a row and a column pass over the
  ink), and the dots pass writes one R8 texel per lattice centre over the
  frame at any anchor (`⌊(W + 2·cell − 2) / cell⌋ + 2` wide): it walks its
  diamond, skips pixels outside the frame before any division, skips pixels
  another centre owns, and reads the rank from the tile. Tile coordinates are
  non-negative throughout, so no `/` or `%` sees a negative operand.
- **Contract 6.** `PRINT_CONTRACT` is 6 on both sides: a separation's knockout
  is part of what a local print must compute as the service does. The ink map
  adds `marksClipped: true` when the client dropped marks (the budget, or the
  header's bytes, which reserve room for it); the local print measures the
  DOM's marks for every kind; a service that takes marks receives them for
  every style. A row under another contract carries no texture terms for this
  client (`parsePrint`): a blend from it prints on the service path, and a
  separation prints on the device from the page alone, by the client's own
  knockout, with no model texture to match. A texture request under another
  contract is refused.
- **Verification.**
  - Service tests (116): the core is a line box and one pixel around ink;
    past a line's ends a cell; cuts are whole dots; the knockout moves with
    the page at shifts 1, 5, 7 and 13, at either guard; it never moves with
    the model's tone; over every near-paper colour off ink and a model of
    black, at keeps that put the bound on a threshold and either side of it,
    only counted ranks print, and ink keeps its coverage; absent or clipped
    marks guard ink by a cell; the parser takes `marksClipped` and the header
    limit counts it.
  - Goldens: every separation case carries its DOM marks, the clipped flag
    and the core; `lines-marks` (cell 6, keep 0.9, a model) sets two lines
    of Hebrew 6 px apart under their boxes with a panel and its word over the
    first line's end; `lines-marks-cell3` and `lines-marks-clipped` print the
    same page at cell 3 and with its marks clipped. Web tests (214 in 17
    files): `separateCpu` matches every case's core, knockout and screen
    exactly; the knockout moves with the page; `inkMapOf` and
    `withinHeaderBytes` flag clipped marks.
  - GL harness, 460 results: the 37 separation results (every golden,
    scrolled away, crossfades at 0 and 1) worst 0 on SwiftShader and Metal;
    Metal worst 1 on 28 results, all in the blend's Lab far field (§6).
  - Continuity, exact: the live marks and page shots with the riso texture
    the model painted for them, printed by the cell-grid knockout and by
    phase H's (continuity, `1 px – c` / `c – 2c` / near; dots inside a line
    box or control):

    | Frame | `1 px – c` | `c – 2c` | Near | Dots in boxes |
    |---|---|---|---|---|
    | front, 1600 × 900 | 0.14 → 0.54 | 0.46 → 0.97 | 0.45 → 0.79 | 999 → 0 |
    | front, 390 × 844 | 0.09 → 0.37 | 0.58 → 0.96 | 0.45 → 0.71 | 175 → 0 |
    | votes, 1600 × 900 | 0.02 → 0.17 | 0.71 → 0.98 | 0.14 → 0.30 | 140 → 0 |
    | votes, 390 × 844 | 0.01 → 0.17 | 0.68 → 0.94 | 0.07 → 0.23 | 24 → 0 |

    The `2c – 3c` band and the far field are 1.00 under both. Every ink pixel
    prints the same bytes under both rules on all four frames.
  - Continuity, live: riso through the service, two runs, each shot matched
    at one moment - the print, the page under it, and the marks the print
    used, read by the client's own `PageMotion` - with the style control,
    which sits over the print, excluded. No dot inside a line box or a
    control on any frame. Near band, far-field normalised: front 0.99–1.03
    at 1600 × 900 and 0.52–0.63 at 390 × 844; votes 0.28–0.35 and
    1.00–1.08. A live frame's continuity moves with the model's texture from
    run to run; the exact table above compares the two rules on one texture.
  - The blends, by phase G's white-box metric on the same live runs (offset
    and local offset of kept paper from blank paper, print levels; *ink,
    both*, %):

    | Frame | Style | Offset | Local offset | Ink, both |
    |---|---|---|---|---|
    | front, 1600 × 900 | press | 1 → 1 | 1 → 1 | 90 → 90 |
    | front, 1600 × 900 | clay | 1 → 1 | 1 → 1 | 100 → 100 |
    | front, 1600 × 900 | woodcut | 1 → 1 | 1 → 1 | 100 → 100 |
    | votes, 1600 × 900 | press | 1 → 1 | 1 → 1 | 92 → 92 |
    | votes, 1600 × 900 | clay | 1 → 1 | 1 → 1 | 98 → 98 |
    | votes, 1600 × 900 | woodcut | 1 → 1 | 1 → 1 | 98 → 98 |
    | front, 390 × 844 | press | 1 → 1 | 0 → 0 | 84 → 84 |
    | front, 390 × 844 | clay | 1 → 1 | 1 → 1 | 100 → 100 |
    | front, 390 × 844 | woodcut | 1 → 1 | 1 → 1 | 100 → 100 |
    | votes, 390 × 844 | press | 1 → 1 | 1 → 1 | 92 → 92 |
    | votes, 390 × 844 | clay | 2 → 1 | 0 → 0 | 96 → 96 |
    | votes, 390 × 844 | woodcut | 1 → 1 | 1 → 1 | 96 → 96 |

  - R12, by the e2e spec's procedure at 1600 × 900 (Metal, M2 Pro), two runs:

    | Style | Display fps | Capture fps | Input to print |
    |---|---|---|---|
    | riso | 60 | 59–60 | 36–37 ms |
    | press | 60 | 60 | 38–40 ms |
    | clay | 60 | 59–60 | 38–39 ms |
    | woodcut | 60 | 60 | 33–36 ms |

- **Known limits.**
  - Lines set closer than a dot's reach keep no dots between them: the phone
    front paragraph's line boxes are 22 px tall at a 24.5 px pitch, 2.5 px
    apart, and the paragraph reads as one block with the pattern at its
    sides. Rows closer than two cells (the votes frame's tabs, chips and
    lists) keep 17 % of the pattern within a cell of a box and 94–98 %
    beyond it.
  - A glyph drawn outside its line box (a swash, an overhang, a text shadow)
    is guarded by its ink's pixel alone.
  - Clipped or absent marks guard ink by a cell, square: the frame's text
    keeps no dots in its word spaces, and its pattern stops a cell short.
  - Blank paper where the model's tone just passes the first ranks prints
    single one-pixel dots, the screen's lightest tint (§6).
  - `::before` / `::after` text and SVG `<text>` have no line box; they are
    guarded by their ink.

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

## 6. Open questions

- Content fidelity is held by the print's marks (§3a, phases C and D): every
  pixel within reach of a mark prints as the page — a pixel at WCAG non-text
  contrast, or the DOM's own text and controls — on both print paths. Open:
  a paint order that reads z-index and absolute surfaces, if a page turns up
  where the flow-then-anchors order clears the wrong marks.
- Material follows the model. Phase E prints the model's structure only where
  it agrees with the page's, so blank paper carries the model's tone and not
  its lettering or objects. On the live frames the model's ink correlates
  with the page's at 0.10–0.19 and within one model px of no shift, and
  about 1–3 % of its departure from the page survives the rule. Open:
  - the model following the page — a sketch at `textureWidth` is a few pixels
    per line of type; a guide drawn from the DOM's marks, a stronger control
    scale, or img2img from the page would give the rule more to keep;
  - `riso` on blank paper, measured on its own after screening: its model
    share is 10 % and its knockout clears type, but a small coverage change
    screens to full-contrast dots;
  - whether element borders, rules and SVG strokes join the DOM marks, so
    they hold under a backdrop as text does.
- Exact warped bytes on every GPU. A sampling position in fixed point and
  bilinear weights on a 1/256 grid make every sampling step exact in float32,
  whatever a compiler fuses or reorders; the contract's upscale in numpy and
  TS would adopt the same grid (a contract version). The Lab compose has no
  such form: on Metal (M2 Pro) 7 of the harness's 333 checks differ by one
  level on 1–2 pixels each, all in the Lab compose, with phase F's paper move
  or without it; a product barrier against fused multiply-adds (`a · b + 0`
  before each add) changes none of them.

## 7. Second-opinion log

| Reviewer | Scope | Date | Outcome |
|----------|-------|------|---------|
| Codex (gpt-5, read-only) | Capture, layout wrap, stream pacing, blend, gate, service endpoints | 2026-09-27 | Incorporated |
| Codex (gpt-5, read-only) | Whole-site restyle shape: portal host, motion, riso separation, ink cursor | 2026-09-27 | Incorporated |
| Codex (gpt-5, read-only) | Two-clock throughput: WebGL2 separation, texture contract, golden tests | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | Blend print for every style: marks, reach, arithmetic, passes, crossfade and reprint, contract v3 migration, acceptance and disclosure | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | DOM marks, capture-time geometry, nested-scroll warp, feather at unmapped edges, service negotiation, exactness scope | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | Material agreement: SSIM gate and its factors, per-channel agreement, dominant tone and fallback, service placement, contract 3, riso scope, adversarial acceptance | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | Paper in the material's tone: ink coverage by contrast against both papers, paper print as the far field, integer exactness, presence at holes, crossfade, tone in the texture header, contract 4 | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | The paper's move: per-channel scaling toward the paper's end and its byte table, the derived share and its edge cases, CPU-built tables, narrowed exactness | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | Each mark on its own ground: DOM grounds and their keys, tones measured on the model's grid, material per ground and its fallback, the integer move and bucketed encode, polarity and crossing of grey prints, GL integer textures, contract 5 and the service path, R12 cost | 2026-09-28 | Incorporated |
| Codex (gpt-5, read-only) | Grounds as built: the print on either side and the move's end, footprint plane on the grid, scope of the side and ink guarantees over coloured grounds, client and service measurement paths, per-frame row uploads | 2026-09-28 | Incorporated |
| Codex (gpt-6-astra, read-only) | The screen up to the type: line boxes and the ink's ring as the core, whole-dot cuts on the screen's lattice and its tie rule, reach from the style's keep and its float32 margin, completeness of the DOM's marks (word spaces, clipped marks), GPU ownership at boundaries, contract 6, the continuity metric | 2026-09-28 | Incorporated |
| Codex (gpt-6-astra, read-only) | Phase H as built: reach and whole-dot parity across numpy, TS and GLSL, clipped marks and white-space text nodes, rows under another contract, earlier guarantees, the live measurement's capture and scan, derived literals | 2026-09-28 | Incorporated |
