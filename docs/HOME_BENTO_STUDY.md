# Home bento study

Two first-screen compositions of the Taruu home in the bento idiom, printed in
the press language and fed by the same reads as the shipping home. They are
previews: each is compared at `/bento/{variant}` with the home's own running
order beneath it, and they are never indexed.

| Variant    | Composition                                   | Source of the layout               |
| ---------- | --------------------------------------------- | ---------------------------------- |
| `triptych` | three columns around one tall media column    | PillarCap wireframe (§2.1)         |
| `notch`    | one notched media slab beside a stacked rail  | the bento reel, wireframe 5 (§2.2) |

## 1. References and what is taken from them

Both references are used for **composition only**: the grid, the proportions,
the order of regions and the kind of thing each region holds. No code, artwork,
copy or figures are carried over.

- **PillarCap** (`github.com/vedwet/PillarCap`): a one-screen bento landing
  page with an annotated greyscale wireframe. The repository carries no
  licence, so it is a layout reference and nothing more.
- **The bento reel** (Instagram, `vedant.design.tech`, 1080 × 1920, 30 fps,
  278 frames): five colour-coded wireframes, each followed by its finished
  design. Only the wireframes' geometry is used.

Everything the compositions print is Taruu's own:

- the press tokens (`--np-*`)
- the route plates and the civic engraving in `public/`
- the opening copy (`OPENING_COPY`) and the masthead's navigation
  (`MASTHEAD_COPY`)
- live figures from the read layer (§4.3)

## 2. The wireframes

### 2.0 From frames to greyscale

The reel's wireframes are colour-coded: blue is media, yellow a card, red
text, grey a control, near-black a primary control. The pipeline turns each
into a greyscale SVG in the annotated-wireframe idiom. Both scripts are in
`apps/web/scripts/design/`.

1. **Frames**: `ffmpeg` decodes every frame (278 PNGs).
2. **Holds**: `segment-reel.py` measures the mean absolute difference between
   neighbouring frames at 135 × 240. A cut is any difference above the 90th
   percentile of the run, so the threshold comes from the reel and not from a
   tuned constant. That gives 13 holds: an intro, 5 wireframes, 5 designs and
   2 frames of the closing design.
3. **Crops**: the wireframe card is cropped from each wireframe hold.
4. **Roles**: `wireframe-from-frame.py` classifies pixels by HSV band into the
   five roles. The bands are one data table (`ROLES`), with a 5 px open/close to
   remove camera chroma noise. Media and card masks get their holes filled,
   because the lines and labels drawn on a slab belong to that slab.
5. **Vectors**: media and card masks are smoothed (blur, re-threshold) and
   reduced to polygons. Text, control and primary masks become rounded bars by
   connected component.
6. **Print**: media is a light slab with an X and a dashed edge. Cards are
   hairline boxes, text is grey bars, controls are outlined pills, and the
   primary control is solid ink.

The five SVGs and their census (counts per role, area share per role) are in
`docs/home-bento/wires/`. The reel's frames and crops are not committed.

| Wire | Shape                                                                 |
| ---- | --------------------------------------------------------------------- |
| 1    | headline band over a two-row bento; a control card at inline-start    |
| 2    | one notched media slab with a text column and a two-card rail         |
| 3    | headline rows over a lozenge media strip; a tall media column at end  |
| 4    | headline, then a 3 × 2 bento; a tall media card at end                |
| 5    | a notched media slab (nav notch top-end, title notch bottom-start) beside a rail of spot card, media card and caption card |

### 2.1 `triptych`, after the PillarCap wireframe

Three columns at `1fr 1.25fr 1fr` inside one paper sheet. Each region's
numbered role follows the wireframe; what fills it is Taruu's.

| #  | Region             | Taruu content                                                       |
| -- | ------------------ | ------------------------------------------------------------------- |
| 1  | top bar            | wordmark `תַּרְאוּ.` and a menu pill opening the masthead's navigation |
| 2  | headline           | `OPENING_COPY.headline`; the stressed run is set as a chip, followed by a dot-mosaic chip |
| 3  | primary/secondary  | to the open votes / how it works                                    |
| 4  | promo              | dot columns of the cleared authorities' participation, and a next arrow |
| 5  | hero media         | a route plate printed as a riso field (§4.4), filling the column; the Knesset plate leads |
| 6  | gallery notch      | the three plates as thumbnails; choosing one reprints the hero      |
| 7  | hotspots ×3        | verified by place · ₪1 a vote · on the public ledger                |
| 8  | proof card         | registered residents, network-wide, and a join link; it overhangs into the gap, never over the lead column's words |
| 9  | values card        | three links: transparency · mandate · Knesset                       |
| 10 | utilities          | search (to explore) · design/wireframe toggle · locale · sign-in    |
| 11 | list               | the three newest open votes; the first is expanded with its ballot count and place |
| 12 | bars               | the five authorities with the most distinct voters, cohort-gated    |
| 13 | orbit              | open votes · authorities with an open topic · registered residents, on an arc around a dot globe |

### 2.2 `notch`, after reel wireframe 5

A `1.9fr 1fr` split. The inline-start side holds a media slab, the vote route
plate (residents at the square's ballot board under a red sun), with two
notches:

- **Top inline-end**: the nav pills, the print toggle and the locale.
- **Bottom inline-start**: the title block. This is a chip carrying the
  masthead's tagline, over `הפנקס הציבורי` / `The public ledger` at display
  size.

The rail holds three blocks:

- A **spot card** in press red. It carries the open-votes figure, three dot
  discs, and an arrow to the open votes, set in its own notch.
- A **media card** with the civic engraving and one hotspot.
- A **caption card** with the headline, the standfirst, the primary CTA and the
  registered-residents line.

A notch is paper cut into the media. The notch box takes the sheet's colour,
and two fillets round the media's corners where it turns around the box. Each
fillet is a square, transparent inside a quarter circle. The slab carries no
border or shadow, so the paper reads through as one surface. The fillet
gradients are written for a left-to-right page and mirror under `:dir(rtl)`.

### 2.3 Narrow screens

Under 60rem both compositions collapse to one column in reading order:
headline, hero media, then the cards in their numbered order. There is never a
horizontal page scroll. At 390 px the gutter is `--space-4`.

## 3. Wireframe and design are one source

The wireframe and the design are one component tree printed two ways.
`BentoStage` holds the print in context and sets `data-print` on the root.

**`data-print="wire"`** swaps the press tokens for greyscale ones:

- Media becomes an X slab with a dashed edge.
- Each `RisoField` reads the print from the context, clears its canvas and
  cancels its frames.
- The region numbers show, in the order of §2.1 and §2.2.

The wireframe print never moves the geometry. Where it adds an edge, it adds an
inset ring rather than a border.

A toggle flips the print: in the utilities strip for `triptych`, in the nav
notch for `notch`. The wireframe can't drift from the design, because they are
the same tree.

## 4. Architecture

### 4.1 Route

`apps/web/src/app/[locale]/bento/[variant]/page.tsx` mirrors
`/front/[variant]`:

- `generateStaticParams` comes from the registry.
- `revalidate = 60`.
- `robots: noindex, nofollow`.
- An unknown variant returns `notFound()`.

The page prints the composition, then `HomeDesks`, then the colophon.

`HomeDesks` (`components/press/sections/HomeDesks.tsx`) is the front page's
running order under its opening: the tabbed desk, the locality desk, the ask,
the score chapter and the live map. The home and the study print that one
order. Its locality desk also answers the site's locality requests (the
GeoGate dialog leaves them to it, docs/SITE_BENTO.md §3.1), so the locality
question is asked in the page's flow and not by a dialog over the bento's CTAs.

The local desk's gate choice (civic votes variant, Living Consensus, or the
shipping desk) is `localPanelFor` (`components/press/sections/localPanel.tsx`),
called from `HomeDesks`.

### 4.2 Registry

`apps/web/src/lib/home-bento.ts` holds `BENTO_VARIANTS`,
`BentoVariant`, `isBentoVariant`, `BENTO_LIMITS`, and the pure figure
derivation (§4.3).

### 4.3 Figures

`apps/web/src/server/read/bento-figures.ts` exports `bentoFigures()`,
`cache`d per request. It composes three reads:

- `activeVotesWithOptions()`, a desk read.
- `municipalityCivicStats()`, a desk read.
- `countRegisteredUsers()`, the registrations route's count.

The desks already make the first two, so a bento page under the desks pays for
each once. It then applies the pure `bentoFiguresOf`:

| Figure        | Rule                                                                                  |
| ------------- | ------------------------------------------------------------------------------------- |
| `openVotes`   | active votes, municipal and national                                                  |
| `authorities` | municipal authorities with at least one active vote; `KNESSET_SCOPE` is not one       |
| `registered`  | registered residents, network-wide                                                    |
| `leaders`     | the top five authorities by `activeParticipants` at or over `MUNICIPALITY_MIN_COHORT`; ties by name |
| `latest`      | the three newest active votes by `created_at`, ties by id: title, place, ballots cast |

**No total is formed from per-authority counts.** A sum over every authority
beside the cleared ones would give a withheld cohort away by subtraction.
`activeParticipants` also counts distinct voters per authority, not distinct
people across authorities, so the counts do not add up to a head count either.
The only network-wide head count is `registered`, which comes from its own read.

A figure the reads cannot vouch for is `null`. An empty read may be a failed
one, because the desk reads degrade to empty. The card then prints the
withheld label (`טרם נמדד` / `Not yet measured`), and the bars keep their empty
tracks under it. The source holds no literal figure.

### 4.4 The riso field

`components/press/bento/RisoField.tsx` (client) prints an image as press dots.
It is the press's counterpart of a pixel-dissolve hero video.

1. The plate is fetched through `getImageProps` at the field's sampling width.
2. It is decoded once and reduced to one sample per screen cell, halving first
   so no pixel is skipped.
3. Each sample's lightness comes from `lightnessOf` (`@sync/print/lab`). The
   drum (spot red or ink) is chosen first. A sample is spot when its a·b sits
   nearer the spot's chroma than the neutral axis, and when it is not nearer
   the ink by `nearerInk` (`@sync/print/separate`). Coverage is then
   `(paper − L) / spanOf(paper, drum)`, clamped to [0, 1].
4. The dot's area is the cell's inked share. These circular dots are the
   field's own screen. They are not the site print's full separation, which
   also carries the ink map, marks and the service's screen tile.
5. Colours come from the stylesheet (`--bento-paper`, `--bento-ink` and
   `--bento-spot`, mapped to press tokens). The screen cell is `--bento-cell`,
   read back as the canvas's column gap.
6. Motion lives in one table, `RISO_MOTION`, and eases on `press.motion.ease`:
   - **Entry**: the dots fall into place, staggered by row, over 1.2 s, drawing
     every frame.
   - **Idle**: a roller band crosses the plate every 9 s and swells the dots
     under it. Idle sleeps between draws at 30 fps on a timer, never waking
     each frame to skip.
   - **Paused**: the loop stops off screen, with the tab hidden, and in the
     wireframe print.
7. Under `prefers-reduced-motion`, the settled print is drawn once per
   invalidation (size or plate) and no frames are requested.

The canvas is DPR-aware up to 2× and relayouts through `ResizeObserver`. It is
`role="img"`, labelled with the plate's alt text.

### 4.5 Copy

`packages/civic/src/press/Bento.copy.ts` is `Record<Locale, BentoCopy>`, like
the other press copy modules. It covers the plates, the hotspots, the labels
and the withheld label. The headline and standfirst are `OPENING_COPY`'s, and
the navigation is `MASTHEAD_COPY`'s, so neither is restated. Stress follows
`emphasisParts`.

### 4.6 Styling

`components/press/bento/Bento.module.css` takes colour, type, rules, radii,
glass and focus from tokens only: `--np-*`, `--space-*`, `--text-*` and
`--color-neutral-*` for the wireframe print. The composition's own parameters
are set once on the stage: the measure, gap, fillet, screen cell and mark
colour. The grid is CSS grid, and direction comes from logical properties. The
proof card is the one glass surface, because it is a live figure.

## 5. Acceptance

| #  | Check                                                                                                       | Where |
| -- | ----------------------------------------------------------------------------------------------------------- | ----- |
| B1 | `/bento/triptych`, `/bento/notch`, `/en/bento/triptych` and `/en/bento/notch` return 200 and carry `noindex`; an unknown variant returns 404 | e2e |
| B2 | At 1440 × 900 the bento sheet's bottom edge sits inside the first viewport; at 390 px the page has no horizontal scroll | e2e |
| B3 | Every figure comes from `bentoFigures()`; with empty reads each prints the withheld label, never a zero     | unit  |
| B4 | No per-authority figure prints for a cohort under `MUNICIPALITY_MIN_COHORT`, and no printed figure is a sum a withheld cohort could be recovered from | unit |
| B5 | In `he` the headline sits to the right of the hero, in `en` to its left                                     | e2e   |
| B6 | Under `prefers-reduced-motion` the field requests no animation frames after it settles                      | e2e   |
| B7 | The toggle prints the same tree in greyscale with numbered regions and back, and the region bounds are unchanged across the round trip | e2e |
| B8 | Unit tests cover `bentoFiguresOf` (cohort floor, subtraction, order, ties, empty), `isBentoVariant`, and the field's cell maths (drum, coverage, dot area, crop, hash, colour parsing) | unit |
| B9 | `tsc` and `eslint` pass for `@sync/web` and `@sync/civic`                                                   | CI    |

The e2e checks are in `apps/web/tests/e2e/home-bento.spec.ts`, run with
`PLAYWRIGHT_BASE_URL` set to a running dev server. The unit checks are in
`apps/web/src/lib/home-bento.test.ts` and
`apps/web/src/components/press/bento/riso-cells.test.ts`.

## 6. Open questions

Which composition to take forward, if either. Whether the bento replaces the
opening screen or sits above it. Whether the hotspots should open the
explanations on `/how-it-works` in place.

## 7. Second opinion

| Reviewer             | Scope                          | Date       | Outcome      |
| -------------------- | ------------------------------ | ---------- | ------------ |
| codex (gpt-6-astra)  | §4 architecture, §5 acceptance | 2026-10-07 | incorporated |
