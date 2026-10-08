# The site in bento: Delivery Gate

The antislop Delivery Gate for docs/SITE_BENTO.md (§9) and
docs/SITE_BENTO_LIVE.md, run on branch `feat/home-bento-study` at
`fad2cff`. Each line is PASS or FAIL with its evidence. A FAIL does not
ship; each one below names the decision that clears it.

Runtime evidence comes from a production server: `next build` and
`next start` in an isolated worktree at `fad2cff`, so no dev chunk can
pass or fail a check by being stale. The server reads the production
record; every check is a read.

## Hard Gate

| Rule | Verdict | Evidence |
| ---- | ------- | -------- |
| R-02 no em dash | PASS | 0 occurrences of U+2014 in the 608 source files the branch adds or changes (`apps/web/src`, `packages/civic/src`, tests excluded). |
| R-11 radius | PASS | One derived scale (SITE_BENTO_LIVE.md §5): a sheet's corner is `--bento-radius`, a tile's is concentric with its sheet, a surface inside a tile is concentric with the tile and never under half its corner. Chips and filters are pills (`PillGroup`, the `aria-pressed` filters); actions and fields take `--bento-cut`. |
| R-15 CTAs name their action | PASS | No rendered control reads "read more", "click here" or "get started" in either edition. The hero's actions read "Find your town's table" and "How a topic becomes a vote"; founders CTAs read "Join the founders group". |
| R-16 no buzzwords | PASS | A scan for seamless, revolutionary, cutting-edge, empower, unlock, leverage, next-gen, game-changing, world-class and synergy finds none in rendered copy. |
| R-17 / R-36 no number without a read | PASS | Every figure is a `Figure` or a `LedgerFigure`: read, or withheld while its read is pending or failed. The hero's readout, the ticker, the mechanism story and the pitch deck's question read one ledger reading per page (`/api/ledger`). Every vote is printed in the state its record holds (`recordStateOf`): open, decided, tied, or closed without an answer; topics from the discussion pipeline are printed as heard, never as votes. /municipality withholds counts below `MUNICIPALITY_MIN_COHORT`. |
| R-18 no testimonials | PASS | No page prints a testimonial, an invented post or an invented author. The dispatch prints heard topics from `discovery.topics` by title, summary, category and counts only. |
| R-24 no dead links | PASS | S5 crawls every internal link on all 24 routes in both editions: 1034 distinct links, each answering below 400 on the re-run. In the full run two member pages answered 404 during a database latency spike; that is a failed read printed as absence, under R-27. |
| R-26 no dead controls | PASS | By review: every button is a kit `Action`, a form submit, a toggle with `aria-pressed`, or a flow control with its handler. S8 reaches every bar control by keyboard. |
| R-27 empty, loading and error states | FAIL | Three reads cannot tell an error from empty. On the server, `knessetRoster` returns an empty roster when its RPC fails, so /government prints no members and a member's page answers 404 (seen in S5: `/en/government/ראדה-חסייסי` and `/en/government/שגית-אפיק`, both 200 once the database recovered); it clears with backlog 19. In client flows, `/api/user/nfts` (a failed read of the certificates prints nothing) and the onboarding save (a failure goes to the console only); separating them changes their effects, which SITE_BENTO.md §5 keeps fixed for client flows, and they clear when the owner lifts that rule for these two effects. |
| R-28 no invented FAQ | PASS | /faq prints only the product's existing questions; its JSON-LD is built from the same list. |
| R-29 palette | PASS | In the 84 stylesheets the branch adds or changes, every colour is a press token or a relative colour taken from one (`rgb(from var(--np-ink) r g b / …)`); literals appear only where the tokens are defined (`tokens.css`) and in `CinematicIntro.module.css`, which no route renders. Blue appears only as `--bento-mark` in the wire print. |
| Privacy: the cohort rule | FAIL | /councils/[identifier] prints the council API's registered count below `MUNICIPALITY_MIN_COHORT` (the API answers 1 registered user for Tel Aviv-Yafo; the floor is 5), which /municipality withholds. Clears when the council API applies the same gate. |
| Truth of claims | FAIL | /verification says the location is not stored, while `/api/verification/check-in` stores latitude, longitude and accuracy in `verification_attempts`. Onboarding says voting opens at its end, while the ballot requires 60 identity points. Clears with a product and legal decision: change the storage or change the copy. |

## Purpose-Gate

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| The home states the product in its first screen | PASS | The opening is the live ledger (SITE_BENTO_LIVE.md §4): the brand line, the standfirst and two named actions over the readout's figures; the country in riso with every town the ledger names marked by what it holds (heard, closed, open now), its legend counting them (S6); and the dispatch of the newest heard topics. |
| Section two shows the real product | PASS | The film is cut from captures of a production build of this branch (authority search, Haifa's table, the Knesset roster, a bill's ballot at the 0 ballots its record holds), with captions that link to those pages. |
| Every page leads with its job | PASS | Each page opens on its own composition with its headline and primary action; no two neighbouring sections share a composition. |
| The record fills every surface, labelled | PASS | Where nothing is open, the desks print what is heard and what closed: the home's latest closures, /votes/archive, each town's Closed and Topics tabs, /explore's desks, /knesset's last sittings beside the plenum's roll call, /dashboard's town record and the live widget's newest closure. |

## Liveliness

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| The page is live from one reading | PASS | By review: the chrome owns one `LiveLedger` per page and every nested reader adopts it (SITE_BENTO_LIVE.md §3); a reading older than the one held is dropped. The ticker, the bar's dateline and the foot's open flag print from it. |
| The riso fields move, and rest when asked | PASS | S7 counts paints on field canvases: frames with motion on, none under reduced motion. Entry plays on first sight; the idle band sleeps off screen. |
| The ticker, the story and the reveals rest when asked | PASS | Read from the build at 1440 px: without reduced motion the ticker runs (`ticker-run`), all 17 of the home's tiles take the scroll reveal, and the story opens one step of five; with it the ticker's animation is `none`, no tile is animated, and the story is a still list with all five steps open. |
| The film plays only when it can be seen | PASS | Muted, in view only, never under reduced motion or in the wire print. |
| The print toggle is the same page in two prints | PASS | S3: on all 24 routes, every sheet and tile keeps its bounds within one pixel across the toggle, the scroll story included. |

## Craftsmanship

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| Types | PASS | `tsc --noEmit` reports 0 errors in `apps/web`, `packages/civic` and `packages/shared`. |
| Lint | PASS | eslint on the 550 app files the branch changes: 0 errors, 1 warning (`HowToJoin`'s `<img>`, kept until `next/image` is verified on Workers). |
| Unit suites | PASS | vitest: `apps/web` 176 files, 2061 tests; `packages/civic` 24 files, 119 tests; `packages/shared` 9 files, 184 tests. |
| Build | PASS | `next build` at `fad2cff`: 196 static pages, exit 0. |
| Acceptance | FAIL | S1 to S9 and the study's B1, B2, B5 against `next start`, 4 workers: 108 passed, 7 failed (6.7 min). Five failures are 30 s timeouts on /votes/archive and /mandate, which render per request, during a latency spike of the production database: the server logged `canceling statement due to statement timeout`, the same one-row read took 0.4 s to 4.2 s and /en/votes/archive 1.7 s to 12.7 s. Two are S5, the member pages under R-27. Re-run alone, all seven pass. Clears with backlog 19 and 20 and a full run at 115. |
| Phones | PASS | S2: at 390 px the stage is 390 wide on every route; the bar and sheets span 16 to 374. |

## Click-through record

Driven in a browser against the production server: the print toggle on
every route (S3), the locale switch (S4), every internal link (S5), the
map's marks (S6), keyboard reach, focus and Escape on the menus (S8), and
the study routes (B1, B2, B5). The film's four shots were captured from
the same build. The store's add-to-cart flow ran in Playwright.
Signed-in layouts of the act flows ran on browser-only route fixtures.

Not clicked through, because each writes real data or needs a real
account: checkout submit, the ballot's payment, sign-in with Google,
the challenge code, settings saves and the admin consoles.

## Open decisions

- R-27: lift the client-flow rule for the two effects named above.
- Privacy: gate the council API's counts by `MUNICIPALITY_MIN_COHORT`.
- Truth of claims: the location storage at check-in and the
  onboarding promise.
- Publishing: the fleet's topics stop at the zone's country rule; the
  narrowest change (one excluded request from named addresses) is
  proposed in docs/INGEST_PUBLISH.md and is a dashboard change for the
  owner.
- The map's land outline and the West Bank authorities, and a withdrawal
  flag for heard topics (SITE_BENTO_LIVE.md §9).
- /pitchdeck prints without the cinematic intro overlay.
- English editions for the flows that remain Hebrew-only:
  /votes/create, /onboarding, /verification, /settings/security,
  /settings/social-connections and /pilot; `getIdentityLevelLabel`
  returns Hebrew on /en.
- /treasury reads its ledger from an endpoint that answers 401 to
  visitors, so the public page withholds its ledger figures.
- The treasury picker prints the municipalities as pills; a kit
  combobox would serve it better.
- Images: the worker has no `IMAGES` binding, so OpenNext answers
  `/_next/image` with the original file at every requested width; the
  opening's engraving ships as its 2.8 MB PNG. Binding Cloudflare Images
  on the account lets the worker resize and re-encode; committing the
  plates pre-encoded at the widths the pages ask for is the alternative
  that costs nothing per request. Either is the owner's call, and
  neither touches the zone.
