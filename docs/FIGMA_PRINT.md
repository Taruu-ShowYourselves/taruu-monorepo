# The site in Figma

The Figma file "Taruu wireframes" is a print of the site, the way its
wireframes are (docs/SITE_BENTO.md §7). Its variables come from the press
tokens, its components from the kit, and every route is a frame of real layers
placed where the site places them, right to left. Nothing in it is drawn by
hand and nothing in it is a picture of a page, so the next commit reprints the
file instead of drifting from it.

## 1. The problem

A capture (html-to-design) gives a picture of a page. It has raw frames with
no component or variable, flex rows laid out left to right in DOM order (so a
right-to-left page comes out mirrored), and boxes held only by absolute
position. A file built by hand is right once and drifts on the next commit.

The class of problem is keeping an editable design-tool mirror of a
right-to-left site that is printed from code. The answer is a pipeline that
prints the file from the running site and the kit's source, runs unattended,
and checks the file against the site it prints.

| Population      | Count                                                   |
| --------------- | ------------------------------------------------------- |
| Routes          | 25 (docs/SITE_BENTO.md §5), Hebrew edition              |
| Viewports       | 1440 × 900 and 390 × 844, either side of the one breakpoint (60rem) |
| Prints          | design and wire (`BentoStage`)                          |
| Sheets · tiles  | 65 · 291                                                |
| Tokens          | 239, in 8 groups; 21 differ by print and 9 by viewport  |
| Text styles     | 28 named; the home prints 40 distinct runs              |
| Kit             | the exports of `apps/web/src/components/press/bento`    |

## 2. Constraints

| Constraint | Consequence |
| ---------- | ----------- |
| The team is on Figma Starter: 3 pages a file | The file has three pages (§8) |
| Starter allows 1 mode per variable collection | Neither the prints nor the viewports are modes (§6) |
| Starter caps the MCP file tools at 20 calls a month, the REST API reads at a few a month, and REST cannot create nodes | The writer is a development plugin run in Figma desktop (§3.3) |
| Figma desktop removes the remote debugging switch at startup | The plugin is the only way into the editor |
| Loopback from a plugin may be gated by Chromium's Local Network Access in Figma desktop 126 (Chromium 150) | The plugin carries its own plans, so printing never needs the network; the receiver only takes reports (§3.3) |
| Auto layout and grid have no direction, and a grid counts its columns from the left | Every row and grid is laid out in physical order by rule (§4) |
| Auto layout has no margins, no subgrid and no alignment for a single child | Auto margins are spacers, subgrids fold into their grid, and a self-aligned child gets a wrapper (§5) |
| A grid's column count and a dash pattern cannot be bound to a variable | Each viewport is its own frame; a dash that one print lacks is a stroke whose colour is transparent in that print |
| Slots are on every plan but cannot be grids, nor a component's top layer | A container component holds a slot, and the slot holds the content's own frame (§7) |
| Faces: Heebo 100–900, Assistant 200–800, IBM Plex Sans Hebrew 100–700, Secular One 400, all served by Figma | A run takes the face Chrome used, read from the browser, never from the CSS request |

## 3. Pipeline

`measure → plan → print → check`. The code is in
`apps/web/scripts/design/figma-print/`. Its output is build output, under
`apps/web/.figma-print/` (gitignored).

| Stage   | Code | Reads | Writes |
| ------- | ---- | ----- | ------ |
| kit     | `kit.mts`, a table | the kit's exports and `Bento.module.css`, which `checkKit` proves every row against | which measured elements are components, and the axes their variants differ on |
| measure | `measure.mjs`, `walker.mjs`, `protocol.mjs`, `hold.mjs` and `structure.mjs`: Playwright and the DevTools protocol | the fixture build of HEAD `serve-build.mjs` serves (§3.5, §10) | one raw tree per route and viewport, both prints, stamped |
| plan    | `plan/index.mts`, pure | the raw trees and the kit table | one bundle: the library, the components and a frame per route and viewport |
| print   | `plugin/`, run in Figma desktop | the bundle it carries | the file, reconciled by key; a report of every keyed box |
| check   | `check.mts`, pure | the bundle and the plugin's report | the result of each line of §9 |

`plan/schema.mts` is the contract between the stages: `PlanBundle` is what the
plugin prints and `PrintReport` is what it sends back. `build.mjs` runs
measure, plan and the plugin bundle in one call. `receiver.mjs` listens on
loopback and files the plugin's reports and route PNGs where the check finds
them (`reports.mts`).

### 3.1 Measure

- The script visits the site with `scripts/design/visit.mjs`, the same rules
  `capture-wires.mjs` uses: the locality gate is down, nothing counts a visit,
  motion is reduced, and the print is set with the bar's toggle.
- Transitions are off while reading, because the site's reduced-motion rule
  leaves a 0.01 ms transition on every element.
- **Scrollers at rest.** Scroll snapping and smooth scrolling are off while
  reading. Before each read every scroller but the document jumps to its
  start, the page runs two frames so a scroll handler can answer, and the
  measure counts the scrollers still off their start: the raw tree keeps the
  count per print (`restless`), and the route's summary line shows it when it
  is not zero. A scroller prints what it holds at rest; a snap or a script
  moves it only at runtime.
- **Data held still.** A live page polls its ledger, re-reads its record from
  Supabase, refreshes its server components and takes Realtime pushes, and an
  answer landing between the two prints' reads would move boxes the print
  never moved. The hold (`hold.mjs`) goes on the page before it loads and
  counts the data reads in flight: `GET` and `HEAD` requests to the site's
  `/api/`, to its server components (`?_rsc=` or an `RSC: 1` header) and to
  Supabase REST (`/rest/v1/`). It freezes before the first settle: from then
  on each new data read stays pending and is never continued, and the
  Realtime socket, routed with `page.routeWebSocket`, passes only its
  heartbeats and the frames the channel joins sent before the freeze still
  await: the reply, then for a channel on Postgres Changes the `system`
  frame that says the server subscribed it, and for one with Presence its
  first `presence_state`, since a channel goes live only on those. A join
  counts as in flight until the last of its frames lands or a refused reply
  ends it; one the page leaves, or whose socket closes, before the freeze
  counts no longer, and one whose socket the server drops after it stays
  counted. A page has settled once its layout holds still, nothing is busy
  and no counted read or join is in flight; the raw tree keeps per print
  whether it did (`settled`). Writes are never held, so no hold sits on one or lets one
  through later, and the measure opens pages with `GET` only.
- Both prints are read in one load. Boxes are read in the design print, and
  the wire walk is merged into that structure: an element only the wire print
  renders goes in after its nearest preceding wire sibling element that the
  design parent holds, or first, and then past as many texts as the wire
  parent puts between that sibling and it, since a child's DOM index differs
  between the two DOMs. The raw tree counts the boxes the wire read moved, by how far, with
  the first few (`geometry`). Paints and visibility are read per print.
- For each element it records its identity (tag, classes, `data-*`), its box,
  its computed layout, its paints with the token each was authored through
  (the DevTools matched styles give the `var()` behind each value), its text
  runs with the face Chrome used and their glyph rects, inline SVG markup with
  every computed paint written onto its shapes, and the `::before` and
  `::after` boxes that paint.
- **Pseudo-elements.** One paints when its own box paints (a background, a
  shadow, a border) or its content generates visible text (a string, a
  counter, an attribute, a quote) or an image. The layout snapshot
  (`DOMSnapshot.captureSnapshot`) says which pseudo-elements render and gives
  the text their content laid out, which the raw tree keeps (`text`) and the
  plan prints: the computed `content` keeps alt text (`"+" / ""`) and
  leaves a counter or an attribute unresolved, so it is never read. DevTools
  gives their boxes relative to the viewport; the measure moves them into
  document space by the document's scroll offset, where the walker reads every
  element's.
- **DevTools reads** (`protocol.mjs`). Every element the walk named is looked
  up in the document and every read is counted: one that finds no element
  (the page replaced it after the walk) is a miss, and one that fails is an
  error. The raw tree keeps both per print with the first few (`reads`), and
  the route's summary line shows them when they are not zero.
- **Line boxes.** Chrome reports text as glyph rects, and a line box sits off
  their centre by however the face's metrics round. After the walk, one hidden
  probe line per distinct face, size and line height measures where its line
  box starts above its glyphs; each text run carries that `lead`, and the
  planner places a text on its line box, not on its glyphs.
- **Authored tokens.** The matched styles give the declaration behind each
  bound value, ranked as the cascade ranks it. The user agent's rules count:
  one of its declarations (a link's colour, a form control's font) ends
  inheritance, and any author rule beats it. An important declaration in an
  earlier layer beats one in a later layer and every unlayered one, and the
  element's style attribute beats every rule. Only source declarations count,
  read without the `!important` Chrome keeps in a value, as Chrome lists
  every longhand it parsed after them, a `var()` shorthand's empty; a
  shorthand without `var()` gives each side Chrome's own longhand of it, and
  one with `var()` its own component, as Chrome parses the longhands of a
  `var()` shorthand from a leading literal alone. An inherited property
  declared `inherit` (a reset's `color: inherit`) takes the parent's
  declaration, and one declared `revert` the user agent's, or the parent's
  where that has none. A colour declared `currentcolor` alone is `inherit`;
  one mixing `currentcolor` takes the parent's colour chains. Any other
  property naming `currentcolor` (a hairline border, a tinted background),
  and a border colour left at its initial `currentcolor`, takes the element's
  own; one set to `currentcolor` alone takes the colour's binding whole, so
  the plan reads a mixed colour's share from it.
- **Declared keywords.** A computed style resolves `auto` margins to the space
  they took, and Chrome reports every inset of a positioned box in px. The
  measure reads the winning declaration of each margin and inset side
  (logical sides resolved by the box's direction) and records the ones that
  are `auto`: a margin declared so, the user agent's included (a `dialog`'s),
  and an inset declared so, reset to its initial value or not declared at
  all. A box that is not positioned records no insets, as they apply to
  nothing else.
- Every raw tree carries the commit, the source paths that differ from it, the
  build's `BUILD_ID`, the build stamp the build serves (§10), the Chromium
  version that read it, the viewport, the time, and its inputs (`inputs.mjs`):
  content digests, as the working tree holds them, of the site source the
  build is built from (`src`, the workspace packages, `next.config.ts`,
  `postcss.config.mjs`, `tsconfig.json`, `package.json`, `public` but for the
  build stamp, and `pnpm-lock.yaml`), of the fixture its backend is built
  from (`figma-print/fixture`, `supabase/migrations`, `supabase/seed.sql`,
  `supabase/config.toml`), of the harness that makes the build and its
  backend out of them (`serve-build.mjs`, `backend.mjs`, `clock.mjs`,
  `held-clock.mjs`), and of the measure's own code (`walker.mjs`,
  `measure.mjs`, `protocol.mjs`, `hold.mjs`, `structure.mjs`, `cascade.mjs`,
  `session.mjs`, `config.mjs`, `routes.mjs`, `visit.mjs`). `plan` recomputes
  the inputs and refuses a tree whose inputs differ from them or are missing,
  a tree measured with uncommitted source, fixture or harness (the HEAD build
  cannot contain it), a tree whose build stamp is missing or names other site
  source, fixture or harness than the tree's, and a tree not read whole (a
  box the wire read moved, a print that did not settle, a scroller off its
  start, a DevTools read that missed or failed: `faultsOf` in
  `plan/raw.mts`), naming each reason with the routes and the first example,
  unless `--allow-stale` says the caller knows. Two refusals hold whatever
  the caller allows (§3.5): a tree whose build names no fixture backend, run
  or backend on loopback, and trees from more than one build, fixture run or
  browser (`mixesOf`). The commit is shown, not compared, so a commit that
  touches only the planner or the plugin keeps every tree. The measure says
  before its first route when the plan will refuse its trees for their
  source or their build, and reads no route of a build that is not the
  fixture build (§3.5).

### 3.2 Plan

`node apps/web/scripts/design/figma-print/plan/index.mts [--routes=/,/about] [--allow-stale]`

- **The library.** Tokens become variables (§6), the measured type becomes
  text styles and the shadow tokens effect styles, shared by every route so
  one token is one variable or style everywhere.
- **Route plans.** Every node carries a stable key built from the route, the
  viewport, the sheet, the tile area, the kit part and its ordinal, never a
  DOM path. A key is a path: a node's key is its parent's and one segment
  more, with `/` between them, so a unit's nodes are the keys under its root's;
  a painting pseudo-element is the segment `::before` or `::after` under its
  element. Layout is derived by §4 and §5. Each node keeps its measured box,
  which the plugin checks against.
- **Components** (§7) come from the kit table and the census of every planned
  route.
- **The report** in the bundle lists the instances per variant, the
  occurrences kept as frames with the reason, the colours printed with no
  token behind them (counted on the finished plan), what was approximated
  (images and riso fields as placeholders, transforms kept only as boxes), the
  layouts by mode, the frames left without auto layout by reason and part,
  and the drift and sizing conflicts the Figma layout model finds (§5), by
  print, parent layout and node. The command prints the same summary, and
  exits non-zero when that model finds any drift or conflict (F9), so the
  build stops before the plugin carries the plan; `--allow-drift` prints it
  anyway.

### 3.3 Print

The plugin lives in `plugin/`. Its TypeScript is bundled by esbuild and typed
by `@figma/plugin-typings`. `build-plugin.mjs` embeds the bundle in the
plugin's UI, gzipped and base64-encoded; the UI decodes it with
`DecompressionStream` and posts it to the main thread, so printing never needs
the network. Hot reload restarts the plugin whenever the bundle is rebuilt.

1. **Order.** Preflight (fonts, pages, the file key), variables, text
   styles, components, then route frames. Each unit is
   time-sliced so the editor stays responsive, and is one undo step. A
   slice hands the editor its turn through the panel, a message round trip,
   not a timer: a window nobody is looking at has its timers throttled to one
   a second and then one a minute. A file tab hidden for minutes is frozen
   outright, so a print runs only while some of the editor's window shows.
2. **Reconcile.** Each node's key is in its shared plugin data (`taruu`
   namespace). A rebuild updates variables, styles and components in place, so
   instances keep their links. A unit root stores its plan's hash under the
   printer, a digest of the plugin's main thread and settings as built, so a
   component or route is skipped while neither its plan nor the printer
   changed. Every node is built in its page's draft, a keyed frame out past
   the page's content, and leaves it for its parent once built, so nothing
   waits on the page a person is looking at; a route frame whose hash changed
   takes the old one's place once it printed, and a print that stops leaves
   its half-built nodes only in the draft, which the next print removes.
   Keyed nodes no plan names are pruned, when the plan is complete: a
   partial plan (a `--routes` subset, or a route not measured) carries the
   library of its routes only, so a print of it prunes nothing. A node
   without a key belongs to a person and is never touched. Each unit root and main carries its own node
   id; Figma copies the entries with a node, so a copy a person makes carries
   another node's id, and the print releases it to them (every entry
   cleared) instead of removing it.
3. **Overrides** apply in list order by main-component key. A swap puts a
   nested instance on another variant and clears that layer's overrides; the
   overrides after it are relative to the variant it now shows.
4. **Self-check.** After a unit is printed, the plugin compares every keyed
   node's `absoluteBoundingBox` with its measured box. A node that misses by
   more than the tolerance (§9) is fixed in the order the plan allows. First
   its own lengths, where they miss: a fixed length is set again, a hugging
   one becomes its measured fixed length, deepest node first and pass after
   pass, each fix holding the node's other axis as it was, and a length the
   parent fills is the parent's. An auto width text is
   never set narrower than its line, which would wrap it; one Figma sets wider
   keeps its line, the edge that holds its box on the measured one: an
   absolute box's constraint, its auto layout parent's alignment, or, where
   nothing places it, its own alignment. Then an auto layout
   parent whose children still miss becomes a frame with its children at
   their measured offsets, in the paint order its layout gave them. A main
   component keeps its sizing modes and layout, which every instance
   inherits, so a label a person edits still grows its box. Its misses are
   read against the layout model (§5) run on the sizes Figma gave its leaves:
   a node within the tolerance of that box misses its measured one only by
   what Figma's text metrics move, and is reported as a fallback with both
   boxes; a node off it is a layout the print got wrong, an error, so the
   component prints again. An absolute layer's constraints are written once
   its unit has settled: Figma applies a constraint whenever the parent
   resizes, and a print resizes parents as tracks settle, fills resolve and
   the self-check fixes lengths. Each fallback is reported with its key.
5. **Report.** The report (the printer's stamp, keys, boxes, fallbacks,
   missing fonts, throws) shows in the plugin's panel, and goes to the receiver with a PNG of each
   route frame when the receiver is reachable. Each step also goes to the
   receiver as it starts (`progress.json`: revision, step, total, label), one
   post at a time, so a print is followed without a look at the editor. A
   receiver that is not reachable never fails a print.

### 3.4 Check

`check.mts` reads the bundle and the newest report and writes the result of
each line of §9 with its evidence, next to the report it judged.

### 3.5 Signed-in routes and the fixture backend

Some routes print only for a member: /dashboard sends a visitor without a
session to /sign-in, and so would every Act route behind a session
(docs/SITE_BENTO.md §5). The production site is never signed into from
here, and its sessions are signed with a key nothing here holds. So the
whole print reads one build of HEAD served against a print backend of its
own, as a visitor or as a member who exists only there: no route reads
production data, the file is a function of the source and the fixture, and
one build serves every tree.

| Population | Routes |
| ---------- | ------ |
| Member routes | /dashboard |
| Behind a session, not yet in the route table | /onboarding, /verification, /settings/*, /votes/create |

- **The route table says who reads a route.** `scripts/design/routes.mjs`
  gives each route its reader, `visitor` by default or `member`. The reader is
  a browser session against the one build, not a build of its own.
- **The print backend.** A disposable local Supabase stack of its own, never
  another stack on the machine: its own project id, and every port the CLI
  opens allocated from a block in `config.mjs`. The run first writes the
  installed CLI's own template into its workdir (`supabase init`) and refuses
  a CLI whose template names a port key, commented or not, that the block
  does not draw. It starts from a generated
  workdir, with the repository's `supabase/config.toml` under that id and
  those ports, the repository's migrations and seed, and the print fixture
  (`figma-print/fixture/*.sql`): one member with their town, votes,
  certificates and the town's ballots, and public content enough for every
  visitor route, with fixed order and fixed dates. The member's id and
  address are `CONFIG.backend.member`, which the seed sets beside the epoch,
  so the fixture never spells them out. It holds no row of the
  production database. A schema another service owns that the migrations or
  the site meet (`discovery`) gets a stand-in, `fixture/boundary/<schema>.sql`,
  applied as a migration ahead of the repository's, and the API exposes it.
  The stack runs auth and Realtime whatever the repository's config says, as
  hosted Supabase does: the CLI reports the keys only while auth runs, and
  the site's live surfaces subscribe over Realtime, which the measure's hold
  then holds (§3.1). It leaves out the services the print never reads
  (`CONFIG.backend.exclude`). The fixture's dates are fixed
  offsets from one instant, `CONFIG.backend.epoch`, which the seed sets ahead
  of the fixture, and the database's scheduled jobs are held
  (`fixture/10-clock.sql`). Before it starts, nothing on the machine may carry
  the project id, and the run then takes the project: it creates the
  project's network itself, which docker creates once, so of two runs racing
  for the project one gets it and the other refuses having created nothing.
  The network binds every port the stack publishes to 127.0.0.1, where the
  CLI alone would bind every interface, and it stands for the stack's whole
  life, so a network a run left behind is refused, never taken over. One
  `--workdir` serves init, start, status and stop; the run stops only its own
  project, with `--no-backup`, removes the network it created, and refuses a
  stack holding anything its marker does not name. A run with no marker
  started nothing and stops nothing, and a stop is planned from the run
  directory alone, whatever the sources hold. The backend digests the fixture
  as it reads it, before it copies it, and refuses a start through which the
  fixture changed. `status -o env` is read as data for the fields the build
  needs, and never echoed.
- **The clock.** The fixture is written against one instant, so everything
  that reads it reads its time from there, in one zone
  (`CONFIG.backend.timeZone`), wherever and whenever the run is. Every
  reader's browser has its clock fixed at the epoch (`setFixedTime`; the
  page's timers still run) and its zone set. The build, its server and the
  mint read the run's clock (`clock.mjs`): it stands at the epoch when the
  run begins and runs on at the wall clock's pace, the same in each of them,
  so a session minted in one lives its hour in another and a rate window
  still passes. Each preloads `held-clock.mjs`, which the site's environment
  names, and runs in the same zone. A date the server prints is the epoch's,
  and a time of day it prints (an edition's minute) is the run's clock, as
  many minutes past the epoch as the run took to reach it. The database keeps the wall clock: its
  scheduled jobs are held, and of the reads the site makes only
  `public_council_metrics` compares a row with `now()`, through council role
  windows, of which the fixture holds none.
- **The build.** `serve-build.mjs` builds HEAD against the fixture with an
  environment it writes from an allowlist: the stack's URL and keys, an
  `AUTH_MASTER_KEY` drawn for the run, and the run's clock. Nothing comes
  from `.dev.vars` or the ambient environment, `NEXT_PUBLIC_*` is frozen at
  build time from that list, and the output directory starts empty. git and
  pnpm, and the install scripts pnpm runs, get an allowlist of their own:
  where the user's tools and their settings live, and nothing of the site's.
  It serves on loopback. The measure asks a base off loopback for nothing,
  and reads no route of a build that names no fixture backend, run, or
  backend on loopback; a backend origin off loopback in a served stamp is
  dropped, so what a server says never opens a reader to another host. It
  lets the page reach only the build's own origin and the stack's, sockets
  and redirects included, so no read leaves the machine: routes abort a
  request or socket off those origins, the data hold (§3.1) takes only what
  is on them, so it never answers for one off them first, and every
  context's proxy is a loopback sink that answers nothing, bypassed for those
  two origins alone, since a redirect hop reaches no route.
- **The member's session.** The run that drew the key mints the member's
  session through the site's own mint (`createSessionToken`), bundled from
  the same checkout as the build, in a short-lived process given the key
  privately, for the member's actual `session_version`. The site's client
  signs in from its persisted auth store, not from the cookie, so the mint
  hands back what the site's own sign-in writes: the cookies
  (`setSessionCookies`) and the store's entry (`setTokens`). Only those reach
  the measure, which sets them on a fresh browser context for the build's
  exact origin, after it has matched the served stamp to the run, and which
  checks it landed on the member route signed in: the page is on the route
  and the site's session check answers the member. The run mints the session
  again at half its life while the build serves. A key that must
  touch disk sits in a run directory of mode 0700, in a file of mode 0600,
  removed on the way out.
- **Stamps.** The build stamp names the backend, the digest of the fixture,
  migrations and seed as the backend read them, the harness that ran, the
  CLI version and the run; the run refuses to stamp a fixture that changed
  since its backend read it. Every tree of a bundle comes from one fixture
  build and one browser: trees of more than one build, run or browser, and a
  tree without the fixture's identity, are refused even under
  `--allow-stale`.
- **The file.** Member routes print in a route group of their own in both
  blocks of the Site page (§8).

## 4. Right to left in Figma

| CSS, in a right-to-left box | Figma |
| --------------------------- | ----- |
| A flex row | HORIZONTAL auto layout, its in-flow children in physical order, left to right; `itemReverseZIndex` on when that order reverses the DOM and two children's ink can meet, so the DOM-last child still paints on top. Ink is a layer's box and its descendants', grown by drop shadows, strokes outside the box and a fifth of a text's line (`CONFIG.figma.textOverhang`); a clipping frame or an inline drawing holds its own. Where no two children's ink meets, stacking shows nothing and the row keeps Figma's default |
| `justify-content` start · end · center · space-between | `primaryAxisAlignItems` MAX · MIN · CENTER · SPACE_BETWEEN |
| A flex column | VERTICAL auto layout; `align-items` start becomes `counterAxisAlignItems` MAX, and stretch makes the children FILL |
| A wrapping row | One HORIZONTAL frame per measured line, in a VERTICAL stack: Figma's wrap fills from the left |
| A grid | GRID with manual placement and its tracks left to right. A declared column line counts from the right, so a child's column from the left is columns − start − span (0-based); an auto or named placement is read from the measured box |
| `justify-self` start · end | the cell's horizontal alignment MAX · MIN |
| `text-align: start` | `textAlignHorizontal` RIGHT; a paragraph whose first strong character is not Hebrew starts with U+200F, so Figma's bidi reads it right to left |
| An absolute child (a wire mark, an inset card) | `layoutPositioning` ABSOLUTE at its measured offset, constrained to each side its inset is declared on (§3.1), stretched between two, and to the right when it declares neither horizontal side |
| `dir="ltr"` islands, `row-reverse` | DOM order, left to right |

## 5. Layout derivation

The planner writes auto layout only where auto layout reproduces the measured
boxes. For each container it solves the Figma layout it would write against
the measured child boxes; when every child lands within the fit (0.75 px), the
container is written as that auto layout, and otherwise as a frame with its
children at their measured offsets, counted in the report by reason.

The finished plan is then laid out again by a model of Figma's layout
(`plan/figma-layout.mts`): auto layout, grids, hugging, filling and hidden
layers as Figma resolves them, in each print, for every route frame and main
component. A node the model puts more than the tolerance from its measured box
is drift; a sizing Figma cannot hold as written is a conflict. The report
counts both, and F9 requires none, so a shape whose Figma reading differs from
its solve is caught before anything prints.

- **Margin boxes.** Figma has no margins, so items are solved on their margin
  boxes, where layout put them before a relative offset or a translation moved
  them. A positive margin is padding in a frame the margin box wide; a negative
  one, or an offset, is a frame holding the item's place with the item at its
  own box inside it, so the item moves with its place.
- **Flex lines.** Order, padding, gap and alignment are solved per line, and a
  wrapping row's lines are found from its items' margin boxes. Growing items
  fill only when they measured equal, as Figma shares free space equally. An
  item with an `auto` margin is a frame that fills its share of the free space
  and holds the item at the side away from the margin, with or without free
  space, so every occurrence of a part has one shape. As Figma shares the
  space equally between those frames, the line takes them only when the items
  they hold are alike in size and in margins, and keeps measured offsets
  otherwise, counted in the report. A `safe` alignment starts the items when they would
  overflow. An item whose own `align-self` puts it elsewhere on the line sits
  in a wrapper as tall as the line that aligns it. `align-items: baseline` on
  a row is BASELINE.
- **Grids.** Tracks come from the computed track list and pack from the
  inline start, the right edge in a right-to-left grid, moved by
  `justify-content` and `align-content`, which also spread the free space
  between tracks (`space-between`, `space-around`, `space-evenly`, with CSS's
  fallbacks where there is none to share). Figma's grid starts its tracks at
  the top left padding edge, so the space the tracks leave before and after
  them is padding; tracks may overflow at the bottom and right, as a
  scroller's do, and never before the start. An `auto-fit` track left empty
  collapses with its gutter: a trailing zero track no child touches takes no
  room and gets no Figma track, and a zero track a child sits in keeps its
  gutter and is FIXED. A subgrid borrows its
  grid's tracks, cut to its content box; a subgrid that paints, pads and moves
  nothing folds into its grid, its items becoming the grid's items. A track is
  FLEX where its items stretch across a definite width (weighted by size), HUG
  where its tallest or widest item sizes it, and FIXED otherwise; an item takes
  its own size in a hugging row. An item as wide as its track stretched to it
  only when its self-alignment stretches; a drawing never stretches. An item
  may start in a collapsed track. Items that share cells (a deck of cards in
  one area) are one stack, since Figma's grid puts no two children in a cell;
  each keeps its measured place in it, pinned as it aligns in the area. A
  baseline, which Figma's grid does not align to, drops the item from its
  cell's top by the measured offset, as padding in a frame. An item at a place
  no cell alignment gives keeps it in a frame that fills its cell, and the
  report counts it.
- **Block stacks.** Children take their places by their border boxes, as
  block margins collapse into the gaps measured; a child a negative margin or
  an offset displaced takes its margin box, as above. Evenly spaced in-flow
  children are a VERTICAL auto layout with that gap. Unevenly spaced ones are spaced by their margins, collapsed
  between neighbours, as padding around the child that declared the larger
  one. The margins of the first and last child become the stack's padding.
  Children standing in several columns from the top (a multi-column list) are
  a row of columns that share the width equally, each a stack, spaced by the
  column gap (`normal` being the font size).
- **Inline content.** An element whose content is text and inline elements is
  one text layer with styled runs; an inline element that paints (a headline
  chip) is a box behind the text. Contiguous text runs in a flex or grid
  container are one anonymous item, as CSS boxes them. An anonymous box takes
  its parent's text properties and none of its box properties: the parent's
  offsets, margins, transform and self-alignment stay the parent's. It spans
  the width its formatting context gives it: a block's content width, or a
  stretching flex column's; in a flex row, the one text that soft-wrapped
  spans the free space between its neighbours, while a forced break, or two
  texts that wrapped, keep their measured widths. A run takes at least its
  block's line height: CSS holds every line box at least that tall (the
  strut), and Figma sets a line by its characters' own line heights.
- **Text boxes.** A text sits on its line box (§3.1). A single line that its
  box shrinks to hugs its width; a wider box keeps its width and its alignment
  holds the edge; a wrapping text has its measured width and grows in height;
  a text its parent stretches wraps at the parent's width. A text CSS holds
  taller than its lines (`min-height`) keeps that height as its minimum, so
  more lines still grow it. An ellipsis truncates only a line
  wider than its box.
- **Strokes.** A border takes layout space, as CSS lays it out
  (`strokesIncludedInLayout`), in both prints when either draws it; a ring
  drawn from a box-shadow, the wire print's edge, does not.
- **Sizing Figma can hold.** An axis an auto layout hugs needs a child that
  does not fill it, or Figma has nothing to hug; a child that would only fill
  a hugging axis keeps its measured size on it.
- **Prints.** An element only the wire print renders is laid out by the wire
  print's style.
- **Leaf sizes.** The model lays out frames; a text, a drawing and an
  instance are leaves, whose size along an axis their parent does not fill
  is given. Before printing it is the measured box, so drift is a layout the
  planner wrote wrong. After a main prints, it is the box Figma gave the leaf:
  Figma sizes an auto-resized text to whole pixels on each axis it resizes,
  and draws a face with its own glyph metrics, so a hugging ancestor and its
  siblings move by what their leaves do. The model run on those sizes, with a
  hugging root at its hugged size, is where Figma's layout puts every node of
  the main; the self-check reads the main against it (§3.3).

The plugin's self-check (§3.3) catches what font metrics move.

## 6. Two prints and two viewports with one mode

The design and the wireframe are two prints of one page, and the file shows
both at once, apart: a frame of each print for each route and viewport, each
bound to its own print's variables only, so a wireframe is pure wireframe and
the design is pure design. The variables come in three collections.

| Collection | Holds | Bound by nodes |
| ---------- | ----- | -------------- |
| `Press` | the primitives the semantic tokens reach, as literal values | no; their scopes are empty |
| `Bento` | the semantic tokens the kit reads in the design print, named after their custom properties with the WEB code syntax `var(--…)` | by design frames and design mains |
| `Bento wire` | the same tokens, under the same names, as the wire print reads them: a token the two prints share aliases its `Bento` twin | by wire frames and wire mains |

- **Binding.** A measured value binds, in its print's collection, to the
  first custom property in its authored chain whose value on the stage
  equals the value measured on the element in that print. A property
  overridden in context (a spot tile recolouring its children) therefore
  falls through to the token that really holds the colour there. A token
  mixed with transparency
  (`color-mix(in srgb, var(--np-ink) 12%, transparent)`) binds a fill, stroke
  or text paint to the token at that share of its alpha, as the paint's
  opacity; an effect or a gradient stop, which has no opacity of its own,
  keeps the literal. A value the code wrote as a literal stays a literal and
  is counted in the report.
- **Effect styles.** A box that draws all its shadows through one shadow
  token (`box-shadow: var(--np-shadow-float)`) takes the token's effect style
  in its print (`np/shadow-float`, `np/shadow-float · wire` where the wire
  print draws it otherwise). A shadow the code wrote as a literal stays the
  node's own effects.
- **Aliases.** A token whose value equals the next token in its chains, in a
  print, aliases it there.
- **The prints.** Each route and viewport prints a design frame and a wire
  frame. A layer only one print renders is printed in that print's frame
  only; one that CSS hides with `visibility: hidden` keeps its space, so it
  prints at zero opacity and stays in its auto layout. Nothing switches at
  runtime: no node is rebound and no variable changes value when a person
  looks at the other print.
- **The viewports.** Both viewports show at once, so they cannot share a
  switch. A token that differs by viewport is a pair (`…/wide`, `…/narrow`)
  and the type that differs is a pair of text styles. The 390 frames bind the
  narrow member.
- **Purity** is direct binding ownership: a design frame or main binds only
  `Bento` (and `Press` through it), a wire frame or main only `Bento wire`. A
  `Bento wire` variable may alias its `Bento` twin; that alias is the one
  crossing between the prints.
- **Upgrade.** On a plan with modes, `Bento` and `Bento wire` fold into the
  two modes of one collection: each wire binding moves to its `Bento` twin
  and each alias between the twins becomes the wire mode's value, and the
  viewport pairs become a `Viewport` collection. The print axis of the
  components stays wherever the two prints draw different layers.

## 7. Components

The kit is the component library: one component or component set per kit
row that the measured routes print, named as the kit names it, in dependency
order so a main may hold instances of the rows before it.

- **The kit table.** `kit.mts` names, per component, the kit export that
  renders it, the CSS-module class of its root, its group and the axes its
  variants differ on. An axis reads a `data-*` or `aria-*` attribute of the
  root, the first of a set of classes on the root, the first of a set of parts
  under it, or a drawing's shape. `checkKit` proves every export, file and
  class against the kit's source, so a renamed class or export fails the plan
  instead of printing a component that no longer exists.
- **Identity.** A measured element is an occurrence of the first row whose
  root is among its CSS-module classes. The production class name
  `Name_local__hash` resolves to its module and local name.
- **Variants** are the axis values the census sees. A data attribute present
  with no value is `true`. A drawing's glyphs are named by how often they
  print. The viewport is an axis only for a component whose two viewports draw
  one variant differently. The print is an axis of every component: each
  variant has a design main bound to `Bento` and a wire main bound to
  `Bento wire`, and a frame's instances show its print's variants.
- **Pairs.** An element's design and wire occurrences are one occurrence of
  the census, paired by the element they print, whose shape is the pair of
  their shapes. The axes, the derived variants and their bounds are found
  once on the pairs, so a layer only one print draws is not a variant of its
  own; each variant then prints a main per print from the pair the variant's
  modal shape names. A component one print never draws has no main in it.
- **The main component** of a variant is the shape most of its occurrences
  share. A shape is what an instance cannot override: structure, layout,
  stacking, sizing modes, every fixed size inside the root, and every position
  auto layout does not derive. It leaves out the root's own size and position,
  text characters, paint colours, a stroke with its weights and dashes,
  effects, and which variant a nested instance shows (Figma, "Apply overrides
  to instances": effects are added, edited and removed per instance; stacking
  order and positions are not).
- **Variants derived from shape.** Where one set of axis values prints more
  than one shape, each shape is a variant of its own, under a property the
  census derives for the whole component: the part whose presence tells the
  two shapes of every such set apart (`NavPill` with or without its pulse
  dot), or else `form`, valued by a shape's signature so a variant keeps its
  name while other shapes come and go. A set keeps its most printed shapes and
  a component its derived variants within `CONFIG.figma.census`, as a measured
  size inside a shape could otherwise make a variant of every occurrence; an
  occurrence past those bounds prints as a frame named for its part. The
  report lists each derived property and each such frame, so the kit can name
  the axis the shapes stand for.
- **Instances** carry what differs from their main as overrides: characters,
  fills, strokes and their weights, alignment and dashes, effects, visibility,
  opacity, an imported drawing's colours, and a swap of a nested instance's
  variant, with nested layers addressed by the path of main keys. Where a
  nested instance is the same variant in the main and the occurrence, each
  layer carries the occurrence's overrides over a reset of the main's; a swap
  the two do not share is set or undone, and below it only the occurrence's
  own overrides follow, as a swap clears what was set under it. A text whose
  characters vary is a TEXT property. A property has one default for its
  set, and every main shows it, so a name the variants share holds the value
  most of them show; a variant that shows another binds a property of its
  own, named for its values. None is detached.
- **Containers** (`Tile`, `Notch`) hold their surface and padding around a
  slot; each instance's slot holds a frame with that occurrence's own content
  and layout, padded by whatever the main's padding leaves. Sheets are grids,
  which a slot cannot be, so a sheet is a named frame with its paints bound.
- **Modules outside the kit** print as frames of instances and layers.

## 8. The file

| Page | Holds |
| ---- | ----- |
| Design system | foundations (swatches bound to the variables, type specimens, spacing and radius scales) and the components, atoms first, one Section per kit group |
| Site | two blocks apart, Design and Wireframes, each with one Section per route group (docs/SITE_BENTO.md §5) holding each route's 1440 and 390 frames side by side, in that block's print |
| Reel wireframes | unchanged |

Every unit takes its place as it prints. Once preflight has the pages, the
print removes any draft a stopped print left and lays both pages out with
what they already hold; then each unit that builds a component or a route
frame is laid out at once, and the draft moves past the page's content. A
print that stops therefore leaves both pages in order, and nothing waits for
the last unit to be put where it belongs.

Pages are found by key. On the first run the plugin adopts the file's
existing pages by the ids in its config and keys them. Frames from earlier
captures carry no key, so the plugin never deletes them; its panel lists them
with one button that removes them.

## 9. Acceptance

The tolerance is 1 px.

| #  | Check |
| -- | ----- |
| F1 | Every plan key is printed exactly once, and no generated frame holds a keyed node its plan does not name |
| F2 | Every sheet, tile and instance lies within the tolerance of its measured box, relative to its route frame, at both viewports |
| F3 | Every text node has its measured line count, as Figma set its lines at its width, and lies within the tolerance of its measured width; a single line Figma's metrics set wider keeps the edge that holds its box within the tolerance of the measured one (§3.3) |
| F4 | No fill, stroke or text colour is a raw value unless the plan marks it as measured-only, and every text node carries a text style |
| F5 | The instances per component equal the census less the reported frames, and none is detached |
| F6 | Every row's children read right to left in DOM order, and every grid child sits in the column its box gives |
| F7 | Printing unchanged plans with an unchanged printer changes nothing, against the newest earlier print of the revision by that printer |
| F8 | Each print is pure, read from the printed file: no node of a design frame or main, nested instances, overrides, text runs and styles included, binds a `Bento wire` variable, none of a wire frame or main binds a `Bento` one directly, and neither holds a layer only the other print renders |
| F9 | Before printing, the Figma layout model (§5) finds no drift and no sizing conflict in either print |

## 10. Setup

Once, in Figma desktop: Plugins, Development, Import plugin from manifest,
`apps/web/scripts/design/figma-print/plugin/manifest.json`. Then run it from
Plugins, Development. It prints the plans it carries and reports.

The fixture build the measure reads is built from HEAD in a checkout of its
own, so that it carries its source, against a print backend of its own
(§3.5): `node apps/web/scripts/design/figma-print/serve-build.mjs <dir>
[--worktree-fixture]` (or `FIGMA_PRINT_BUILD_DIR=<dir>`) opens a run
directory of mode 0700 (`.figma-print/runs/<run>`), checks HEAD out,
detached, in the new directory `<dir>`, refuses a checkout holding `.next`,
`.dev.vars` or an `.env*` file Next.js loads, runs `pnpm install
--frozen-lockfile --prefer-offline` in the tools' allowlisted environment,
starts the print backend (`backend.mjs`)
from the checkout's schema, seed and fixture, draws the run's
`AUTH_MASTER_KEY`, writes `public/figma-print-build.json` (the checkout's
commit, site, fixture and harness digests, the run, the backend's origin and
identity, §3.1) before it builds, mints the member's session into the run
directory,
runs `next build` with `NODE_OPTIONS=--max-old-space-size=8192`, and serves
the build with `next start` on loopback at `CONFIG.backend.base` until it is
stopped. The build, its server and the mint run in the environment
`siteEnvOf` writes, the run's clock with it, nothing else. It will not start while something answers on that port, and
however it ends it removes the session first, stops the backend, and removes
the checkout and then the run directory, which it keeps while a backend it
could not stop is recorded there. The stamp is of HEAD, so commit the source
and the fixture before measuring. `--worktree-fixture` starts the backend from
the working tree's schema, seed and fixture instead, for a fixture not yet
committed: the stamp names what the backend read, and the plan takes those
trees only under `--allow-stale`.

`node apps/web/scripts/design/figma-print/build.mjs [base-url]` measures the
fixture build (default `CONFIG.backend.base`), plans, and rebuilds the plugin
with the new bundle. `FIGMA_PRINT_OUT` moves every stage's output, and
`FIGMA_PRINT_RAW` the measured trees alone, so one set of trees plans into
another output. `node apps/web/scripts/design/figma-print/receiver.mjs`
collects the reports and PNGs; `check.mts` judges the newest.

## 11. Second opinion

| Reviewer | Scope | Date | Outcome |
| -------- | ----- | ---- | ------- |
| codex (gpt-6-astra, read-only) | The pipeline's architecture: the kit table, the plan contract, the plugin as the write path, the prints and viewports under one mode, the first-run preflight | 2026-10-28 | incorporated |
| codex (gpt-6-astra, read-only) | Layout derivation and token binding (§3.1, §5, §6): margin boxes, auto margins, grids, block flow, anonymous boxes, cascade keywords, tints, effect styles, scrollers at rest | 2026-10-28 | incorporated |
| codex (gpt-6-astra, read-only) | The component census (§4, §7): effects as overrides, stacking only where ink meets, variants derived from shape and their bounds, nested swap and reset | 2026-10-28 | incorporated |
| codex (gpt-6-astra, read-only) | Separate prints (§6, §7, §8, F8): twin collections, the print axis, paired occurrences, purity as binding ownership; the fixture backend and the member session (§3.5) | 2026-10-30 | incorporated |
| codex (gpt-6-astra, read-only) | Mains against Figma's text metrics (§3.3, §5): whole-pixel auto-resized texts, mains read against the model on printed leaf sizes, text minimum heights | 2026-11-03 | incorporated |
