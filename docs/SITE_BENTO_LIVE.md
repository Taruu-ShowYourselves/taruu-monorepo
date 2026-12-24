# The live mechanism

docs/SITE_BENTO.md prints the site in one bento language. This document
sets what the site says with it: Taruu is the people's live mechanism. A
topic is heard in a town, opens as a vote, residents decide it, and the
majority is carried to the authority. The site shows that mechanism
working, on the real production record, as it happens.

## 1. What the site says

The first screen answers three questions in this order, from reads only.

1. **What is being heard now.** The topics residents raise, by town, as
   they arrive. Each is a discussed topic, not a vote, and is labelled so.
2. **What was put to a vote and how it ended.** Every vote, open or
   closed, with its outcome in plain words. Today every vote has closed
   without an answer; the site says exactly that.
3. **Where you come in.** Find your town's table and open its topics.

The brand line is the legacy thesis, `תראו להם מה אתם באמת רוצים`
("Show them what you really want"); the standfirst names the mechanism in
one sentence. Neither carries a figure. Every figure on the screen sits in
a live readout beside the text it supports.

## 2. The record rule

A surface shows what exists, labelled as what it is.

| State | Source | Label |
| ----- | ------ | ----- |
| Open | `status = 'active'` and `end_date` in the future | open, with its closing date |
| Closing | `status = 'active'` and `end_date` passed, before the lifecycle sweep | closed, being counted |
| Counting | `status = 'resolving'` | closed, being counted |
| Closed with ballots | ended or resolved, with participants | closed, with its tally; "decided" only when `resolution_status` records an outcome, and a tie prints as a tie |
| Closed without an answer | ended, resolving or resolved with no participants (`isUnanswered`) | closed without an answer; never "decided", never a result link |
| Heard | `discovery.topics`, its town resolved through `discovery.sources` (`type = 'municipality'`) | heard, with town, category, and the comments and reactions its discussion drew |

The state is one pure function over a vote row (`recordStateOf`, beside
`isUnanswered` in `packages/civic/src/living-consensus/closed.ts`), with a
unit test per row of this table. Participation alone never prints as a
majority or as the authority's answer.

- A read that succeeds and returns 0 prints 0; zero is exempt from the
  cohort floor. Withheld is reserved for a failed read or a count with
  0 < n < `MUNICIPALITY_MIN_COHORT`.
- A failed read is a failure, never an empty list or a zero. Reads that
  turn a failure into `[]` or 0 (`server/read/active-votes.ts`,
  `server/read/map-readings.ts`, the swallowing paths in
  `lib/supabase/db.ts`) return a `Result` instead.
- Heard topics print `title_he`, `summary`, `category`, `urgency`,
  `comments_count`, `reactions`, the town and the date. `evidence_excerpt`
  quotes residents' posts and is never printed. `sample_size` and
  `discussion_count` count the pipeline run that found the topic, shared
  by every topic of that run, so the read never selects them. Summaries are machine-written from public group
  discussion; the read drops, whole, any summary that carries a contact
  detail (an email, a phone number, a link, a handle). A sample of 30 was
  read by hand on 2026-10-08 for names of private people and held none;
  officials appear by role.
- Discovery topics carry no moderation flag: a heard topic can be taken
  off the site only by removing it upstream. A withdrawal flag is an open
  decision (§9).
- When nothing is open, a surface that leads with open votes leads with
  the record instead, under its true label. It never relabels a closed
  vote as open.
- A score rests on the evidence that measures it. An axis with no
  evidence is unmeasured, never its floor: a member's attendance is
  measured over the roll calls held while they held a seat
  (`knesset_roster_public`, migration `20261008000001`), so a minister
  without a seat is unmeasured, not absent. An overall score names the
  axes it rests on (`overallBasisOf`), on the member's plate and in the
  roster alike.

## 3. Reads

Existing reads carry the record; one read is new.

| Read | Change |
| ---- | ------ |
| `listVotes` (`/api/votes`, `server/infra/supabase/vote.repo.ts`) | reads a record (`scope`: municipal or national) and a phase (`phase`: scheduled, open or closed, mapped to statuses by `PHASE_STATUSES`), narrowed by `status` when both are given, so an incompatible pair reads nothing; paged by the shared contract's `limit` (at most 100) and `offset` over a stable order (`created_at`, `id`), with the exact `total`. /votes prints that total, never the length of a page |
| `getDecidedVotesWithOptionsPage` | paged to the end, filters `hidden_at`, applies the mandate's ballot floor in SQL, throws on failure |
| `closedBallots` / `/api/civic-record` | unchanged; valid on production since `votes.category` and `votes.opened_at` were migrated. It is a scope's 30-day record, not the archive; the archive reads `listVotes` |
| Knesset (`getKnessetItemsByVoteIds`, `houseMatchedVotes`, `memberMatchedVotes`) | unchanged |
| `server/read/open-record.ts` (new) | the open index and the open details (below), which every surface that prints open votes reads in place of the whole open record |
| `server/read/heard-topics.ts` (new) | server-only, service role, projects the fields in §2, paged, newest first, by town |
| `server/read/ledger.ts` (new, from the legacy CivicSignalMap reads) | one timestamped response that carries the readout (towns heard from, topics heard this week and in all, votes closed, Knesset items, sources watched), the map's classes and the newest dispatch page together, so figures, map and dispatch never disagree. Counts are `head` counts, never row scans. The server keeps it as a shared reading (below) for 30 s; the client polls `/api/ledger` every 30 s, pauses while the tab is hidden, and backs off on failure. One reading per page: the chrome holds it (`LiveLedger`, the only poller), a surface with a server reading adopts it and seeds it while it is empty, and a reading older than the one held never replaces it. The chrome's ticker, the foot's ballot-box flag, the page's figures and the events dialog all read it |

**Shared readings.** A public read that is the same for every reader
goes through `sharedRead` (`server/read/shared.ts`): Next's data cache,
on Workers the OpenNext incremental cache, keeps one reading per name and
arguments and refreshes it on its window from `RECORD_READ`. Open votes
refresh on the ledger's poll; the closed record (latest and most discussed
closures, the archive's pages, the closed towns, the mandate's decided
ballots) on the record's window. A window is a refresh interval, not a
bound on a reading's age: past it a request is served the reading while
one refresh runs, and only the first reading waits on the database. Only
raw rows are kept; a vote's state is derived from them at each render. A
load that fails is never kept, and a failed refresh leaves the reading
before it in place. A read shaped by its viewer (a ballot, a session,
eligibility) never goes through it. Each reading declares what its rows
are (`carries: 'vote'`) and is tagged by it; Next attaches that tag to
every page built on the reading. A moderation hide or unhide, once
written and before its audit row, refreshes every reading that carries
votes, and those pages, through that one tag (`refreshReadingsOf`); a
revalidation Next refuses is logged and never fails the moderation. The
refresh takes effect at the next request once production runs a tag
cache (docs/CACHE_PRODUCTION.md); until then the readings keep their
windows. A page that prints votes through a read of its own is outside
the tag and keeps its print to its own window (§8, 26).

**The open record.** What a reading holds is set by what the surfaces
print, never by how many votes are open. The open votes are read as two
shared readings in `server/read/open-record.ts`:

- **The open index** (`openIndex`): one row per open, unhidden vote,
  holding only what a count, a per-town aggregate or a ranking reads: its
  id, title, town and category; when it was raised and when it closes;
  its participants (`participant_count`) and its ballots (the sum of its
  options' tallies), kept apart; its source's comments and reactions,
  kept apart, or no source at all; and for a Knesset item its editorial
  hotness (`knesset_rankings.hotness`), or none. Every count and split,
  every per-town aggregate and every ranking reads the index through the
  rule it already has (`rankByPressure`, `compareVotes`, `hotnessOf`, the
  Knesset print run's editorial order), so a vote is chosen against every
  open vote before any detail is read. The index is never cut short: a
  cut would corrupt the counts and the rankings.
- **The open details** (`openDetails(ids)`): the description, options
  and source of the votes a surface prints, read for those ids alone. The
  ids are sorted and deduplicated before the cached read, so the same
  votes in another order are one entry, and the surface restores its own
  order. The read is chunked to the REST line budget and keeps only open,
  unhidden votes itself.

What a surface reads beside its printed votes (card art, Knesset items,
a Knesset ranking's evidence) it reads for those ids alone, and what it
sends to the browser it sends for those votes alone: a rank, a docket or
a count map never covers a vote the surface does not print. The bounds
are the surfaces' own: the booth's three; a desk's print run (the
consensus desk keeps every town's lead, so its run is the larger of its
cap and the number of towns with an open vote); a docket for each pin
the map draws; the mandate's standing votes, which grow with the votes
that clear its floor. A surface whose bound grows with the record pages
or loads on demand.

Both readings refresh on the ledger's poll (`RECORD_READ.openSeconds`)
and carry votes. They are eventually consistent: read at different
moments, the index can choose a vote the details no longer hold, closed
or hidden since, and it prints as one vote fewer, never as a vote that
could not be read; a vote's state is derived at the render from its row.
A takedown reaches both through one tag, at once only where a tag cache
runs (docs/CACHE_PRODUCTION.md). A change in a printed vote's option set
is read fresh, outside the cache: a page refresh would reread the cached
details, so the surface reads its printed votes' options directly.

The index row is a few numbers and short strings, so the index grows by a
small fixed amount per open vote and the details by the print counts.
Windows bound the open record only nominally (a reopening, a burst of
intake or a stalled lifecycle can grow it), so the index's serialized
size, pages and read time are measured, and the counts move to SQL
aggregates, or the index to a partition, before it nears the cache's
limit. Next's data cache refuses an entry over 2 MB of JSON when no custom
cache handler is set (`next dev`, `next start`; OpenNext's handler on
Workers has no such limit), and a refused refresh leaves the reading
before it in place. `sharedRead` measures what it is about to keep, in
the envelope Next serializes, and logs a reading over that limit with its
name and size.

**A page's own read.** What a page does with the read it is about is one
rule, `subjectOf` (`server/read/subject.ts`): not found is a 404; any
other failure throws at runtime, so a regeneration keeps the last good
print and a page with none answers through the locale's error boundary
with the read-failed notice; `next build`, which has no last good print
and may have no key (#39), prints that notice in the page. A panel of a
page prints that it could not be read, in its place.

### 3.1 Geography

One registry names every authority the site knows: its canonical name,
the spellings residents type, its kind, and one display point.
`MUNICIPALITY_GEO` in `packages/shared/src/constants/geo.ts` composes it.
The map projects the display point (`pointForMunicipality`), free text
resolves through names and aliases (`municipalityFromText`), and a
reader's position is matched to the nearest point
(`municipalityFromCoords`) as a suggestion the reader confirms, never as
proof of residence.

- **Population.** `MUNICIPALITIES`, the authorities the discovery fleet
  covers (cities, local councils, regional councils, industrial
  councils), each key kept as the seed spells it. A name absent from the
  registry is drawn nowhere, and a resident of an unlisted town is
  matched to a neighbour.
- **Source.** Wikidata (CC0): the authority's item and its coordinate
  location (P625), a representative point rather than a geometric
  centroid. A committed generator,
  `packages/shared/scripts/municipality-geo.mjs`, reads the keys from
  `MUNICIPALITIES`, queries Wikidata, and writes
  `packages/shared/src/constants/municipality-geo.data.ts`: per key, the
  point, the kind, the latest population (P1082, or its jurisdiction's),
  the item's QID and its revision, sorted by key, with the retrieval date
  in the header. It reruns when the seed changes, and retries the endpoint
  on a server error or a rate limit.
- **Matching.** An entry in the override table beside the generator
  (`municipality-qids.json`, name to QID or to an explicit "not placed"
  with its reason) wins. Otherwise a key must match exactly one item, by
  Hebrew label before alias, after normalisation (council prefixes,
  parentheticals, niqqud, geresh, hyphens and maqaf, doubled vav and
  yod), among items of a ranked class: the place itself (city, town,
  development town, local council in Israel) or the regional council;
  then an Israeli settlement, moshav, kibbutz or community settlement;
  then a city council organisation; then a generic settlement or
  village. A town is matched to the place before the organisation that
  runs it. An item that is only a generic settlement and also a ruin
  (archaeological site, ancient city, tell, depopulated or former
  village) is no candidate. At the best rank an item in Israel wins over
  a namesake that is not. No match or two matches fail the run, and the
  table is written whole or not at all. A point outside the seed's
  geography (Israel with the Golan and the West Bank) fails as
  implausible.
- **Several coordinates.** An item may state its place more than once,
  at different precisions. The most precise statement is the point, and
  the others must each lie nearer it than any other authority's point,
  so a position there resolves to the same authority whichever a source
  used; otherwise the run fails.
- **Dissolved and split authorities.** A key whose authority was
  dissolved or split (`אבו בסמה`, `חריש-קציר`) is resolved in the
  override table on purpose, to one successor's item or to "not placed",
  never silently.
- **Order.** The registry lists the largest first, by population, an
  unstated count last: the order the locality desk offers towns at a tap.
- **Position matching.** A regional or industrial council's point marks a
  seat, not where its residents live, and can sit beside a city it would
  then capture (שער הנגב's seat is 0.7 km from שדרות). Only a town answers
  a position (`answersPosition`); councils stay on the map and in text
  matching. Pilot registration stores a town from a position only after
  the reader confirms it. Matching a position against jurisdiction
  boundaries (point in polygon) is the later step.
- **Text matching.** A prefix resolves only when it is unique; the
  normaliser keeps a hyphen as a space.
- **Aliases.** Hand-curated in `geo.ts`, keyed by name, apart from the
  generated points.
- **Check.** A unit test asserts every key in `MUNICIPALITIES` is either
  placed, inside the seed's geography, or listed as not placed with a
  reason.

## 4. The hero

The home opens on the notched opening, in the order its owner chose in the
composer (2026-10-22): the wordmark and "הפנקס הציבורי" cut into a riso plate
of residents queueing at the square's voting board, the votes open now
counted beside it with the way to them, and the reminder with the standfirst
that says how a majority becomes a mandate. The national status board
follows it (docs/HOME_SHEETS.md §3.6).

The triptych opening sets the same reminder at a first screen's scale
(owner, 2026-10-08); it prints on `/bento/triptych`, for the composer to
place:

- **Lead.** The reminder, "אנחנו כאן כדי להזכיר לרשויות שהן בשירות
  הציבור" (`OPENING_COPY`), the standfirst that says how a majority becomes
  a mandate, the two actions, and the way into the authority search.
- **Hero.** The country printed in riso, every placeable town with an open
  topic marked on it (`mapReadings`), the four steps of the mechanism
  around it, and the count of registered residents with the way to join.
- **Side.** The newest votes, participation by authority, and the orbit of
  open votes, authorities and registered residents (`bentoFigures`).

The live ledger (its readout, its map of heard, closed and open towns, its
dispatch) prints where the record is the subject: the home's national status
board, /explore, /how-it-works and the chrome's ticker.

## 5. Radius and grid

**Radius.** One scale, derived rather than tuned, set on the stage:

- `--bento-radius` is a sheet's corner, and the bar's.
- A tile's corner is concentric with its sheet:
  `--bento-radius-tile: max(var(--bento-radius) - var(--bento-pad), var(--radius-sm))`.
- A surface inside a tile is concentric with the tile, and never under
  half the tile's corner:
  `--bento-radius-inner: max(var(--bento-radius-tile) - var(--bento-tile-pad), var(--bento-radius-tile) / 2)`.
- A card laid straight on a sheet or in a bare tile is a tile and takes
  the tile radius; a dialog is a sheet.
- Chips and filters are pills; actions and fields take `--bento-cut`; a
  notch's fillet is the tile radius it cuts.

Concentric corners hold only at the inset the subtraction uses; where a
floor applies, the corner is simply the floor.

**Grid.** The triptych's lead, hero and side keep their approved
proportion (1 : 1.25 : 1), named on the stage as fractions. From them the
stage derives two shared tracks, `--bento-col-lead` and
`--bento-col-side`, as a share of a sheet's content width. Every
composition takes its side column at `--bento-col-side` (the ribbon takes
its two leading columns at `--bento-col-lead`), so the line between a
sheet's body and its side runs straight down the page at every width. Every
track is `minmax(0, …)`, phones stack, and an opening grows with its
content. Tablet widths and long Hebrew lines are checked at every geometry
change.

## 6. Motion

One motion layer in the kit, each tool for its own job. Every animation
carries meaning (a new record arriving, a count changing, a step of the
mechanism). One reactive gate, `useMotionAllowed()` (reduced motion read
live, combined with `BentoStage`'s print), decides for all of them; when
it closes, running animations are cancelled and values render at their
final state without remounting.

| Tool | Job |
| ---- | --- |
| CSS transitions | hover, focus and state changes, at the tokens' durations and easings |
| CSS scroll-driven animation (a view timeline) | the tiles' reveal as they enter the viewport: opacity only, so no tile moves and no cut is redrawn; whole in the wire print, under reduced motion and where the browser has no view timeline |
| motion (framer-motion) | presence and layout: dispatch items entering, readouts re-ordering, dialogs |
| GSAP + ScrollTrigger (`@gsap/react` `useGSAP`) | scroll-driven narrative only, arriving with the mechanism's scroll story (backlog item 13), its first real requirement |
| anime.js v4 | numbers and marks, extending the riso field's existing use: count-ups (the kit's `CountUp`, the one count-up on the site; its lengths are the motion tokens, a first sight a scene and a new reading a swap, docs/UI_DELIGHT.md §5.3), map ring pulses, the "closed" stamp |

## 7. Components

`apps/web/src/components/uikit/` is the shadcn layer: Radix primitives
with `cn`. New components come through the shadcn CLI with
`components.json` aliased to `uikit`. Existing press-styled components
(`tabs`, `badge`, `card`) are extended, never regenerated, and every CLI
diff is reviewed. Portalled overlays mount inside the stage (a portal
container on `BentoStage`) so they keep its tokens and its wire print.
Components used:

- `Dialog`: the live events dashboard, opened by `#live-dashboard`.
- `Command`: the town finder in the bar.
- `Popover`: map towns.
- `Sheet`: the phone menu.
- `Tabs`, `ToggleGroup`: filters.
- `Badge`: state labels.
- `Tooltip`: figures' sources.

## 8. Backlog

One item per loop iteration, in order: correctness before geometry, a
static hero before motion. Each is verified (tsc, eslint, the unit tests
it touches, a look at 1440, a tablet width and 390, stage overflow at
390) and committed by pathspec. A change to the shared kit runs the
site acceptance at once; otherwise it runs every fifth iteration.

| # | Item | Layer | Status |
| - | ---- | ----- | ------ |
| 1 | Read contracts: `recordStateOf` with a test per state; active-votes and map-readings return failures; `listVotes` honours status nationwide, paged; the decided read paged and hidden-filtered; SITE_BENTO.md S6 follows the record rule | read | done: bd9c38b, 6645a22, 986fd53, 16d1fd7 |
| 2 | `heard-topics` and `ledger` reads (`/api/ledger`): summary contact check, head counts, 30 s cache, unit tests on the projection | read | done: 929c514 |
| 3 | Hero, static: brand line, standfirst, actions, readout, the map of heard / closed / open, the dispatch rail (§4) | home | done: f4c8f7a |
| 3a | Geography for every town (§3.1): the generator, the override table, the generated points with kinds and populations, `MUNICIPALITY_GEO` composed from them, councils out of position matching, unique-prefix text matching, the coverage test | data | done: d942327 |
| 3b | Pilot registration stores a town from a position only once the reader confirms it (§3.1) | data | done: 622db3e |
| 4 | Radius scale and shared tracks (§5) | kit | done: e1320b6 |
| 5 | Motion gate `useMotionAllowed`, the readout's count-up (anime), the dispatch's presence (motion), the ledger poll | kit | done: dac35b7 |
| 6 | Home record: latest closures, orbit measured zero, the desks' closed record | home | done: 954e698 |
| 7 | /votes/archive prints every closed vote, paged and narrowed by the URL, each stamped by the kit's RecordCard; the votes API carries each vote's `recordState` | civic | done: 8e62f7d |
| 7b | The /votes list and the town page's Closed tab print the kit's RecordCard from `recordState`, never a leading option on a vote nobody answered | civic | done: 657fea4 |
| 7c | /votes prints the edition's count from a read of the whole record, not the API's page of 100, and its closed filter leads to the archive; /government's "decided" rail counts decisions, not closures | civic | done: 738da88 |
| 8 | Heard topics on /feed and each town's Topics tab | civic | done: d7dc95f |
| 9 | Live events dashboard (`Dialog`, `#live-dashboard`, portal inside the stage) and the bar's live link | chrome | done: b795f6c |
| 10a | Town finder (`Command`) in the bar: every authority by name or the spelling residents type, opened by the bar's search or ⌘K / Ctrl+K, onward to its table | chrome | done: 1c0611e |
| 10b | Town cards (`Popover`) on the map: the town's newest heard topic, its last closure and its table; marks that do not crowd on a phone | chrome | done: 2749497 |
| 11a | /explore's opening prints the live ledger: the record's figures counting up, the ledger's map with its legend and town cards | civic | done: bf7c6dd |
| 11b | /explore's desks: what is heard and the most discussed closures where nothing is open, closed and heard counts per authority, the Knesset's closed record | civic | done: a8b7c36 |
| 11c | /explore's section index follows the reader (sticky, with its scrollspy) | civic | done: 9763896 |
| 12a | /knesset's last sittings as a closed day order, each item's public state beside the plenum's roll call | civic | done: 8c6404e |
| 12b | LiveVoteWidget's newest closure, and the launch date the copy still prints as future (About, WhatIsTaruu, coin, FAQ) | civic | done: f9eacb1 |
| 12c | /dashboard's town record: the town's latest closures beside its open ballots, and a failed read printed as one | civic | done: b525937 |
| 13 | The mechanism's five steps as a scroll story on /how-it-works (GSAP + ScrollTrigger) | explain | done: 80dc293 |
| 14 | The foot's socials; the ticker fed from the ledger; the bar's dateline and edition | chrome | done: 6608189 |
| 15 | /pitchdeck: the question scene, the thesis line, the municipal and Knesset evidence panels | explain | done: 0a4d635 |
| 16 | Remaining parity: store descriptions, the sign-in list, scroll reveals | pages | done: ae7e243 |
| 17 | Publishing: find the Cloudflare rule behind the ingest 403 (read-only) and propose the narrowest fix in docs/INGEST_PUBLISH.md | ops | done: ce27ff7 |
| 18 | Refresh docs/SITE_BENTO_GATE.md, re-render the film, `next build` in an isolated checkout | docs | done: d7a3cee |
| 19 | Server reads tell a failure from absence: `knessetRoster` and the other reads in `server/read/government.ts` that turn a failed RPC into an empty roster or `null` return the failure, so a member's page never answers 404 for a read that failed, the roster never prints empty for one, and a revalidation that fails keeps the last good page (gate R-27) | read | done: 1d9fe4f |
| 20 | The record pages that render per request (/votes/archive, /mandate) read the closed record through a shared cache with its own window, so a latency spike of the database delays at most one render, never every reader's (gate Acceptance) | read | done: 48f13cd |
| 21 | A member's plate prints an overall score beside "measured over N matched votes" even at N = 0 (seen: -100 over 0): read which axes the overall rests on, and label the plate by the evidence it actually rests on, or withhold the score where it rests on none | civic | done: 2f6bbd7 |
| 22 | /explore and /feed read the open votes through the shared reading (`activeVotes`) and print a failed read as one, never as an empty edition | civic | done: db0c1ec |
| 23 | Production cache: a tag cache in `open-next.config.ts` so a moderation hide can `revalidateTag` the shared readings, and a revalidation queue for production in place of `queue: 'direct'` (OpenNext's preview queue); research and propose in a doc, the deploy is the owner's | ops | done: docs/CACHE_PRODUCTION.md |
| 24 | The takedown hook: after a moderation hide or unhide succeeds, revalidate the tags of every shared reading that can carry the vote, through one function beside `sharedRead` (docs/CACHE_PRODUCTION.md §4) | read | done: 8cd858c |
| 25 | The home opening is the paper's reminder again (§4): its headline, standfirst and actions, the map of open topics with the mechanism's steps, the newest votes and the figures | home | done: 0e83dca |
| 37a | The open record as two readings (§3): `openIndex` and `openDetails(ids)` in `server/read/open-record.ts`, the slim paged read (participants and ballots apart, comments and reactions apart, the source's presence, editorial hotness) and the canonical, chunked detail read; `sharedRead` measuring and logging a reading over the cache's limit; unit tests for the index row, the canonical keys and the measure | read | done: 73a92bd |
| 37b | The home's figures, booth and national board, and the sheet's tabs, from the index; the booth's three from the details, and a change in their option sets read fresh | home | done: 86628ce |
| 37c | The map from the index: pins and classes from its rows, each drawn pin's docket from the details | home | |
| 37d | The desks, /explore and the feed rank on the index (the Knesset run by its editorial hotness) and read details, card art, Knesset items and ranking evidence for their print run alone; `heatRanks` only for printed topics | civic | |
| 37e | The mandate's open standings from the index's ballot floor and the details of the standing votes, paged once they outgrow the board; the whole-record reading (`activeVotes`) retires | civic | |
| 37f | The whole-record clients of `/api/votes?include=options`: the canvas reads the index's counts, towns and pins from a response of its own; EventDashboard and LiveVoteWidget read bounded listings; `listVotes` keeps its limit, offset and exact total on every path; /knesset's agenda pages | api | |
| 26 | Every vote a page prints comes through a shared reading that carries votes, so a takedown reaches it: the Knesset page's open and closed reads (`getActiveVotesWithOptions(KNESSET_SCOPE)`, `getLatestClosedVotes`), `houseMatchedVotes` (/government, /knesset), `civic-scene`, `civic-ballots` and `listVotes` (/votes, /municipality); and a unit test that fails when a page or a read under `server/read` calls a vote read of `lib/supabase/db` outside `sharedRead` | read | |
| 27 | The live tally (docs/LIVE_TALLY.md): the spec and its second opinion | docs | done: 8f94b62 |
| 28 | Reopening every topic that closed without an answer: migration 20261023000001 and its SQL test, L4 (LIVE_TALLY §7); the owner applies it | db | done: 71d1a47, ef3ea14 (the open ledger read past the row cap), 3caf633 (one reopening per topic); applied 2026-10-24, 1583 topics reopened |
| 29 | The live tally's transport, model and bar: one subscription per surface, snapshot reconciliation, motion only on a ballot (LIVE_TALLY §2, §3; L1, L2, L5, L7) | kit | done: 68a9056 |
| 30 | The opening's vote boxes (LIVE_TALLY §5; L6) | home | done: 68a9056 |
| 31 | The vote's page live: the bar for every reader, viewers, the reopening's label (LIVE_TALLY §6) | civic | done: e6d83a2 |
| 31a | The pause on everything live (WCAG 2.2.2), and the opening's boxes stop listening to presence (LIVE_TALLY §3, §3.2; L8) | kit | done: c97b51f |
| 32a | The breakdown's data: the dimension table and its words (`breakdown.ts`), `voter_profiles`, `vote_breakdown_cells`, the scheduled release, `cast_vote` with the cohort (LIVE_TALLY §4.1, §4.3; L3); the owner applies migration 20261023000002 | db | done: 1e0ab61; applied 2026-10-24 |
| 32b | The cohort at the ballot: both ballot paths read it and pass it, and `castVote` casts again with no cohort on TV005 (LIVE_TALLY §4.3; L9) | api | done: d8b9e76 |
| 32c | The breakdown on the vote's page: the read, suppression on the server, the API, the panel (LIVE_TALLY §4.4; L3, L10) | civic | done: 905c729 |
| 33 | The profile questions in settings with their consent (LIVE_TALLY §4.2); the owner reviews the notice | settings | built: 213d558; migration applied 2026-10-24; the notice awaits the owner's review |
| 34 | The desks print the instrument | civic | |
| 35 | The transport moves to Broadcast from the database when measured concurrency nears the plan's quota | ops | |
| 36 | An `Origin` check on every unsafe `/api` method, in the session layer, for every route (LIVE_TALLY §4.2: today `SameSite=Lax` and JSON bodies refuse cross-site writes) | api | |

## 9. Open decisions

- Apply `supabase/migrations/20261008000001_knesset_participation_by_seat.sql`.
  Run against a copy of the production Knesset rows, it leaves 5 members
  at -100 (each held a seat through all 78 roll calls and recorded none)
  where 25 printed it, and 20 members unmeasured. Until it is applied the
  plate names the basis of those scores, attendance over the term's roll
  calls.

- The map's land outline (`ISRAEL_MAP_PATH`) leaves out the West Bank, so
  the authorities there (Ariel, Ma'ale Adumim, the Samaria and Binyamin
  councils and others) are marked beyond the printed land. Whether the
  outline includes the area is the owner's call.
- A withdrawal flag for heard topics (a column or table in `discovery`,
  set by a moderator), so a topic can leave the site without leaving the
  pipeline.

## 10. Second opinion

| Reviewer | Scope | Date | Outcome |
| -------- | ----- | ---- | ------- |
| codex (gpt-6-astra) | §2 record rule, §3 reads, §5 geometry, §6 motion, §7 components, §8 order | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3.1 geography: one registry, Wikidata source, matching, position matching | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 `/api/votes` scope and phase, server paging of /votes | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 one live reading per page: the chrome's ticker and nested `LiveLedger` providers | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 a page's own read: Result reads, `subjectOf`, the error boundary | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 shared readings: `sharedRead`, its windows, what never goes through it | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 the takedown hook: one `carries:vote` tag, its place before the audit row, the readings and pages it reaches | 2026-10-08 | incorporated |
| codex (gpt-6-astra) | §3 the open record: the index's ranking inputs, the details' keys, consistency and takedown, a change in an option set, the surfaces' real bounds, the whole-record clients, the size measure | 2026-10-24 | incorporated |
