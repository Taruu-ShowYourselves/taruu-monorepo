# The home's design canvas

The design the home page is built from: every board of the Claude design canvas "Taruu home claims:
design options", as its owner left it. The canvas is the source; this folder is its copy in the
repo, so work can go on wherever the repo is.

| | |
|---|---|
| Canvas | `139ee3f5-3dd5-4bcc-85aa-871e2754076b` (owner-only) |
| Copied version | `1798099682-b42b`, 2026-12-24 |
| Files | the canvas's own `project/` files, byte for byte (sha256 checked); the canvas runtime is not part of the design and is not copied |

## What is here

- `*.dc.html`: one board per file. The home is built from `Today-Live-k2e0.dc.html` ("היום באתר",
  the whole page as one board, artboard `b1c56637134b`), its phone and signed-in variants
  (`Today-Live-Mobile`, `Today-Live-Member`, `Today-Live-Mobile-Member`), and the section boards it
  composes: `Desk-A` (the vote desk and its liquid merge into the briefing), `Listen-B`,
  `Score-D-s6q3`, `Seam`, `Profiles` (the people section), `Join`, `AppGet`, `Footer-C`. The
  other lettered boards (`Opening-*`, `Ground-*`, `Line-*`, `Majority-*`, the other `Score-*`,
  `Desk-*`, `Listen-*` and `Footer-*`, `Main`) are the options the owner weighed.
- `Palette.dc.html` and `ds/taruu/tokens.css` / `tokens.json`: the token sheet ("הפלטה מגיעה
  מהפתיחה"). The Taruu Uxy product reproduces it, and
  `packages/design-tokens/src/uxy/taruu-canvas.contract.test.ts` holds it there (docs/DESIGN_TOKENS.md
  §11.6); `packages/design-tokens/uxy/taruu.canvas.css` is the copy that test reads.
- `canvas.json`: the canvas's layout of the boards.

## How the build maps to it

docs/HOME_CANVAS_BUILD.md is the spec: §3 maps the sheet's colour, type and layout roles to Uxy
tokens; §4 maps each board to its section in `apps/web/src/components/home/**`; §7 holds the open
questions. Where the build departs from a board (no data behind an element, a contrast pair, an
owner direction), that spec says so.

## Updating

The canvas stays the place where the design changes. After a change there, copy its `project/`
files here again (same paths) and run `pnpm --filter @sync/design-tokens test`: the contract test
fails until a token the sheet adds or changes is mapped.
