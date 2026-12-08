# The spotlight

Owner direction, 2026-12-06 and 2026-12-08. The middle of the home's first
screen is the votes. One vote stands in the spotlight at the centre with
all of its data: the answer, for and against, and the population cuts. The
other open votes cascade away from it to either side. They stand on the
notched opening's plate, in its composition and its look, with the
spotlight's head atop the opening's side column.

The page must feel live and concurrent: the place a resident needs to be,
and be active in, to take part in how the country is run. These retire with
the change:

- the opening's red list of votes, and the rail plate beside it;
- the pill-marked headlines;
- the national board's pill-marked figures.

This document is the target. It builds on the live tally
(docs/LIVE_TALLY.md) and the home's running order
(docs/HOME_COMPOSER.md, docs/HOME_SHEETS.md), and re-derives neither.

## 1. Problem class and population

The class is a **featured item over a live, ranked set**: one item read in
full, its neighbours read at a glance, and the reader moving the focus. The
same shape serves any surface that prints a ranked set of open votes: the
home today, then a town's desk and the Knesset desk (LIVE_TALLY §9 step 9).

| Population | Members |
|---|---|
| Votes | The open votes the booth read returns, ranked by pressure (`rankByPressure`), capped by `BENTO_LIMITS.spotlight` |
| Surfaces | The home's opening (`opening-spotlight`, a piece of `HOME_PIECES`). The desks adopt it later |
| Signals | Ballots (the tally's one stream), the record's own clock (a window opening, a window closing), the tally stream's connection, and the edition's live figures (the ticker's reads) |
| Facts per vote | Place, source, title, status and time left, answer count, the live split, the population cuts, the vote's page |

## 2. What the record holds today

The design starts from the record as it stands:

- **Open votes carry almost no ballots yet.** On 2026-12-06 the first
  hundred open votes the API returns carry none. Every part of the spotlight
  therefore designs its empty state first; a split is the second state.
- **The population cuts are closed.** They print only from the floor
  (`breakdown_release_floor()`), and only for ballots cast under an approved
  consent notice. The notice is a draft (LIVE_TALLY §10), so no ballot joins
  a cut until the owner approves it. The cuts' place in the spotlight is
  built. Until the questions open (`questionsOpened()`) it neither reads nor
  promises.
- **The record itself is what moves today:** topics heard, votes opened,
  windows closing. The spotlight prints those as the live signals they are.
  It never moves a figure that no event moved (LIVE_TALLY §3: no idle
  drift).
- **The demo shows the full spotlight before residents answer**
  (§3.8). It runs at `?demo=1` only, is stamped, and never reaches the
  record.

## 3. Shape

### 3.1 The piece

`opening-spotlight` joins `HOME_PIECES` (`@sync/civic/press/home-running-order`)
and opens `RUNNING_ORDERS.home` in place of `opening-notch`. It is the
notched opening (docs/SITE_BENTO.md §2) with the open votes set into it:
the `spotlight` composition in `Sheet.tsx` and `Bento.module.css`, drawn
here in the English edition (Hebrew mirrors it):

```
+---------------------------------+------------+
| slab: the plate                 | head       |
|   [c2][c1][  CARD  ][c1][c2]    | N open now |
|             [      ]            | <- 1/N ->  |
|             [      ]            | the demo   |
|                                 +------------+
| [notch: the paper's name]       | lede       |
+---------------------------------+------------+
```

- **slab** (media, the kit's stage tile): the opening's plate, the slab's
  riso field with the paper's name cut into its bottom-start notch, and
  the spotlight's stage over it.
  - The stage tile takes the notch into its flow, a row below the stage,
    so the stage is inset by exactly the notch's size. The card and its
    cascade stand on the plate, centred above the notch, and never cover
    it.
  - The plate stays the slab's ground under the stage. The cards keep
    their paper ground, so they read over the image (§3.6).
- **head** (paper): the spotlight's head and its controls (§3.7, §3.8),
  atop the side column (`--bento-col-side`). It fills the column down to
  the lede.
- **lede** (paper): the paper's reminder: the opening's headline, its
  standfirst and the way to the open votes. Its action is secondary, so
  the card's action stays the screen's one loud control (§3.5).

The sheet is an opening: its floor is the kit's, the screen less the
chrome above it. Where the card is taller than the floor (the demo's card
with its cuts), the stage grows the slab and the sheet with it, so the
card and the cascade never leave the slab. Below the kit's narrow width
the tiles stack in reading order: the head, the slab with the scroll-snap
row over its plate and the notch below it, then the lede.

The opening's plate and reminder are one each (`OpeningPlate`,
`OpeningLede`, `components/press/bento/opening.tsx`): the bento study's
`opening-notch` prints the same two. The server piece prints them and
hands them to the spotlight as rendered nodes; the spotlight (client)
sets them in its sheet, since its state spans the head and the stage
(docs/HOME_SHEETS.md §2).

- Its census section is `opening` (`SECTIONS_OF`), so the home's census and
  the acceptance that reads it are unchanged.
- It is a piece of the running order. It gets its row in the home sheets'
  wire table (`docs/home-bento/sheet-wires/sheets.json`), its composition in
  `Sheet.tsx`, and its label in the composer (`COMPOSE_COPY`).
- `opening-notch` stays in the table. The bento study (`/bento/notch`) still
  prints it with its booth, and the composer still offers it.

The page's one `h1` is the reminder's headline, as in every notched
opening. The spotlight's head is an `h2` that names the carousel (§3.7);
a card's title is an `h3` under it. The reminder's standfirst is also the
page's description in its metadata.

### 3.2 The model (pure, `@sync/civic/living-consensus/spotlight.ts`)

- **`spotlightSlots(count, spotlight, reach)`**: each vote's signed distance
  from the spotlight; `-reach..reach` are shown and the rest are parked.
  - The set turns as a wheel. A vote stands the shorter way round from the
    spotlight (halfway round an even set counts forward), so the cascade
    fills both sides on every vote, the most pressing one included.
  - Distance is in reading order: positive is the next vote.
  - The page prints the next vote on its inline-end side (left in Hebrew,
    right in English) through one direction variable (§3.6), never a
    per-direction branch.
- **`spotlightStep(count, spotlight, step)`** and **`canStep`**: the next
  spotlight, coming round past either end. Every move goes somewhere on a
  set of two or more. The ranking still leads: the first screen opens on
  the most pressing vote, and the position figure counts from it.
- **`spotlightPosition`**: the spotlight's place as the reader counts it,
  from 1.
- **`spotlightOf(ids, id)`**: a vote id's place in the set, or the first
  when the id is absent. A re-read that reorders the set keeps the reader's
  vote; a vote that closed falls back to the most pressing.
- **`spotlightHash(id)`** and **`voteOfHash(hash)`**: the link's `#v=<id>`.
  Any other hash, or a malformed id, names no vote.
- **`SPOTLIGHT`** (`params.ts`):
  - `reach`, the cascade's depth on a wide screen;
  - `freshHours`, how recent an opening counts as new;
  - `closingHours`, how close a close counts as soon.

What a card prints comes from one function in the web layer, next to the
booth's types (`lib/home-spotlight.ts`): `cardFactsOf(box, now, locale)`.
It returns the meta line's parts, the title, the answer count, and the
clock's phrase (or none while `now` is null). The spotlight and the cascade
both print through it, so a fact never prints differently on two cards.

### 3.3 The data path

- **The read.** `spotlightVotes()` (`server/read/booth.ts`) is the booth's
  ranked read, `rankedOpenVotes(limit)`, at `BENTO_LIMITS.spotlight`.
  - It is the same path as `boothVotes()`, under one `cache`, with no second
    query.
  - Each `BoothVote` carries `openedAt`: the reopening, else the creation.
- **The floor and the questions.** The server piece (`OpeningSpotlight`)
  reads the floor once per render (`readBreakdownFloor()`) and only while
  `questionsOpened()` holds. It passes the floor, or null, to the client. No
  per-vote request reads it.
- **The open count.** The edition's open count is the ledger's
  (`bentoFigures().openVotes` on the server, `useLedger().readout.votesOpen`
  live). There is no new read.

### 3.4 The component (`components/press/home/spotlight/`)

`VoteSpotlight` (client) prints through `useBoothFrame` (`hooks/useBoothFrame.ts`),
the live core it shares with `VoteBooth`:

- One tally subscription serves every vote it prints (LIVE_TALLY §3.1: one
  subscription per surface).
- An option set that changes re-reads the page.
- A dropped connection is said.
- One held frame applies under the pause.
- The minute clock reads null on the server and the first paint.

The client owns one source of truth, the spotlight's vote id:

- **Reading it.** It is read from the hash through `useSyncExternalStore`.
  The server snapshot is null, meaning the first vote, so the server and the
  first paint agree.
- **Writing it.** A move writes it with `history.replaceState`, so the
  reader's history gains no entry per step, and notifies the store.
- **Falling back.** An unknown or closed vote falls back to the first vote.
- **Steering the phone.** On a phone the scroll position follows the same
  id: an `IntersectionObserver` reports the centred card into it, and a
  control's press scrolls the card into view. There is never a second index.

The server piece prints the spotlight whole on first paint, in its sheet
with the opening's plate and reminder (§3.1):

- the first vote is in the spotlight and the cascade is laid out;
- every figure is at its value, with no clock phrase until the minute clock
  runs;
- every card stands in one grid cell (all slides stacked in one area), so
  the stage's height is the tallest card's, and the slab holds it.

A hash that restores another vote, and the client taking over, shift
nothing.

### 3.5 The spotlight's card

One card at the centre is the screen's main block. It prints, in reading
order:

1. **The meta line.** Place and source, then status in words after a middle
   dot: "כנסת ישראל · נסגרת בעוד 31 שעות". Plain words, no badge (reel 01).
2. **The title**, at the spotlight's lead size. It wraps (never cut) and
   links to the vote's page.
3. **The lead figure.** The answer count in tabular digits through the
   figure role (reels 02, 35, 39), with its label as a caption.
4. **The bar and its legend** (`TallyBar`, the tally's own component). It
   prints every option in authoring order, in one ink, with textures by
   position and shares and counts in the legend. It moves only on a ballot.
5. **One action.** "להצביע" goes to the vote's page. It is the screen's one
   loud control (reel 17); nothing else in the spotlight is filled. It
   stands above the cuts, so nothing the cuts do moves it.
6. **The population cuts** (`BreakdownTabs`, shared with the vote's page
   through `useBreakdownFrame`). One dimension prints at a time, under tabs
   that move in the reading direction (§3.9 for when they read).

**With no ballots,** the bar and the cuts give way to one empty state
(reel 07):

- a mark;
- a heading-size line ("עוד אין קולות בהצבעה הזו");
- a line saying what will print;
- the same one action, named for the act ("להצביע ראשונים").

The line says that the split between the answers will print here. It adds
the cuts' sentence, with the floor read from the database, only when the
server passed a floor (§3.3). There is no hatched bar and no zero split.

### 3.6 The cascade

The other votes stand beside the spotlight on the plate, `SPOTLIGHT.reach`
to a side on a wide screen and one peeking on a phone. Each steps back by
its distance: smaller, in quieter ink, set lower, never rotated (a print,
not a 3D wheel).

- **Geometry.** It comes from the kit's tables, never a hand size.
  - The card is the triptych's hero. The slab spans the triptych's lead
    and hero, its side being the sheet's side column, so the card takes the
    hero's share of the stage (`--bento-frac-hero` over `--bento-frac-lead`
    plus `--bento-frac-hero`), never under the media floor
    (`--bento-media-min`).
  - The cascade spreads across what the card leaves: the outermost card,
    printed at its own step back, ends on the stage's edge. The stage is
    inset in the slab by a tile's padding, so no card touches the slab's
    edge.
  - Each step back prints one step down the house's type scale.
- **Placement.** It comes from one direction variable: `--dir` is 1 in a
  left-to-right edition and -1 in a right-to-left one. It multiplies the
  distance in the card's offset, so one rule places both editions.
- **Content.** A cascade card prints the meta line, the title (two lines,
  then the excerpt rule) and the answer count. Once anyone has answered,
  it also prints the vote's live bar, which moves with its ballots as the
  spotlight's does (shares only, no labels).
- **Ground.** Every card keeps its paper ground over the plate: the
  spotlight's at full with one line around it, a cascade card's on the
  sheet's paper with a hairline. So does the stage's word when no vote is
  open or none is readable.
- **Size.** Each face is as tall as what it prints. The card's hidden face
  still holds the stage's height, so a move or a restored link shifts
  nothing, and only a shown face takes a press.
- **Pressing.** A cascade card's one `button` is stretched over the face,
  bar included. Pressing it brings its vote to the spotlight, and the card
  holds no link, so there is never an
  interactive element inside an interactive element. The vote's page opens
  from the spotlight's title and action.
- **Phones.** The cascade is a scroll-snap row over the plate, the full
  width of the slab, with its neighbours peeking. Each card keeps its
  content's height.

### 3.7 Moving the spotlight

This is the WAI-ARIA APG carousel, with manual rotation only:

- **Roles.**
  - The spotlight is a region (`aria-roledescription="carousel"`) named by
    its head: the stage, on the plate. The head's controls name the track
    they move (`aria-controls`).
  - The sheet is named by the opening's headline, as the notch study's is,
    so the reminder and its action are never read as the carousel's.
  - Each card is a group (`aria-roledescription="slide"`) labelled with its
    position ("3 מתוך 12").
- **Controls.**
  - Previous and next buttons sit in the head under its count, beside the
    stage they move, at least `--tap`, named by their act. They hold their
    place whatever height the card prints at. They come round past either
    end (`canStep`).
  - The arrow keys move the spotlight in the reading direction while focus
    is on these controls. The cuts' tabs keep their own arrows.
- **Announcing.** A move announces the new card's position and title once,
  through one polite live region. A ballot is never announced.
- **No pager dots.** The cascade already shows where the reader is
  (reel 01). The position prints as a figure ("3 / 12").
- **No autoplay.** A spotlight that turns by itself moves the topic under a
  reader.
- **Motion.** A move eases on the house's arrival curve and duration tokens
  (reel 40). Under reduced motion it jumps.

### 3.8 Live and concurrent

Every live signal is an event that happened:

- **The head.** It is the carousel's `h2`, atop the side column: the
  edition's live count of open votes ("12 הצבעות פתוחות עכשיו"), with the
  stream's dot beside it.
  - The dot is bound to the tally stream's status (`useLiveTallies().status`):
    it breathes while the stream is connected, and says "reconnecting" in
    words while it is not.
  - Under reduced motion the dot is still.
- **Ballots.** A ballot on any printed vote moves its figures and its bar
  (the tally), and gives its card one pulse of the press accent around its
  edge. The pulse is the event, so it never loops. Three cases print no
  pulse:
  - a frame the pause releases on resume (a held batch is not an event the
    reader saw happen);
  - reduced motion;
  - the first paint.
- **The record's clock.** A vote opened within `SPOTLIGHT.freshHours` says
  so in its meta line ("נפתחה לפני 3 שעות"). One closing within
  `SPOTLIGHT.closingHours` says its hours left in the press accent. Both are
  read from the record, never invented, and print once the minute clock
  runs.
- **The ticker** under the masthead keeps the edition's headlines.
- **The pause** (`useLivePause`) holds all of it, as it holds the tally.

**Quota.** The spotlight subscribes to at most `BENTO_LIMITS.spotlight`
votes in one stream. That is the opening's surface, priced against the
plan's quota as LIVE_TALLY §3.1 prices it. The move to Broadcast is
LIVE_TALLY §9 step 10.

### 3.9 The cuts' read

The vote page's read (`GET /api/votes/[id]/breakdown`, through
`useVoteBreakdown`) serves the spotlight on these terms:

- **Lead card only.** It reads for the spotlight's vote only, never for the
  cascade.
- **After the move settles.** It reads once the spotlight stays on a vote
  for the move's duration. A reader arrowing through the set reads nothing
  on the way.
- **Only when there is something to read.** It skips while the questions
  are closed (no floor from the server). It also skips while the vote's
  answer count is below the floor, since no row could print.
- **On the release job's cadence.** It reads again while the page is
  visible, as on the vote's page.

While the questions are closed the home makes no breakdown request at all.

### 3.10 The demo

`?demo=1` on `/` runs the whole spotlight on the demo booth (`demo-booth.ts`),
on the house's demo terms (`demo-mandate.ts`):

- **The votes.** They are the demo booth's invented topics, written for that
  file:
  - There are at least `2 × SPOTLIGHT.reach + 1`, so both sides of the
    cascade print.
  - The booth's own surface prints its first `BENTO_LIMITS.booth`.
  - Each opens with enough invented ballots that the cuts print rows above
    the floor and withhold others, showing both states.
- **The ballots.** They come from the demo booth's deterministic stream
  (`useDemoTallies`), as the booth already shows them.
- **The cuts.** `demoReadingAt(vote, tally)` returns an invented
  `BreakdownReading` derived from the invented tally. It splits each
  option's count across each dimension's values by the vote's invented
  shares, and releases them in floor steps, as the database releases real
  counters (`breakdownOf` then prints it exactly as it prints a real
  reading).
  - Its floor is the demo's own parameter (`DEMO_BOOTH_PACE`), an invented
    reading's setting rather than the record's.
  - It is pure, tested, and makes no request.
- **The stamp.** The stamp prints in the head's eyeline (the booth's
  `demoStamp`, its note, and its link back to the record: the same page
  without the flag).
- **The action.** A demo vote has no page, so the action and the title lead
  back to the record in the demo's words.
- **Nothing mixes.** The record and the demo never mix inside the spotlight.
  Plain `/` is the record.

## 4. The rest of the home

- **The pill mark retires.**
  - Headlines print in one ink. A figure in a headline is a figure (tabular,
    the figure role), never a word on a tinted pill.
  - One component draws the mark on the home (`Headline`'s `.chip`,
    `components/press/bento/parts.tsx`), so retiring it there is one change.
    Every home headline that used it follows: the opening's lede and the
    national board's two heads.
  - The how-it-works page has its own renderer and is out of this scope.
    docs/HOME_SHEETS.md says the mark is retired.
- **Plates give way to data.**
  - The opening's plate is the ground the spotlight stands on: the first
    screen's picture is the votes printed over it (§3.1).
  - Under the opening, a section's plate never takes more than the
    section's minor column, and where a section has figures to print, the
    plate goes.
- **Zero is said in words.**
  - A figure that is zero because nothing has happened yet says what will
    appear and how (reel 07), never a bare 0 or a hatched meter.
  - "טרם נמדד" stays the words for a read that failed, and only for that.

## 5. Rules

The Uxy reels (`~/personal/beneath/docs/research/uxy/`, rules list
`ui-best-practices-uxy`) apply as written. These are the ones the spotlight
leans on:

| Reel | On the spotlight |
|---|---|
| 01 | Cards are named by their title; status in words after a middle dot; one action |
| 02, 35, 39 | Counts tabular through the figure role; the count leads, its label is a caption |
| 04 | One line per meaning: no rule under the head, no box of words inside a card; only the spotlight's card keeps its ground at full |
| 07 | The zero-ballot spotlight is an empty state with a mark, a heading line, what will print, and one act |
| 12, 41 | Targets at least `--tap`; titles wrap; nothing truncates but the cascade's excerpt |
| 17 | One loud action on the first screen: the spotlight's "להצביע" |
| 22 | Sign and word carry direction; the bar never colours a stance |
| 40 | Motion from the house's tokens; no hand times |

## 6. Amendments to sibling specs

- **LIVE_TALLY §5.**
  - The home's opening is `opening-spotlight`.
  - The booth's rail (`opening-notch`) stays in the bento study.
  - The plan for tile b to print the first box's breakdown is replaced by
    the spotlight's cuts (§3.5, §3.9).
  - The opening's dot is the tally stream's status, not presence.
  - L6 to L8 run on `/bento/notch`.
- **HOME_SHEETS.** The `opening-spotlight` wire row and its composition are
  added, and the pill mark is retired.
- **HOME_COMPOSER.** The composer lists the piece.

## 7. Acceptance

| Id | Check |
|---|---|
| S1 | Unit: `spotlightSlots`, `spotlightStep`, `canStep` round both ends of the wheel, with one vote and with none; distance is reading order, not screen side; the hash round-trips and rejects any other hash |
| S2 | Unit: `cardFactsOf` prints the same facts for a vote in the spotlight and in the cascade, and no clock phrase while `now` is null |
| S3 | e2e: at 1440 × 900 and 390 × 844 the home's first screen prints the spotlight, with its card wholly in view and its one action above the fold. The card, and on a wide screen its cascade, stands wholly inside the slab and clear of its notch, on the record and on the demo's tallest card. Nothing clips, the page holds one `h1` (the reminder's headline) and the carousel is named by its `h2` head, there is no hydration warning, and cumulative layout shift stays under 0.1 through load and a hash-restored load |
| S4 | e2e: next, previous, the arrow keys on the controls and a press on a cascade card move the spotlight in the reading direction, in both editions. The hash follows while `history.length` stays the same. A reload on `#v=<id>` opens on that vote, and an unknown id opens on the first. The live region says position and title once per move. A cascade card is a button with no link inside |
| S5 | e2e: on the record, a zero-ballot spotlight prints the empty state with no bar, and with no cuts sentence while the questions are closed. On `?demo=1`, the spotlight prints the bar, the legend and the cuts' tabs, with printed and withheld rows, and the demo stamp in view |
| S6 | e2e: under reduced motion no card moves with a transition and nothing pulses. Under the pause a ballot moves nothing, and the resume prints the latest frame with no pulse |
| S7 | Unit and e2e: no home component renders the pill mark; the home's headlines print figures through the figure role. With step 9 of §8: "טרם נמדד" prints only for a failed read |
| S8 | e2e: while the questions are closed, `/` makes no request to `/api/votes/*/breakdown`. On the demo, arrowing through the set reads nothing until the spotlight settles |
| S9 | The home census, the home-sheets oracle (H1 to H5 with the new row), the composer (C1), the running-order catalogue, the live tally (L6 to L8 on `/bento/notch`) and the site acceptance (S7 measures the home's first field, the opening's plate) pass on a production build |

## 8. Sequencing

1. This spec and its second opinion.
2. The model (`spotlight.ts`), its params and copy, and the card facts,
   with their unit tests (S1, S2).
3. The data path: `spotlightVotes`, the floor, the shared live core and the
   shared breakdown tabs.
4. The piece: the table row, the server piece, the spotlight with its card
   and the cascade, and the empty state (S3, S5).
5. Moving the spotlight (S4), the live signals (S6) and the cuts' read (S8).
6. The demo's topics and invented readings (S5 on the demo).
7. The pill mark's retirement and the national board's heads (S7, §4).
8. The sibling specs' amendments (§6), then the census and acceptance (S9)
   on a production build.
9. Plates and zeros on the rest of the home (§4), as their own change: the
   national board's slab plates sit under its pockets (docs/HOME_SHEETS.md
   §3.6, H7), so the board recomposes around its figures with its wire
   rows, and its unmeasured figures take words of their own in place of
   "טרם נמדד".

## 9. Open decisions

- **The consent notice.** The cuts print nothing on the record until the
  owner approves the notice (LIVE_TALLY §10).
- **Plates elsewhere.** §4 limits plates on the home only. Whether the
  desks' pages follow is the owner's call.
- **The board's head under the spotlight.** The spotlight's head and the
  national board's state-wide head both state the open count. Whether the
  board's head, printed second, states something the first screen does not
  (the latest closures, the country's week) is the owner's call with step 9.

## 10. Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| Fresh-context architect agent (Claude, read-only; codex unavailable until 2026-12-10) | §1–§9: shape, names, the cuts' read, carousel accessibility, direction and the hash, liveness, acceptance, the rest of the home | 2026-12-06 | incorporated |
| Fresh-context reviewer agent (Claude, read-only; codex unavailable until 2026-12-10) | §3.1, §3.4, §3.6–§3.8, S3: the spotlight on the notched opening's plate, the side column's head, the carousel's region and headings, the card's share, the phone's fold | 2026-12-08 | incorporated |
