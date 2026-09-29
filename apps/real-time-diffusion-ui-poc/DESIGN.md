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

## Looks

The site's live style is a **look** on the canvas (`src/tokens/materials.ts`,
docs/REAL_TIME_DIFFUSION_UI.md §13.2): plain (each surface its own paper),
riso, press, clay, woodcut - each one renderer surface style row for the whole
page, restated from the site's restyle prompts as a blank material, with a
dark twin for the ink paper. The look is in the URL (`?look=`) and chosen at
the fixed style control (`src/pages/control.ts`): the site's "עיצוב חי"
label in the red, the look's name with its caret, one chip per look the
service's catalogue names (the pressed one ink-filled with its label punched
to paper, the rest hair-framed), "חי" in the red while a look is on. The
control is an overlay root - laid out at the viewport's size, painted as its
own frame, drawn over the document and never lifted. Changing the look
repaints the page viewport first, every frame crossfading into the new look.
The looks are alive: the page has one noise phase, and while a look is on,
the page is visible and motion is not reduced, the visible frames are painted
again at the next phase step whenever nothing else is wanted - each the same
frame's successor, fading in over its own repaint interval as its predecessor
leaves, so the paper breathes and a plate is never twice the same. The step
is the widest the paper's own grain hides (bench31: 1/24 turn); a turn takes
the visible frames' model time twenty-four times over, about three minutes
at a laptop - the site's 24 s loop at the model's rate. The look is in the URL,
never stored.

## Inks

Three channels in the guide, three inks on the paper: the layout ink (marks,
bars, plates - what the ControlNet follows), the glyph ink (every letter, every
rule) and the **red** (the press red: kickers and their squares, stress, the
headlines' accents, the closing time, the queue's ordinals, shares, the
wordmark's period, the live flag, doors, pins). A knockout is paper text on
a red fill: a door is the site's red button. The red is a role in the
primitives (`kicker`, `accented`, `door`, `ink: 'red'`), never a colour set
on an element.
The dark rows print paper-coloured glyphs on the ink paper with the same red.
Every frame carries its palette - the surface's paper token, the ink, the red -
and the service settles the bare paper to it and encodes the inks on it, so the
site's three papers keep their shades on one material and a red stroke decodes
near the token (bench26: (204, 56, 19) against (224, 48, 30)).

The colophon prints on the **ink paper**: the paper row's dark twin (black
card, its own grain), the site's ink as the paper and its paper as the glyph
ink, the red laid deep for the drum so it decodes to the site's red on the
dark latent (bench32). It keeps its row under every look. A red knockout
there keeps its paper label - the words print in the glyph ink over the fill
- and the paper input is a glyph-ink fill with its label punched to the ink.

The model's ink is binary (bench29): a mark at any partial coverage prints as
full ink, mottled. So nothing is drawn faint. A **veil** carries the site's
opacity on a subtree and is a threshold: at or above half it prints whole in
full ink, below it not at all, a nested veil on its own share - the intro's
readings print whole, its dust and motif plates do not. The instruments (the ledger marks' strokes) print in the glyph
ink, the pin heads in the red. A card (the mandate sheet) and a wash (the
ground under the claim) lay opaque paper first: the field drawn beneath them
is gone, as under the site's white card. A photograph goes in as a field
of lightness in the glyph channel and comes out a drawing in the look's ink
(bench30): the model holds a field of tone where it snaps a thin mark.

## Elevation & Depth

None painted. The only movement between keyframes is the model's own pixels
displaced: hover and focus lift a choice's box by up to 6 %, a press presses
it in by 4 %, both tapering to nothing at the box's edge; a frame's newer
keyframe crossfades in over 220 ms. A choice dwelt on or focused past the
site's snap transition is also painted in its hover state - the site's own,
per component: a door or an answer cell filled with its label punched to
paper, a link turned red or ink with its underline, a rule at a row's edge -
as a sibling keyframe of each frame it crosses, crossfaded in over the rest
frame when it lands and left at once; the lift covers the wait, and the
variant stays held for the next dwell. A tint the site paints on hover is not
a state here. Reduced motion snaps the lift and drops the crossfade.

## Overlays

The nav dock and the style control are fixed on the site and are overlay
roots on the canvas: their frames are their own size and are drawn in
viewport space over the document, never lifted. The dock is the site's
pinned nav on opaque paper over a rule at the site's height - the small
wordmark, the live pulse, the three links, the founders' door and the
sign-in - and shows by the site's own reveal test over the sections that ask
for it (the town's desk latches it for the rest of the page; the locality
desk and the score chapter hold it only while under), sliding in and out on
the site's reveal transition; parked, it is not drawn and nothing in it can
be pointed at. The corner marks (locale, socials, the small wordmark) land
with the opening. Not ported: the "more" menu, the account cluster, the
pulse's animation and hover, the dock's translucency and shadow.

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
- Don't set a weight the bench (bench24) has not cleared at the floor, or a
  font under the floor.
- Don't blend two paintings of one material without the shared noise field.

## Responsive Behavior

A viewport is a grid of frames at the renderer's side limit (1536): up to two
across, so a desktop window reaches the site's `lg` composition (a 1536 × 960
window is four 1536 × 960 frames, effective width 1074) and a phone keeps one
frame across at its own width. Columns are cut where a section has nothing but
paper and rules, so no glyph crosses a join; the service settles every frame's
paper to the token, so joins agree in tone. The effective width decides the
composition, as the site's breakpoints do. A resize re-lays the page after 150 ms of quiet and
shows the old frames scaled until the new ones land. Safe-area insets pad the
canvas.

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

- A join is a hard edge on paper: two paintings of one band disagree, so no
  band is blended and nothing but paper crosses one.
- Not ported from the site: the desk carousel's drift, swipe-to-vote, the
  map's zoom, the subscribe field's typewriter and its focus marks, the
  colophon's countdown clock before launch (the live flag prints once
  launched), letter-spacing on its mono lines, the page links' hover to full
  paper (they already print whole), the cursor ink, the card's
  "מה קורה עם התשובה שלי?" disclosure and the rail's answered marks (the
  canvas keeps no answers), the locality panel's radar glyph and its town
  field's typing (the field prints; the quick picks and the device choose).
- The grid pass, Cache Storage for static sections.
- A knockout's holes decode light but warm ((254, 248, 223) against the paper):
  the latent cell under a punched stroke holds red and paper both.
- The intro's field prints depth as size and the veil threshold, not blur or
  fade: the dust and the motif plates fall under the floor and are not
  printed (a screen is the candidate, bench29); the social rings carry no
  icons; the pressing Knesset reading is the first national topic's title as
  the ledger holds it, not the site's structured headline; the claim's wash is
  opaque paper where the site's is paper at 74% over a blur, edges dissolving.
- The score claim prints without the site's faint furniture: the card's 24%
  border and its paper-box tint, the track's 12% ground and the stage's
  radial wash are under the floor or not a guide ink; an instrument prints in
  the glyph ink where the site turns it red on a down band; the arrow of a
  flat band prints in the ink, not the soft ink; the chapter's door is a
  square-cornered knockout where the site rounds it.
- The map desk prints without the site's zoom (wheel, drag, pinch and the
  foot's buttons), the pins' landing and the figures' count-up; the country's
  paper-box fill and the chosen town row's paper-box ground are paper; a
  pin's paper ring and the chosen pin's halo are not drawn; the docket holds
  as many rows as its height, with no scroll for the rest.
