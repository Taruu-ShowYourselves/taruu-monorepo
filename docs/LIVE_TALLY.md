# The live tally

Owner direction, 2026-10-23: the opening shows vote boxes. Every open vote's
answer moves live, slowly, as residents answer, the boundary between for and
against travelling left and right. Each vote breaks its answer down by who
answered: gender, community, political camp and more. Every vote has a live
page. Every topic that closed without an answer reopens.

This document is the target. Its backlog rows run in docs/SITE_BENTO_LIVE.md
§8, rows 27 onward.

## 1. Problem class and population

One instrument, printed wherever an open vote is printed: the vote's answer
as it stands, moving when a ballot lands, with who answered beside it.

| Population | Members |
|---|---|
| Votes | Every open vote: the topics reopened by §7, and every vote opened after them |
| Surfaces | The opening's vote boxes (§5) and the vote's page, `/votes/[id]` (§6). The desks adopt the instrument after them (§9) |
| Signals | Ballots (`vote_options` counters, already on Supabase Realtime), readers present (Realtime Presence), breakdown releases (§4.4) |
| Dimensions | The breakdown table (§4.1). A new dimension is a row in it |

The instrument is one model, one transport and one component. A surface that
prints an open vote composes them; it never re-derives a share, a motion rule
or a suppression rule.

## 2. The house rule this changes

Until now an open ballot printed no split. The civic votes section printed
participants, source activity and time left; the vote's page showed results
only to a resident who had answered, or after the close
(docs/CIVIC_VOTES_SECTION.md §3). The reason was herding: a visible lead
pulls later answers toward it.

The owner's rule from 2026-10-23: **an open ballot prints its live split**,
on the opening and on its page. The risk of herding is accepted. What keeps
the print neutral stays:

- The bar is one stacked bar of every actual option (never assume two
  buttons), its segments in authoring order (`byAuthoring`: בעד, נגד,
  נמנע, then custom answers). For the default table, the boundary between
  for and against is the bar's first boundary, and it is the one that
  travels. The bar never re-sorts by result.
- Every option prints in one ink. Options are told apart by their label and
  their texture, by position in a texture table (solid, halftone, open,
  then further screens for custom answers), never by a stance colour.
- Labels and figures print in a legend beside the bar, so a thin segment
  never hides its option.
- No winner highlight, no "leading" word, no larger figure for the larger
  share.
- Zero ballots print as no split ("no ballots yet"), never as an even split.
- The neutrality tests split in two. Everything but the bar's widths and
  figures stays byte-identical when the leader flips; the bar's own test
  checks that only widths and figures change. The field (the canvas and the
  scene) stays ballot-blind.

## 3. Motion: the bar moves only on a ballot

- A boundary moves when, and only when, a counter changes. There is no idle
  drift, no jitter and no simulated movement. The New York Times' 2016
  election needle drew wide criticism because its jitter was noise that
  readers took for data.
- The bar prints at its share on first paint. There is no grow-in from
  zero: an entrance animation is motion that no ballot caused. The vote
  page's results bars lose theirs.
- A move eases to the new share on the kit's motion tokens
  (`@sync/design-tokens/animations`), an easing that never overshoots. A
  bounce past the share would print a split that never existed. "Slowly" is
  the slowest duration token (`durations.slowest`) on the press curve
  (`easings.press`), not a literal.
- Ballots that land during a move retarget it from where the boundary is.
  The bar never queues a backlog of moves.
- Liveness is the presence dot's breath (§3.2): a signal about the
  connection, never about the split.
- Reduced motion: the boundary jumps to the share and the dot is still
  (`useMotionAllowed`).
- A dropped connection is printed ("reconnecting"), and the vote is re-read
  when it returns, so nothing missed offline stays missing.

### 3.1 Transport

One stream of `vote_options` changes: Postgres Changes, already in the
`supabase_realtime` publication and gated by RLS (migration
20260728000003). The chunked filters, the backoff reconnect and the
re-read on reconnect move out of `useCivicLive` into one transport module.
The field's activity layer, which drops every count at `toLiveEvent`, and
the tally, which keeps them, both run on it.

The synchronisation contract:

- One subscription per surface. The surface that prints the boxes, or the
  vote's page, owns the channel and hands counts to every bar it prints.
- Subscribe first, then read the snapshot, then apply the changes that
  arrived in between. A counter only rises while its vote is open, so
  reconciling is the larger of the two values per option. A counter that
  could fall (a moderation removal) is corrected by the next re-read.
- On reconnect, read the snapshot again and reconcile the same way.
- An `INSERT` (a new option set) and a vote's close are membership changes,
  not ballots. They re-read the surface's votes; they never move a bar.

Supabase recommends Broadcast from the database for large fan-out, because
Postgres Changes checks RLS once per subscriber per change. The opening
subscribes to the boxes it prints and a vote's page to one vote; the move
to Broadcast is a backlog row (§9), taken when measured concurrency nears
the plan's quota.

### 3.2 Readers present

Realtime Presence, one channel per vote (`vote:<id>`). What it counts is
open pages, not people, and the words say so: "N viewing now".

- Only the vote's page tracks. Each tab tracks one random key, with no user
  id and no location, and only while the page is visible: it untracks when
  the tab is hidden and when it leaves, so background tabs do not count.
- The opening's boxes listen to their votes' channels without tracking, so
  a visitor on the opening is never counted as viewing a vote.
- A presence count is a connection fact, not a claim about anyone's answer,
  so it prints from 1.

## 4. Breakdowns

### 4.1 Dimensions

One table in `@sync/civic` (`breakdown.ts`) holds each dimension, its values
in print order, and its source. Words live in its copy module.

| Dimension | Values | Source |
|---|---|---|
| gender | woman, man, other | declared |
| community (לאום) | Jewish, Arab, Druze, other | declared |
| political camp | right, centre-right, centre, centre-left, left | declared |
| religiosity | haredi, religious, traditional, secular | declared |
| age | 18 to 24, 25 to 34, 35 to 44, 45 to 54, 55 to 64, 65 and over | the verified identity document's date of birth, as a band |

Every declared dimension also offers "prefer not to say", which is stored as
no answer and never printed as a row.

### 4.2 Consent and storage

Political opinion, ethnic origin and religious belief are information of
special sensitivity under the Privacy Protection Law (Amendment 13). They are
collected only:

- optionally, one dimension at a time, after a notice of the one purpose:
  printing aggregate breakdowns of answers;
- with a versioned consent, recorded as the identity documents record theirs
  (`consent_version`, `consent_at`);
- into `voter_profiles` (one row per resident, `answers jsonb`, own-row
  read under RLS, writes through the API with the service role), erasable on
  request (§14).

The API validates answers against the dimension table, so the table is the
one rule and a new dimension needs no migration.

### 4.3 Recording: counters, never ballot profiles

A breakdown is stored as counters only:
`vote_breakdown_cells (vote_id, dimension, value, option_id, pending,
released)`. There is no row per ballot. A per-ballot row, even without a
user id, would join every dimension of one answer into a profile, and its
order would link it back to the identified ledger.

- The participate route computes the voter's cohort at the moment of the
  ballot: the consented, validated answers, and the age band from the
  verified date of birth. The dimension table and the bands stay in one
  place, the app's domain.
- `cast_vote` takes the cohort and, only when it records a new ballot,
  adds one to `pending` of each (dimension, value, chosen option) cell, in
  the same transaction and under the vote lock it already takes. A replayed
  or refused cast moves nothing.
- A cell releases when its `pending` reaches the release floor: `released`
  takes the whole of `pending`, which returns to zero. Released counts are
  therefore always zero or at least the floor, and every published change
  of a cell carries at least the floor's worth of answers.
- The floor is the database's (`breakdown_release_floor()`), stated once
  with its reason. The read returns it with the counts, for the words that
  print it.
- Erasing a profile stops future contributions. Counters already released
  are aggregates of at least the floor and stay.

### 4.4 What prints

- One dimension at a time. Never a cross-tab.
- A row (one value of a dimension) prints when at least two of its options
  have released answers. A row of one released option would say how every
  member answered, so it is withheld until a second option releases.
- Shares from released counts, with the row's released count, in the
  dimension's print order.
- Each dimension prints how many of the vote's answers are not yet in it
  (undeclared or still pending), as one count with no option.
- Nothing pending prints, and no count per option of undeclared answers
  prints.
- A vote with no printable row prints the empty state with the floor it
  prints from.

What this protects and what it does not. No published change of a cell
carries fewer than the floor's answers, so a single answer cannot be read
off a moving row, and no unanimous row prints. The counts are exact, not
noised: a reader who already knows how every other member of a released
batch answered can still infer the last one. The adversarial tests (L3)
pin the guarantees that hold.

## 5. The opening's vote boxes

`opening-notch` keeps its composition. Its rail becomes the live booth:

- **a** (spot): the vote boxes. The open votes with the most pressure
  (`rankByPressure`, the house ranking), each identified by its vote id so
  a box never swaps its topic under a reader. Each box prints its place, a
  title clamped to two lines and linked to the vote's page, the live bar
  with its legend, and the facts that carry no stance: the answer count,
  the viewers and the time left. The read takes a fixed number of boxes
  (`BENTO_LIMITS.booth`). Below the kit's narrow width, where the sheet's
  tiles stack, the tile prints the first box; above it, every box, and the
  tile takes the rail's flexible row.
- **b** (media): the rail's plate. On a wide screen it gives way while the
  booth prints boxes, since the boxes and a plate do not both fit one
  opening. Once breakdowns print (§4), b becomes the breakdown of the
  first box, titled with that vote and linked to its page, one dimension
  at a time; every dimension prints on the vote's page.
- **c**: unchanged.

One stream serves every box (§3.1): a ballot moves its own box's bar, an
option set that changes re-reads the page, and a dropped connection is
printed and re-read when it returns. With no open vote, or none readable,
the tile prints the open count over its dot discs.

`?demo=1` swaps in the demo booth (`demo-booth.ts`) on the house's demo
terms (`demo-mandate.ts`): three invented topics fed by an invented,
deterministic stream whose lean drifts slowly, stamped in the bars'
eyeline with a link back to the record, never read from or written to the
ledger. It shows the motion before residents answer; the record and the
demo never mix on one screen.

The wire table row and the H series follow (docs/HOME_SHEETS.md).

## 6. The vote's live page

`/votes/[id]` prints, for an open vote and for every reader:

- the live bar in the count tile beside the participation flow, under the
  answer count; the flow's options and the results print the same live
  shares, each at its share on first paint and moving only on a ballot;
- the pages open on the vote ("N viewing now"); the page tracks while it
  is visible (§3.2);
- the breakdown, every dimension, once breakdowns print (§4);
- "reopened" with its date when the topic was reopened (§7).

A closed vote prints its final bar, still; with no answers it says so as
the record does ("closed without an answer"), never "no votes yet". A
vote whose option set changes is read again.

## 7. Reopening

Migration `20261023000001_vote_reopening.sql`:

- `votes.reopened_at`: when the topic was last reopened; null if never.
- `vote_reopenings`: an append-only ledger of each reopening, with the prior
  status and end date, the new end date and the reason. Enforced by a
  trigger and revoked privileges, as `space_audit_log` is.
- `vote_is_answerable(id)`: the half of `vote_is_openable` that is not the
  window (not hidden, not flagged, at least two distinct non-empty
  choices). `vote_is_openable` is restated as answerable and inside its
  window, so it answers as before.
- `reopen_closed_votes(reason)`. It first runs `sync_vote_lifecycle()`, so
  an expired row still marked open or pending is closed before selection.
  It then reopens every vote that closed by its clock (`end_date` passed),
  is answerable, has no ballot in the ledger (`user_votes`), and was given
  a positive window:
  - `ended` and `failed` reopen. `resolved` reopens only when no
    certificate (`vote_nfts`) was issued for the vote. `resolving` never
    does: a resolver is working on it.
  - The window is the one the current opening was given:
    `end_date - coalesce(reopened_at, start_date)`, counted from now. A
    second reopening gets the same window, not one grown by the time it
    stood closed.
  - The row turns `active` with its new deadline and `reopened_at`, its
    resolution is cleared so the resolver settles the new window, and the
    ledger row is written, in one statement.
  - A closed vote with ballots keeps its record and is counted as kept.
  - A closed vote cannot take a ballot (`cast_vote` refuses it), so the
    no-ballot check cannot race a cast.
- The owner's call, run once by the migration: every topic that closed
  without an answer, as of the moment it is applied.

`opened_at` keeps the first opening. The ledger holds the prior status, end
date and resolution, so a reopening can be undone, but only for a vote that
has still taken no ballot. The session cannot reach production, so the owner
applies the migration.

## 8. Acceptance

| Id | Check |
|---|---|
| L1 | Unit: shares from option counts in authoring order; zero ballots is no split; a custom-option vote prints every option |
| L2 | Unit: neutrality permutation. Flipping the leader changes only the bar's widths and figures |
| L3 | Unit and SQL, adversarial: one ballot never moves a released cell; a cell's released count is zero or at least the floor; a row of one released option never prints; a replayed or refused cast moves no counter |
| L4 | SQL: reopening. Which rows (each status, with and without ballots, hidden, flagged, one choice, a certificate), the window, a second reopening's window, the ledger, idempotence, append-only |
| L5 | Unit: reconciliation. A change that lands before the snapshot is kept; the larger count per option wins; an `INSERT` re-reads and moves no bar |
| L6 | e2e: the opening prints its boxes, each with a bar, and nothing clips at 390 and 1440; the vote's page prints the bar for an open vote to a reader who has not answered |
| L7 | e2e: no bar transitions on first paint; reduced motion moves no boundary with a transition |

## 9. Sequencing

1. This spec and its second opinion.
2. The reopening migration and its SQL test. The owner applies it.
3. The transport, the tally model and the bar.
4. The opening's vote boxes.
5. The vote's page: the live bar for every reader, presence.
6. The breakdown: schema, `cast_vote`, the read with suppression, the panel.
7. The questions in settings with their consent. The owner reviews the
   notice.
8. The desks adopt the instrument.
9. The transport moves to Broadcast from the database.

## 10. Open decisions

- **Window.** A reopened topic gets the window it was given, 14 days for an
  ingested topic. A longer window is the owner's call.
- **Notice.** The consent notice for the sensitive dimensions needs the
  owner's legal review before the questions ship.

## 11. Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| codex (gpt-6-astra, read-only) | The no-split reversal and neutrality, motion and the transport contract, presence, breakdown privacy and storage, the reopening's semantics, the rail's capacity | 2026-10-23 | incorporated |
