# The home's sheets under the opening

The home opens with the paper's reminder (docs/SITE_BENTO_LIVE.md §4) and
the film (docs/SITE_BENTO.md §4.3). Under them run five desks: the topics
on the table, the reader's town, how to take part, the score, and the live
map. This document sets each desk as a bento sheet in its own composition,
after the PillarCap wireframe's primitives, and is the target the build
answers to.

## 1. The problem

Each of the five desks is a page section of its own placed whole in a
`solo` sheet (`HomeDesks.tsx`), so the sheet frames a layout the kit does
not own:

| Desk | Section | What breaks the grid |
| ---- | ------- | -------------------- |
| `DeskTabs` | `consensus-desk` | a full viewport high (`100svh`), its own paper ground and tab bar on a heavy rule at the foot, absolute panels; the closed record leaves most of the sheet empty |
| `LocalityDesk` | `locality-desk` | its own grid, ground and heavy rules, a 74rem measure, a floating panel with a shadow |
| `HowToJoin` | `join` | a centred page section with its own rules, grid-paper parallax, a 64rem measure, blurred backdrop tiles |
| `ThesisChapters` + `BeatScoresStage` | `claim` | a full viewport high, cards placed absolutely; an unmeasured score prints a sample value stamped "demo", on real town names |
| `IsraelMapDesk` | `map-desk` | its own two-column grid, rules, a scrolling column, a docket with a shadow; an outline map beside empty paper |

In the wire print (docs/home-bento/site-wires/home.png) the five print as
empty boxes: no region is numbered, because none is a tile.

docs/SITE_BENTO.md §4.4 names each desk's composition; this document
draws them.

## 2. Method

**Reference.** PillarCap (`github.com/vedwet/PillarCap`), the wireframe
the opening's triptych follows (docs/HOME_BENTO_STUDY.md §2.1). It carries
no licence, so it is used for composition only: no code, artwork, copy or
figures. Its thirteen primitives are the vocabulary each sheet is drawn
in:

| P  | Primitive |
| -- | --------- |
| 1  | top bar: wordmark and a menu pill |
| 2  | headline with a stressed chip, standfirst |
| 3  | primary and secondary action |
| 4  | promo strip with a pager |
| 5  | hero media filling its region |
| 6  | tabs cut into a notch |
| 7  | hotspots: a pin and a label |
| 8  | proof card: one counted figure and its link |
| 9  | values card: link pills |
| 10 | search row: a field and its go |
| 11 | plans list: rows of pill, side value and arrow, the first expanded |
| 12 | chart: five bars |
| 13 | orbit: a figure ring with labels on its arc |

**One table.** `docs/home-bento/sheet-wires/sheets.json` holds every sheet:
its section, its composition, and its regions, each with its grid area,
its tile kind, its number in the wire print, the primitive it follows and
what it carries. Three things read it:

- `apps/web/scripts/design/sheet-wires.mjs` draws the annotated wireframe
  (`docs/home-bento/sheet-wires/index.html`, captured at 1440 and 390),
  taking each composition's areas and tracks from the kit's own stylesheet
  (`Bento.module.css`). Its geometry approximates the kit's (a row the kit
  sizes by content is drawn at a floor); the areas, kinds, notches and
  numbers are exact, and those are what the oracle checks.
- `apps/web/tests/e2e/home-sheets.spec.ts` holds the home to it (§6).
- This document, which states what the table does not: the reads, the
  behaviour each desk keeps, and the rules.

A region's number is its place in reading order. Under 60rem a sheet
releases its areas and its tiles stack in DOM order
(docs/HOME_BENTO_STUDY.md §2.3), so a sheet renders its tiles in their
numbers' order (the mosaic's a, d, b, e, c, f), and a notch stays inside
its host tile.

**The kit owns the look.** A desk keeps its reads, its state and its
behaviour, and loses its page chrome: no viewport height, ground, rule,
measure, shadow or grid of its own. Its parts are tiles and notches of
one `Sheet`; a client desk renders that sheet itself, so its state spans
its tiles without a provider.

## 3. The sheets

The running order and its compositions; no two neighbours share one:

| # | Section | Composition | Status |
| - | ------- | ----------- | ------ |
| 1 | `opening` | `triptych` | unchanged |
| 2 | `film` | `notch` | unchanged |
| 3 | `consensus-desk` | `ribbon` | recomposed |
| 4 | `locality-desk` | `split` | recomposed |
| 5 | `join` | `mosaic` | recomposed |
| 6 | `claim` | `column` | recomposed |
| 7 | `map-desk` | `notch` | recomposed |

### 3.1 `consensus-desk`: `ribbon`

The town's desk and the Knesset's as two scopes of one sheet.

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | head | bare | 2 | the kicker; a headline that states the record as it is (open now, or no vote open and how the latest closed), the state as its stressed chip; the standfirst |
| 2 | ctrl | paper | 6 | the scope tabs, each with its open count, as the keyboard tablist the desk has |
| 3 | wide | paper | 11 | with topics open, the desk's stream, each topic opening its ballot as today; with none, the scope's latest closures as rows (state, town, closed date, its record), the first expanded |
| 4 | note | spot | 8 | the scope's closed record, counted, and the link to all of it |
| 5 | media | media | 5, 7 | the scope's plate as a riso field (the vote plate for councils, the Knesset plate for government), the three newest entries' towns as hotspots to their towns |

**Scopes.** The active tab chooses what tiles 1 and 3 to 5 print. Both
scopes are read on the server (`activeVotes`, `latestClosures`,
`closedRecordPage`, and through the desks the Knesset rankings and the
card art) and passed to the client sheet as rendered nodes, one per scope
and tile. The wide tile keeps both scopes' panels mounted, stacked in one
cell (the kit's scopes): the active one shown, the inactive one hidden by
visibility and `inert`, each inside its `DeskPanelActiveContext`, so a
carousel keeps its measurements and position across a switch. That panel
is the tab's `tabpanel` and the one id its `aria-controls` names:
`desk-panel-local`, and `knesset-desk` for the national scope, which
carries `data-section="knesset-desk"`; each panel takes focus from its tab
(`tabIndex` 0), so an edition with nothing focusable in it is still
reached. The head, the note and the media
hold nothing that measures itself, so they print the active scope's node
only. The local scope is whatever `localPanelFor` picks; under a feature
gate that panel always prints, and the shipping desk leads with the
record when nothing is open. The first render is the local scope; the
`#knesset-desk` hash applies in an effect. The tablist keeps the desk's
keyboard (one roving-tab hook, `useDeskTabs`, shared with `DeskTabs`).
The sheet's root keeps `id="consensus-desk"` and
`data-section="consensus-desk"`.

**What a scope prints.** Its tally (`home/desk-sheet.ts`): the votes open
(the Knesset's are national, every other authority's local), the latest
closures, and the closed count, each edition from its own read: the
councils' summed from the closed towns (which leave the Knesset out), the
government's the Knesset's closed total. A count is never derived by
subtracting two totals cached apart, and a failed read withholds it. The headline states it: so many open now, or nothing open
and the latest closure's state as the stressed chip; an unread ledger
says it could not be read. With nothing open the wide tile prints the
latest closures as plan rows (title, state, the first expanded with its
town, its day and its ballots), each opening its vote. The note counts
the closed record and links to all of it (the archive for the councils,
the Knesset agenda for the government). The media prints the scope's
plate (the vote plate for the councils, the Knesset plate for the
government) with the towns of the newest entries as hotspot links, at
most three, the Knesset not being a town.

**The stream in a tile.** The open stream (`DeskStream`, its carousel)
keeps to its tile: the wide tile sets `--np-desk-bleed: 0`, so the river
does not bleed to the viewport's edges, and the nav and tab offsets the
track subtracts are zero, since the sheet is not a viewport frame; the
track keeps its own floor. The ballot and sign-in dialogs are unchanged. The ribbon's media
row has the kit's media floor, so the head row is at least that tall.

### 3.2 `locality-desk`: `split`

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | text | bare | 2 | kicker, headline, standfirst (or the settled face's) |
| 2 | slab | media | 5 | the local route plate as a riso field |
| 3 | slab notch, top-center | notch | 10 | the town field, the towns list, open the board |
| 4 | a | spot | 3 | locate me and the privacy line; the confirm face (is it X, yes or no) and the settled face (your board, change, the whole country) |
| 5 | b | paper | 9 | the largest towns as pills (the reader's own left out), in every face; the quiet way out: cancel while changing, otherwise the whole country |

The desk's modes, its storage, the locality event, geolocation and the
matching are unchanged, and one state machine drives every tile. The ask
face carries the field (in the notch) and the locate; the confirm face,
its yes and no; the settled face, the board and the change. A face's
controls are rendered only in that face; the picks are the one control
of every face, the direct way to name a town, and a busy locate disables
them with the field. The first render is the asking face; the stored
town applies in an effect. The search notch is the kit's search row (P10:
the field gives way and the go keeps its width, so the row never wraps)
in a top-center notch bounded by its tile; the towns list is the native
datalist, so no menu of its own overflows the plate. The plate is the
council plate, with the gallery's own alt. `data-locality-gate` and
`data-nav-reveal` stay on the sheet's root.

### 3.3 `join`: `mosaic`

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | head | bare | 2 | kicker, headline, standfirst |
| 2, 4, 6 | a, b, c | media | 7 | each route's plate (`public/press/routes/`) as a riso field, its index as the hotspot |
| 3, 5, 7 | d, e, f | paper | 9 | each route: its name, its body, the link that names its action |
| 8 | tall | ink | 3, 8 | the residents registered so far, counted (`bentoFigures`, the opening's read, withheld when unread), and what they signed up for; sign up and vote; what is Taruu |

A server sheet with no state and no fetch of its own: the count is the
opening's memoised read. Each plate's index is a `Hotspot` (P7, a pin
and its label at a logical corner, print rather than a control), and the
plate is decorative, since the card beside it names the route and holds
its one link. Each card closes on an `Actions` row, which stands at the
tile's foot, so the three calls line up whatever their copy's length.

### 3.4 `claim`: `column`

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | head | bare | 2, 3 | kicker, the claim as the headline, its door (the reader's town, or the Knesset) |
| 2 | strip | paper | 12 | the house's score on the five axes its read carries (`governmentStats`): the overall, the two it rests on (representation, trust), then the public's context (engagement, agreement); each a column run from zero, or an empty track under the unmeasured word |
| 3 | foot | paper | 11 | the busiest authorities (`municipalityCivicStats`, most open topics, then most residents, the Knesset excluded): town, its score or unmeasured, the first row's open topics |
| 4 | tall | media | 5, 8, 13 | the Knesset plate as a riso field; set into it as a glass inset, the house's evidence on an arc: items matched, items agreed, ballots counted |

**No sample value.** An unmeasured score prints as unmeasured, never as a
demonstration value, and with no authority read no town is named; a read
that fails says so in its tile. The sheet's selections are pure
(`apps/web/src/components/press/home/score-sheet.ts`: `houseAxes`,
`busiestAuthorities`), and it prints through three kit parts:
`ScoreColumns` (P12 on the signed scale, the profiles' track geometry),
`PlanList` (P11, one link per row) and `Inset` (P8, a glass card set into
a media tile at a logical corner, `data-at`, never `data-corner`, which
names notches). The composer's full card set
(`packages/civic/src/press/score-cards.ts`), with its stamped
demonstration, stays as the diffusion canvas uses it (§7).
`data-thesis-metric` stays on the figures.

### 3.5 `map-desk`: `notch`

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | slab | media | 5 | the country with each open topic pinned at its town; pan and zoom |
| 2 | slab notch, top-end | notch | 10 | zoom in, out, reset |
| 3 | slab notch, bottom-start | notch | 2 | kicker and headline |
| 4 | a | spot | 8 | residents registered, open topics, towns with one; ballots once any were cast |
| 5 | b | paper | 11 | the chosen town's docket: its open topics with their ballots, its desk; with none open, the sentence that says so and the call to open the first ballot |
| 6 | c | paper | 9 | how to read the map, the towns with an open topic as pills with their counts, and the legend |

One read as today (`mapReadings`); a ledger that could not be read
reaches the sheet as null and each tile says so, never an empty country.
The client keeps its town, the locality it follows, and its gestures,
with their pointer capture, cancellation and wheel escape. The slab is
a stage tile (`stageTileClass`): its notches leave the absolute corner
and join the tile's flow, a row above the stage and a row below, so the
country is inset by exactly their size and no control or title covers a
pin; they sit outside the drawing that takes the gestures. The figures
count through the kit's `CountUp`; the docket's topics carry no address
of their own, so its rows are printed (`PlanList` without `href`) and the
town's desk is the one way on. The selections are pure
(`home/map-sheet.ts`: `mapFigures`, `docketRows`).

## 4. Rules

- Every figure comes from a read or is withheld (docs/SITE_BENTO_LIVE.md
  §2); a failed read prints that it could not be read in its tile.
- Every link names its action and is built by `navHref`.
- A tile carries `data-area`, so the wire print, the tests and the
  wireframe name the same region.
- A client desk's first render does not depend on the browser: storage,
  the hash and position apply in effects.
- No horizontal scroll at 390 px; nothing clipped.
- A signed score prints through `ScoreText` (`<bdi>`), so a Hebrew line
  keeps its sign before its digits.
- A plate whose tile beside it names what it shows is decorative: an
  empty `alt` takes the field out of the accessibility tree, as on an
  `<img>`.
- A tile's calls sit in the kit's `Actions` row; a row that closes its
  tile stands at the tile's foot.
- A media tile the reader works (pans, zooms) is a stage tile: its
  notches take room from the stage instead of covering it.
- A notch is bounded by its tile: a top-center notch is centred by its
  margins across the whole tile and stops a fillet short of each side.
- The runtime hooks stay where they are read: `data-section`
  (analytics, the canvas census), `data-locality-gate` (the GeoGate),
  `data-nav-reveal` (the masthead), `data-thesis-metric` (the intro),
  `#knesset-desk`.

## 5. Order of work

One sheet per commit, each verified at 1440 and 390 and in the wire
print, after the contract they answer to:

0. `data-area` on `Tile`, and the oracle (§6).
1. `claim`: the sample values are live on the home today. Done (547d7e4).
2. `join`: a server sheet with no state. Done (0602f7f).
3. `map-desk`: one client desk, one read. Done (ccb3002).
4. `locality-desk`: one client desk, four faces. Done (56fb8b4).
5. `consensus-desk`: two scopes, the open stream and its ballots. Done (c126d4f).

The site's wire capture is rerun on the five sheets (docs/SITE_BENTO.md
§7, at d529720). The film's captures, which show the desks, are retaken
next.

## 6. Acceptance

`apps/web/tests/e2e/home-sheets.spec.ts`, reading `sheets.json`:

| #  | Check |
| -- | ----- |
| H1 | The home's sheets follow the table's order and compositions |
| H2 | Each recomposed sheet's tiles carry exactly the table's areas and kinds, and its notches the table's host, corner and number; in the wire print each shows its number |
| H3 | At 390 px no sheet overflows, nothing is clipped inside a tile, and the tiles stack in the table's reading order |
| H4 | No figure on the home is stamped as a demonstration |
| H5 | The runtime hooks of §4 work: the sections analytics observes are found, `#knesset-desk` opens the national scope (its panel shown and not inert), the editions answer the tabs keyboard and the hidden one is inert, the locality desk stands the gate down |
| H6 | What the live record cannot show today (open topics, a failed read, measured scores, each locality face) is held by unit tests of the pure parts and the desks' own states |

## 7. Open questions

- The map desk draws the country a second time, after the opening's
  hero. It stays as the index of towns with an open topic; whether the
  opening's map should take its docket instead is the owner's call.
- The film is cut from captures of the desks as they print today; it is
  retaken once the sheets land (§5).
- The diffusion canvas prints the score chapter from `scoreCards`, whose
  unmeasured cards carry a stamped demonstration value on the busiest
  towns' names. Whether the canvas drops it too is decided on the
  canvas's own branch.
- The councils' stream keeps the dial's selection as an index into the
  river; when the reader's locality re-orders the river, the dial can name
  a different town than the one chosen. Holding the chosen town instead is
  a change to `ConsensusDeskClient`, outside the sheets.
- The intro's stages (`CinematicIntro/stages/`: the mandate stage, the
  opening mandate sheet, `MandateSheet`) have no reader on the site. The
  mandate is legacy content the owner asked back; whether it returns as
  a sheet of its own or the tree goes is the owner's call.

## 8. Second opinion

| Reviewer | Scope | Date | Status |
| -------- | ----- | ---- | ------ |
| codex (gpt-6-astra) | §2 the table and its drawing, §3 each sheet's regions, scopes and behaviour, §5 order, §6 acceptance | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3.1 the consensus sheet: scopes, tablist and panels, per-edition tallies, the stream in a tile | 2026-10-08 | incorporated |
