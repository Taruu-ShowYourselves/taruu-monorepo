# The vote desk

The home opens on its hero: the paper's reminder beside the two open ballots
with the most voters, the Knesset's and a town's, seated live in their
chambers. Under it is the vote desk. A visitor reads one open question,
Knesset or municipal, and answers it with one tap. The answer opens the
background: how the public is voting, apportioned into the chamber that
decides, and split by the populations behind it, all moving while the visitor
watches.

Owner direction (2026-12-15): focus on Knesset and municipal votes; voting
starts immediately; statistics sit below the vote, as its background, by
population; dummy data so the page reads live.

Owner direction (2026-12-16): a dark hero at the top of the home with the two
hemicycles, Knesset and municipal, the house's own opening words, the support
trend and the votes coming in. The hemicycles, the trend and the feed are
chapters of the desk's briefing as well; the hero shows them in its own
composition. Its
chambers print the leading open ballots, live, their split open.

## 1. Problem class

Every open ballot on the record — Knesset bills mirrored by `syncKnessetAgenda`
(`place === KNESSET_SCOPE`) and municipal questions — needs the same three
things on the home: a question a visitor can answer without leaving the
screen, an answer that is acknowledged at once, and a population picture that
makes the answer mean something. The desk is one composition for the whole
population, not a layout per ballot.

## 2. Layout

The hero is the home's first screen; its action lands on the desk's question.
The desk is one screen of its own: at 1440×900, from its question's landing,
the title row, the ballot, its keys and its neighbours print without
scrolling; on a phone the ballot and its keys fill that screen.

```
┌ quiet bar: wordmark ························· menu · lang · sign in ┐
│ ▓ hero (ink): the reminder · two leading chambers · votes coming in  │
│ [כנסת ישראל | הרשויות המקומיות]          ● 110,529 קולות היום  הדגמה │
│ ┌far┐ ┌back┐ ┌ ballot ───────────────────┐ ┌ahead┐ ┌far┐            │
│ │   │ │    │ │ place  stage  closes  1/5 │ │     │ │   │            │
│ │   │ │    │ │ question (3 lines max)    │ │     │ │   │            │
│ │   │ │    │ │ brief (2 lines max)       │ │     │ │   │            │
│ │   │ │    │ │ [ בעד ] [ נגד ] [נמנע]     │ │     │ │   │            │
│▓└───┘▓└────┘▓│ answered · next →         │▓└─────┘▓└───┘▓▓▓▓▓▓▓▓▓▓▓▓│
│▓ chamber: public | Knesset            │ trend / arrivals (4 newest) ▓│
│▓ legend: public  knesset              │                             ▓│
│▓ ────────────────────────────────────────────────────────────────── ▓│
│▓ who votes what  [tabs]   map + towns, or rows by group in two runs ▓│
└──────────────────────────────────────────────────────────────────────┘
```

- **Chrome.** Every page prints the quiet chrome (owner direction
  2026-12-15): the bar is one line - the app icon, the menu, the language and
  the way in - at every width. The menu is six doors and no headings: the
  primary row (the feed, the civic mandate, the Knesset), a hairline, then
  every open ballot, the agenda and how it works; what is explanatory,
  financial, institutional or legal is the colophon's or a door on its own
  page, not the menu's. The language is the globe glyph in the tap square,
  named for screen readers by the other edition in its own language
  (English, עברית). There is no ticker; the colophon is one
  compact band (mark and tagline, three link columns, a one-line subscribe
  ask, and under a hairline the legal line, contact, founders' group and
  accounts). Every control in the chrome is one family: the tap height, a
  hairline, the pill, the display face. The desk's own line carries the live
  figure (the day's answers on the demo, the ballots open now from the
  chrome's live ledger on the record).
- **Hero.** The home's first piece (`opening-hero`, `RUNNING_ORDERS.home`):
  one ink tile in a `solo` sheet in the desk's measure (the container less
  the page gutter each side, a phone's narrower inset under 720 px), so its
  edges run on into the desk below. It is the page's opening
  (`Sheet height="opening"`): at least the screen less the chrome above it,
  within the kit's opening clamp, as every page's first sheet; the room goes
  to the reminder and the chambers, centred in it, and the feed rests on the
  tile's foot. Under the kit's narrow width the floor lifts and the tile is
  as tall as its content.

  Live text never moves the layout: every line that carries a changing
  figure or a cycling title keeps a fixed number of lines (`--lines`) and
  reserves them whether or not it fills them. The one-line holders (the
  chamber's line, the figures, the shares, the trend's label, the heads)
  never wrap; the minute's rate gives way first, cut with an ellipsis. A
  ballot's title is clamped to two lines and always holds two.

  ```
  ┌ ink ─────────────────────────────────────────────────────────────────┐
  │ tagline              │ the open votes with the most voters  demo     │
  │                      │ THE KNESSET            LOCAL COUNCILS         │
  │ THE REMINDER, ITS    │ ◠ Knesset 120 ◠        ◠ council ◠            │
  │ *STRESS* IN RED      │ the chamber's line     the chamber's line     │
  │ standfirst           │ title · voters         title · town           │
  │ [ vote now ↓ ]       │ ● shares  ── trend    ● shares  ── trend      │
  │ ● votes coming in  [answer · town, age · title] [ … ] [ … ] [ …      │
  └──────────────────────────────────────────────────────────────────────┘
  ```

  At the reading side's start the masthead's tagline over the paper's
  reminder (`OPENING_COPY`): its headline as the display line, an h2 (the
  page's one h1 is the desk's question), its stress in the press accent; its
  standfirst; and its call, the hero's one filled action, a link to the
  desk's question (`DESK_QUESTION_ID`) that lands it under the desk's line
  and moves the reading position there. Beside the reminder, side by side and
  equal, each scope's leading ballot, the Knesset's first: under the name of
  the house it stands for (כנסת ישראל, מועצות מקומיות; by scope, so a
  council seated per hundred voters is still the councils'), seated in its
  chamber (the Knesset's 120, the council's own size, or per hundred voters
  where none is known) with its split open, under it the chamber's line, the
  ballot's title, its town for a municipal ballot, its voters, its shares in
  print order as tabular figures beside their tones, and on the demo its
  trend as a thin line and the minute's answers on it. Across the foot the
  votes coming in, newest first: a line of cards the newest steps into from
  the reading side's start, its far end fading. The line is a picture of
  the stream and is hidden from screen readers; each chamber's name carries
  its ballot and its split. Under 1180 px the reminder stands over the
  chambers; on a phone the chambers stack and the line is its three newest
  as a column. Reduced motion steps nothing and fills the seats at once;
  the reader's pause on what is live holds the hero's whole frame. With no
  open ballot in either scope the reminder holds the tile alone.
- **The hero is live.** Nothing the hero prints sits still while its source
  moves; it reads as a board taking answers.
  - *Glimmer.* The seats glimmer on the site's ledger shimmer (`SHIMMER`,
    `ledger-marks.ts`, the canvas's too): a seat's opacity falls to the
    table's trough and back over one loop, the seats the table's cascade
    names (every 2nd, 3rd, 5th) later by its delays as shares of its loop,
    so the chamber shimmers unevenly, as a room does. Under it the caption
    glimmers on the same table, each part its own place in the cascade and
    the words around a figure steady: the shares' dots and figures dim and
    return; the quieter figures (voters, the minute's answers) glint up to
    the primary text and back instead, since dimming them would take them
    under their contrast. A trend dims as one stroke (a trace's strokes
    carry the reading, so no part of the line dims alone), and its newest
    point is a dot that glimmers with it. The loop is the motion tokens'
    (`--uxy-motion-duration-loop`; the table's own until the Uxy layer
    loads); the pattern and the trough are the table's.
  - *Figures count.* Voters, shares and the minute's answers count on from
    what the reader saw to each new reading (`CountUp`), from zero the
    first time they come into view.
  - *The trend runs.* A settled stretch never moves: its point is sampled
    on the clock's own grid (`deskTrendOf`), so the history holds still.
    The newest point is the stretch still filling: it runs from the point
    before it to the share it will settle at, as far as it has run,
    wandering on the way most where it is half full and not at all at
    either end, so it lands on its settled point without a jump. Between
    settled points the line slides toward the past by how far the filling
    stretch has run (`deskTrendDriftAt`), the newest point held at the
    reading side's end, and from one reading to the next the line glides
    where the browser eases a path's shape. The scale is centred on the
    even mark and opens in steps of a twentieth either side, as far as the
    settled points stray, the filling point held inside it: the line fills
    its height, the even mark stays the middle, the scale changes at most
    once a stretch, and noise under a step never reads as a swing.
  - *Flow.* On the demo the line across the foot carries every answer the
    desk takes, one a tick, so the strip moves as the platform does: on
    the two leaders the answer in its tone, on any other ballot a new vote
    (veiled, as the desk prints an answer the reader has not unlocked)
    under its ballot's title. Under each chamber's voters, the answers that
    landed on it in the last minute (`arrivalsSummary`), counted from the
    same stream, so the rate and the strip agree. The record has no
    arrival stream and prints neither.
  - *Held.* Reduced motion stills the glimmer and sets each figure final;
    the reader's pause (the stage's `data-live='held'`) holds the glimmer
    where it stands and the figures as they stood.
- **Leading ballot.** In each scope, the open ballot with the most voters
  (its options' tallies summed); a tie goes to the one listed first, so the
  lead never flickers between equals (`leadingByScope`, `lib/vote-desk.ts`,
  one rule for both sources). On the demo every invented ballot competes on
  the desk's clock, and the hero and the desk start on the page's one tick
  (`deskEdition`, once per request). On the record the read chooses each
  scope's leader against every open vote in the open index (`leadingVotes`),
  the live stream moves its counts, and each edition of the page chooses
  again.
- **The hero on the record.** The record has no trend and no arrivals (§5),
  so the hero prints neither: the chambers and their shares only. While the
  leaders are read the board says the ballots are loading; the reminder
  prints at once.
- **Spotlight.** Five cards: the ballot in the middle, a near teaser and a
  darker far teaser to each side (slot shares 0.75 · 1 · 2.6 · 1 · 0.75;
  one teaser a side below a 1000 px row; a sliver a side on a phone),
  wrapping round the open ballots of the scope. Ahead lies the reading
  direction: in Hebrew the next ballots stand to the left. The row slides
  like a carousel: its position is a continuous index, and every card's
  place, width, inset and shade follow its distance from the middle
  (`desk/spotlight.ts`, `useSpotlight`), so a drag (a grab on hover) or a
  swipe slides each card from slot to slot, and a release settles on the
  nearest ballot its speed carries, at most half way round the scope. A
  press on a teaser, the arrow keys, a sideways wheel (one ballot a push)
  and "next" glide there. Only the middle card is live: the teasers are
  display, reached by a press through the row or by the keys. A ballot
  reached by a press, a key or "next" takes focus at its question; a drag
  moves no focus. A drag never presses what it ends on, and the next press
  is a press. Reduced motion lands every move at once. The demo prints
  twelve ballots in each scope.
- **Under the desk, the briefing.** Under the carousel and its pager, a dark
  strip, then the ballot's briefing (docs/HOME_CANVAS_BUILD.md §4.2);
  scrolling on merges the two, the liquid merge. The card's cue scrolls to it.
  The briefing: its header (where, the stage, the question, the count, the
  close), then its chapters, each a typed, sourced record built by
  `ballotChapters()` (`briefing/chapters.ts`); a chapter with no record does
  not print, and a ballot with none shows no cue.
  The desk's figures are chapters of it, so none prints twice:
  - *Results*: the public apportioned into the chamber beside how the chamber
    voted, with a legend table of both; the two chambers share rows (a
    subgrid), both hemicycles on one baseline, both captions from one line.
    The split stays veiled until the visitor answers.
  - *Right now*: the trend over the newest arrivals and this ballot's own
    arrivals, printed only where the source has them.
  - *Map*: for a national ballot, votes by town and the cuts, who votes what,
    their tabs beside their title; the towns start at the map's top, so
    switching cuts never moves the rows. For a municipal ballot, its town
    among the towns with an open ballot on the desk.
  - *Editorial* (in brief, history, impact, proposers): the record
    `living-consensus/ballot-briefing.ts`; the demo ballots carry it, stamped
    as demonstration, and a record ballot prints it once its read exists.
- **Location.** For a national ballot the cuts open on the map: Israel's
  outline (`@sync/civic/press/israel-map`, the same projection and town
  centroids as the live map) with a dot per town - its area the town's
  voters, its colour the town's majority once the visitor has answered, grey
  volume before - beside the largest towns as rows. The map is geography and
  is never mirrored for the page's direction. A municipal ballot has no
  places below its own town, so it has no location tab.
- **Empty.** A scope with no open ballots says so in the ballot's place, in
  one line of help, and offers one way on: the other scope's ballots, or the
  archive.
- **One filled control.** The scope switch is a segmented control (the
  chosen segment lifts on paper); the chosen key keeps its tone as the
  visitor's recorded answer; "next" is the desk's one filled action.
- RTL throughout; the hemicycle fills from the start side in print order:
  for, abstain, against.
- **The briefing's folder.** Chapter tabs stand on the inline side, the open
  tab merging into the folder, once the briefing is 64rem wide; narrower they
  are one sticky strip. A closed tab wears its chapter's series fill and on,
  the open tab and the folder its tint (`briefing/chapter-series.ts`). "הבא:
  X" and a full-report view close it. With motion reduced the desk and the
  briefing stand merged.
- **The row holds still.** The row's height is reserved, never driven by a
  card: a hidden sizer is a ballot at the ballot's slot width with its
  question and brief at their full clamps, so every ballot fits it and
  landing on another moves nothing below. Teasers always, and every card
  while the row moves (a drag, a fling, a glide), stand out of flow,
  stretched to the row and inset by depth; the row holds its height until
  the move settles. The ballot at rest stays in flow, so an answer that
  grows it still grows the row, eased in one step (at once where motion is
  unwanted).
- **The cards move as one scene.** Motion never lays text out again. A card
  is a surface (its background, hairline edge and lift) carrying two faces,
  its ballot and its preview, each laid out once at its own width - the
  ballot's slot, and the narrowest slot a preview stands in - and stood in
  the card's middle; as the row slides, only the card's place, its
  out-of-flow box and its shade change, and the card clips its faces to its
  corners, so no line rewraps and no title jumps. The faces trade by
  position, not by a clock: a card shows its ballot near the middle and its
  preview away from it, one fading out before the other fades in across
  the half step, over the swap's share of the scene
  (`--uxy-motion-duration-swap` / `-scene`, a third of a step), so a finger
  that stops or turns back holds or reverses the trade with it. The row
  glides on a critically damped spring, never passing its mark: a release
  goes on at the finger's own speed and coasts as far as that speed carries
  on the spring; a press, a key, "next" or a wheel step launches at the
  fastest start that cannot overshoot, which eases out; a step taken
  mid-glide counts from where the row is heading, so two quick steps move
  two ballots. One step from rest lands within half a device pixel in
  `--uxy-motion-duration-scene`, read from the page, so the reduced set
  (which zeroes it) lands at once. A card becomes live only when the row
  comes to rest on it: then its ballot takes the keys, the question's
  heading and the spoken answer, the briefing and its focus stage follow it,
  and a ballot reached by a press, a key or "next" takes focus at its
  question; a focus left inside the outgoing ballot goes to the new one's
  question. Every other face is display (inert, hidden from the reader).
- **The live figure.** The day's figure - today's votes, the demo's mark -
  heads the hero's leading-ballots board (HOME_CANVAS_BUILD §4.0), and the
  desk's top line is the scope switch alone. The figure's spoken summary
  stays with the desk.
- **The country's evidence.** Between the desk and the account's ask the
  home prints the whole country (owner direction 2026-12-16): the live map
  (`map-desk`, docs/HOME_SHEETS.md §3.5), every open municipal topic pinned
  at its town, the answer to "and where is everyone else" once the visitor
  has voted; then the score (`claim`, §3.4), the house's measured reading on
  its axes and the busiest authorities, every figure read and an axis with
  no reading left unmeasured, never sampled.
- **The four claims.** After the score the home prints the thesis's four
  claims as the production home printed them (`thesis`,
  `RUNNING_ORDERS.home`, owner direction 2026-12-17; docs/HOME_SHEETS.md
  §3.7): four standing chapters, a viewport each, each claim in front of the
  part of the product that makes it true - the posts listened to, the live
  river, the scores, the mandate - its door last. They are no bento sheet:
  one section holds the four, marks no census section, and prints once its
  evidence is read.
- **Before the colophon.** The home's last piece (`app-join`,
  `RUNNING_ORDERS.home`) is one paper sheet in the desk's measure, a calm
  column on the page's axis with nothing boxed inside it: the account's ask,
  then under a hairline the app on one line - the code, its name, the store
  badges - the code dropping out on a phone. Signed out, sign up is the
  sheet's one filled action and sign in stands beside it, quiet;
  signed in, one way on to the reader's board takes their place (auth
  resolves on the client, so the server and the first paint print the way
  in). The app tile prints a QR code of the site's own download page in the
  edition (`SITE_URL` with `/download` or `/en/download`), named for what it
  opens, and the stores' official badges for the edition, App Store first:
  every visible badge one height, a quarter of it clear round each, each
  file printed whole (never recoloured, cropped or redrawn), its measured
  padding counted toward the clear space (`app-join.ts`).
- **No store link until launch.** The app is in no store yet, so no store
  URL prints anywhere on the home: the code and both badges open the
  download page, and the download page's stamp
  (`DOWNLOAD_HERO_COPY.storeStamp`, read through `wordsAt`) stands beside
  the badges, each badge's link described by it. A badge links to its
  store only once that store's page is live, and the stamp goes when the
  download page's words drop it.

### The focus stage

At the briefing's foot the desk shows the rest of the ballot in focus: a
stage as tall as its own content (no viewport floor), on the briefing's
column, bound to the same ballot as the spotlight's middle, and mounted only
once the briefing is open. The spotlight never moves by
itself, so the stage's height changes only on the reader's own step. Code:
`components/home/desk/FocusStage.tsx`, `focus.ts` (its view, pure),
`hooks/useVoteDetail.ts` (the record read), `hooks/useNearView.ts` (when it
nears view), copy in
`@sync/civic/press/FocusStage.copy`, the record's fact labels from
`VOTE_DETAIL_COPY`.

- **What it adds.** Only what the briefing does not print: its header holds
  where, the question and the count, and its results chapter the split, so
  the stage prints neither again. It adds the full description (the record's
  description, the demo's brief); the record's dates (opened, closes, time
  left); for a Knesset item, its background (the
  official document's automated summary with its note, the item type, the
  Knesset, the session and its date, the agenda line, the official
  document); and the way on: the vote's own page for a ballot on the record,
  and for the demo a line saying it is a demonstration, with no link (demo
  ids are invented).
- **Live parts come from the desk.** The ballot and its tally are the
  desk's own, so nothing in the stage drifts from the briefing.
- **The record's extra read.** `GET /api/votes/[id]`, through the one
  `useVoteDetail` the topic dialog reads with too: only for a ballot on the
  record, only once the stage is within a viewport of view (so a drag of the
  spotlight, which happens above it, reads nothing), each ballot once a
  visit (the stage prints nothing of the reader's own, so a held record
  never goes stale), an answer for another ballot never printed under the
  current one. A failed read leaves the record's blocks unprinted; the
  stage stands without them.
- **Its ground.** The briefing's own: the stage is the briefing's last block,
  under a hairline, in the briefing's column; the exit seam follows it. Vote
  tones are the Uxy `color.vote.*` tokens.
- **Its motion.** Each block rises into place as its leading edge comes
  into view, arriving once it has travelled its own rise whatever its
  height, so a long block is never faint while it is read (a `view()`
  timeline, under `@supports` and `prefers-reduced-motion: no-preference`);
  with motion reduced, or without timelines, it stands at once.
- **Wiring.** `briefing/DeskBriefing.tsx` renders `<FocusStage>` at its foot
  with the ballot, its tally, whether the visitor answered, the source, the
  locale and the desk's clock.

Acceptance: F1 the stage prints the spotlight's ballot and a detail read for
another ballot never prints under it; F2 no option's votes or share before
the visitor answers; F3 no read for the demo, none before the stage nears
view; F4 Uxy tokens only (the home's token guard); F5 its content on the briefing's column, no floor on its height, its
text never clipped.

### The claims

Under the desk the home prints three of the thesis's claims (`THESIS_BEATS`),
each its own section with its own idea (owner direction 2026-12-17): the
claim, and the record that makes it true drawn as one picture of that
record. No shared template, no cards, no kit parts; the live map, the score
sheet and the court print on no part of the home (the map and the score
sheet stay on the bento study). Code: `components/home/claims/`.

**What the three share.** Each is one full-width band (its ground runs to
the page's edges), in the desk's measure, its
content at the reading side's start: the claim as an h2 at title size in
the display face, its note a line under it, the record, and its door
(`CHAPTER_DOORS`, location-aware through `chapterDoor`) as an underlined
link at the band's foot - no pill, no arrow. No kicker, no stress colour in
the headline: the accent marks one thing in each picture, what is newest or
what has carried. Nothing moves; every value is a Uxy token.

| Band | Ground | The picture | Read |
| ---- | ------ | ----------- | ---- |
| `claim-listen` we listen | paper | **The listening line**: one bar per day since the first topic was heard, its height that day's topics, oldest at the reading side's start, the newest day in the accent; the months marked under it. Beside the claim, every topic heard so far at twice display. Under the line, what was heard as one proportional strip of its categories, each named with its count; then the towns: how many authorities, and the busiest as one sentence. | `heardLedger` |
| `claim-majority` the civic majority | ink | **The ballot field**: one ring per open ballot. A ring with no votes is hollow; its fill rises with its votes toward the mandate's floor (`MANDATE_MIN_BALLOTS`), and a ballot at the floor is solid in the accent. A legend names the three states; one sentence says how many are open, where (the Knesset, the authorities) and how many votes they hold. | `activeVotes` |
| `claim-score` the score | paper | **The arithmetic**: the score shown as it is computed - the items where the Knesset voted as the public did ÷ the items both decided = the representation score, each term a figure at twice display; an unmeasured term an em dash under its word. Under it, the five axes in one quiet row, each its score or unmeasured. Marks the home's `claim` census section. | `governmentStats` |

- **The record or nothing.** Every figure is read; an unread figure prints
  withheld, an empty record says so, a failed read says it could not be
  read. No demonstration.
- **Accessible.** Each picture is one `role="img"` with a sentence that says
  what it shows (its totals and its extremes); the figures beside it are
  text. RTL and English both read from the reading side's start; the
  listening line runs with the reading direction.
- **Pure parts.** The ledger's tally (`tallyHeard`), the day series with its
  empty days (`heardDays`), the ballot field (`ballotField`) and the
  arithmetic (`scoreArithmetic`) are pure, in `@sync/civic`, with tests.

Acceptance: C1 the home prints the three bands under the desk in that order,
each one section (docs/HOME_SHEETS.md H1); C2 no figure on them is stamped
as a demonstration; C3 at 390 px nothing overflows or clips (H3, and the
listening line keeps every day); C4 Uxy tokens only (the token guard).

## 3. Behaviour

| Moment | What happens |
|---|---|
| Land | First open ballot of the chosen scope. Participation (count, volume per group, arrivals) prints at once; the split is veiled. |
| Tap an answer | The key latches and the split unveils: chamber seats fill, cut rows take their colours, the trend draws. One orchestrated reveal; no other entrance motion. |
| Counting (record) | A tap is the visitor's choice at once and counts only when the server records it, through the site's one casting path (`submitParticipation`). Signed out or unverified, the choice is parked for the session, the visitor signs in or verifies and returns to the home, and the parked choice is cast on return. The ballot says "chosen, not counted yet" until then. |
| Counting (demo) | The answer is kept on the device only, and the ballot says so. |
| After | "להצבעה הבאה" moves to the next unanswered ballot. |

The split is veiled before answering so the count cannot herd the answer; an
arrival on a ballot the visitor has not answered prints as "a new vote", its
answer veiled with the rest.

## 4. Domain (`@sync/civic/living-consensus`)

- `tally.ts` — unchanged; the desk reads `Tally` / `tallyOf`.
- `breakdown.ts` — unchanged; the cuts print `breakdownOf(reading, options)`,
  withheld rows included.
- `chamber.ts` (new, pure):
  - `apportion(tally, seats)` — largest-remainder (Hare) seats per option,
    summing exactly to `seats`.
  - `hemicycle(seats)` — seat centres in a unit half-annulus. Row count is
    derived from the seat count so a seat's arc spacing matches the row
    spacing; seats per row are proportional to the row's radius; seats are
    returned ordered by angle so apportioned blocks read as wedges.
  - `chamberOf(ballot)` — the chamber a ballot is decided in: the Knesset
    (`KNESSET_SEATS`), a council whose size the source supplies, or — when
    none is known — the public counted per hundred voters.
- `demo-booth.ts` — `leanAt` / `demoBallotAt` take the vote list they cycle
  (default `DEMO_BOOTH`), so the desk's demo reuses the same drift.
- `demo-desk.ts` (new): `DEMO_DESK`, the desk's invented ballots (Knesset and
  municipal) with a brief, a chamber, a pull (how busy it is), an open window
  and, for Knesset bills, how the chamber voted. One clock (`deskTickAt`,
  shared by every visitor) drives everything:
  - `deskOptionsAt(vote, tick)` — the answers the vote's window has drawn by
    the tick. Windows follow each other, so the count and the close
    (`deskClosesAt`) are one series: the count never falls within a window
    and starts again exactly when the close comes round.
  - `deskArrivalAt(tick)` — one invented answer per tick: the vote by pull,
    the option by the drifting lean, the age band by the same invented
    residents the cuts split by, the town by population (`MUNICIPALITY_GEO`)
    for Knesset ballots and the ballot's own town otherwise.
  - `deskLandedToday(tick)` — answers since midnight in `CIVIC_TIME_ZONE`.
  - `deskTrendOf(vote, tick)` — the for-share history from the same drift:
    the settled stretches on the clock's grid, oldest first, then the
    stretch still filling, on its way to the share it settles at;
    `deskTrendDriftAt(tick)` — how far that stretch has run, 0-1.
  - `deskPlacesOf(vote, counts)` — a national ballot's answers over the
    largest towns (`DEMO_DESK_PLACES.reach`): each its population's share,
    split by the vote's lean with the town's own fixed stray, signed and
    scaled by the vote's tilt, so a town leans the same way on every bill
    that divides the same way. None for a municipal ballot.

## 5. Sources

One port, two adapters, chosen per request:

| Source | Ballots | Live counts | Cuts | Arrivals | Answer |
|---|---|---|---|---|---|
| `record` | `spotlightVotes()` | `useLiveTallies` | not yet printed (§8) | none: the field is ballot-blind | `useDeskCast` → `submitParticipation` |
| `demo` | `DEMO_DESK` | `deskOptionsAt` at the `useDeskDemo` tick | `demoReadingAt` | `deskArrivalAt` | `useDeskAnswers` (device only) |

Selection: `?demo=1` / `?demo=0` (`DEMO_QUERY_FLAG`) win, read on the client
so the page keeps its incremental cache; otherwise `HOME_DESK_SOURCE`
(`demo` | `record`); unset → `demo` outside production, `record` in
production. The record's read starts on the server whatever the configured
source and is handed to the desk in flight (a promise): the demo prints at
once and never waits on it, and the record suspends on it under a boundary
that says the ballots are loading, so a slow or unreachable record never
holds the page. The demo always prints a visible
"נתוני הדגמה" mark.

The option presentation rule (tone per position, print order for the chamber
and every bar) has one owner: `components/home/desk/tones.ts`. The colours
by tone, and an ink ground's roles (abstain and the veil at a strength of
paper, the ground's rules and quieter words), live in
`desk/Tones.module.css`, read by every part that prints on more than the
desk: the hemicycle, the trend, the arrivals and the hero's shares. Each role
reads the ground's value and falls back to the desk's.

## 6. Copy

`packages/civic/src/press/VoteDesk.copy.ts`, `Record<Locale, VoteDeskCopy>`;
counted strings take a count. Answer labels are the ballot's own options.

The hero reads `OpeningHero.copy.ts`: the paper's reminder, its standfirst
and its call (`OPENING_COPY`), the masthead's tagline, and the desk's chamber
lines, voters, trend, arrivals, demo mark and loading line, read from their
modules; it adds only the line over the chambers, the house's name over
each (`scopeHeads`, by scope), and a chamber's spoken name (its line, the
ballot and the split).

The sheet before the colophon reads `AppJoin.copy.ts`: the sign-up desk's
title and note, the bento's sign-up link, the bar's sign-in and board, and
the ask's kicker, read from their own modules; it adds only the app tile's
line, the code's name and each badge's own words as its alternative text.

## 7. Acceptance

- D1 First screen: the hero, its reminder and both chambers at 1440×900. The
  desk from its question's landing: at 1440×900 the title row, the ballot,
  its keys and its neighbours without scrolling; at 390×844 the ballot and
  its keys.
- D2 One tap on an answer latches it and unveils the split within one frame
  budget; no navigation.
- D3 `apportion` sums to the chamber's seats for any tally, and an option with
  the larger tally never gets fewer seats.
- D4 `hemicycle(n)` returns n seats, all inside the half-annulus, none
  overlapping, for every n in 9…150.
- D5 Demo counts rise while the tab is visible and hold while hidden;
  `prefers-reduced-motion` keeps the numbers updating without animation.
- D6 Demo mode always shows the demo mark; record mode never does.
- D7 Keyboard: the answers, the scope switch and the cut switch are buttons
  (`aria-pressed`) in reading order with a visible focus ring; a screen
  reader hears the day's count once a minute (polite), never per arrival.
- D8 Record mode never counts a choice the server has not recorded, and a
  signed-out tap returns to the home with the choice cast.
- D9 Every page prints the quiet chrome; no page prints a ticker.
- D10 A national ballot's cuts open on the map with a dot per placed town; a
  municipal ballot offers no location tab.
- D11 With the record unreachable, the demo desk paints and is interactive
  within the page's first second (measured 0.67s / 1.17s during a 522).
- D12 The hero seats each scope's open ballot with the most voters, a tie to
  the one listed first, the whole chamber filled in print order
  (`desk/leading.test.ts`); on the demo the hero and the desk print one
  tick's counts on the server.
- D13 The hero's line of arrivals moves only as an answer lands, never under
  reduced motion or the reader's pause, and no screen reader hears it.

## 8. Open questions

- Record cuts: print `useVoteBreakdown` behind the release gate
  `useSpotlightCuts` already applies, so a real ballot's populations show
  once its counters clear the floor.
- Ballots with options other than the house three print positions 3+ in the
  abstain tone; a categorical tone set would separate them.
- Production source: `record` by default; `HOME_DESK_SOURCE=demo` shows the
  demo, stamped, on a deployment.
- The hero prints its two ballots' split openly, while the desk veils a
  ballot's split until the visitor answers it (§3): when the desk's ballot is
  one of the two leaders, its split shows in the hero before it is answered.
- One demo clock per surface after hydration: the hero and the desk start on
  the page's tick and then step on their own intervals, so they can stand one
  answer apart for part of a beat. A clock shared in `useDeskDemo` would hold
  them in step.
- The desk (`VoteDesk`) seats its chamber, reads its source and names its
  question inline; `seatingOf` (`desk/leading.ts`), `useDeskSource` and
  `DESK_QUESTION_ID` are the shared forms it can take.

## Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| codex | §4–§5 shape and the built desk | 2026-12-15 | incorporated |
| codex | §2 spotlight and quiet chrome | 2026-12-15 | incorporated |
| codex | §2 hero: the page's edition, the palette, the leading read, the feed | 2026-12-16 | incorporated |
| codex (gpt-6-astra) | The claims: the pieces and their census, the panel's reuse of the hero, the record's states, rows and focus, accessibility | 2026-12-17 | incorporated |
