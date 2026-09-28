# Taruu on the canvas

## Overview

The press language of taruu.co.il, painted by a diffusion model. The readable
site prints a public ledger: paper, ink, one red, rules, the Heebo display
face over the Assistant body face, a 1.2 type scale, a 4 px spacing scale.
This app prints the same language on one canvas with nothing else in the
document (docs/REAL_TIME_DIFFUSION_UI.md): the page is composed from the
site's copy modules and tokens, laid out by a real layout engine, and every
pixel is the model's painting of that layout. Nothing here is invented; every
value cites its source in `@sync/design-tokens` or the site's stylesheets.

What differs from the readable site is one derived number, **zoom**: the model
reads glyphs at an ink height of 32 model px and not below, so the smallest
font on the canvas is the site's 16 px rem scaled to that floor. Every token
is read at zoom, and the layout sees the viewport's width divided by it. A
1440 px window is an effective 554 px: the site's one-column composition, with
body type at 42 px. The hierarchy is the site's, relative: a headline sits
three steps above its body, a display headline five.

## Colors

The press palette, `press.colors` in `packages/design-tokens/src/press.ts`
(the `--np-*` block of `apps/web/src/styles/tokens.css` is its CSS face):

| Role | Token | Value |
|---|---|---|
| Paper | `paper` | `#FDFDFC` |
| Second paper | `paper-2` | `#F7F6F2` |
| Desk | `desk` | `#EDEBE5` (prints on the letterpress paper) |
| Ink | `ink` | `#191816` |
| Ink, soft | `ink-soft` | `#3B3833` |
| Ink, faint | `ink-faint` | `#65615A` |
| Red | `red` | `#E0301E` |
| Red as text | `red-dark` | `#B0220F` (6.7:1 on paper) |

On the canvas a colour is a **material**: a surface (`paper`, `paper-2`,
`desk`, `poster`, `receipt`) is a surface style row of the renderer, and an
ink (`ink`, `soft`, `faint`, `red`, `blue`, `green`) is a press colour by role
(`src/tokens/materials.ts`). A component asks for a surface and an ink by
name, never a hex; an ESLint rule holds it. Today every glyph prints in the
one ink the model keeps; emphasis is an underline rule in that ink. A second
glyph ink (the red) waits on a second channel in the guide contract.

## Typography

- Faces: Heebo for display, Assistant for body, IBM Plex Sans Hebrew for
  meta (`press.fonts`); the canvas carries the first two as files and the
  meta face falls back to the body face.
- Weight: 400 everywhere. Heavier glyphs merge at the floor
  (docs/ZERO_DOM.md §2); a bench must clear 500-600 before a bolder step.
- Scale: ratio 1.2 from `typeScale` (`packages/design-tokens/src/typography.ts`),
  read at zoom. Steps under `base` clamp to the floor, as the site clamps its
  smallest print at 13 px.
- Line height: the site's `lineHeights` table (`tight` 1.1 for headlines,
  `normal` 1.5 for running text).
- Measure: 65 characters (the site's `max-w-[65ch]`), in ems of the step.
- Headlines balance (the last line at least half the first); running text
  clamps with an ellipsis where a component states a line count.
- Bidi: Hebrew paragraphs with embedded Latin and digits order as the browser
  orders them (UAX #9); a styled run lands at its visual place.

## Layout

- Engine: flexbox (Yoga) over an element tree; a grid pass of our own for
  fixed and `fr` tracks.
- Spacing: the 4 px scale (`spacing`), each row at zoom, so `space(4)` is one
  rem of the floor font as `--space-4` is one rem on the site.
- Container: `press.container` (1600 px) at zoom; gutter `space(6)`; a
  section's vertical rhythm `space(12)`.
- Breakpoints: the site's (640, 768, 1024, 1280), on the effective width.
- Rules: `press.rules` (1, 2, 4, 6 px) at zoom, printed in the glyph ink -
  a line in the layout ink splits the model's scene.
- Direction: RTL native; `/en/zero` lays out LTR from the same tree.

## Elevation & Depth

None painted. The only movement between keyframes is the model's own pixels
displaced: hover and focus lift a choice's box by up to 6 %, a press presses
it in by 4 %, both tapering to nothing at the box's edge; a frame's newer
keyframe crossfades in over 220 ms. Reduced motion snaps the lift and drops
the crossfade.

## Shapes

Radii are the site's (`press.radii`: card 10 px, pill) at zoom, though no
card is drawn: a rule or space groups (the taste dials). The ten neutral
answer marks (`src/tokens/marks.ts`) are reserved for answers; a link carries
none.

## Components

Primitives (`src/components/primitives.ts`): `box`, `column`, `row`, `text`,
`heading` (step, balance), `paragraph` (step, clamp), `rule`, `bar`, `mark`,
`choice` (a hit target: label and, for an answer, a mark), `spacer`,
`section` (container, gutter, material). Civic components
(`src/components/civic.ts`): `ballot` (one open question: headline, summary,
what is known, how to answer, the answers as equal cells with marks by
authoring index), `queue` (the day's other questions), `ledger` (what was
decided: the window's counts, the closures with their final split as equal
bars). Taruu's sections (`src/pages/home.ts`): the masthead, the opening, the
town's desk, the locality desk, the Knesset's desk, how to join, the score
claim, the colophon - each from the site's copy module in `@sync/civic`; the
desks' ids are the readable site's anchors. A choice does one thing: opens a
place on the page, leaves for a page of the readable site, or acts on the
surface (a town, the device's position, letting a matched position go).

## Do's and Don'ts

- Do take every size from the theme (`t.space`, `t.font`, `t.rule`); a bare
  number in a component fails lint.
- Do print copy from `@sync/civic`; nothing is written for the canvas.
- Do keep answers in authoring order with marks by index; never a tally on an
  open ballot (docs/CIVIC_VOTES_SECTION.md §3).
- Don't draw a rule in the layout ink, a card, a glow, a gradient, an emoji.
- Don't set a weight above 400 or a font under the floor.
- Don't blend two paintings of one material without the shared noise field.

## Responsive Behavior

One frame per viewport at the renderer's side limit (1536): a 1440 × 900
window is a 1536 × 960 frame. The effective width decides the composition;
below `md` (every laptop today) the page is one column. A resize re-lays the
page after 150 ms of quiet and shows the old frames scaled until the new ones
land. Safe-area insets pad the canvas.

## Iteration Guide

1. Copy: edit the module in `packages/civic/src/press`; both surfaces change.
2. A token: edit `packages/design-tokens`; the parity test keeps `tokens.css`
   true, the canvas reads it at zoom on the next build.
3. A component: compose from primitives in `src/components`; add a layout
   golden in `src/pages`.
4. A material: add a surface style row to the renderer, map it in
   `src/tokens/materials.ts`.
5. Check: `pnpm test` (pure), `pnpm test:e2e` (A1-A6, headed Chrome).

## Known Gaps

- One glyph ink; the press red as a second glyph ink needs a service change.
- The grid pass, Cache Storage for static sections, the error state on a lost
  renderer.
