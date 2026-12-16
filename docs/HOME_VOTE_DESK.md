# The vote desk

The home's first screen is a ballot. A visitor reads one open question, Knesset
or municipal, and answers it with one tap. The answer opens the background:
how the public is voting, apportioned into the chamber that decides, and split
by the populations behind it, all moving while the visitor watches.

Owner direction (2026-12-15): focus on Knesset and municipal votes; voting
starts immediately; statistics sit below the vote, as its background, by
population; dummy data so the page reads live.

## 1. Problem class

Every open ballot on the record — Knesset bills mirrored by `syncKnessetAgenda`
(`place === KNESSET_SCOPE`) and municipal questions — needs the same three
things on the home: a question a visitor can answer without leaving the
screen, an answer that is acknowledged at once, and a population picture that
makes the answer mean something. The desk is one composition for the whole
population, not a layout per ballot.

## 2. Layout

The whole desk is one screen: at 1440×900 the ballot, its keys and the
ground's three panels print without scrolling; on a phone the ballot and its
keys print above the fold and the ground follows.

```
┌ quiet bar: wordmark ··························· menu · EN · sign in ┐
│ [כנסת ישראל | הרשויות המקומיות]          ● 110,529 קולות היום  הדגמה │
│ ┌far┐ ┌back┐ ┌ ballot ───────────────────┐ ┌ahead┐ ┌far┐            │
│ │   │ │    │ │ place  stage  closes  1/5 │ │     │ │   │            │
│ │   │ │    │ │ question (3 lines max)    │ │     │ │   │            │
│ │   │ │    │ │ brief (2 lines max)       │ │     │ │   │            │
│ │   │ │    │ │ [ בעד ] [ נגד ] [נמנע]     │ │     │ │   │            │
│▓└───┘▓└────┘▓│ answered · next →         │▓└─────┘▓└───┘▓▓▓▓▓▓▓▓▓▓▓▓│
│▓ chamber: public | Knesset  │ who votes what │ trend / arrivals     ▓│
│▓ legend: public  knesset    │ rows by group  │ (4 newest)           ▓│
└──────────────────────────────────────────────────────────────────────┘
```

- **Chrome.** Every page prints the quiet chrome (owner direction
  2026-12-15): the bar is one line - the app icon, the menu, the language and
  the way in - at every width; there is no ticker; the colophon is one
  compact band (mark and tagline, three link columns, a one-line subscribe
  ask, and under a hairline the legal line, contact, founders' group and
  accounts). Every control in the chrome is one family: the tap height, a
  hairline, the pill, the display face. The desk's own line carries the live
  figure (the day's answers on the demo, the ballots open now from the
  chrome's live ledger on the record).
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
- **Ground.** Ink, rising behind the spotlight's lower part: the public
  apportioned into the chamber beside how the chamber voted, with a legend
  table of both; the cuts; the trend over the newest arrivals (printed only
  where the source has them).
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
  - `deskTrendOf(vote, tick)` — the for-share history from the same drift.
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
and every bar) has one owner: `components/home/desk/tones.ts`.

## 6. Copy

`packages/civic/src/press/VoteDesk.copy.ts`, `Record<Locale, VoteDeskCopy>`;
counted strings take a count. Answer labels are the ballot's own options.

## 7. Acceptance

- D1 First screen: at 1440×900 the ballot, its keys, its neighbours and the
  ground's three panels without scrolling; at 390×844 the ballot and its keys.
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

## 8. Open questions

- Record cuts: print `useVoteBreakdown` behind the release gate
  `useSpotlightCuts` already applies, so a real ballot's populations show
  once its counters clear the floor.
- Ballots with options other than the house three print positions 3+ in the
  abstain tone; a categorical tone set would separate them.
- Production source: `record` by default; `HOME_DESK_SOURCE=demo` shows the
  demo, stamped, on a deployment.

## Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| codex | §4–§5 shape and the built desk | 2026-12-15 | incorporated |
| codex | §2 spotlight and quiet chrome | 2026-12-15 | incorporated |
