# The site in bento

The whole of `apps/web` is printed in one language: the press tokens, riso
dot fields, and bento compositions led by the triptych the owner chose
(`/bento/triptych`, docs/HOME_BENTO_STUDY.md). Every page, marketing and
product alike, is assembled from one kit. Every page also prints as its own
greyscale wireframe from the same tree.

## 1. Direction

| Field        | Value                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------- |
| Source       | The owner's choices in this work: the triptych composition, bento on every section, the press tokens, the riso print, the existing plates |
| Design read  | A civic platform (public site and product) for Israeli residents, in the press riso bento language |
| Dials        | ENERGY 2 · RHYTHM 3 · MOTION 2                                                                |
| Accent       | Press red, one deliberate accent; ink and paper carry everything else                         |
| Identity motif | The riso dot: plates and the map print as dots on two drums, and figures sit on dotted fields |
| Filter       | `antislop` (miqdadbadjuber/anti-slop, MIT) in *during* mode; the Delivery Gate (§9) runs before delivery |
| Override     | R-05 forbids a bento mosaic as the default section layout. The owner keeps bento on every section. Variety comes from six compositions (§2) and no two neighbouring sections share one. |

The palette is paper, ink and red. Blue prints only as the wireframe's
region marks.

## 2. Compositions

Six compositions. Five come from the reel's wireframes and one from the
PillarCap wireframe. Each is a grid on a sheet, either one viewport high (an
opening) or as tall as its content (a band). A page's opening and its bands
draw from this catalogue, and no two adjacent sections share a composition.

| Name       | After               | Grid                                                                    |
| ---------- | ------------------- | ----------------------------------------------------------------------- |
| `triptych` | PillarCap           | lead column · tall media column · side column                           |
| `notch`    | reel wire 5         | notched media slab (nav notch, title notch) beside a three-block rail   |
| `ribbon`   | reel wire 1         | a headline band over two rows: control card · small card · wide media with a card set into it |
| `split`    | reel wire 2         | a notched media slab over a text block, beside a two-card rail          |
| `column`   | reel wire 3         | headline rows over a strip of media lozenges, beside a tall media column with a card |
| `mosaic`   | reel wire 4         | a headline, then a 3 × 2 bento, beside a tall media card                |

## 3. The kit

`apps/web/src/components/press/bento/` is the single home of the language.
Pages compose it and never restyle it.

| Module                  | Role                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `BentoStage`            | Print context (`design` / `wire`) and the toggle. One fixed accessible name, with state carried by `aria-pressed`. |
| `BentoChrome`           | Every page's chrome, mounted once in `app/[locale]/layout.tsx`: the stage, `BentoBar`, the page, `BentoFoot`. The print survives navigation. It replaces both Masthead+Colophon and the legacy Header/Footer, and a page renders neither. |
| `BentoMain`             | A page's one `main`: its sheets, stacked at the stage's rhythm, named by `data-page`. |
| `BentoBar`              | Wordmark home; the masthead's navigation, primary items as pills and the rest under one menu; search to explore; the print toggle; a locale switch to the same page (`localeSwitchPath`); sign-in or the account. |
| `BentoFoot`             | The colophon as a band: the subscribe form, the edition line, socials, legal links. Not a four-column template. |
| `Sheet` / `Band`        | A composition (§2) as an opening (one viewport) or a band (content height).  |
| `Tile`                  | One region: `paper` · `media` · `spot` · `ink` · `glass`; optional notches by logical corner; a region number for the wire print. |
| `RisoField`             | A plate or the map, printed as dots (§4.2), `cover` or `contain`; the entry starts when first seen; pauses off screen, under reduced motion, and in the wire print; a size that moves reprints once it rests. |
| `PlateField` · `MapField` | A plate with a gallery cut into its head; the live map with its pins as links. |
| `type`                  | `Kicker` · `Display` · `Title` · `TitleSm` · `Lede` · `BigFigure` · `Tag` · `Cta` (primary, secondary, spot) · `Action`, the same tones on a real `button` |
| `parts`                 | `Figure` (live or withheld) · `Headline` (stress chip) · `DotDisc` · `DotColumns` · `Bars` · `Orbit` · arrows · `Mark` |
| `field-src`             | `fieldSrcOf`: a plate's optimised URL at the one sampling width. |

The account cluster and the secondary-nav menu are shared with the Masthead
(`Masthead/navParts.tsx`): one behaviour, styled by each chrome's class map.
The live map's pins come from one read, `server/read/map-readings.ts`, used by
the hero and by the map desk.

**Rules**

- Every href is built by `navHref`, one function shared with the Masthead.
- Every figure is live or withheld (`Figure`).
- Every composition parameter is a `--bento-*` custom property on the stage.
- The wireframe print never moves geometry: edges are inset rings, and
  numbers are absolutely placed.

### 3.1 The locality gate

The site asks a visitor's town in one place, at the moment it matters: as
they move into a municipal scope. `GeoGate` is the site's locality dialog,
mounted once inside the stage by `app/[locale]/layout.tsx`, so it portals
there and prints with the stage. Nothing opens on load.

- **The request.** A municipal switch calls `requestLocality()`
  (`@sync/civic/locality`) as it moves the visitor into a municipal scope.
  The switch happens at once; the dialog is an offer, never a gate on the
  switch. `requestLocality` answers `true` without asking when the town is
  stored on the device or the session said "not now"; otherwise it sends
  the cancelable `LOCALITY_REQUEST_EVENT` and answers whether a listener
  already knew the town. The dialog cancels it for a signed-in reader whose
  profile names a town, holds it while the session is still being read,
  leaves it to the page where the page prints its own locality desk
  (`[data-locality-gate]`), and otherwise opens.
- **The switches.** The vote desk's scope, when it moves to the municipal
  ballots, and its empty desk's way there; the desk tabs' local edition
  (`useDeskTabs`); the mandate's municipal tab; the votes index, from the
  nationwide edition into a town's; the proposal form's municipal scope.
- **The answer.** Choosing a town stores it (`setStoredMunicipality`), which
  broadcasts `LOCALITY_EVENT` to every surface that follows the town.
  Escape, the overlay and "not now" stand the dialog down for the browser
  session (`LOCALITY_DISMISS_KEY`), so it asks at most once a session.
- **The sheet.** The press dialog's `ask` fit
  (`components/uikit/dialog.module.css`): centred and as wide as it reads on
  a desk, a sheet rising from the foot of the screen on a phone; the paper
  box, the sheet's corner, a hairline and the float's lift; no entrance
  under reduced motion. Inside, one column of the kit: a kicker and the
  title in the display face, one line on why and where the answer is kept,
  the locate (the one filled action), the town field with the towns as
  suggestions, the largest towns as picks, and a quiet "not now". A located
  town is never committed by itself: the sheet asks to confirm it, the yes
  filled and the no quiet.
- **Focus.** The dialog takes focus as it opens, holds it, and gives it back
  to the control that asked; the page behind it is hidden from assistive
  technology and holds still (`useLockPageScroll`).
- **Words.** `packages/civic/src/press/GeoGate.copy.ts`; the words it shares
  with the locality desk (locate, confirm, the field, the errors) are the
  desk's, read from `LocalityDesk.copy.ts`.

## 4. Home

The home prints its running order (`RUNNING_ORDERS.home`,
docs/HOME_COMPOSER.md), the order its owner chose in the composer: the
notched opening, the national status board (docs/HOME_SHEETS.md §3.6), the
score's claim in a `column`, and the live map in a `notch`. Every piece
below is the composer's to place: the triptych opening prints on
`/bento/triptych`, the desks on both bento studies, and the film on no page.

### 4.1 The triptych opening, with the map as the hero

The hero column is the country itself. `ISRAEL_MAP_PATH` is printed as a riso
field, and each open municipal topic is a red pin at its town (`mapPins` over
`activeVotesWithOptions`). The pins are the hotspots: each opens its town's
desk.

The mechanism reads around them in four steps: a topic opens in a town,
residents verified by place vote for free, the ballot is counted in its
authority, and the majority becomes a mandate the authority carries. When no
topic is open, the map prints without pins and the hero says so in words.

The lead column keeps the headline, standfirst and CTAs. The side column
carries the newest open votes, participation by authority, and the orbit.

### 4.2 RisoField sources

A field prints either a plate (an image) or the map (an SVG drawn from
`ISRAEL_MAP_PATH` and the pins, rasterised to the cell grid). Both go through
the same separation (`@sync/print`) and the same motion table.

### 4.3 The film

Real captures of the running product are cut into a 29-second film with
video-shotcraft's Ink Press template (Apache-2.0, Remotion, 1920 × 1080, no
audio). The captures are the pages that hold content on the data they are
taken from:

- the authority search, typed letter by letter
- a municipality's topics on the table
- a vote's ballot
- the Knesset roster

Its title cards are the mechanism steps from `Bento.copy.ts`. It plays only
while in view, never under reduced motion, and not in the wire print.

The film plays muted in a `notch` band beside caption tiles. Each tile names
what is on screen, with no claim the product does not make. The source,
captures and render script live in `apps/web/scripts/film/`, and the render
is in `public/press/film/`.

### 4.4 The desks

Each desk prints as a band (docs/HOME_SHEETS.md §3): the tabbed desk in a
`ribbon`, the locality desk in a `split`, the ask in a `mosaic`, the score
chapter in a `column`, and the live map in a `notch`.

## 5. Pages

Each page keeps its route, data reads, auth behaviour and functional
components. The kit replaces its chrome and its layout.

The client flows (`/votes/[id]`, `/verification`, `/settings/*`, the auth
pages) change presentation only. Their hooks, effects, API payloads,
Suspense boundaries, redirects and component identity stay as they are. A
functional subtree is wrapped in tiles and never reparented or re-keyed by
the print toggle. Forms keep content height rather than one viewport.

| Group          | Routes                                                                                   | Opening    |
| -------------- | ---------------------------------------------------------------------------------------- | ---------- |
| Explain        | /how-it-works, /what-is-taruu, /about, /faq, /pricing, /support, /download, /economics, /pitchdeck | `split`, `column`, `ribbon` (varied) |
| Civic          | /explore, /feed, /knesset, /government, /government/[slug], /mandate, /municipality/[slug], /votes, /votes/archive, /councils/[identifier] | `mosaic`, `notch`, `triptych` (varied) |
| Act            | /votes/[id], /votes/create, /dashboard, /onboarding, /verification, /settings/*, /sign-in, /sign-up, /sign-in/challenge, /sign-up/connect-social, /payments/return, /pilot | `notch`, `split` |
| Money & legal  | /coin, /coin/[id], /treasury, /store, /store/[slug], /store/cart, /store/thank-you, /privacy, /terms, /refund, the 404 | `ribbon`, `column`, `split` |

The admin consoles (`/space-admin/*`, `/admin/pilot`) take the chrome and
keep their layouts. The preview arms (`/front`, `/votes/preview`, `/bento`)
are left as they are.

## 6. Copy

Copy lives in `packages/civic/src/press/*.copy.ts` modules, one per page
group, as `Record<Locale, …>`. Under the filter:

- no em dash
- no buzzwords (R-16)
- CTAs that name their action (R-15)
- no figure without a read behind it (R-17)
- no testimonials (R-18)
- no FAQ entry that is not one of the product's own questions (R-28)

Existing copy that already passes is reused, never restated.

## 7. Wireframes

The wireframe of a page is its own wire print. `apps/web/scripts/design/capture-wires.mjs`
visits every route at 1440 × 900 in the wire print and writes
`docs/home-bento/site-wires/<route>.png` plus an index, so the set of
wireframes always matches the site.

The same routes print into the Figma file "Taruu wireframes" as editable
layers: variables from the tokens, components and instances from the kit, and
every frame right to left at its measured place (docs/FIGMA_PRINT.md).

## 8. Acceptance

| #  | Check                                                                                                    |
| -- | -------------------------------------------------------------------------------------------------------- |
| S1 | Every route in §5, in both locales, returns its status as before: 200, its auth redirect to its sign-in destination, or a genuine 404 for an unknown id |
| S2 | No horizontal overflow at 390 px on any route, and nothing clipped off screen                            |
| S3 | On every route the print toggle round-trips: the bounds of every sheet and tile match within one pixel, and typed input in a form survives it |
| S4 | The bar's locale switch lands on the same page in the other locale, with `hrefLang`                     |
| S5 | Every bar and foot link, and every internal link on every route in both editions, answers below 400; a link into a part of a page lands on it (an element with its id, or the dialog its hash opens) |
| S6 | The hero's map follows the record rule (docs/SITE_BENTO_LIVE.md §2): one mark per placeable town for each state it has (open, closed, heard), national and unknown scopes excluded; with none, the words say so; a failed read says it could not be read |
| S7 | Reduced motion: the fields request no frames once settled; a control run without it must count frames, or the check fails |
| S8 | Keyboard: every control is reachable in reading order with a visible focus ring, and menus close on Escape |
| S9 | No hydration warning on any route                                                                        |
| S10 | `tsc`, `eslint`, the unit suites and `next build` pass                                                  |

`apps/web/tests/e2e/site-bento.spec.ts` drives S1–S9 over one route table.

Pages are built in parallel by group, against a frozen kit. One owner holds
the kit, the locale layout, routing and the shared stylesheet, and runs the
integrated validation (screenshots, e2e, build) once the groups land.

## 9. Delivery Gate

The antislop gate runs before delivery: Hard Gate, Purpose-Gate, Liveliness,
Craftsmanship. Each line is PASS or FAIL with evidence, and the click-through
of every interactive element is recorded. A report with a FAIL does not ship.
The report is docs/SITE_BENTO_GATE.md.

## 10. Second opinion

| Reviewer            | Scope                    | Date       | Outcome |
| ------------------- | ------------------------ | ---------- | ------- |
| codex (gpt-6-astra) | §3 kit, §4.2, §5 pages, §8 | 2026-10-07 | incorporated |
| codex               | §3.1 the locality request: the event, its cancel, a request during the session read | 2026-12-16 | incorporated |
