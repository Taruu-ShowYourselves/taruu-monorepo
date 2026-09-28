# Civic Votes Section: the part of the front page a resident acts on

**Status:** proposal. Shipped only as preview routes (`/[locale]/votes/preview/[variant]`), behind the Living Consensus gate.

**Owner layers:**
- `lib/living-consensus`: DTOs and pure compositions.
- `server/read`: projection and mapping.
- `components/press/sections/civic-votes`: printing.
- `app/[locale]/votes/preview/[variant]`: the preview route.

**Related:**
- `LIVING_CONSENSUS_CANVAS.md`: neutrality §10.1 and pressure ranking.
- `SITE_DIFFUSION.md`: every pixel of this section prints through the riso restyle.
- Vercel Web Interface Guidelines: normative for every variant.

---

## 1. Problem

Today the local desk shows the resident a field of category blobs ("תשתיות", "ביטחון ובטיחות") arranged around a municipality badge. Nothing on screen says what is being decided, what the resident can do, or why they should act now:
- topic titles appear only after the resident clicks into a category;
- the call to act appears only inside a dialog;
- the numbers that could make a resident care are not on screen at all.

A resident who arrives from a Facebook share has a few seconds, and asks in this order:

1. **What is my city deciding about me right now?** They want a concrete sentence, not a category.
2. **Can I answer, and how long do I have?** They need one obvious action and a visible deadline.
3. **Is anyone else paying attention?** They look for evidence that the topic already drew interaction where neighbours talk.
4. **What happens with my answer?** They want to know it is counted and public.

## 2. What the ledger holds

Figures measured on the production clone:

| Fact | Value | Design consequence |
|---|---|---|
| Open municipal topics (deadline in the future) | 1,274 | Never list them all. Show one decision at a time, or a short running order, and make the rest searchable. |
| Topics with any participation | 0 | A tally would be an empty chart everywhere. What is honest to print is the source interaction and the empty answer count beside it. |
| Source interaction per topic | `comments_count`, `reactions` (by kind), `post_count`, `source_url`, `fetched_at` | These are interactions, not unique people. They are printed as labelled counts, with a link to the source and the time they were observed. |
| Authority resolutions (`resolution_status`) | 0 | No accountability claim is printed. This section is Taruu's consultation and its deadline, not an official municipal decision. |
| Options per topic | two or more, including abstain and custom answers | Render every actual option. Never assume two buttons. |

## 3. Invariants (every variant)

**Neutrality** (from LIVING_CONSENSUS_CANVAS §10.1):
- Position, size, order and colour never depend on which option leads, on stance, or on any model judgement of political desirability.
- Topics are ranked by `rankByPressure` (the weighted sum of heat and urgency, unchanged). The only exceptions are sections whose stated order is the deadline (V2), the resident's own selection (V4), or the time a topic opened (V9, whose question is what is new).
- Options inside a topic appear in a stable, tally-independent order: the ingest's option table (`DEFAULT_BALLOT_OPTIONS` - בעד, נגד, נמנע), then option `created_at`, then `id`, with a label outside the table after every known one. The ingest writes a topic's options together, so `created_at` ties and the table is what sets the order. One comparator, `byAuthoring` (`lib/living-consensus/ballot.ts`), applies it for open and closed ballots alike. `toDeskTopic`'s vote-sorted order is never used here: the scene reader re-orders the `DeskEntry` it hands the dialog by the same comparator (`inAuthoringOrder`, `server/read/civic-scene.ts`), so the card and the sheet list the answers alike.
- All option buttons of a topic share one neutral ink style and one size. Spot colour marks the action affordance (focus, press) and the deadline, never an option.
- Neutrality tests cover every composition: permuting tallies, or flipping which option leads, leaves the output byte-identical.

**No tallies in the section.** The section prints participants (a count that carries no stance), source interaction and time left, and no split. Once the dialog opens, what it shows is decided by the participation flow's own rule (`ParticipationFlow`), which this section does not change.

**Closed ballots are the exception.** Once a ballot has closed, its final split can no longer steer anyone, and the record is what a resident scouts: what was decided, and how many took part. Closed ballots show their final counts:
- options stay in authoring order, as ink bars of one ink and one weight;
- there is no winner highlight, no stance colour, and no sort by result;
- closed ballots are ordered by closing time, most recent first.

A closed ballot with no answers says so ("closed with no answers"). It never shows an empty chart.

**One participation path.** An answer button opens `TopicDialog` with the topic's real `DeskEntry` and `intentOptionId`:
- the pair `{voteId, optionId}` travels together through request cancellation;
- the option is validated as a member of that topic;
- the flow opens on the option just pressed; a choice kept across a sign-in or verification round-trip, and then `?option=`, apply only when nothing was pressed, and only for that topic. A kept choice is consumed when it is read (`openingChoice`);
- the latest press wins (`readLatest`). A read overtaken by a newer press or by a close is superseded: it opens nothing and goes nowhere. Only a failed read of the latest press follows the answer to the topic's canonical page;
- the flow is keyed by the topic, so a new topic starts a new ballot and nothing chosen for the last one carries over;
- the dialog opens with focus on its title, so a screen reader hears which question it is before any control;
- the sheet speaks the municipality's words when the scope is a town (an open question, residents who answered, the question itself), and never shows a database id: the confirm step names the question;
- when the dialog closes, focus goes to the pressed answer; if that answer has given way to the answered state, to the first control of its group; if the topic has left the list, to the heading of its section (`focusAfter`, resolved at close).

Guests follow `ParticipationFlow`'s existing sign-in redirect, which returns to the topic's canonical page. No variant writes a ballot or adds a gate.

**Availability.** The reader returns one scope's topics with `status = 'active'`, `end_date > now()` and no `hidden_at`. A scope is a municipality or the Knesset (`BALLOT_SCOPES`). The section asks only for towns - its scopes come from the scene reader, which leaves the Knesset out, and a shared link's town is checked against them - and the national desk asks for the Knesset, whose ballots carry the desk's heat (`knessetHeat`). The client drops a topic whose deadline passes while it is on screen.

**Forwarding** (V10). A resident can pass a question on; nothing about it is recorded and nothing leaves the device until they tap:
- the message is composed at each tap by a pure function (`lib/living-consensus/notice.ts`): the headline, whom it is addressed to (the town's residents, on Taruu - never the municipality), the time left and the closing date on the civic clock (a forwarded message outlives its countdown), an invitation, and the topic's canonical page on the canonical origin (`SITE_URL`, `lib/site.ts`; the section's own route, no query string). No option, count or stance; a topic that has closed is never sent on, and the resident is told so;
- the device's share sheet where there is one; a cancelled share, or a second tap while the sheet is up, ends there. Without one, or when it fails, the button reveals "open in WhatsApp" (`wa.me` click-to-chat, the resident picks the recipients) and "copy link", and focus moves to the first of them. Copy confirms only once the write resolves; when it fails, focus moves to the link, selected;
- the message is held in no link on the page - WhatsApp is a button that opens it - so no outbound-click collector, the site's or the analytics tag's own, can read it. The controls also sit under `data-no-analytics`, which the site's click collector skips. No share is counted.

**Analytics labels.** The site's click collector labels a control by the nearest `data-ga`. A ballot's answers carry one (`civic-answer` in the section, `ballot-option` in the participation flow), so a press is counted and its option - a resident's stance - is never sent.

**Interaction** (Web Interface Guidelines, plus the rules below):
- Use real `<button>` and `<a>`, never nested inside each other: a headline is a link, and its answers are sibling buttons.
- Each topic's answers form a group labelled by the topic title (`role="group"`, `aria-labelledby`) and described by the prompt and one line saying what makes an answer count - a sign-in and a one-time residency check, the server's gate (`services/verification/eligibility.ts`). Each answer declares `aria-haspopup="dialog"`.
- Focus returns to the invoking answer when the dialog closes.
- Show a visible `:focus-visible` ring and keep keyboard parity for every gesture.
- Next and previous navigation is RTL-aware: ← moves forward in Hebrew. When it moves the card while focus is inside it, focus goes to the new question's heading (`tabIndex=-1`, no ring on programmatic focus), and the status names the position and the title. At either end of the queue the control is `aria-disabled`, never `disabled`, so focus stays on it.
- The active topic keeps its identity while the list reranks; nothing moves under a focused or hovered element.
- There is one restrained `aria-live="polite"` status for navigation. Ticking countdowns stay outside live regions, and split-flap or other motion is decorative (`aria-hidden`) and still under `prefers-reduced-motion`.
- Numbers use `tabular-nums` and are formatted with `Intl.NumberFormat`; deadlines use `Intl.RelativeTimeFormat`. Every date reads the civic clock: a day through `formatCivicDay`, a closing moment through `formatCivicDate`, time left through `formatTimeLeft` - the sheet's figures and the card's deadline are one reading. The sheet's figures are a description list, each value with its label.
- Every counted word agrees with its number: copy receives a `Count` (value and formatted text) and picks its form with `Intl.PluralRules`, so one resident is never "1 תושבים". Unit words beside a figure come from `Intl.NumberFormat` unit parts.
- On narrow screens a row of choices (towns, concern chips, the V1 queue) is one scrolling strip, never wrapped rows stacked above the content; the page itself never scrolls sideways.
- A zero interaction count is left out of source lines and notes, not printed; a line with nothing left to count drops its "counted at" time too, and a line with nothing at all is not rendered. A count already shown as a figure is not repeated in the note beside it. A figure that is itself the comparison (There / Here) shows its zero.
- State lives in the URL (`?scope=`, `?topic=`, `?cat=`), read again once the page hydrates, so a cached page still opens on the named town and topic. The one exception is V9's last-visit mark: a browser-local convenience kept in `localStorage`, never sent anywhere, and never required - without it the section reads as a first visit.
- Headlines use `text-wrap: balance`; loading copy ends with `…`.
- Every target is at least `--space-12` (48px) on the block axis. A link in small type reaches it with block padding cancelled by an equal negative margin (`calc((var(--space-12) - 1lh) / 2)`), so the line does not grow. A compact answer, drawn at `--space-8`, reaches it with an invisible hit area that extends past its border by half the difference on each side.
- An answer cell is never narrower than the ballot's longest word (`--answer-glyphs`, from `longestWord`) plus its inset and border. Columns are the option count up to four, and cells wrap to fewer columns before a word would break.
- The root's `scroll-padding-block-end` clears the floating style control (`--np-float-control-block`), so a control reached by keyboard is never scrolled beneath it.
- Never `transition: all`. Set `touch-action: manipulation`, and `overscroll-behavior: contain` in sheets.

**Riso legibility.** Everything prints through the site restyle, so each variant must read as a two-drum print:
- type size and weight carry the hierarchy;
- spot colour is reserved for the action and the deadline. Red text below large size uses `--np-red-text` (at least 4.5:1 on paper and paper-2); `--np-red` is for fills, rules and large type;
- no text sits on photographs;
- no type below 13px.

**Tokens only.** Sizes, colours and durations come from design tokens or a `params.ts` table.

## 4. Data contract

The DTO lives in `lib/living-consensus/ballot.ts`. The mapping lives in `server/read/civic-ballots.ts`. The projection is a paginated `getCivicBallotRowsPage` in `lib/supabase/db.ts`, which selects option ids and text but never tallies:

```ts
interface CivicBallot {
  readonly vote: SceneVote;               // id, title, municipality, category, heat, participants, endDate
  readonly openedAt: string | null;       // votes.opened_at - when the topic became open
  readonly summary: string | null;        // description, trimmed
  readonly options: readonly BallotOption[];   // stable order, no counts
  readonly source: SourceActivity | null; // null when the topic has no source row
}
interface BallotOption { readonly id: string; readonly label: string }
interface SourceActivity {
  readonly comments: number;
  readonly reactions: number;             // total across kinds
  readonly posts: number;
  readonly url: string | null;
  readonly observedAt: string;            // fetched_at
}
```

Closed ballots (V7) use their own model. It is read for one scope, either a town or the Knesset, over a recent window, ordered by closing time:

```ts
interface ClosedBallot {
  readonly id: string;
  readonly title: string;
  readonly scope: string;
  readonly category: CivicCategory | null;
  readonly openedAt: string | null;
  readonly closedAt: string;
  readonly participants: number;
  readonly results: readonly { id: string; label: string; votes: number }[]; // authoring order
}
```

`votes.opened_at` is the moment a topic became open to residents, whatever path published it. `start_date` stays the schedule as submitted: approval, the lifecycle sweep, the pilot and ingest each publish on their own clock, so the fact is recorded where every path meets - a trigger stamps `opened_at` on the row's first transition into `active`, and nothing else writes it. Rows published before the column existed carry their `start_date`, the earliest they could have opened.

The read fails explicitly, as `civicSceneVotes` does: a failed read renders the section's unavailable state, never an empty section. The DTO depends on no component-owned types.

## 5. Variants

Each variant is a pure composition in `lib/living-consensus/civic-votes.ts`: ballots plus time go in, blocks come out. Components print only what the composition returns.

| # | Name | Resident's question it answers | Order | Shape |
|---|---|---|---|---|
| V1 | **השאלה הבאה** (Next Question) | "What is being decided about me?" | pressure | One question fills the section. It shows the headline, a one-paragraph summary, the source interaction, the deadline, and the answer buttons on the card. "Next" and "previous" step through the running order by buttons, ←/→ keys and swipe. The card reads "3 of 12". The day's queue sits beside the card on wide screens; below the two-column breakpoint it is one swipeable strip that follows the card, so the queue never stacks twelve rows under it. Under the answers, one line asks "מה קורה עם התשובה שלי?" (what happens with my answer?) and opens four numbered stops: residents raised the question; open for answers now, the current step ("your answer is in" once a ballot is recorded); the closing date on the civic clock; and that once it closes the result is public to everyone on the question's page - what that page does, and all the path promises. The raising itself carries no date: the ledger records when a question opened on Taruu, not when residents first raised it. |
| V2 | **נסגר בקרוב** (Closing Board) | "How long do I have?" | deadline, then id (documented exception) | A departures board grouped by horizon (`FRONT.columnHorizonsHours`). Each row carries its time left and its answer buttons inline. The countdown is decorative; the text states the time. |
| V3 | **שם / כאן** (There / Here) | "Is anyone paying attention?" | pressure | Each topic sets two labelled counts side by side: the interactions on its source post (comments, reactions, with a link and when observed) and the residents who answered here. No derived "gap" metric is printed; the resident reads both. |
| V4 | **מה שחשוב לי** (My Concerns) | "What touches *my* life?" | the resident's selection, then pressure | The resident picks concern chips (the civic categories), which are kept in the URL. The section becomes a short personal docket for their town, and a search scouts every open topic. |
| V5 | **כותרת = קלפי** (Headline Ballot) | "Just let me answer." | pressure | The broadsheet front, where every headline is a question. The headline stays a link, and its answers are sibling buttons set directly beneath it; briefs carry compact answer rows. |
| V6 | **סדר היום של התושבים** (Residents' Agenda) | "What did people like me raise, and where does it stand?" | chapters by open count per category (structural), items by pressure | Every open topic was raised by residents, so the section is set as their numbered agenda: one chapter per category ("1 תשתיות · 37 open items"), items numbered 1.1, 1.2, each with its deadline, source and answers. A chapter's tail links to My Concerns filtered to that category. When no item has an answer yet, one line says so instead of a stamp on every row. |
| V7 | **מה הוכרע** (What Was Decided) | "What happened to the last ones? Did anyone answer?" | closing time, most recent first (closed-ballot exception) | The record, for the city or for the Knesset (a scope toggle). It opens with the month's count: how many topics closed, and how many of them without a single answer. Then come the recent closures, each with its final split as equal ink bars, or "closed with no answers" (said once by the count, not on every row, when it is true of all of them), and a link to the open questions so the next ones don't close the same way. |
| V8 | **זה או זה** (This or That) | "Which of these actually touches me?" | pressure, the day's queue as in V1; the pair alternates sides by round so the more pressing topic does not always take the first look | The day's questions two at a time, as equal cards with "או" between them. The resident picks the one that touches them more and it opens for their answer; "neither" sets both aside. A pass ends when every question has been seen, set-aside ones wait for the next pass, so "neither" never loops. The pick is a navigation, never a ranking: nothing about it is recorded, so the no-tallies invariant holds. Focus moves to the prompt with each new pair. |
| V9 | **מאז שביקרת** (Since You Were Here) | "What did I miss?" | opening time, most recent first, for new topics (documented exception); closing time for closures (closed-ballot exception) | A returning resident's catch-up. One sentence counts what changed in the town since the last visit: the topics that opened (including those that opened and have already closed) and the topics that closed. Below it, the three most recently opened topics that are still open, with their answers, and the three most recent closures with their final split. Each band ends in a link onward (V1's queue, V7's record); an empty band is left out and the sentence says so once. With no mark - a first visit, or storage unavailable - the window is the last week; an older mark is clamped to the closed-ballot window and the sentence names that window instead of the visit. The mark is the time of the data the resident was shown, written when the page is hidden, so a missed save repeats news and never skips it; the visit's own starting point never moves while it is on screen. Preview only: the cached homepage reads open ballots alone. |
| V10 | **לוח המודעות** (The Noticeboard) | "Who else on my street should know about this?" | pressure, the head of V1's queue | The day's first questions pinned up as lobby notices, in the queue's order (plain auto-fill grid, DOM order = reading order). Each notice is addressed to the town ("לתושבי רעננה"), carries the headline, the summary clamped to three lines and the deadline, then a dashed perforated foot: one line says what a tab does ("מה דעתך? בחרו תשובה להמשך ולאישור.", tied to the answers by `aria-describedby`) and the answers sit along it as equal tabs, each a button into the one participation path. Below, "מכירים שכנים שהנושא נוגע להם?" and a button to pass it on (Forwarding, §3). At most three sit side by side, so a full board is two rows of three. The notices keep their places while the resident is at the board - pointer or focus on it, an answer opening, its dialog or a forwarding menu open; one that closes leaves. The rest of the queue is one link away. |

Further variants, drawn from the inspiration pass (section 7), extend this table.

## 6. Route & rollout

- `app/[locale]/votes/preview/[variant]/page.tsx` renders the Masthead, then the variant in the local slot, then the Colophon. The page is `noindex`, validates the variant, and sits behind the Living Consensus gate.
- `VOTE_VARIANTS` and `isVoteVariant` sit beside `FRONT_VARIANTS`.
- `CIVIC_VOTES_VARIANT` (`lib/features/civic-votes.ts`, which requires the Living Consensus gate) names the variant that fills the homepage's local panel (`DeskTabs.localPanel`). When it is unset, the panel keeps the Living Consensus desk.
- The homepage is ISR-cached, so there the section runs in `home` mode:
  - the leading town ships with the page;
  - other towns load on demand from `GET /api/civic-ballots?municipality=`, which is edge-cached on the `/api/civic-scene` window;
  - the town is kept in `?scope=`, and a shared link opens on that town.
- What Was Decided and Since You Were Here always render in preview mode.
- Once a winner is chosen, the gate names it and the other variants are deleted.

## 7. Inspiration log

Sources: Mobbin (civic, government, polling and ballot flows), Dribbble (voting, civic), Pinterest (Swiss and riso newspaper layouts), getdesign.md and awesome-design-md (design-system references).

| Date | Source | Pattern | Used in |
|---|---|---|---|
| 2026-09-28 | Pol.is (compdemocracy.org/polis) | One statement at a time; agree / disagree / pass, pass is first-class | V1 (next = pass) |
| 2026-09-28 | Swiss federal voting booklet | "What yes means / what no means" at a glance, before the arguments | V1, V5 (candidate: per-option explainer once topics carry one) |
| 2026-09-28 | Departures split-flap boards (Dribbble) | Time left as digit cells; the band that closes first in spot ink | V2 |
| 2026-09-28 | Councilmatic (Chicago) | Deadline tied to the next council meeting | V2 (candidate, needs meeting dates) |
| 2026-09-28 | Ground News blindspot | The story is what one side ignores | V3 |
| 2026-09-28 | Apple Sports, Kinopio tags | "Yours" above a rule, everything else below; a tag opens every item carrying it | V4 |
| 2026-09-28 | civicdesign.org ballot field guides | No centred type, one sans, instructions at the point of action, colour only with meaning | all |
| 2026-09-28 | awesome-design-md: WIRED | 0 px corners, ink on paper, one accent for action | all |
| 2026-09-28 | awesome-design-md: Vodafone | Heavy numeral over a light line; full-width spot band for the urgent group | V2, V3 |
| 2026-09-28 | awesome-design-md: Dell 1996 | Spot red limited to two uses per screen; stamps for status | all (deadline and pressed answer only) |
| 2026-09-28 | All Our Ideas wiki surveys (Salganik; NYC PlaNYC 2030) | Two items at a time, pick one; a choice between two is fast and needs no reading of the whole list | V8 (as navigation only; see P3) |
| 2026-09-28 | Slack and Discord "new since" dividers; Slack Catch Up | A returning reader sees what changed first, counted in one line, with the rest one step away | V9 |
| 2026-09-28 | Building-lobby notices and tear-off flyers; neighbourhood WhatsApp groups | A notice addressed to the residents, with its response along a perforated edge; the question travels where neighbours already talk | V10 |

Proposals recorded for when the ledger holds their data:

- **P1 מי החליט.** Council decisions set against the answers given here. Blocked until council votes are ingested per topic.
- **P2 פנקס ההבטחות.** A ledger that follows each topic from the answers here, to a response from the city, to work under way, to done. Blocked until `resolution_status` and an authority receipt exist.
- **P3 סדר עדיפויות.** Record V8's picks as a pairwise priority ranking of the town's open topics, the way wiki surveys rank ideas. Blocked until a schema for pairwise choices exists and a neutrality review settles how a priority ranking may be shown without steering answers.
- **P4 מה יצא מזה.** Each topic in the resident's dashboard history carries its outcome once it closes: the final split (closed-ballot exception) or "closed with no answers", and where it stands with the city. It belongs in the dashboard's history, which already lists what the resident answered, not in this section; the outcome half is ready, the city half waits on P2.

## 8. Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| Codex (gpt-5, read-only) | Read model, compositions, route, participation bridge, neutrality, a11y | 2026-09-28 | Incorporated |
| Codex (read-only) | V9: opening timestamp, last-visit mark and its lifecycle, counts, wiring, caps | 2026-09-28 | Incorporated |
| Codex (read-only) | V10: distinctness, forwarding payload and fallbacks, analytics exposure, participation path, order stability, phone tabs, first-use instruction | 2026-09-28 | Incorporated |
| Codex (read-only) | V1 answer path: distinctness from V1/V2/V7/V9, data (`opened_at`, closures), what the path may promise, step semantics, phone layout | 2026-09-28 | Incorporated |
