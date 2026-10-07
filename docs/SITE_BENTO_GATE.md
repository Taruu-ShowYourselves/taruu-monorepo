# The site in bento: Delivery Gate

The antislop Delivery Gate for docs/SITE_BENTO.md (§9), run on branch
`feat/home-bento-study` at `fd44da7`. Each line is PASS or FAIL with its
evidence. A FAIL does not ship; each one below names the decision that
clears it.

Runtime evidence comes from a production server: `next build` and
`next start` in an isolated worktree at `fd44da7`, so no dev chunk can
pass or fail a check by being stale.

## Hard Gate

| Rule | Verdict | Evidence |
| ---- | ------- | -------- |
| R-02 no em dash | PASS | 0 occurrences of U+2014 in the 226 source files the branch adds or changes (`apps/web/src`, `packages/civic/src/press`). |
| R-11 two radius voices | PASS | Chips and filters are pills (`PillGroup`, the `aria-pressed` filters on /votes and /coin); actions and tiles take the cut corner (`Cta`, `Action`, the news button, sign-in). |
| R-15 CTAs name their action | PASS | No rendered control reads "read more", "click here" or "get started" in either edition; founders CTAs read "Join the founders group". |
| R-16 no buzzwords | PASS | A scan for seamless, revolutionary, cutting-edge, empower, unlock, leverage, next-gen, game-changing, world-class and synergy finds none in copy. |
| R-17 / R-36 no number without a read | PASS | Every figure is `Figure`: live or withheld. The Bags contract carries 24h change and volume as `null` until tracked, and readers withhold them. The treasury votes figure is labelled by the ledger window it counts. /municipality withholds counts below `MUNICIPALITY_MIN_COHORT`. |
| R-18 no testimonials | PASS | No page prints a testimonial, an invented post or an invented author. |
| R-24 no dead links | PASS | S5 crawls every internal link on all 24 routes in both editions: 625 distinct links, each answering below 400. |
| R-26 no dead controls | PASS | By review: every button is a kit `Action`, a form submit, a toggle with `aria-pressed`, or a flow control with its handler; controls without a handler were removed. S8 reaches every control by keyboard. |
| R-27 empty, loading and error states | FAIL | Three reads cannot tell an error from empty: `/api/user/nfts`, the dashboard's city votes and the onboarding save. Separating them changes their effects, which §5 keeps fixed for client flows. Clears when the owner lifts that rule for these three effects. |
| R-28 no invented FAQ | PASS | /faq prints only the product's existing questions; its JSON-LD is built from the same list. |
| R-29 palette | PASS | No raw hex or rgba in the branch's stylesheets; blue appears only as `--bento-mark` in the wire print. |
| Privacy: the cohort rule | FAIL | /councils/[identifier] prints the council API's registered count below `MUNICIPALITY_MIN_COHORT` (Tel Aviv shows 1), which /municipality withholds. Clears when the council API applies the same gate. |
| Truth of claims | FAIL | /verification says the location is not stored, while `/api/verification/check-in` stores latitude, longitude and accuracy in `verification_attempts`. Onboarding says voting opens at its end, while the ballot requires 60 identity points. Clears with a product and legal decision: change the storage or change the copy. |

## Purpose-Gate

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| The home states the product in its first screen | PASS | The opening is the country as a live map: one pin per placeable municipality with an open topic (S6), the four steps of the mechanism around it, and the two primary actions. |
| Section two shows the real product | PASS | The film is cut from captures of the running site (authority search, a municipality's table, a ballot, the Knesset roster), with captions that link to those pages. |
| Every page leads with its job | PASS | Each page opens on its own composition with its headline and primary action; no two neighbouring sections share a composition. |

## Liveliness

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| The riso fields move, and rest when asked | PASS | S7 counts paints on field canvases: frames with motion on, none under reduced motion. Entry plays on first sight; the idle band sleeps off screen. |
| The film plays only when it can be seen | PASS | Muted, in view only, never under reduced motion or in the wire print. |
| The print toggle is the same page in two prints | PASS | S3: on all 24 routes, every sheet and tile keeps its bounds within one pixel across the toggle. |

## Craftsmanship

| Check | Verdict | Evidence |
| ----- | ------- | -------- |
| Types | PASS | `tsc --noEmit` reports 0 errors in `apps/web` and `packages/shared`. |
| Lint | PASS | eslint is clean on every file the branch changes. |
| Unit suites | PASS | vitest: 173 files, 2034 tests. |
| Build | PASS | `next build` at `fd44da7`: 194 static pages, exit 0. |
| Acceptance | PASS | S1 to S9 and the study's B1, B2, B5 against `next start`: 115 passed, 0 failed. |
| Phones | PASS | At 390 px the stage is 390 wide, signed in and out; the bar and sheets span 16 to 374. |

## Click-through record

Driven in a browser against the production server: the print toggle on
every route (S3), the locale switch (S4), every internal link (S5), the
map pins (S6), keyboard reach, focus and Escape on the menus (S8), and
the study routes (B1, B2, B5). The store's add-to-cart flow ran in
Playwright. Signed-in layouts of the act flows ran on browser-only
route fixtures.

Not clicked through, because each writes real data or needs a real
account: checkout submit, the ballot's payment, sign-in with Google,
the challenge code, settings saves and the admin consoles.

## Open decisions

- R-27: lift the client-flow rule for the three effects named above.
- Privacy: gate the council API's counts by `MUNICIPALITY_MIN_COHORT`.
- Truth of claims: the location storage at check-in and the
  onboarding promise.
- /pitchdeck prints without the cinematic intro overlay.
- English editions for the flows that remain Hebrew-only:
  /votes/create, /onboarding, /verification, /settings/security,
  /settings/social-connections and /pilot; `getIdentityLevelLabel`
  returns Hebrew on /en.
- /treasury reads its ledger from an endpoint that answers 401 to
  visitors, so the public page withholds its ledger figures.
- The treasury picker prints 259 municipalities as pills; a kit
  combobox would serve it better.
