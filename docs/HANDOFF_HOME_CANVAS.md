# Handoff: the home built from the design canvas

The state of the home-page work on branch `feat/home-vote-first`, for whoever continues it.

## Where things are

| | |
|---|---|
| Branch | `feat/home-vote-first` on origin (Taruu-ShowYourselves/taruu-monorepo); no pull request yet |
| The design | `docs/design/home-canvas/` (the canvas's boards, copied at version `1798099682-b42b`; README there maps boards to sections) |
| The spec | `docs/HOME_CANVAS_BUILD.md` (token mapping §3, sections §4, motion §4.9, open questions §7) |
| Tokens | `docs/DESIGN_TOKENS.md` §11.6; `packages/design-tokens` (Taruu product = the canvas token sheet, held by `taruu-canvas.contract.test.ts`) |
| Motion gate | `docs/UI_DELIGHT.md`, "The canvas page's motions" |
| Desk | `docs/HOME_VOTE_DESK.md` |

## Run it

```bash
pnpm install
pnpm --filter @sync/web dev            # the home at /, the demo at /?demo=1
pnpm --filter @sync/design-tokens test # tokens, contract test included
pnpm --filter @sync/civic test
cd apps/web && npx vitest run && npx tsc --noEmit
PLAYWRIGHT_BASE_URL=http://localhost:<port> npx playwright test tests/e2e/live-tally.spec.ts --workers=1
```

Secrets come from `apps/web/.dev.vars` (gitignored; see CLAUDE.md "Secrets & Tokens"). Dev pages
stream slowly (10–20s); run browser tests with one worker.

## State at handoff

- All six home sections are built and aligned to the canvas token sheet at 1440 and 390: hero
  (with the heard strip), desk (deck, keys, liquid merge in and out), listening, score, seam and
  people, join; header without a menu, footer, floating app call.
- Checks at handoff: web unit 2,756/2,756, design-tokens 315/315, civic 314/314, web typecheck 0
  errors, lint clean on changed files; e2e `live-tally` L8 4/4 and `vote-breakdown` 7/7.
- Two solution-architect review rounds ran over the change; their confirmed findings are fixed.

## Open work

1. `tests/e2e/home-spotlight.spec.ts` visits `/` for the `opening-spotlight` piece, which the home
   no longer runs (11 failures, older than this branch's last commits): point it at a page whose
   running order holds `opening-spotlight`, or retire it with the piece.
2. Not yet reviewed: `people/PeopleBoard.tsx`, `people-model.ts`, `people-view.ts`; the desk's
   `DeskBriefing` / `Editorial` / `Liquid` stylesheets and `desk/briefing/icons.tsx`;
   `BentoFoot.tsx`; `styles/uxy-scope.json` and `uxy-baseline.json`; the contract test's internals.
3. Contrast exceptions kept as the board draws them (report to the owner, do not "fix" silently):
   receded listening phrases 1.48:1; people's dimmed seats 1.48:1 and search edge 2.41:1; score
   panel dots ~1.9–2.6:1; red topic label on stone 4.48:1.
4. Withheld for lack of data: the score panel's 301-topic hemicycle, the "כל הכנסות" tab, the
   sample-scores switch, the demo profile.
5. Open a pull request for the branch when the owner asks.

## Owner decisions pending

- The municipality score method: the canvas says 65% execution + 35% trust; the data computes
  engagement, cooperation and satisfaction.
- The score headline's "וצוברות ניקוד לאורך כהונתן".

## Working rules (the owner's)

Research the class of problem first; specs live in `docs/`; a tuned literal belongs to a token, a
derivation or a data table; integrate into the layer that owns the concern; semantic commits with
no AI co-author lines; never print or commit secrets; get a second opinion before deciding
architecture.
