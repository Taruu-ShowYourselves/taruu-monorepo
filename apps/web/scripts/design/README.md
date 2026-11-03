# Taruu design

The site's design tooling and the specs it works to: the Figma print, the
wireframe captures and the sheet wireframes, with the pages they cover.

This repository is a mirror. The source is
[taruu-monorepo](https://github.com/Taruu-ShowYourselves/taruu-monorepo),
where these files live at the same paths and run against the site they
read; `mirror.mjs` cuts this history from it (see below). Change them there.

## What is here

| Path | What it is |
| ---- | ---------- |
| `apps/web/scripts/design/figma-print/` | The whole site printed into Figma as real components, variables and right-to-left auto layout: a design print and a wireframe print, each pure, at 1440 and 390. Spec: `docs/FIGMA_PRINT.md` |
| `apps/web/scripts/design/routes.mjs` | The pages every design print covers, in their groups (`docs/SITE_BENTO.md` §5) |
| `apps/web/scripts/design/capture-wires.mjs` | The site's wire print captured per route as `docs/home-bento/site-wires/` |
| `apps/web/scripts/design/sheet-wires.mjs` | The home's sheet wireframes, drawn from one table (`docs/HOME_SHEETS.md`) |
| `apps/web/scripts/design/visit.mjs` | How a design script visits the site: as no one, motion settled, the print switched by the bar's own toggle |
| `apps/web/scripts/design/segment-reel.py`, `wireframe-from-frame.py` | A screen-recording reel cut into holds, and a colour-coded frame turned into a wireframe |
| `docs/` | The specs: `FIGMA_PRINT.md`, `SITE_BENTO.md`, `HOME_SHEETS.md`, and the captured wireframes under `home-bento/` |

## Running the Figma print

From a checkout of taruu-monorepo, as `docs/FIGMA_PRINT.md` §10 sets out:

```bash
node apps/web/scripts/design/figma-print/serve-build.mjs <dir>   # the build and its fixture backend, at :3610
node apps/web/scripts/design/figma-print/measure.mjs http://localhost:3610
node apps/web/scripts/design/figma-print/plan/index.mts
node apps/web/scripts/design/figma-print/plugin/build-plugin.mjs
node apps/web/scripts/design/figma-print/receiver.mjs            # files reports and PNGs from the plugin
# Figma desktop: Plugins, Development, Taruu print
node apps/web/scripts/design/figma-print/check.mts               # F1-F9 against the newest report
```

## The mirror

```bash
node apps/web/scripts/design/mirror.mjs [--branch <name>] [--dry-run]
```

It clones the branch, keeps only the paths in its table, and pushes the
result to this repository's `main`. The same history always cuts to the
same commits, so a push only fast-forwards. Before anything leaves the
machine it reads the cut history for every secret-shaped value in
`apps/web/.dev.vars` and for the shapes of common keys, and stops on a match,
naming the key and never the value.
