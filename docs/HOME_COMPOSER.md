# The home composer

The owner judges the home's sections across two previews, `/` and
`/bento/notch`, and wants to keep the strong ones and drop the weak
ones. This spec is the tool for that: a dashboard that prints every
section either page prints, a selection with an order, and a second
window that prints the selection as a page, live.

## 1. The problem

`/` prints the triptych opening, the film and the five desk sheets;
`/bento/{variant}` prints its own opening over the same five desks.
Comparing them means switching tabs and holding the sections in
memory, and trying a new order should not mean editing a page.

The population is every *piece* a home page can print: the two
openings, the film, the five desk sheets and the national status board
today, plus whatever opening or sheet a later study adds. A piece's provenance (which page
prints it, at which position) follows from the page orders and is never
written down a second time.

## 2. Shape

One table, three readers.

1. **The order table** (`packages/civic/src/press/home-running-order.ts`,
   pure, beside the census it builds on):
   `HOME_PIECES`, the ids of every piece (the openings among them:
   `opening-spotlight`, the home's, docs/HOME_SPOTLIGHT.md, and the bento
   studies' `opening-triptych` and `opening-notch`); `RUNNING_ORDERS`, each page's
   order as a list of ids (`home`, `bento-triptych`, `bento-notch`); and
   the derivations: `appearancesOf(piece)` (page and position),
   `catalogueOf(pages)` (each piece once, grouped by the set of pages
   that print it, in first-appearance order), `unplacedOf(pages)` (the
   pieces none of them prints, in the table's order),
   `composerCatalogue(pages)` (the catalogue, then the unplaced as one
   group printed by no page), `parseOrder` and
   `serializeOrder` for the `?s=` query (unknown ids and repeats
   dropped). The desk ids are `HomeSection` names from
   `@sync/civic/press/home-sections`, and `SECTIONS_OF` names the census
   sections each piece marks (an opening is `opening`, the tabbed desk its
   block and its national panel, the film none), so a page's census is
   its order's (`sectionsOf`) and a pasted order changes both at once.
2. **The renderer** (`components/press/home/RunningOrder.tsx`, server):
   `HomePiece` maps an id to its component; each piece makes its own
   reads, which are React-cached, so a page pays for each read once.
   `RunningOrder` prints a list of ids in order. `/` and
   `/bento/[variant]` print `RUNNING_ORDERS[...]` through it; the
   reasons for the order are written on the table.
   Each piece stands in its own Suspense boundary: while its reads are
   out it prints its own composition, empty, an opening high and marked
   busy (`PENDING`), so no piece's reads hold back the page's first byte
   or another piece; the vote desk, which hands its read on in flight, and
   the four claims (`thesis`, docs/HOME_SHEETS.md §3.7), which are no sheet
   and print once their evidence is read, have no placeholder.
3. **The composer** (`/[locale]/compose`, never indexed): every piece of
   the catalogue for `home` and `bento-notch`, printed once at full
   size inside a frame that names it, says where each page prints it
   (`/ · 3`, `/bento/notch · 2`) and selects it; last, under "printed
   by neither", every piece neither compared page prints (the triptych
   opening, which its own study prints, and the film), so any piece can
   be placed from here. A strip docked under
   the catalogue holds the selection in order: drag to reorder
   (framer-motion `Reorder`), arrow buttons for the keyboard, remove,
   clear, copy the order, open the preview. A drag moves the strip as it
   goes and settles the order on the drop, so the URL and the preview
   see one change per move. An overview switch lays the frames in a grid
   and zooms each stage by its column's share of the row, so a piece
   lays out at the width it ships at. The strip is `aria-busy` until the
   composer hydrates, the signal the desk tabs and the cart give.
4. **The preview** (`/[locale]/compose/preview?s=...`, never indexed):
   `RunningOrder` of the parsed selection inside `BentoMain`, so it
   prints exactly what a page with that order would ship, chrome
   included. It follows the composer: the composer posts each change
   on a `BroadcastChannel`, the preview replaces its query and the
   server prints the new order. On load the preview asks for the
   current order, so a preview opened by hand catches up too; with no
   composer to answer it keeps the order its URL carries. An order it
   already prints is let go. The composer opens it as a named window,
   the size of its own, and reuses it.

A composer session has a key (`?k=`, made on the server when absent).
The channel and the preview window are named by the session and the
edition, so two composers never steer one preview. State lives in the
composer's URL (`?s=` and `?k=`), so a selection survives a reload and
can be sent as a link. Nothing is stored server-side and nothing is
written to the database.

## 3. Rules

- Each piece prints once on the composer; a piece on both pages is one
  frame with two provenance chips, never two copies (two copies would
  repeat ids such as `#knesset-desk` and the tab ids).
- The composer and the preview print the pages' own components with
  live reads; nothing is captured, mocked or restyled.
- A page's order changes in the table, in one line, and the composer's
  "copy order" yields that line.
- Copy (piece names, controls) lives in
  `packages/civic/src/press/Compose.copy.ts`, both editions.
- The composer's routes are editorial, never readership: one predicate,
  `isComposePath`, keeps the GA instrumentation from recording them. The
  layout's external beacon loads on every route and is not gated by it.
  The site's locality dialog opens only when a municipal switch asks
  (docs/SITE_BENTO.md §3.1), and where the preview prints the locality
  desk it leaves the request to the desk.

## 4. Acceptance

`tests/e2e/home-composer.spec.ts`, on a production build:

- C1: the composer prints one frame per piece of its catalogue
  (`composerCatalogue`), in its order, the unplaced last; each frame
  holds its piece's census sections (`SECTIONS_OF`); the chips
  match `appearancesOf`; no id repeats; no hydration warning. No
  locality dialog opens over a preview by itself.
- C2: selecting three pieces and opening the preview prints those three
  sections, in that order, in the second window.
- C3: three moves faster than the preview prints converge on the last
  order; removing a piece removes it there. A reload keeps the
  selection, and a preview opened by hand with only the session key
  asks and prints the composer's order.
- C4: `/` and `/bento/notch` print the same sections, in the same
  order, through the table (the home-sheets oracle and the site
  acceptance pass unchanged).

Unit: `home-running-order.test.ts` covers the derivations and the
query's round trip.

## 5. Second opinion

| Reviewer | Scope | Date | Status |
| -------- | ----- | ---- | ------ |
| codex (gpt-6-astra) | §2 shape, §3 rules, §4 acceptance | 2026-10-21 | incorporated |
| codex (gpt-6-astra) | §2 a running order's census (`SECTIONS_OF`, `sectionsOf`) beside the canvas's page, §4 the frames' census | 2026-10-22 | incorporated |
