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

A live split carries one exposure, accepted with it: at low traffic, a
reader who knows the moment a person answered can read that answer off the
bar's movement. The breakdowns never move on one ballot (§4.3), so they add
no such reading.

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
- The segments move on one curve and one clock, so every frame of a move
  sums to the whole: each in-between frame is a split that could exist, and
  a move takes about a second, as animated charts are best read.
- The reader can pause everything live (WCAG 2.2.2, Pause, Stop, Hide): one
  switch in the bar on every page, kept by the stage for the visit
  (`useLivePause`). It is honored where each live value is made, the
  tallies' stream, the demo's, the viewers' count and the ledger's poll, so
  a surface that prints them holds without wiring it; a surface whose own
  reading also refreshes on its own (the booth, the vote's page) holds its
  printed frame as one (tallies, viewers, the clock), so a re-read that
  lands after the pause moves nothing either. Paused, nothing new moves or
  recounts, the reader's own ballot included; a move already under way
  ends its travel. The stage's running parts (the pulse, the ticker) stop
  where they are. Resumed, the latest prints at once. A new surface (another
  vote, leaving the demo) is the reader's own move: it opens with its
  reading and holds it. Reduced motion is not that control: it removes the
  travel, not the updates.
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
- The opening's boxes do not listen to presence. Presence notifies every
  subscriber of a channel on every join and leave, and the plan caps
  presence messages (50 a second on Pro), so the opening's audience
  listening to the votes' channels would multiply every vote page's joins.
  Viewers return to the boxes when the count is kept on the server and
  broadcast at a throttled rate (§9).
- A presence count is a connection fact, not a claim about anyone's answer,
  so it prints from 1.

## 4. Breakdowns

### 4.1 Dimensions

One table in `@sync/civic` (`breakdown.ts`) holds each dimension, its values
in print order, and its source. Words live in its copy module.

| Dimension | Values | Source |
|---|---|---|
| gender | woman, man | declared |
| community (לאום) | Jewish, Arab, Druze, other | declared |
| political camp | right, centre, left | declared, self-placed |
| religiosity | haredi, religious, traditional, secular | declared |
| age | 18 to 24, 25 to 34, 35 to 44, 45 to 54, 55 to 64, 65 and over | the verified identity document's date of birth, as a band, under the breakdown's consent |

The values follow the Israel Democracy Institute's surveys (the Israeli
Voice Index and the Democracy Index): gender, nationality, the self-placed
camp on its three points and the age bands, so a vote's breakdown reads
beside the country's published ones. Religiosity takes four points: the
Central Bureau of Statistics' five for Jews merge their two traditional
points, and the same four serve the scale IDI uses for Arab respondents
(very religious, religious, traditional, not religious). Each dimension
prints in its natural order: age ascending, religiosity from haredi to
secular, camp from right to left.

Every declared dimension also offers "prefer not to say", which is stored as
no answer and never printed as a row.

The table (`DIMENSIONS`) also says how each value is read: a declared
answer from the resident's stored answers, the age band from the verified
date of birth on the day in Israel. Values are slugs, the shape the
database accepts.

### 4.2 Consent and storage

Political opinion, ethnic origin and religious belief are information of
special sensitivity under the Privacy Protection Law (Amendment 13). They are
collected only:

- optionally, one dimension at a time, after a notice of the one purpose:
  printing aggregate breakdowns of answers;
- with a versioned consent, recorded as the identity documents record theirs
  (`consent_version`, `consent_at`). The age band takes its own box under
  the same consent: reading the verified date of birth for a breakdown is a
  use the identity document's own consent did not name, so without the
  breakdown's consent a ballot joins no breakdown at all, and without the
  age box the date of birth is never read for one;
- into `voter_profiles` (one row per resident, `answers jsonb`, own-row
  read under RLS, writes through the API with the service role), erasable on
  request (§14).

The API validates answers against the dimension table, so the table is the
one rule and a new dimension needs no migration. A dimension read off the
document stores the resident's choice to be counted in it (`document`),
never the value it reads.

What Amendment 13 (in force since 14 August 2025) asks of it:

- The notice (section 11) says that answering is voluntary and declining
  changes nothing, the one purpose, the controller and how to reach it,
  that nothing about one resident is passed to anyone (only aggregates of
  at least the floor print), and the rights to see, correct and erase.
- Consent is separate from the account's terms, active (no pre-ticked
  box) and recorded, as the Privacy Protection Authority's guidance on
  consent (25 February 2026) asks.
- The table falls under the Data Security Regulations' medium level
  (political opinion, faith). Above 100,000 residents with answers the
  Authority is notified, and a privacy protection officer is appointed
  when such data is processed at significant scale. These duties are the
  owner's.
- The ballot itself can read as political opinion. The ledger
  (`user_votes`) already holds it under the same protections; the
  breakdown adds no row per person.

#### The questions in settings

`/settings/breakdown` holds the questions, one more page on the settings
shelf. It prints from `GET /api/user/voter-profile`: the notice it asks
under, the floor (`breakdown_release_floor()`), the resident's answers and
consent if they gave one, and whether a verified document dates them
(never the date, never the band).

**The notices.** One registry in `@sync/civic` (`consent.ts`) holds every
notice by version: its status (draft, approved, withdrawn) and the
dimensions it asks consent to count. Its text lives in its copy module by
version. New consent is given under the latest approved notice; with none
approved the page prints the latest draft with the questions closed, and
neither the shelf nor the vote's breakdown links to the page until a
notice has been approved. Approving is one change in the registry beside
the text it approves: the status, the day, and the hash of the text. A
unit test hashes every approved text, so an approved text cannot change
under its version; a changed text is a new version, approved again.

**What a consent counts.** A ballot counts a resident only under an
approved notice, and only in the dimensions that notice covers and the
resident answered. A row under a draft, withdrawn or unknown version
counts nothing, and its date of birth is never read. An older approved
consent keeps counting what it covered; a newer notice prints on the page
and asks again. Withdrawing a notice stops every consent given under it at
once, and the owner decides whether those rows are erased.

**The page.**

- The notice prints first and in full, every time, with the floor read
  from the database, never written into the copy.
- One box gives the consent; without it nothing is sent. It is unticked
  unless a consent under this very notice stands, which it shows. Ticked,
  each declared dimension the notice covers asks its question as one group
  of choices. A question a resident answered before shows that answer; one
  never answered, or answered with a value the table no longer takes,
  starts at "prefer not to say".
- Age is not asked. A second box counts the age band read off the verified
  document, ticked only if the resident chose it before. Without a
  verified document it is closed and says why, unless it was chosen
  before, so it can still be unticked. The date of birth is read at a
  ballot only when this box was ticked.
- While a save is on its way, the boxes and the questions hold, so its
  answer never overwrites a choice made after it was sent.
- Beside the form, every answer the row keeps is listed, covered by the
  notice or not, so the resident sees what is held; a value the table no
  longer takes is listed in its stored words, marked as no longer asked. A
  save under a notice sends only what that notice covers, so it replaces
  any other answer with none.
- Withdrawing asks again inline (no browser dialog), then erases the row.
  It prints whenever a row is kept, whatever the notices say, with no
  notice to print among them.

**The API.**

- `PUT /api/user/voter-profile` sends every choice at once: the answers
  (each declared dimension's own value; `document` for a dimension read
  off the document; no key for "prefer not to say"), the notice's version
  and the revision the page read. The server validates the choices against
  the dimension table (`answersOf`), for the dimensions the notice covers
  and no other, and stores what it validated, replacing the row's answers,
  never merging. It takes only the latest approved version. Each save is a
  consent, dated when it lands. It answers with the new revision and the
  consent's date, never the answers.
- The revision is a counter beside the row, in `voter_profile_revisions`
  (migration 20261023000003): it holds no answer, survives a withdrawal
  and goes with the account. Every save and every withdrawal moves it on.
  A save lands only while the revision it names is still the resident's,
  so a save from a stale tab, one sent before a withdrawal that lands after
  it, and one from a page that read before a withdrawal all change nothing,
  and the page is asked to read again. `GET` reads the revision before the
  row, so a write that lands between the two leaves the page an older
  revision, and its save is refused rather than undoing that write.
- Both writes are database functions, `save_voter_profile` and
  `withdraw_voter_profile`, callable by the service role alone. Each takes
  one transaction-scoped advisory lock per resident, so a save and a
  withdrawal of the same resident never interleave, with a row or before
  the first. A ballot reads the row without the lock and sees it before a
  write or after it, never between.
- `DELETE` erases the row, unconditionally and always open, even while no
  notice is approved, and answers the new revision for the page's next
  save. Saving and withdrawing are rate-limited per resident on separate
  counters, so saves never block a withdrawal.
- `GET` is always open to the signed-in resident.
- Every response, an error among them, carries `Cache-Control: no-store`.
  The table's errors carry their code only, so no row's values reach a
  log; nothing logs an answer.
- Cross-site writes are refused by the session cookie (`SameSite=Lax`
  sends none on a cross-site `PUT` or `DELETE`) and by the JSON body. An
  `Origin` check on every unsafe method belongs to the session layer for
  every route, not to this one.

**What withdrawing does, and what the notice says of it.** Withdrawing
erases the answers and the consent at once; ballots cast from then on join
no breakdown. A ballot cast before has already added to its group's
counters, pending or released. Those counts carry no name and cannot be
taken apart, so they stay, and a pending count can still be published as
part of a group of at least the floor. The notice says so before anyone
consents. The answers and the ballots are separate records of the same
account; the published counts carry neither.

### 4.3 Recording: counters, never ballot profiles

A breakdown is stored as counters only:
`vote_breakdown_cells (vote_id, dimension, value, option_id, pending,
released)`. There is no row per ballot. A per-ballot row, even without a
user id, would join every dimension of one answer into a profile, and its
order would link it back to the identified ledger.

- Both ballot paths (the participate route and the payment webhook)
  compute the voter's cohort at the moment of the ballot (`ballotCohort`,
  by `cohortOf`): the consented answers the table holds, and the age band
  from the date of birth of an operator-verified document (one awaiting
  review dates nothing). The profile row is the consent, so consent and
  answers are one read: a withdrawal that commits after it does not reach a
  ballot already being cast. Without the consent nothing more is read, the
  date of birth included.
- The read is optional and has a budget (`COHORT_READ_BUDGET_MS`): a read
  that fails or outlasts it casts the ballot with no cohort rather than
  holding it up or refusing it. A failed read logs which read failed and
  whether its budget ran out, never its cause, which can echo what was
  read. The cohort is never logged.
- A ballot with no cohort names none in its call, so casting never depends
  on the breakdown's migration having been applied.
- `cast_vote` takes the cohort and, only when it records a new ballot,
  adds one to `pending` of each (dimension, value, chosen option) cell, in
  the same transaction and under the vote lock it already takes. A replayed
  or refused cast moves nothing. No cell releases inside a cast. A cohort
  that is not a flat object of slugs is refused before the ballot is
  touched (TV005), and the app casts again with no cohort, so a fault in
  the breakdown never costs a resident their ballot.
- Releases run on their own pg_cron job (`release_vote_breakdowns`) at the
  lifecycle's five-minute cadence, never on a ballot, and apart from
  `sync_vote_lifecycle`, so a failed release never rolls back the
  lifecycle. A cell releases when its `pending` has reached the floor, and
  only in a vote with at least the floor's number of new ballots since its
  last release (`participant_count` against the private watermark in
  `vote_breakdown_releases`, read again under the vote's lock, moved only
  by a release); `released` takes the whole of `pending`, which returns to
  zero. A run takes a bounded batch of due votes in a fixed order and skips
  a vote a cast is holding, so no cast waits on a release past its
  deadline. Released counts are therefore always
  zero or at least the floor, every published change of a cell carries at
  least the floor's worth of answers, and no release can be pinned on one
  ballot by its time: it mixes at least the floor's number of answers cast
  since the last one.
- The floor is the database's (`breakdown_release_floor()`): 11, so no
  published count runs from 1 to 10, the cell-size rule of the US federal
  health data standard (CMS), stricter than the UK statistics office's
  suppression below 10. It is stated once with its reason; the read returns
  it with the counts, for the words that print it.
- Erasing a profile stops future contributions. Counters stay, released
  and pending alike: with no row per ballot there is nothing to subtract
  one resident's answer from.
- Cells, the watermark and the profiles are under row-level security with
  every grant to `anon` and `authenticated` revoked (a resident reads only
  their own profile), and none of them is in a Realtime publication: a
  cell's key alone names a group.

### 4.4 What prints

- One dimension at a time. Never a cross-tab.
- A row (one value of a dimension) prints its split when at least two of
  its options have released answers. A row of one released option would say
  how every member answered, so its split is withheld until a second option
  releases.
- Every value prints as a row in the dimension's order; a row whose split
  is withheld says so ("too few answers yet") with no count, rather than
  vanishing.
- Shares from released counts, with the row's released count, in the
  dimension's print order.
- Each dimension prints how many of the vote's answers it does not print
  (undeclared, still pending, or in a withheld row), as one count with no
  option. It is the vote's total less the printed rows, a count of no
  group, so it may run below the floor.
- The server applies all of this before anything leaves it
  (`vote_breakdown_reading`, then `suppressedOf` over the vote's own
  options): only the cells of the rows that print are sent, so a withheld
  row leaves as its value alone, with no count. The page prints with
  `breakdownOf` over the options it holds; printing over what was sent
  prints what printing over the whole reading would, and a page holding
  fewer options can only withhold more.
- Nothing pending prints, and no count per option of undeclared answers
  prints.
- A vote with no printable row prints the empty state with the floor it
  prints from.

The read (`GET /api/votes/[id]/breakdown`) runs on every request and is
never kept (`no-store`, no shared read): the tag cache records no
invalidation in production, so a kept reading would outlive a takedown.
The counters are read first and the vote's visibility after them, so a
hide that commits before the vote is read takes the breakdown with it; a
vote the public cannot see is not found and prints nothing. A body that is
not a reading, a count below its floor among them, fails closed on the
server and again on the page, and prints as a failed read with nothing of
it. The page reads again on the release job's cadence
(`RECORD_READ.breakdownSeconds`) while it is visible, at once when it
comes back overdue, and when the vote's options are read again, one read
at a time. Reads go on under the pause; the sheet holds its whole frame
(key and tables), and a resume prints the latest.

What this protects and what it does not. No published change of a cell
carries fewer than the floor's answers, so a single answer cannot be read
off a moving row, and no unanimous row prints. The counts are exact, not
noised: a reader who already knows how every other member of a released
batch answered can still infer the last one, and the vote's public totals
less a printed row give the answers of everyone outside it, undeclared and
pending mixed in. The adversarial tests (L3) pin the guarantees that hold.

## 5. The opening's vote boxes

The home opens on `opening-spotlight` (docs/HOME_SPOTLIGHT.md): the open
votes at the centre of the first screen, one in the spotlight with its bar,
its legend and its population cuts, the others cascading to each side. It
prints through the same live core as the booth (`useBoothFrame`: one
stream, the option-set re-read, the dropped connection said, one held
frame). Its head's dot is the tally stream's status (`useLiveTallies`), not
presence: it breathes while the stream is connected and says
"reconnecting" in words while it is not.

The booth below stays the bento study's opening (`/bento/notch`), where L6
to L8 run. `opening-notch` keeps its composition. Its rail is the live
booth:

- **a** (spot): the vote boxes. The open votes with the most pressure
  (`rankByPressure`, the house ranking), each identified by its vote id so
  a box never swaps its topic under a reader. Each box prints its place, a
  title clamped to two lines and linked to the vote's page, the live bar
  with its legend, and the facts that carry no stance: the answer count
  and the time left (viewers print on the vote's page, §3.2). The read
  takes a fixed number of boxes
  (`BENTO_LIMITS.booth`). Below the kit's narrow width, where the sheet's
  tiles stack, the tile prints the first box; above it, every box, and the
  tile takes the rail's flexible row.
- **b** (media): the rail's plate. On a wide screen it gives way while the
  booth prints boxes, since the boxes and a plate do not both fit one
  opening. A vote's breakdown on the home prints in the spotlight's card
  (docs/HOME_SPOTLIGHT.md §3.5, §3.9); every dimension prints on the
  vote's page.
- **c**: unchanged.

One stream serves every box (§3.1): a ballot moves its own box's bar, an
option set that changes re-reads the page, and a dropped connection is
printed and re-read when it returns. With no open vote, or none readable,
the tile prints the open count over its dot discs.

`?demo=1` swaps in the demo booth (`demo-booth.ts`) on the house's demo
terms (`demo-mandate.ts`): invented topics (the booth prints its first
`BENTO_LIMITS.booth`, the spotlight every one) fed by an invented,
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
- the breakdown (§4.4): one dimension at a time under tabs that move in
  the reading direction, the options keyed once above the rows and each
  row's split spoken with its counts; beside it, how a group prints and
  where the values come from. With no printable row, one tile says from
  how many answers a group prints; a failed read says so; a vote with no
  public breakdown prints none;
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
  is answerable, has no ballot in the ledger (`user_votes`) and none ever
  counted (`participant_count` is 0: it only rises, so it remembers a ballot
  whose voter erased their account with it), and was given a positive
  window:
  - Only the clock closes a vote: `sync_vote_lifecycle` is the one writer
    of `ended`. A closed vote whose deadline is still ahead was ended by
    hand and stays closed. Once its deadline passes nothing tells a hand
    closure from the clock's, so a way to end a vote early records that it
    did, and the reopening reads that record.
  - `ended` and `failed` reopen. `resolved` reopens only when no
    certificate (`vote_nfts`) was issued for the vote. `resolving` never
    does: a resolver is working on it.
  - The window is the one the current opening was given:
    `end_date - coalesce(reopened_at, start_date)`, counted from now. A
    second reopening gets the same window, not one grown by the time it
    stood closed.
  - A topic is its municipality and title. `ux_votes_live_topic` holds a
    topic to one live row, and the ingest raises it again once that row has
    closed, so one topic can stand closed under several rows. It reopens
    once, under its latest row by `created_at`, and only while every other
    row of it is closed. When that latest row was answered, taken down or
    closed on purpose, the topic stays closed under every row. The earlier
    rows stay closed, as its record.
  - The row turns `active` with its new deadline and `reopened_at`, its
    resolution is cleared so the resolver settles the new window, and the
    ledger row is written, in one statement.
  - A closed vote with ballots keeps its record and is counted as kept.
  - It returns how many topics reopened, how many closed votes with
    ballots were kept, and how many closed rows with no ballot stay closed
    beside a live row of their topic (`kept_as_copies`).
  - A closed vote cannot take a ballot (`cast_vote` refuses it), so the
    no-ballot check cannot race a cast.
- The owner's call, run once by the migration: every topic that closed
  without an answer, as of the moment it is applied.

`opened_at` keeps the first opening. The ledger holds the prior status, end
date and resolution, so a reopening can be undone, but only for a vote that
has still taken no ballot. The owner applied it to production on
2026-10-24: 1583 topics reopened under their latest row, and 869 earlier
rows stay closed as copies.

## 8. Acceptance

| Id | Check |
|---|---|
| L1 | Unit: shares from option counts in authoring order; zero ballots is no split; a custom-option vote prints every option |
| L2 | Unit: neutrality permutation. Flipping the leader changes only the bar's widths and figures |
| L3 | Unit and SQL, adversarial: no cast releases a cell; a release needs a cell's pending at the floor and the floor's number of new ballots in the vote since its last release, takes the whole pending count, and leaves the watermark alone when nothing is due; a cell's released count is zero or at least the floor; a replayed, refused or malformed cast moves no counter and a malformed cohort costs no ballot; the read carries no pending count; no breakdown table is reachable by `anon` or `authenticated` or published; a row of one released option prints no split and is sent without a count |
| L4 | SQL: reopening. Which rows (each status, with and without ballots, hidden, flagged, one choice, a certificate), the window, a second reopening's window, the ledger, idempotence, append-only; a topic under several rows reopens once, under its latest, and not when its latest was answered or taken down, it was raised again since, or another row of it is live |
| L5 | Unit: reconciliation. A change that lands before the snapshot is kept; the larger count per option wins; an `INSERT` re-reads and moves no bar |
| L6 | e2e: the booth (on `/bento/notch`) prints its boxes, each with a bar, and nothing clips at 390 and 1440; the vote's page prints the bar for an open vote to a reader who has not answered |
| L7 | e2e (on `/bento/notch`): no bar transitions on first paint; reduced motion moves no boundary with a transition |
| L8 | e2e: the bar's switch on every page; on `/bento/notch`, from the pause on, no bar recounts and none moves past a travel already under way, while ballots land, and the stage's running parts stop; a booth opened paused holds what it opened with; resumed, the latest prints at once |
| L9 | Unit: the cohort at the ballot. Without the consent nothing more is read; a document awaiting review dates no ballot; another resident's row is never read; a read that fails or outlasts its budget casts in no breakdown and logs no value; a refused cohort is cast again once with none; a ballot with no cohort names none |
| L10 | Unit and e2e: the breakdown on the vote's page. Printing over what the server sends prints what printing over the whole reading would, and fewer options never print a withheld row; only the cells of printed rows over the vote's own options leave the server, never kept on the way; the vote is read after its counters and a hidden vote is not found; a count below the floor fails closed and prints nothing of the reading; the page prints each value's split with its counts spoken and a withheld row with no count; the tabs move by the keyboard in the reading direction; the empty state names the floor; a failed read says so; a vote with no public breakdown prints none; under the pause the sheet holds its frame while reads go on, and resumed prints the latest; nothing clips at 390 |
| L11 | Unit, API and e2e: the questions. Choices validate against the table and nothing else is stored; a draft, withdrawn or unknown notice counts nothing and reads no date of birth, and the age band is read only when its box was ticked; an approved text cannot change under its version; a stale save, or one after a withdrawal, changes nothing, in the database and through the route, and the page's revision is read before its row; a save replaces the answers and sends only what the notice covers, and the form holds while it is on its way; every kept answer is listed, a retired value among them; withdrawing is always open, never blocked by saves, and offered whenever a row is kept; every response is `no-store` and no answer reaches a log or a response to a save; the page prints the notice first, sends nothing without the box, keeps a prior answer and starts a new question at "prefer not to say", confirms a withdrawal inline and fits 390; while no notice is approved nothing links to the page; the e2e answers every request it did not mean to make with a failure |

## 9. Sequencing

1. This spec and its second opinion.
2. The reopening migration and its SQL test. The owner applies it.
3. The transport, the tally model and the bar.
4. The opening's vote boxes.
5. The vote's page: the live bar for every reader, presence.
6. The pause on everything live (L8), and the opening's boxes stop
   listening to presence.
7. The breakdown: schema, `cast_vote`, the scheduled release, the read with
   suppression, the panel.
8. The questions in settings with their consent. The owner reviews the
   notice.
9. The desks adopt the instrument.
10. The transport moves to Broadcast from the database, and the viewers
    count is kept on the server and broadcast throttled, when measured
    concurrency nears the plan's quota.

## 10. Open decisions

- **Window.** A reopened topic gets the window it was given, 14 days for an
  ingested topic. A longer window is the owner's call.
- **Notice.** The consent notice for the sensitive dimensions waits as a
  draft for the owner's legal review: its controller's name and contact,
  the providers that process the answers, how long backups keep them, and
  the privacy policy's line for the declared answers. Approving it in the
  registry opens the questions (§4.2). The questions' table and writes
  (migrations 20261023000002 and 20261023000003) are in production; until
  the approval nothing calls them.
- **Gender's values.** The table follows the published surveys' two values,
  with "prefer not to say". A third value would print, by the floor, as a
  row that says "too few answers yet" for most votes; whether to offer it
  anyway is the owner's call.

## 11. Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| codex (gpt-6-astra, read-only) | The no-split reversal and neutrality, motion and the transport contract, presence, breakdown privacy and storage, the reopening's semantics, the rail's capacity | 2026-10-23 | incorporated |
| Prior-art research (§12) | Israeli survey taxonomy, Amendment 13, small-cell disclosure control, motion honesty, Realtime limits, diverging bars | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The pause: one switch or one per surface, where it holds (the producers, the printed frames), re-reads that land after it, mounting paused, membership after a reconnect | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The breakdown's schema: the release's job, gate, batch and locks; a malformed cohort; the floor's constraint; disclosure paths (the response boundary, the unprinted count, residuals, grants, Realtime, logs); reopening, deletion and erasure; indexes; the L3 plan | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The cohort at the ballot: what a failed read logs, a budget for the optional read, the verified-document boundary's coverage, the retry on a refused cohort | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The breakdown on the vote's page: keeping the read against a takedown, the order of the counters and visibility reads, the guard below the floor, the held frame under the pause, the tabs' direction and label, spoken counts, reading on after the pause | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The questions in settings: one consent with optional answers or a consent per dimension, the age band's own box, the draft gate, what a consent under an older or withdrawn notice counts, the API's boundaries (logs, caches, races between saves and a withdrawal, limits, cross-site writes) and the notice's parts | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The questions' implementation: the writes' serialization and revision, the read's order, withdrawal with no notice to print, the questions against the notice's covers, the page's handling of a stale save | 2026-10-23 | incorporated |
| codex (gpt-6-astra, read-only) | The reopening's unit, a topic under several rows: the latest row's rule, the live guard, a race with the ingest, a closure by hand, applying over an earlier run, the later migrations on the production record | 2026-10-24 | incorporated |

## 12. Sources

- Israel Democracy Institute, The Israeli Democracy Index 2025, methodology
  and appendix 3 (https://en.idi.org.il/media/30427/the-israeli-democracy-index-2025-full-english-version.pdf);
  Israeli Voice Index, May 2026 (https://en.idi.org.il/media/31105/may-index-pdf.pdf).
- Central Bureau of Statistics, Social Survey release, religiosity of Jews
  (https://www.cbs.gov.il/he/mediarelease/DocLib/2025/304/11_25_304e.pdf).
- Privacy Protection Law, Amendment 13 (DLA Piper,
  https://www.dlapiperdataprotection.com/?c=IL); the Authority's guidance on
  consent, 25 February 2026 (Gornitzky,
  https://www.gornitzky.com/israeli-privacy-protection-authority-publishes-new-guidance-on-obtaining-consent/);
  the Data Security Regulations (Meitar,
  https://meitar.com/wp-content/uploads/2021/08/new_israel_privacy_protection_regulations.pdf).
- Disclosure control: CMS cell-size suppression (https://resdac.org/node/1506);
  ONS, post-tabular disclosure control and differencing over time
  (https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/populationestimates/methodologies/comparisonofposttabularstatisticaldisclosurecontrolmethods);
  Dwork et al., differential privacy under continual observation (2010).
- Motion: Aisch on the 2016 needle (https://www.vis4.net/blog/jittery-gauges-election-forecast/);
  Heer and Robertson, animated transitions in statistical graphics (2007);
  WCAG 2.2, Pause, Stop, Hide (https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html).
- Supabase Realtime limits, Presence and Broadcast
  (https://supabase.com/docs/guides/realtime/limits,
  https://supabase.com/docs/guides/realtime/presence).
- Diverging and stacked bars: Heiberger and Robbins (JSS, 2014); Muth and
  Aisch, Datawrapper (https://www.datawrapper.de/blog/divergingbars).
