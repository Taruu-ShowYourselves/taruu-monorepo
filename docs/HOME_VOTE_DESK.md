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

```
┌ chrome (BentoChrome, unchanged) ───────────────────────────────┐
│ [כנסת ישראל | הרשות שלי]                 ● 1,284 קולות בשעה האחרונה │
│ ┌ ballot ─────────────────────────────────────────────────────┐ │
│ │ כנסת ישראל · הצעת חוק · נסגרת בעוד יומיים                     │ │
│ │ <question, display face>                                     │ │
│ │ <one-line brief>                                             │ │
│ │ [  בעד  ]  [  נגד  ]  [ נמנע ]                                │ │
│ │ הבאה ←   3 מתוך 10 פתוחות                                      │ │
│ └──────────────┬───────────────────────────────────────────────┘ │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│▓▓▓ background (ink) starts under the ballot ▓▓▓▓▓│
│▓ public chamber (hemicycle)     │  the cuts: age / camp / gender ▓│
│▓ vs. how the chamber voted       │  diverging rows per group     ▓│
│▓ trend (last hours)              │  arrivals (live, coarse)      ▓│
│▓ queue of the other open ballots                                 ▓│
└──────────────────────────────────────────────────────────────────┘
```

- The ballot is light paper on the ink background; the background begins under
  the ballot's lower half so the stats read as the ballot's ground.
- Phone width: one column, ballot first, the three answers reachable by thumb
  without scrolling.
- RTL throughout; the hemicycle fills from the start side (right) in option
  order: for, abstain, against.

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

## 5. Sources

One port, two adapters, chosen per request:

| Source | Ballots | Live counts | Cuts | Arrivals | Answer |
|---|---|---|---|---|---|
| `record` | `spotlightVotes()` | `useLiveTallies` | not yet printed (§8) | none: the field is ballot-blind | `useDeskCast` → `submitParticipation` |
| `demo` | `DEMO_DESK` | `deskOptionsAt` at the `useDeskDemo` tick | `demoReadingAt` | `deskArrivalAt` | `useDeskAnswers` (device only) |

Selection: `?demo=1` / `?demo=0` (`DEMO_QUERY_FLAG`) win, read on the client
so the page keeps its incremental cache; otherwise `HOME_DESK_SOURCE`
(`demo` | `record`); unset → `demo` outside production, `record` in
production. The record's ballots are read whatever the configured source, so
either flag finds its ballots. The demo always prints a visible
"נתוני הדגמה" mark.

The option presentation rule (tone per position, print order for the chamber
and every bar) has one owner: `components/home/desk/tones.ts`.

## 6. Copy

`packages/civic/src/press/VoteDesk.copy.ts`, `Record<Locale, VoteDeskCopy>`;
counted strings take a count. Answer labels are the ballot's own options.

## 7. Acceptance

- D1 First screen (1440×900 and 390×844) shows a ballot title and three
  answer buttons without scrolling.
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

## 8. Open questions

- Record cuts: print `useVoteBreakdown` behind the release gate
  `useSpotlightCuts` already applies, so a real ballot's populations show
  once its counters clear the floor.
- Ballots with options other than the house three print positions 3+ in the
  abstain tone; a categorical tone set would separate them.
- The site chrome (masthead, ticker, footer) is unchanged; the desk is the
  whole home's body.
- Production source: `record` by default; `HOME_DESK_SOURCE=demo` shows the
  demo, stamped, on a deployment.

## Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| codex | §4–§5 shape and the built desk | 2026-12-15 | incorporated |
