# The home, as designed on the canvas

Status: proposal for build, 2026-12-23. Owner direction: "this is the site you need to build, end to end"
(design canvas `Taruu home claims: design options`, board `Today-Live-k2e0`, "היום באתר · לכידה מדויקת
מהאתר החי copy", https://claude.ai/artifact/3RXSqR6gBXo5AAwezDmp2N#artboard-b1c56637134b; phone boards
`Today-Live-Mobile`, `Today-Live-Mobile-Member`).

This document is the target. The canvas board is the picture of it; where the two disagree, this
document states which one the build follows and why.

## 1. What the page is

One page, two states:

- **Guest.** The public home. Every sign-up call leads to the app (sign-up happens in the app); a
  returning web user signs in with Google.
- **Member.** The same page, signed in: the header carries the member's Google avatar and
  notifications, figures are live, and the closing section shows the member's own activity in place
  of the sign-up ask. It is a news page with privileges, not a separate dashboard.

Reading order, top to bottom:

| # | Section | Canvas board | Piece | State in code today |
|---|---|---|---|---|
| 0 | Header | (in the page board) | chrome: `BentoBar` | exists; gains the app call and the member cluster |
| 1 | Hero: "אנחנו כאן כדי לעשות דמוקרטיה." | (in the page board) | `opening-hero` | exists (`OpeningHero`); headline and eyebrow follow the canvas |
| 2 | Vote desk "על השולחן עכשיו" + its briefing, merged in on scroll | `Desk-A` (cue=card, the scroll-driven merge) | `opening-desk` (briefing inside it) | desk exists (`VoteDesk`); title and briefing are new |
| 3 | "אנחנו מאזינים לאזרחים בפייסבוק": phrases and town map, with the selection beside them | `Listen-D` → `Listen-B` | `claim-listen` | `ListenBand` exists; the two views and the switch are new |
| 4 | "הרשויות מקבלות ציון, וצוברות ניקוד לאורך כהונתן" | `Score-D-s6q3` | `claim-score` | `ScoreBand` exists; the canvas composition replaces it |
| 5 | Seam "מאחורי כל ציון עומדים אנשים." then "מי מייצג אתכם?" | `Seam`, `Profiles` | `people` (new; the seam is its own opening) | roster data and profile routes exist; the faction hemicycle and the list are new |
| 6 | Join: "יחד, נראה לעולם איך עושים דמוקרטיה באמת. תראו." beside the app's lock screen | `Join` | `app-join` | `AppJoinSheet` exists; the canvas composition replaces it |
| 7 | Footer "עושים דמוקרטיה." | `Footer-C` (signup=app, align=center), `AppGet` | chrome: `BentoFoot` | exists; recomposed |
| – | The floating app call | (in the page board) | home chrome | new |

`claim-majority` leaves the home running order (the design has no such section); the piece stays
in `HOME_PIECES` so the composer still offers it.

No piece depends on its neighbours. The composer can omit or reorder pieces, so the seam belongs to
`people`, the briefing to `opening-desk`, and the floating call reads section markers rather than
assuming which pieces surround it.

## 2. Owner decisions this build carries

The canvas design changes rules written earlier in `docs/HOME_VOTE_DESK.md`. They are the owner's
current direction and the earlier lines change with this build:

- the listening section prints the phrases and the town map (replaces "the map prints on no part of
  the home", HOME_VOTE_DESK.md:365-366, for this section);
- the score section prints the score composition of board `Score-D-s6q3`;
- the page's motions are four, each with its gate decision recorded in `docs/UI_DELIGHT.md` §3 before
  it is built (section 4.9): the desk's liquid merge into its briefing, the listening view change, the seam, and the
  join section's notifications arriving once.

Rules that stay and bind the build:

- **Every figure is read or withheld** (HOME_SHEETS.md H4). The canvas prints demonstration figures
  marked "נתוני הדגמה"; the build prints the read value or withholds it, never an invented number.
  The profiles' demo-score switch does not ship.
- **Three states, never merged.** Each read has a loading state (the piece's pending sheet, its
  geometry reserved), an empty or unmeasured state ("טרם", or the part does not print), and a failed
  state (the part does not print and the failure is logged). A failed read never prints as "טרם".
- **A section stands on its evidence.** Where every read a section's claim rests on fails, the whole
  section does not print, headline and seam included, and the page closes over it: listening on its
  ledger, the score on both its bodies, the people on both their tabs. A headline over an empty band
  is never printed.
- **No store link until launch** (HOME_VOTE_DESK.md:297-303). Every app call goes to `/download`
  (and its QR code encodes `${SITE_URL}/download`).
- **Uxy tokens only** in `components/home/**` and `app-join/**` (uxy-scope enforced; the guard,
  `uxy-guard.test.ts`, admits no new violation and the baseline only shrinks).
- **Live text never moves the layout.**
- **The home keeps its one-minute cache.** No server piece reads cookies or the session; the member
  state lives in client islands (section 4.0).

## 3. Tokens: the canvas maps onto Uxy

The canvas tokens (`ds/taruu/tokens.css`, prefix `--tr-`) were derived from the hero, and the hero
is built from Uxy, so every canvas role has a Uxy source. The build uses Uxy names only; no `--tr-`
variable enters the code.

### Colour

The canvas token sheet (`ds/taruu/tokens.css`, the board "הפלטה מגיעה מהפתיחה") is the Taruu product's
palette: Uxy reproduces it and a contract test holds it there (DESIGN_TOKENS.md §11.6, K1). A section
writes the Uxy names:

| Canvas role | Uxy token |
|---|---|
| `ink`, `ink-2`, `ink-3` | `color.text.primary`, `.secondary`, `.quiet` |
| `paper` (the home's page), `white` (cards), `stone` (the opening's panel), `stone-2` (section grounds, tracks) | `color.surface.cell`, `.raised`, `.well`, `.ground` |
| `night`, `mist` | the dark set's `surface.ground` and `text.primary`, inside `data-theme="dark"` |
| `ink-4`, `line`, `line-strong` | `color.neutral.*`, for marks only; meaningful lines are `color.line.subtle` / `.strong` |
| `brand`, `on-brand`, `brand-bright` | `color.action.primary.fill` / `.on`, the dark set's `.mark` |
| `info` | `color.focus` (#2563EB); links `color.link` |
| `<family>`, `<family>-bright`, tints | `color.family.<name>.text`, `.bright`, `.tint` |
| `for`, `against`, `abstain` (+ `-bright`) | `color.vote.{for,against,abstain}.{ink,mark,tint}` |
| `good`, `mid`, `bad` | `color.status.{good,mid,bad}.*` |
| `topic-*` | `@sync/civic` `CATEGORY_FAMILY`: safety red, infrastructure blue, governance purple, sanitation teal, traffic amber, education magenta, green space green, housing brown; budget, culture and other neutral |
| `chapter-*` | the desk's `CHAPTER_FAMILY`: the summary the opening's own (night tab, stone panel), history amber, impact red, proposers purple, results blue, live magenta, map teal |

A category's or chapter's colour comes from its table, never a literal. Where two families are close for
a colour-blind reader (blue and purple; green and brown), a chart where they can touch names each
mark's category in words.

### Type and layout

The sheet's type scale is the opening's sizes with one ratio (1.2334) filling the levels between lead
and display. Uxy keeps its role names in their size order, so the sheet's names map by size:

| Canvas role (1440 / 390) | Uxy |
|---|---|
| `display` 66.8 / 59.4 (the hero, the closing statements) | `type.size.display` |
| `headline` 54.2 / 48.2 (every section headline) | `type.size.title` |
| `figure` 43.9 / 39 | `type.size.figure` |
| `subhead` 35.6 / 31.6 | `type.size.heading` |
| `title` 28.9 / 25.7 (a card's title) | `type.size.subhead` |
| `lead` 23.4 / 20.8 | `type.size.lead` |
| `strong` 21 / 18.7 | `type.size.strong` |
| `body` 18 / 16 | `type.size.body` |
| `label` 15 / 13.3, `small` 14 / 12.4 | `type.size.label`, `type.size.small` |
| `micro` 12 | `type.size.caption` |
| `mega` 125.3 / 111.4 | `type.size.mega` |

Headlines track −0.04em, the display −0.05em.

The section edge (canvas `--tr-gutter`, 80px at 1440, 24px at 390) is `layout.page.gutter`; every
section aligns to it, and no section keeps a gutter of its own. The budget of `DESIGN_TOKENS.md` §5 holds per screen: at most three type
sizes, one accent, one loud action.

### Phone

The canvas draws every section for a 390px phone (each section's `device` prop). Its phone scale is
the same scale on a 16px base (every role's rounded size times 16/18, floor 12px) with a 24px gutter:
the narrow end of Uxy's fluid Taruu tokens, which hold it from 390px down (the phone plateau) and grow
to the desk sizes at 1440px. Type therefore needs no breakpoint of its own.

Layout does need its own conditions. Each piece decides them with a container query on its own width
(not the viewport), so a piece lays out the same wherever the composer places it:

- columns stack in reading order; side panels that only repeat the main view do not print;
- tab and chip rows become one horizontally scrolling strip (scroll-snap), never a wrapped pile;
- charts take the content width through their `viewBox`; data-driven sizes scale from the width;
- the header keeps the logo, the app call and a compact sign-in or account, with no menu;
- the QR code does not print on a phone (the phone that would scan it is the one showing it);
- the hero headline is fitted to the copy column (its longest word fills the column);
- touch targets are at least 44px; nothing opens on hover alone.

Checked at 360 and 390px, at 200% text, and with the longest Hebrew and English labels.

## 4. Sections

Each section: what it prints, where its data comes from, how it moves, and what it prints when the
data is absent.

### 4.0 Header (chrome) and the member islands
- Guest: "התחברות" (Google, `useAuth().signInWithGoogle`), and "להורדת האפליקציה" to `/download`.
- Member: a notifications button with the unread count, and the account button with the Google
  avatar (`useAuth().user.avatarUrl`, initials when absent).
- The member cluster, and the join section's member view, are small client islands. The server and
  the first client render print the same markup; while the session is loading (`AuthProvider`'s
  loading state, not only "mounted") the island holds its final footprint (avatar and count
  dimensions reserved), then swaps without moving the layout.
- Signing in from the home returns to the home: the page the reader signed in from is parked before
  the Google round trip and taken when it ends, by one module (`lib/auth/postAuthReturn.ts`, its
  default `/dashboard`). The callback lands on the sign-in screen, and that screen moves only a
  reader who opened it already signed in, so the callback is the one owner of the return.
- The unread count and every member figure come from authenticated reads of their own; until those
  exist, the count and the figures do not print. The count needs
  `GET /api/user/notifications/unread → { unread }`; the bell takes `unread: number | null`.
- The bar has no menu (owner direction, 2026-12-24): the logo and the app pill on the start side; on
  the end side the pause on everything live (WCAG 2.2.2), sign-in (or the member's account, its bell
  inside it) and the language. The site's pages are linked from the footer; on a phone the language
  is the footer's too.
- One pause per page: the bar's round switch, and on the home the hero ticker's "עצירה" instead, the
  same switch (`useLivePause`), one name ("עצירה של העדכונים החיים") and `aria-pressed`.
- The live vote counter ("N קולות היום", with its demo tag on the demo) is the hero's: it heads the
  leading-ballots board.

### 4.1 Hero (`opening-hero`)
- Copy follows the canvas at build time (eyebrow "דמוקרטיה מונחית אזרח", headline "אנחנו כאן כדי
  לעשות דמוקרטיה.").
- The two leading ballots as today, on the board the canvas draws, the arrivals line at its foot.
- The "על מה מדברים ברשויות" strip reads the per-category counts with each category's latest topics
  (4.3); until the hero takes that read, its foot is the arrivals line.

### 4.2 Vote desk (`opening-desk`)
- Title "על השולחן עכשיו" with "לכל ההצבעות".
- Under the carousel and its pager, the ballot's briefing, always in the page: the desk and the
  briefing are two panels with a dark strip between them (the board's liquid merge). Scrolling on
  merges them: a drop runs from under the card in the middle down to the briefing, the two touch,
  the join floods sideways and the corners close, while the card lifts, its neighbours part and fade,
  and the briefing's header and tabs come in to meet the reader. Nothing is dragged: the card's
  scroll cue ("גללו לנתוני ההצבעה") scrolls to the briefing and moves focus to its heading.
- The exit mirrors the entry: under the briefing a second strip, the same geometry reversed. While
  the briefing's foot is low in view it is joined to what follows; scrolling on, the join necks in
  the middle and lets go, and the dark strip opens to its rest shape. The ballot's record (its
  schedule, its background, the way on) is the briefing's last block, on the briefing's ground.
- The ground's figures (the chambers, the trend, the arrivals, the map, the population cuts) are
  chapters of the briefing, so no figure prints twice.
- Chapters are typed, sourced records: `BallotChapter` (kind, its parts, source `record` or `demo`,
  as-of), built by `ballotChapters()`, one builder per kind returning null without data. A chapter
  with no record does not print, and a ballot with none shows no scroll cue.
  - From records today: the gap (the tally beside the chamber's own vote, once someone has voted) and
    the map (a municipal ballot's town among the towns with an open ballot on the desk).
  - Editorial chapters (in brief, history, impact, proposers) need a record keyed by `vote_id` with
    `source_url` and `as_of` (brief: summary, the case for, the case against, what is unknown;
    history: year, government, minister, change; impact: group, figure, unit, note; proposers: member
    slug, role, faction): the shape is `BallotBriefing` (`living-consensus/ballot-briefing.ts`), fed to
    `ChapterInput.editorial` by a cached server read. The demo ballots carry it
    (`living-consensus/demo-desk-briefing.ts`), stamped "נתוני הדגמה"; a record ballot prints it once
    the read exists. A chapter whose record lacks its people (proposers without member slugs) does
    not print.
- Chapter tabs take the sheet's chapter families (`CHAPTER_FAMILY`, §3): a closed tab is the family's
  text band with white words, the open tab and its folder the family's tint with its text-band words.
- Reads: `spotlightVotes()` / `recordDeskBallot`, live tallies via `useLiveTallies`.

### 4.3 Listening (`claim-listen`)
- Headline "אנחנו מאזינים לאזרחים בפייסבוק. בכל רשות, ובכנסת." and "N נושאים נשמעו ב־M רשויות."
- A view switch (map / phrases), static and accessible; the panel of the selection beside it: the
  selected town's rank, count and leading topic (map), or the selected category's count and two of
  its heard topics (phrases); then "לדסק של הרשות שלי".
- Reads: `heardLedger()` for the totals, the category shares and every town's count with its leading
  category (the ledger's town tally, `TownTally.leading`, ties broken in `CIVIC_CATEGORIES` order), so
  a town's rank comes from the whole ledger; `heardTopics(limit, town, category)` for a category's
  latest topics. A category's examples are drawn from its own rows; unknown categories, which the
  ledger counts as `other`, are not among `other`'s examples.
- Every town's bubble wears its leading category's family (`CATEGORY_FAMILY`), neutral where the
  category has none; a legend names every family shown, and each bubble's accessible name carries its
  category, so no reader depends on telling close families apart.
- The phrases: the chosen category's phrase and its count in its family's text band; the rest recede
  to the sheet's pale stone (`neutral.line`, the board's own value, under 3:1 by design; the panel
  names the chosen category in words). The chosen category's examples turn every 3.6s with a pause;
  under reduced motion they do not turn.
- Motion: see 4.9.

### 4.4 Score (`claim-score`)
- Headline "הרשויות מקבלות ציון, וצוברות ניקוד לאורך כהונתן", government/municipality tabs, the
  overall score and its axes (`houseAxes`, `governmentStats()`, `municipalityCivicStatsRead()`),
  scores through `ScoreText` and the score bands; an axis with no measurement prints "טרם".
- Each axis's open panel takes the board's family (`AXIS_FAMILY`: representation blue, trust purple,
  engagement red, agreement amber, the municipal satisfaction purple) with white words; the call is
  the blue family's; the score chips wear the status colours with their sign (±12 amber), and an
  unmeasured axis a dashed "טרם".
- The municipality tab is the same for every reader: each axis is the median of the authorities
  measured on it, with how many are measured of how many in all, and the method the data computes.
- Withheld until their reads exist: the house's decided-items count, the trust histogram and its
  review count, the per-question splits.

### 4.5 People (`people`, new piece)
- Opens with the seam: a dark strip whose edges are rounded corners of its own, open at rest with
  its line "מאחורי כל ציון עומדים אנשים.", closing as the reader scrolls past. It does not read its
  neighbours.
- "מי מייצג אתכם?": tabs Knesset members / authorities (`municipalityCivicStatsRead()`); a 120-seat
  hemicycle in ink, as the board draws it (`knessetRoster()`, factions derived from `factionName`,
  largest first, seat count `KNESSET_SEATS`); choosing a faction dims the other seats;
  the faction list filters the seats and the member list; each member row carries a score dial from
  the RPC's `scores.overallScore` (nullable: "טרם" when null; never recomputed in the page); a row
  opens `/government/[slug]`.
- Hints ("מה הציון ליד השם?") explain the dial in the RPC's own terms.
- Withheld until their reads exist: an "all Knessets" tab (a terms read: number, years, lists per
  term, and a page per term), the mayors in the authority rows (a bulk mayors read), the factions'
  short names (a short-name column on the roster).

### 4.6 Join (`app-join`)
- The hero's stone panel again, as the page's closing bookend: the display headline "יחד, נראה
  לעולם איך עושים דמוקרטיה באמת. תראו.", the line "כל קול באפליקציה נספר, נשמר ונכנס לציון של מי
  שמייצג אתכם. ככה יוצרים יחד תקדים משפטי ראשון בסוגו בעולם לדמוקרטיה מונחית אזרח.", one app call
  to `/download` and "חינם ובלי התחייבות. כבר רשומים? התחברות עם Google". The QR code is the
  footer's, not this section's.
- Beside it the app's lock screen (today's date and time) with four of the app's notifications:
  a ballot opening in an authority, a counted vote, a request to rate, a score change. Each figure in
  them is read (the desk's lead ballot and its live count; the authority's score from
  `municipalityCivicStatsRead()`), or the notification prints without it.
- Member: "שלום, {firstName}.", "לכל ההצבעות שלכם" and "התראות והגדרות", and notifications from the
  member's own reads; one without a read does not print. They need: the open ballots in the member's
  authority they have not answered (count and titles), their latest vote with its ballot's current
  total, and their ratings this month. "The score rose" needs score history, for guests too.
- Phone: one column, words first, the lock screen under them, scaled to the column.

### 4.7 Footer (chrome)
- Centred "עושים דמוקרטיה.", the app call (button, and the QR code from the desk width up) in place
  of the email form, the link columns, the brand logo (the red mark).
- The email sign-up the footer carried lives on the download page (`/download#subscribe`,
  `SubscribeSheet`), where every app call leads; links to it go through `subscribeHref(locale)`.

### 4.8 The floating app call (home chrome)
- Guest only: a small call at the inline-end bottom ("להצביע מהטלפון", on a phone "להצביע
  באפליקציה"). It shows between two section markers (after the desk, until the join section), found
  by IntersectionObserver on the census markers (`data-section`), so it holds whatever the composer
  places between them; with neither marker present it does not show. The desk marks `opening` and
  the join section marks `join` (`SECTIONS_OF`).

### 4.9 Motion
Each motion has its gate decision in `docs/UI_DELIGHT.md` §3 (how often it is seen, its one-word
purpose) recorded before it is built, and a still state under `prefers-reduced-motion`.

| Motion | Trigger | Built with | Still state |
|---|---|---|---|
| Desk liquid merge, in and out | the page's scroll, as each seam (desk to briefing, briefing to what follows) crosses the viewport; the entry merges, the exit parts | the board's geometry (`desk/briefing/liquid.ts`, pure), painted by one passive, rAF-throttled scroll listener writing to refs, gated by an IntersectionObserver | merged: the briefing joined to the desk |
| Listening view change | the switch; enhanced by scroll | CSS scroll-driven animation (`animation-timeline: view()`) on transforms and opacity, behind `@supports`; no per-scroll React state | the switch only; both views available |
| Seam | scroll past the section | CSS scroll-driven animation on its path, behind `@supports` | the open band with its label |
| Join notifications | the section enters the viewport, once | IntersectionObserver, then a CSS transition | all four present |

No motion updates React state per scroll frame; stage geometry is reserved so nothing reflows.

## 5. Acceptance

1. Render at 1440 matches the canvas board's guest state section by section (composition, type role,
   colour role, alignment edge); differences are listed in the build report.
2. 360, 390 and 1440 px, and 200% text: no horizontal overflow (H3), the type and accent budgets hold,
   the phone layout matches the canvas phone boards.
3. `uxy-guard` passes with no new baseline entries; `components/home/**` has zero violations; every
   new colour pair passes its contrast test.
4. The running-order tests, the composer registration and the sheet census (H1, H5) match the new
   order; `sheets.json` has one row per piece; each piece has a pending sheet.
5. No figure on the page is stamped as a demonstration (H4); loading, unmeasured and failed states are
   distinct, and a failed read never prints "טרם".
6. Reduced motion: every motion has its still state; nothing moves.
7. Member state: the islands render the same first markup as the server, hold their footprint while
   the session loads, and swap without layout shift; sign-in from the home returns to the home; the
   home's `revalidate = 60` stays and the deployed page is served from the cache.
8. `pnpm --filter @sync/web typecheck`, `lint`, `test` pass; the home e2e specs pass.

## 6. Sequencing

1. Contract tests first: missing and failed reads per piece, a delayed session, the running order
   and composer registration with H1-H5, the pending sheets while streaming, and the cache on the
   deployed build.
2. Data contracts: the briefing chapter record and its read; the two listening aggregates; the
   member reads (unread count, member figures).
3. Tokens: topic and score families derived in the Taruu seed, chapter aliases, generated CSS,
   contrast tests; documented.
4. Chrome: the header's app call and member island, the footer, the floating call.
5. Pieces, top to bottom: desk title and briefing; listening; score; people (new); join.
6. Running order, registry, pending sheets, sheet census.
7. Verification: 360 / 390 / 1440, 200% text, motion and reduced motion, render comparison against
   the canvas boards, report.

## 7. Open questions

- The hero headline is being edited on the canvas; the build takes the canvas copy at build time.
- The municipality's method: the canvas scores it on execution (65%) and trust (35%); the data scores
  it on engagement, cooperation and satisfaction. The page prints the method the data computes.
- The score headline's "וצוברות ניקוד לאורך כהונתן": the scores are not scoped to a term today.
- The roster's members without a seat read −100 on participation, which the participation-by-seat
  migration (`20261008000001_knesset_participation_by_seat.sql`) answers once applied.
- Store badges wait for launch; the app call stays on `/download`.

## Second opinion

| Reviewer | Scope | Date | Status |
|---|---|---|---|
| Codex (gpt-6-astra) | architecture of this spec against the running order, chrome, auth, tokens, reads, motion and the phone plan | 2026-12-23 | incorporated |
