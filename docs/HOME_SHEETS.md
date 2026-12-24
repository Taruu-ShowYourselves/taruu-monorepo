# The home's sheets under the opening

The home prints its running order (`RUNNING_ORDERS.home`,
docs/HOME_COMPOSER.md): under the hero and the vote desk, three of the
thesis's claims, each a band of its own (docs/HOME_VOTE_DESK.md "The
claims"), and the account's ask beside the app.
The bento studies print five desks
under their openings: the topics on the table, the reader's town, how to
take part, the score, and the live map. This document sets each desk, and
the board, as a bento sheet in its own composition, after the PillarCap
wireframe's primitives, and is the target the build answers to.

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
figures. Its thirteen primitives, and four the site adds after it, are
the vocabulary each sheet is drawn in:

| P  | Primitive |
| -- | --------- |
| 1  | top bar: wordmark and a menu pill |
| 2  | headline in one ink, its figures in the figure role; standfirst |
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
| 14 | rail: cards dragged sideways, the last cut at the edge; drag (large cards) or mid-drag (mid cards) |
| 15 | live clock: the reading's time and how often it is read |
| 16 | round action: one arrow button seated in a notch |
| 17 | spotlight: one card at the centre with all its data, the others stepping back to each side, standing on a plate; a scroll-snap row on a phone |

The rail follows the reel's pager row (`docs/home-bento/wires/wire-04`),
the round action its corner buttons (`wire-05`); the live clock and the
spotlight (docs/HOME_SPOTLIGHT.md) are the site's own.

**The pill mark is retired.** A headline prints in one ink: a stressed
run in its copy reads as the words around it, and a figure in it prints
in the figure role (tabular digits, `FigureLine`), never as a word on a
tinted pill (docs/HOME_SPOTLIGHT.md §4).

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
- `apps/web/tests/e2e/home-sheets.spec.ts` holds each sheet to it where
  it prints: the home's in the home's running order, a sheet the home
  does not print on the first page that does, and a sheet no page prints
  on the composer's preview of it alone (§6).
- This document, which states what the table does not: the reads, the
  behaviour each desk keeps, and the rules.

A row marked `proposed` is a sheet drawn for review before the kit has
its composition. It carries its block in the kit's own syntax (`grid`:
columns, rows, areas and any floor), which moves into `Bento.module.css`
when the sheet is built; the oracle skips it, and the drawing also
captures it on its own (`proposed-<section>-<width>.png`). A composition
whose block sets a floor (`min-block-size`) is drawn at that floor as
the kit sets it, from the kit's tokens and the stage's and the block's
own properties, at the capture's 1440 by 900 screen, with the first
screen's fold. A notch is drawn as the kit cuts it: the sheet's paper,
the tile's edge along its inner sides, and a fillet where it meets each
edge. A region marked `stage` is the kit's stage tile
(`stageTileClass`): its notches sit in its flow, a row above its content
and a row below, on the sheet's own columns (subgrid), and a notch with a
`fill` takes the column of that track, so its edge is the track's line.
A row marked `cutsInFlow` takes its other tiles' notches into their flow
at their corners at every width, as its block does in the kit. A row
names its `piece` where the running order's id is not its census name
(the openings' `opening-spotlight`, `opening-triptych` and
`opening-notch`). The drawing collapses at the kit's own width, read from
its stylesheet.

Every piece a running order prints has exactly one row. A piece that
prints no bento sheet - the vote desk (`opening-desk`) and the four
claims (`thesis`) - has a row marked `"sheet": false`: its section, its
piece where the id differs, and a label, with no composition or regions.
The drawing leaves it out, and the oracle holds it only to the page's
one rule for every piece: one `section` under `main[data-page]`, so a
sheet's place on the page is its place in the running order (§6).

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

The home's running order and its compositions; no two neighbours share
one:

| # | Section | Composition | Status |
| - | ------- | ----------- | ------ |
| 1 | `opening-hero` | `solo` | built: the reminder beside the two leading ballots in their chambers (docs/HOME_VOTE_DESK.md §2) |
| 2 | `opening` (`opening-desk`) | no sheet (`"sheet": false`) | the vote desk, a plain section (docs/HOME_VOTE_DESK.md §2) |
| 3 | `claim-listen` | no sheet (`"sheet": false`) | we listen: the phrases and the town map (docs/HOME_CANVAS_BUILD.md §4.3) |
| 4 | `claim` (`claim-score`) | no sheet (`"sheet": false`) | the score; the home's `claim` census section (docs/HOME_CANVAS_BUILD.md §4.4) |
| 5 | `people` | no sheet (`"sheet": false`) | the seam, then who represents you (docs/HOME_CANVAS_BUILD.md §4.5) |
| 6 | `app-join` | `solo` | the closing bookend beside the app (docs/HOME_CANVAS_BUILD.md §4.6) |

The listening, score and people sections are no bento sheets: each is a band of its own under the
desk. The civic majority (`claim-majority`) stays a piece the composer offers and prints on no page.
The live map (§3.5) and the score sheet (§3.4) print on the bento study. The
spotlight opening (`opening-spotlight`, docs/HOME_SPOTLIGHT.md §3.1), the
national board (§3.6) and the standing chapters (`thesis`, §3.7) print on
no page; the composer offers all three.

The bento studies print the desks under their own openings, in this
order; the film prints on no page, and the composer can place it:

| # | Section | Composition | Status |
| - | ------- | ----------- | ------ |
| 1 | `opening` (`opening-triptych`, `opening-notch`) | `triptych`, `notch` | triptych unchanged; notch recomposed (the live booth) |
| 2 | `consensus-desk` | `ribbon` | recomposed |
| 3 | `locality-desk` | `split` | recomposed |
| 4 | `join` | `mosaic` | recomposed |
| 5 | `claim` | `column` | recomposed |
| 6 | `map-desk` | `notch` | recomposed |
| · | `film` | `notch` | unchanged, on no page |

### 3.1 `consensus-desk`: `ribbon`

The town's desk and the Knesset's as two scopes of one sheet.

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | head | bare | 2 | the kicker; a headline that states the record as it is (open now, or no vote open and how the latest closed), the state stressed in one ink; the standfirst |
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
and the latest closure's state stressed in one ink; an unread ledger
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

### 3.6 `national-board`: `board`

The national status board (לוח מצב ארצי): the country's live reading as
one sheet one and a half screens tall, the state-wide record over the
municipal one. Each band is a slab with pockets cut into it beside a
head and a readout, and every town on the ledger runs on a drag rail at
the foot. The slabs mirror, the national on the end side and the
municipal on the start, so the sheet reads as a zigzag down the shared
tracks; each pocket that holds a rail takes the hero track, so its inner
edge is the line between the sheet's body and its side.

The grid, in the kit's syntax: columns `var(--bento-col-lead)
minmax(0, 1fr) var(--bento-col-side)`; rows `auto minmax(0, 1fr) auto
minmax(0, 1.2fr) auto`; areas `'nhead nslab nslab' 'nfig nslab nslab'
'mslab mslab mhead' 'mslab mslab mfig' 'mrail mrail mrail'`. Its height
is a floor of `--bento-board-span` (1.5) times the opening's own floor,
the screen less the chrome above, so it grows with what it holds. The
wire draws it at that floor on a 1440 by 900 screen (1,146 px), with the
fold at one floor.

| # | Area | Kind | P | Carries |
| - | ---- | ---- | - | ------- |
| 1 | nhead | bare | 2 | state-wide: the kicker; the headline states the country as the reading has it, N votes open, or nothing open with the latest closure's state stressed in one ink; the standfirst names what is read and how often |
| 2 | nslab | media | 5 | the Knesset plate as a riso field; a stage tile, its pockets in its flow |
| 3 | nslab notch, top-end | notch | 15 | the live clock: the time of the ledger's reading (Israel time), read every 30 s; it vouches for the ledger's figures only, and prints the last reading's time as such when a poll fails |
| 4 | nslab notch, bottom-start | notch | 14 | mid-drag: the Knesset's latest closures (state pill, title, closed date, ballots), the consensus desk's own read of six; its kicker counts the house's closed votes |
| 5 | nfig | spot | 8 | Knesset votes open and closed, Knesset items followed (live), items matched to a vote and agreed; the edition of the rest |
| 6 | nfig notch, bottom-end | notch | 16 | the round action into the Knesset desk |
| 7 | mhead | bare | 2 | municipal: the kicker; the headline counts the towns heard from this week and the week's topics, its figures in the figure role; the standfirst |
| 8 | mslab | media | 5 | the council plate as a riso field; a stage tile, as the Knesset's |
| 9 | mslab notch, top-start | notch | 6 | the town rail's order: its states as pressed pills, each counting the towns that hold it (heard and closed over the ledger's 30 days, open now) |
| 10 | mslab notch, bottom-end | notch | 14 | mid-drag: the dispatch, the newest heard topics as the record's heard cards (the day heard, town, category, title, summary, and the discussion's comments and reactions) |
| 11 | mfig | paper | 8 | council votes open and closed; live, topics heard in all, towns heard this week, public groups watched; the edition of the rest; the way to every authority |
| 12 | mrail | paper | 14 | drag: every town the ledger holds over its 30 days as a large card, in the chosen state's order: its name, heard and closed in the window and open now as dot meters, its score or unmeasured, the arrow to its board |
| 13 | mrail notch, top-center | notch | 14 | the rail's keys and its count: previous, the towns it holds and their window, next |

Every figure is a read the home already makes, React-cached, so the
board adds no query:

- `ledger()`, the chrome's one live reading (`LiveLedger`, polled every
  30 s), which the sheet adopts: the readout (topics heard this week and
  in all, towns heard this week, Knesset items followed, groups
  watched); the towns, each with what it holds heard and closed over the
  ledger's 30 days (`LEDGER.mapDays`, the closed record's window) and
  open now; and the dispatch, the newest heard topics.
- `activeVotes()` through `openByScope` for each scope's open count;
  `closedRecordPage(KNESSET_SCOPE, 0, 1)` for the house's closed count and
  the `closedTowns` sum for the councils', as the consensus desk counts
  them.
- `latestClosures('national', RECORD_DESK.closures)` for the Knesset
  rail: the consensus desk's own read of six, the same cached call,
  sliced if the rail prints fewer. `governmentStats()` for matched and
  agreed, and `municipalityCivicStatsRead()` for each town card's score.

Two kinds of figure share the sheet, and each says which it is. The
ledger's (its figures in the readouts, the towns, the dispatch) are
live: they change with each poll, each such figure in a readout carries
the live dot and says "updates live" to a screen reader, and the clock
prints the time of the reading they came from. The rest (each scope's
counts, the Knesset rail, matched and agreed, the scores) are the page's
edition: printed with the page from the record's shared readings, which
refresh on their own windows (30 s for the open votes, 300 s for the
closed record), so such a figure can be older than the page. Each
readout says so under its figures with the edition's hour (מהדורת 17:29,
"the 17:29 edition"), a fact about the page rather than a claim that its
figures are current; the clock never vouches for a figure it did not
read. A failed poll keeps the last reading and says so: the hold
(`LiveLedger`) carries whether its last poll failed, and the clock then
prints the last reading's time as the last reading, never as now.

The record as read on 2026-10-21 holds nothing open: 2,452 closures in
all (58 Knesset, 2,394 council), each closed with no ballot; 3,057
topics heard in all, 318 of them this week from 44 towns; over the
ledger's 30 days, 79 towns on the ledger, 72 heard and 34 with a
closure; 58 Knesset items followed and 7,754 public groups watched. So
the national headline leads with the record and the latest closure's
state, the Knesset rail prints closures as closed without an answer,
the dispatch prints topics as heard, and the town rail opens on the
heard tab until a town has an open topic.

Construction. Each slab is the kit's stage tile on a column subgrid
(`stageTileClass` with `stageTracksClass`): its pockets sit in its
flow, a row above the plate and a row below, and a pocket that holds a
rail (a `Notch` marked `fill`) takes the column of the hero track, so
its edge is the track's own line, gap included, and a pocket whose
content wraps grows its slab instead of clipping. A pocket is a column,
its kicker over its rail, held a gap clear of the plate on its inner
sides, and the plate prints under the whole slab, so the pockets read as
cut into the print. A cut keeps its corner and its fillets, and is the
sheet's paper, so what it holds is set in the sheet's ink whatever its
tile's kind; only the rail's own viewport clips, never the cut, which
would clip its fillets away. The board's other cuts (the readout's round
action, the town rail's keys) join their tiles' flow at their corners at
every width, so no cut covers the figures or the cards beside it. The
kit's `.board` block takes the grid above.

The rail. Both sizes are one new kit part, `Rail` (`drag`, `mid`), on
the desk's Embla mechanics (`embla-carousel-react` and the sideways
wheel, read at the desk's own detents, which move from `DeskCarousel`
into `sidewaysWheel.ts` so both read one table) but not `DeskCarousel`
itself, whose track is a multirow river at least 32rem wide; no card on
a rail takes the pointer, so it needs no drag lock. A rail is one row of
its size's cards, bounded by its tile, and the last card cut at the
tile's edge is the sign that there is more. Its keys move it one card
and keep the focus, so a key can be pressed again (the APG carousel
pattern), and a key that reaches its end hands the focus to the other;
from a card, the arrow keys move the focus one card along and the rail
with it, Home and End to its ends. A new reading or a reorder keeps the
focus on the card that held it, by its town or its topic, and keeps that
card in view wherever the order moved it. Under reduced motion a rail
keeps no drift, its keys jump instead of scrolling, and a release
settles on the nearest card with no throw. It keeps `touch-action: pan-y
pinch-zoom`, a vertical wheel scrolls the page, and no rail holds
another sideways scroller.

The order control sorts the town rail by the chosen state, most first,
then by the other states and the town's name; a state no town holds
prints its zero and is not opened first. It orders one list rather than
switch panels, so it is a group of pressed buttons, not a tablist. On
each new reading the ledger's figures count to their new values
(`CountUp`) and the clock moves. A rail whose read is empty says so in
its pocket, and a failed read says it could not be read: never a
placeholder card. A printed figure whose read failed prints "not read"
in its place, and its tile says once that the record could not be read;
when the scores cannot be read, the town rail's tile says so once and
its cards print no score.

Under 60rem the sheet releases its areas and the tiles stack in their
numbers' order. A slab keeps its pockets a row above and a row below its
plate, and the plate keeps the media tile's floor (`--bento-media-min`,
the stage tile's rule for a plate); a pocket spans the one track less a
fillet, so it still turns at its corner. Each rail swipes at the phone's
width, its last card cut at the edge.

The parts, by the layer that owns each:

- The kit (`components/press/bento`): the `board` composition in
  `Sheet`'s list and its areas, and its block in `Bento.module.css`
  with its floor, `--bento-board-span` times the opening's floor
  (`--bento-opening-floor`, the one token the opening's own floor reads
  too); the stage tile's subgrid form (`stageTracksClass`), in which a
  `Notch` marked `fill` takes the track at its corner, and its plate
  and pocket rules; `Rail` and `RailKeys`, with the snap a release
  settles on (`snaps.ts`) and the card detents both carousels read
  (`CARD_DETENTS` in `sidewaysWheel.ts`); `Readout`, the readout the
  opening and the board both print, a live figure marked; `TownTallyCard`
  and its `DotMeter`; and `RoundAction`, the round action a cut holds.
- The ledger (`home/LiveLedger.tsx`): the hold carries whether its last
  poll failed (`useLedgerFailed`), and `LedgerClock` prints the
  reading's time, or the last reading's as the last reading.
- The pure parts (`@sync/civic/press/national-board.ts`, unit-tested):
  each state's count of towns, the state the rail opens on, the towns in
  a state's order, each state's most, and a meter's lit dots at
  `NATIONAL_BOARD.meterDots`; and the municipal half's anchor
  (`MUNICIPAL_ANCHOR`), which the half's head carries (`Tile`'s `id`).
- The copy (`@sync/civic/press/NationalBoard.copy.ts`, both editions;
  the clock's words beside the ledger's, in `Ledger.copy.ts`).
- The sheet: `home/NationalBoard.tsx` on the server makes the reads,
  prints the edition's figures and the Knesset rail's cards, and lays
  the ledger's reading into the chrome's hold; `home/NationalBoardSheet.tsx`
  on the client holds the order control, the ledger's live parts and
  the rails.
- The table: `national-board` in `HOME_PIECES` and the renderer's
  pieces, named in `Compose.copy.ts`, second in `RUNNING_ORDERS.home`,
  after the opening, where the owner placed it from the composer. Its
  root marks its census section, `national-board` (`SECTIONS_OF`); the
  canvas has no sheet for it yet, so A7 reports it missing there until
  the canvas has one.
- The wire table and the oracle: the row is marked `cutsInFlow` and
  holds no grid, the kit's block holding it; the drawing reads a
  composition's floor from its block, as the kit sets it. The oracle
  checks each sheet where it prints (§6), a row naming its piece where
  the piece's id is not its census name; H7 holds the pockets, the
  rails' focus and wheel, and the collapse.

### 3.7 `thesis`: the four claims, no sheet

The thesis's four claims as the production home printed them, on no page
of the running orders (the home prints three of its claims, each a band of its own,
docs/HOME_VOTE_DESK.md "The claims"); the composer alone offers
the piece (/how-it-works sets its own chapters): `ThesisChapters`
(`components/press/sections/`), one standing chapter per claim of
`THESIS_BEATS`, each claim in front of the part of the product that makes
it true, its door last (`CHAPTER_DOORS`). The piece (`HomeThesis`) holds
the four chapters in one section, so it is one section of the page like
every other piece; it is no bento sheet and has no composition.

| Chapter | Claim | Evidence behind it | Read |
| ------- | ----- | ------------------ | ---- |
| 1 | we listen | the top-engagement posts in Facebook's own chrome (`FacebookWall`) | on the client, from the ledger's scanned sources; a cold ledger fills from demonstration posts, stamped |
| 2 | the majority | the live river, drifting, washed back (`ConsensusDesk decorative drifting`) | `activeVotes`, the card art |
| 3 | the score | the score cards on the surveyed field (`BeatScoresStage`) | `governmentStats`, `municipalityCivicStats` through `scoreCards`; an unmeasured card prints its demonstration value, stamped |
| 4 | the court | the mandate sheet (`BeatMandateStage`) | `civicMandate`; an empty mandate prints its demonstration, stamped |

- Each chapter is a viewport high at least, its claim centred, its
  evidence a full-field layer behind it, inert and hidden from the
  accessibility tree. Under 1100 px the scores and the mandate, fields
  that need side gutters, set in flow under their claim (`stacked`), at
  BeatStages' own narrow width; the posts and the river stay scenery at
  every width.
- The entrance plays once on first sight (`Reveal`): the claim rises, its
  note after it, its door last, the evidence fading in behind; reduced
  motion prints it still.
- The chapters' stylesheet names only Uxy tokens (docs/DESIGN_TOKENS.md
  §11); the door's slab is `ChapterCta`'s own.
- It marks no census section (`SECTIONS_OF.thesis` is empty: `claim` is
  the score sheet's name) and holds the nav while on screen
  (`data-nav-reveal`, `hold`). It has no placeholder (`PENDING`): it
  prints once its evidence is read.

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
  `#knesset-desk`, and `#municipal-board` (`MUNICIPAL_ANCHOR`, the board's
  municipal half, where the Knesset page's way to the municipal topics
  lands).

## 5. Order of work

One sheet per commit, each verified at 1440 and 390 and in the wire
print, after the contract they answer to:

0. `data-area` on `Tile`, and the oracle (§6).
1. `claim`: the sample values are live on the home today. Done (547d7e4).
2. `join`: a server sheet with no state. Done (0602f7f).
3. `map-desk`: one client desk, one read. Done (ccb3002).
4. `locality-desk`: one client desk, four faces. Done (56fb8b4).
5. `consensus-desk`: two scopes, the open stream and its ballots. Done (c126d4f).
6. `national-board`: the board of §3.6, offered on the composer for the
   owner to place. Done (fb4d319).
7. The home's order: the owner's, from the composer, with each page's
   census marked from its order (`sectionsOf`). Done (2b144d2).
8. The opening: `opening-spotlight`, its row and its `spotlight`
   composition (docs/HOME_SPOTLIGHT.md §3.1: the notched opening, its slab
   a stage tile the spotlight stands on, its side column the head over the
   reminder), so the home prints `opening-spotlight`, `national-board`,
   `claim`, `map-desk`; the booth's `opening-notch` prints on the bento
   study, with the same plate and reminder.

The site's wire capture is rerun on the five sheets (docs/SITE_BENTO.md
§7, at d529720). The film's captures, which show the desks, are retaken
next.

## 6. Acceptance

`apps/web/tests/e2e/home-sheets.spec.ts`, reading `sheets.json`:

| #  | Check |
| -- | ----- |
| H1 | The home prints one section under `main[data-page]` per piece of its running order (`RUNNING_ORDERS.home`), and its sheets, the rows not marked `"sheet": false`, follow that order and the table's compositions |
| H2 | Each recomposed sheet's tiles carry exactly the table's areas and kinds, and its notches the table's host, corner and number; in the wire print each shows its number. A sheet is held where it prints: on the home in its order, on the first page that prints it when the home does not, and on the composer's preview of it alone when no page does, here and in H3 |
| H3 | At 390 px no sheet overflows, nothing is clipped inside a tile, and the tiles stack in the table's reading order |
| H4 | No figure on the home is stamped as a demonstration |
| H5 | The runtime hooks of §4 work: each page's `[data-section]` census is its running order's (`sectionsOf`), in order; where the tabbed desk prints, `#knesset-desk` opens the national scope (its panel shown and not inert) and the editions answer the tabs keyboard, the hidden one inert; where the locality desk prints, it stands the gate down |
| H6 | What the live record cannot show today (open topics, a failed read, measured scores, each locality face) is held by unit tests of the pure parts and the desks' own states |
| H7 | A sheet with pockets (§3.6): at 1440 each pocket inside its slab and on its track's line; a focused card's ring whole inside its pocket; a vertical wheel over a rail scrolls the page; the sheet whole just above the kit's collapse width and stacked just below it |

## 7. Open questions

- Whether the Knesset's and the councils' plates are the right fields
  for the board's slabs is the owner's call.
- The home does not print the locality desk, so a reader with no town is
  asked by the site's locality dialog as they move into a municipal scope
  (docs/SITE_BENTO.md §3.1), as on any page without the desk. Whether the
  home asks in its own flow again (the desk, or the board's town finder)
  is the owner's call.
- The canvas composes its own page (`HOME_SECTIONS`): the desks the home
  does not print, and no board. Whether it follows the home's running
  order (its page then `sectionsOf(RUNNING_ORDERS.home)`, its board sheet
  built) is decided on the canvas's branch; A7 reports the difference
  until then.

- On the triptych study the map desk draws the country a second time,
  after the opening's hero. It stays as the index of towns with an open topic; whether the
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
- The standing chapters (§3.7), on the composer alone, print the score
  chapter's and the mandate's demonstrations, stamped, wherever the house
  has no reading, and the listening chapter's demonstration posts on a cold
  ledger. The home's claims print none. Whether the piece is retired is the
  owner's call.
- The opening mandate sheet (`OpeningMandateSheet`) has no reader on the
  site; the mandate stage is read again by the four claims.

## 8. Second opinion

| Reviewer | Scope | Date | Status |
| -------- | ----- | ---- | ------ |
| codex (gpt-6-astra) | §2 the table and its drawing, §3 each sheet's regions, scopes and behaviour, §5 order, §6 acceptance | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3.1 the consensus sheet: scopes, tablist and panels, per-edition tallies, the stream in a tile | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3.6 the national board: its composition and pockets, its reads and their windows, the rail's drag, keys and motion, and the wire renderer's proposed rows | 2026-10-21 | incorporated |
| codex (gpt-6-astra) | §3.6 the board as built: the kit's parts, the live and edition figures and their failures, the rails' focus, the stage rules, the wire's floor and the oracle | 2026-10-21 | incorporated |
| codex (gpt-6-astra) | §3 and §6 the home's order: each piece's census sections, each page's census from its order, where each sheet is checked, the canvas's page | 2026-10-22 | incorporated |
