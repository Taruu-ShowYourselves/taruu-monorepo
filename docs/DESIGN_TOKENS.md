# Design tokens: the Uxy house set

One design-token set, derived from the 45 Uxy reel lessons, that every product can
ship: Taruu web and mobile, Beneath, bento-lab, AnyVet, Shaya. The tokens are written in
the W3C DTCG format (2025.10), built by Terrazzo, and checked by tests that state each
reel's rule as an invariant.

Package: `packages/design-tokens` (`@sync/design-tokens`), subpath `./uxy`.

## 1. Sources

| Source | What it gives |
|---|---|
| `~/personal/beneath/docs/research/uxy/00-44*.md` + `README.md` | The 45 reels (@uxy.app, 44 from the channel plus The Glide Studio's reel 44): each rule in the house's words |
| `~/personal/beneath/docs/site/*.md` | Where each rule landed in Beneath, with the values it chose (surface-depth, corners, loading, targets, text-growth, hig-audit §3.6, figures, contrast, lists, choices, in-flight, undo) |
| `~/personal/beneath/apps/web/src/app/globals.css`, `lib/tokens.ts`, `lib/motion-tokens.ts`, `lib/type-scale.ts` | Beneath's implemented values |
| `~/personal/bento-lab/brands/*.seed.json`, `docs/DESIGN-SYSTEM.md`, `docs/REEL-PASS.md`, `docs/REEL-SWEEP.md` | bento-lab's seed-derived system (AnyVet runs the same docs): the shadow ladder, the night ladder, the scrim and the solved inks as derivations |
| `~/personal/shaya-web/.claude/worktrees/uxy-reel-pass/docs/UXY-REEL-PASS.md` | Shaya's pass: the wait threshold, the 4.5:1 target, and the finding that one token file should generate every `:root` |
| Memory `ui-best-practices-uxy` (Beneath project) | The running rule list, one line per reel |
| `docs/UI_DELIGHT.md` | Motion and micro-interaction lessons M01-M19 (@bendoescareer), W01-W10 (@waithowstudio) and Appllama's motion gates A1-A6, each with its verdict against this set; §6 rows below cite them by id |

## 2. Shape

```
uxy/seed.tokens.json            editable inputs: brand seeds + derivation parameters (DTCG)
uxy/<product>.seed.json         optional product override, merged over the default seed
        │  derive (src/uxy/derive.ts, pure; colorjs.io for OKLCH, gamut mapping, WCAG)
        ▼
generated/uxy.tokens.json       THE complete token file: every public token, light theme, full motion
generated/uxy.dark.tokens.json  night overrides (surface ladder, inks, shadows, scrim)
generated/uxy.reduced.tokens.json  reduced-motion overrides
generated/uxy.resolver.json     DTCG resolver: set base + modifiers theme{light,dark}, motion{full,reduced}
        │  invariants (src/uxy/invariants.ts): a set that breaks a reel rule is not written
        │  Terrazzo 2.11 (terrazzo.config.mts)
        ▼
generated/uxy.css               --uxy-* custom properties. Light on :root and on [data-theme="light"]
                                (a light region inside a dark one); dark on [data-theme="dark"], and on
                                [data-theme="system"] when the OS prefers dark. A page opts into dark; it is
                                never turned dark under it. Reduced on prefers-reduced-motion: reduce
generated/uxy.tailwind.css      Tailwind v4 bridge: @theme inline onto --uxy-* (bg-surface-raised,
                                rounded-card, shadow-float, p-pad-card, text-body, ease-out, thumb:);
                                breakpoints literal, numbered spacing = multiples of the 4 px base
generated/uxy.mjs + uxy.d.mts   typed tokens for JS/TS (every resolver permutation)
generated/uxy.native.cjs        require()-able { light, dark } × { full, reduced }, each a complete set:
                                React Native numbers (px at 16 px/rem, dp on device), #rrggbb(aa),
                                RN 0.76 boxShadow. An unknown unit or colour stops the build
```

Why the seed is separate from the deliverable: a DTCG resolver merges values and
resolves aliases; it cannot re-run a contrast solver. When a product changes its accent,
its ink or its night ground, every solved ink, fill, ladder step, shadow tint and scrim
changes with it, so a product override is a seed, and derive runs again
(`pnpm --filter @sync/design-tokens tokens --seed uxy/<product>.seed.json --out <dir>`).

Code: `src/uxy/` — `constants.ts` (namespace, prefix, px per rem; dependency-free),
`color.ts` (OKLCH, 8-bit paint and painted alpha, WCAG contrast, lightness search),
`palette.ts` (surfaces, inks, roles, scrim), `depth.ts` (shadow ladder), `scale.ts`
(space, type, nested radius), `derive.ts` (seed → DTCG trees + resolver), `css.ts`
(prefix, fluid `clamp()`), `native.ts` (Terrazzo plugin for the native module),
`tailwind.ts` (Terrazzo plugin for the v4 bridge), `invariants.ts` (§8), `policy.ts` (§5),
`index.ts` (the runtime entry `@sync/design-tokens/uxy`: policy, `nestedRadius`,
`fluidClamp`, `cssVariable`, `kebabPath`; it imports no colour maths and no build tool).
`scripts/tokens.ts` runs derive, refuses a set that breaks an invariant, then Terrazzo.
Every data table lives in the seed: space steps (`seed.space.maxStep`) and roles
(`seed.space.roles`), type roles (`seed.type.roles`) and the first heading step
(`seed.type.headingFrom`); every input is range-checked when read.

Tooling choice: Terrazzo is DTCG 2025.10 native, documents the resolver to CSS
workflow (permutations), and lints contrast pairs and descriptions. Style Dictionary 5.8
is the wider ecosystem, but its 2025.10 tracking issue (#1590) is open and it has no
resolver workflow. Colour maths is colorjs.io (by editors of CSS Color 4).

### Public API

- Public token paths are semantic: `color.surface.raised`, `color.text.secondary`,
  `color.action.primary.fill`, `motion.duration.swap`, `space.pad.card`. Seeds and
  parameters (`seed.*`) are inputs and are not emitted.
- CSS custom properties carry the house prefix `--uxy-` and the path in kebab case:
  `color.surface.raised` → `--uxy-color-surface-raised`.
- Public names are a versioned API: renaming one is a breaking change of the package.
- Every token has an explicit `$type`, a `$description` (what it is for) and
  `$extensions["il.co.taruu.uxy"]`
  (provenance): `reels` (the reel numbers), `basis` (`reel` when the reel states the
  value, `standard` for WCAG/platform numbers, `house` for a calibration the house chose,
  `derived` when a rule computes it from those), `derived` (the rule) and `source` (where a
  house value comes from).

### Modes

| Modifier | Contexts | What changes |
|---|---|---|
| `theme` | `light` (default), `dark` | surfaces, text, lines, action marks, fills, `on` inks, inks and tints, shadows, scrim, image outline |
| `motion` | `full` (default), `reduced` | moving durations, loops, the spinner and the stagger go to 0 ms (the spinner holds still; its words carry the wait), the press scale to 1 (the press layer shows instead); the loader's delay and hold stay (a loader must still not blink) |

## 3. Derivations

Every value below is computed from the seed. A tuned literal in the generated file is a
defect: change the seed or the rule, then run derive. Every alpha is the one a browser
paints (k / 255), and every check reads the painted value.

| Token(s) | Rule | Reels |
|---|---|---|
| `color.surface.{ground,cell,raised,float,top}` (light) | ground = seed ground; cell = raised = float = top = seed paper. By day height is told by shadow, not by fill | 00, 26 |
| `color.surface.*` (dark) | ground at `seed.night.groundL` in the night's hue and chroma (`seed.night.hue` / `.chroma`, the ink's unless a product names its own); each height one equal OKLCH-lightness step above the one below; the step is the least ΔL at which a step reads as a separate area (`contrast.well`, 1.08:1, a house calibration). `well` is solved on its own (§ next row) | 26 |
| `color.surface.well` | the nearest darker lightness of the ground's hue reading ≥ `contrast.well` against the ground; by night, when the ground sits too near black to sink a whole step, the darkest tint of the hue (never pure black) | 26 |
| `color.text.primary` | seed ink by day; by night `seed.night.inkL` in the night ink's hue and chroma (`seed.night.inkHue` / `.inkChroma`, the night's unless a product names its own) | 07, 12 |
| `color.text.secondary` | the softest lightness of the ink's hue that still reads ≥ `contrast.text` (4.5:1) on every ground it can stand on (every surface, and every surface under each role's tint at its painted alpha), checked on the 8-bit value. An ink softens toward its grounds and never crosses them | 07, 12, 33, 43 |
| `color.text.quiet` | the softest lightness of the ink reading ≥ `contrast.large` (3:1) on every ground, tinted grounds included: large words only (24 px, or 18.66 px at 600), a receded word in a figure or a cloud, never a sentence | 28, 43 |
| `color.line.strong` | softest ink step reading ≥ `contrast.nonText` (3:1) on every surface: field edges, meaningful marks, icons that carry meaning. Never sets a word | 12, 43 |
| `color.line.subtle` | the softest ink step reading ≥ `contrast.line` (1.3:1) on every surface a row stands on (cell, raised, float, top): dividers between rows only | 04 |
| danger's hue | every seed colour with chroma ≥ `seed.hue.minChroma` (0.04) reserves its hue ± `seed.hue.reserve` (15°, bento-lab); danger keeps its lightness and chroma and moves to the nearest hue two reserves from the accent, on the side it already leans to. A red accent and a red danger seed land distinct: a destructive act never wears the accent | 39, 43 |
| `color.action.<role>.mark` | the seed colour, moved along its lightness until ≥ 3:1 on every surface: charts, dots, rings | 39, 43 |
| `color.action.<role>.fill` + `.on` | per theme: the lightness nearest the seed at which the fill stands apart from every surface a control sits on (≥ `contrast.nonText`) and paper, else the ink, reads ≥ `contrast.text` on it. By day the house fills keep their seed with paper; by night they lighten and take the ink | 17, 43 |
| `color.action.<role>.ink` | the role's hue as text: the nearest lightness reading ≥ 4.5:1 on every surface | 22, 43 |
| `color.action.<role>.tint` | the role's mark at `state.tint` (primary) or `state.alertTint` (danger), at the alpha a browser paints (k / 255): a lit row, a selected chip | 26, 43 |
| `color.focus` | = `color.action.primary.ink` (≥ 4.5:1, past the 3:1 a focus indicator needs) | 03 |
| series hues | the categorical palette's `policy.series` (8) hues, derived, never picked. Each **resolved** colourful role (accent, danger after its move, good after its move) reserves its hue ± `seed.hue.reserve`, boundaries included; the reserves merge as circular intervals, and the free arcs take the 8 hues so that the least gap, between two hues or between a hue and a reserve's edge, is as wide as it can be (each hue goes in turn to the arc whose gaps it would leave widest, the arc that starts first clockwise from 0° on a tie; reserves that touch merge, and an arc narrower than the hue tolerance, 10⁻⁹°, is no arc). A product that moves its accent moves every series hue: that is a palette migration, reviewed as one | 39, 43 |
| good's hue | `seed.color.good` keeps its lightness and chroma and moves to the nearest hue at least two reserves from the accent and from danger together (an edge of the free wheel included), never one reserve at a time; derive fails when the two leave no such hue. The rule holds on the painted mark and ink: painting moves a hue (the gamut map, 8-bit channels), so a colour that paints inside a reserve is pushed out by its shortfall and painted again, at most `PAINT_TRIES` times, else derive fails | 39, 43 |
| `color.series.<n>.mark` (n = 1 … 8) | per theme, each series hue painted at `seed.series.chroma` (mapped into the gamut). A mark holds when its painted chroma reaches `seed.series.chromaFloor` (0.10, under which a hue reads as grey), it reads ≥ `contrast.nonText` (3:1) on every surface, and its painted lightness lies in the theme's series band (`seed.series.band`: light 0.43–0.78, dark 0.48–0.70). Hues alternate between two tiers in hue order, so neighbours on the wheel never share a lightness: even hues take the holding lightness nearest the band's middle, odd hues the holding lightness furthest toward contrast (darker by day, lighter by night). Contrast is the standard and the band a calibration: a hue that holds nowhere in the band goes past its contrast edge, to the first lightness beyond it that holds (near tier) or the furthest (far tier) | 39, 43 |
| series order | one slot order for both themes: the permutation of the 8 hues that maximises the least colour difference between neighbouring slots, taken over both themes and over protanopia and deuteranopia (Machado, Oliveira and Fernandes 2009 at full severity, applied in linear RGB with clipping; ΔE = OKLab distance × 100), among the permutations whose least normal-vision neighbour difference is ≥ `seed.series.distinct` (15). The greatest least difference is found first; among the orders within 10⁻⁶ of it, the one whose hue sequence is lexicographically least wins. The search is exhaustive and runs on at most 9 hues. Derive fails when the best order's least difference is under `seed.series.cvd` (6, the floor); the target is 8, and every set reports what it reaches in the slot's provenance (house 9.96, the house's own figure in its provenance). The floor is legal because a series mark always carries its name (§5). The guarantee is between neighbours in slot order: a chart that drops slots, or where any two marks can touch, follows the policy in §5 | 39, 43 |
| `color.series.<n>.tint` | the series mark at `state.tint`, at its painted alpha: a lit chip or row of that series. Every series tint and good's tint is a ground: text and lines are solved on them too | 26 |
| `color.series.<n>.fill` + `.on` | per theme, as an action role's fill and on are solved: the series mark's hue, moved along its lightness until the fill stands apart from every row surface (≥ `contrast.nonText`) and paper, else the ink, reads ≥ `contrast.text` on it. A disc, a panel or a tab in its series' colour that carries words | 17, 43 |
| `color.status.good.{mark,ink,tint}` | good's hue solved as an action role is: mark ≥ 3:1 on every surface, ink ≥ 4.5:1 on every ground, tint at `state.tint`. A good state, a rising score; always with its sign or label, never colour alone. Information, not action: the one-accent policy counts actionable hues, and a series or status hue is never a control's colour | 22, 39, 43 |
| `color.status.bad.*` | a DTCG alias of `color.action.danger.*`: a falling score is danger's hue, not a second red. An alias to a themed token is declared in every theme's file, since a CSS alias resolves where it is declared and a dark region would otherwise inherit the light value | 43 |
| `color.status.neutral.{mark,ink}` | DTCG aliases of `color.line.strong` and `color.text.secondary`: a scale's midpoint carries no hue | |
| `shadow.{cell,raised,float,top}` (light) | two layers, both in the ink's hue, never black. Edge: `0 edge.y edge.blur 0` at `edge.alpha`. Lift at height n (zero-based: cell 0 … top 3): y = `lift.y` × `lift.ratio`ⁿ, blur = `lift.blur` × y, alpha = `lift.alpha` × `lift.fall`ⁿ. The parameters are reel 00's drawn values: edge 2/4 at 10 %, a card (raised) 3/8 at 8 %, a menu (top) 12/32 at 8 %; so higher surfaces fall further and softer at the same alpha | 00 |
| `shadow.*` (dark) | same geometry, alpha 0: by night lightness tells height | 26 |
| `color.scrim` | under a modal the page steps back. By day: the ink at the least share at which the dimmed page reads ≥ `contrast.nonText` (3:1) against the modal's top surface, as a separate component (house seed: 0.46). By night: the well step at the least share at which a raised surface falls to the ground's lightness, so the modal stands the whole ladder above it (0.66). Dialogs and modal sheets only; over a map the dim goes and the lift stays | 26 |
| `color.image.outline` | black by day, white by night, at `opacity.outline` (0.1): a veil around pictures (house, Beneath surface-depth) | |
| `radius.card`, `radius.tile` | `radius.field` + `space.pad.card` (24 px), `radius.field` + `space.pad.tile` (28 px): a holder is concentric with the field it holds at its own padding; reel 12's own case is 24 outer, 16 inset, 8 inner | 12, 29, 38 |
| `space.*` | `seed.space.base` × step; roles name a step: label to value (1) < row to row (2) < group to group (5); pad row (3) < pad card (4) < pad tile (5): each holder one step inside the one that holds it | 12, 17, 25 |
| `size.tapGap` | `size.tap` − `size.control.dense`: the total extent a dense control lacks; a centred hit area adds half on each side, so neighbours stand this far apart | 42 |
| `size.scrollFade` | `size.tap` ÷ 2 | 22 |
| `type.size.<role>` | fluid between two endpoints: step s at width w is base(w) × ratio(w)ˢ, base 1 → 1.125 rem, ratio 1.2 → 1.25, from 22.5 rem to 90 rem wide; never under `type.floor`. CSS gets `clamp()`, its lower bound first even where a step shrinks as the viewport grows (a fixed base under a growing ratio); JS and native get the narrow endpoint and `$extensions` carries both | 17, 35, 41 |
| `type.leading.<role>` | reading roles `seed.type.leadingText`; from `seed.type.headingFrom` the headings run from `leadingHeadingFrom` to `leadingHeadingTo` at the largest role (house) | |
| `type.tracking.<role>` | headings from `trackingHeadingFrom` to `trackingHeadingTo` em; reading roles 0 (house) | |
| `layout.measure.name` | `layout.measure.narrow` ÷ 2: the least room a cut name keeps | 11, 23, 41 |
| `motion.stagger.cap` | = `motion.duration.enter`: an item's start delay is min(i × stagger, cap), so a group's last item starts within one enter and lands within two | 40 |

Not derivable as a static token, given as a rule with a helper:

- Nested radius (reel 38): inner = max(`radius.chip`, outer − inset); a shape whose radius
  reaches half its height is a pill. The chip floor breaks exact concentricity when
  outer − inset < chip; that is accepted (a corner never goes square inside a round
  holder). CSS: `max(var(--uxy-radius-chip), calc(var(--outer) - var(--inset)))`;
  JS: `nestedRadius(outer, inset, chip, height?)` from `@sync/design-tokens/uxy`.
- A control's least height (reel 41): `min-height: var(--uxy-size-tap)` under a coarse
  pointer; padding-block `max(0px, calc((h - 1lh) / 2 - 1px))`; radius h ÷ 2. Never a fixed height.
- Halo for words on a picture (reel 28): ring width `max(var(--uxy-image-halo-min), calc(var(--uxy-image-halo-ratio) * 1em))`.
- Wash under words on a picture (reel 28): the register's own ground, at the least
  strength that holds `contrast.text` on the brightest picture the place can hold, read
  on the pixels under the glyphs at the 5th percentile, fading away from the words. Solved
  per place by the product's imagery audit, never a fixed black gradient.
- A divider's start (reel 04): the line starts at the text: inset = the lead mark's column
  + the row gap; none under a heading, none after the last row.

## 4. Catalogue (seed inputs and house defaults)

Values in the default seed. Basis: R = the reel states it, S = a standard, H = house calibration.

### Colour seeds (brand: each product overrides these)

| Seed | Default | Note |
|---|---|---|
| `seed.color.ink` | oklch(0.22 0.015 260) | day ink; also the hue of every shadow and the scrim |
| `seed.color.paper` | oklch(1 0 0) | day surfaces |
| `seed.color.ground` | oklch(0.97 0.005 260) | the page behind the sheet |
| `seed.color.accent` | oklch(0.546 0.215 262.9) | the one accent (reel 39) |
| `seed.color.danger` | oklch(0.577 0.215 27.3) | destructive acts and error lines only (10, 15, 22, 43); moved out of the accent's hue reserve by derive |
| `seed.color.good` | oklch(0.55 0.15 150) | a good state and a rising score (`color.status.good`) |
| `seed.hue.reserve` / `.minChroma` | 15° / 0.04 | H (bento-lab hue reserve) |
| `seed.series.band` | light 0.43–0.78, dark 0.48–0.70 (OKLCH L) | H (dataviz method: the band in which a mark reads as a colour and as itself) |
| `seed.series.chroma` / `.chromaFloor` | 0.16 / 0.10 | H: under the floor a hue reads as grey |
| `seed.series.cvd` / `.distinct` | 6 / 15 (ΔE, OKLab × 100) | H (dataviz method): the least neighbour difference under colour-vision deficiency (the floor; 8 is the target) and under normal vision |
| `seed.night.groundL` | 0.25 | H (Beneath) |
| `seed.night.inkL` | 0.95 | H (Beneath) |
| `seed.night.hue` / `.chroma` | optional; the ink's when absent | H: a night that stands in another hue than the day's ink (Beneath's water under a warm ink) |
| `seed.night.inkHue` / `.inkChroma` | optional; the night's when absent | H: a night ink whiter or warmer than its surfaces (Beneath: 220 / 0.008 over 232 / 0.022) |

### Contrast (number, ratio)

| Token | Value | Basis | Reels |
|---|---|---|---|
| `contrast.text` | 4.5 | S (WCAG 1.4.3) | 07, 12, 28, 43 |
| `contrast.large` | 3 | S; large = 24 px, or 18.66 px at 600 | 28, 43 |
| `contrast.nonText` | 3 | S (WCAG 1.4.11) | 12, 43 |
| `contrast.line` | 1.3 | H (bento) | 04 |
| `contrast.well` | 1.08 | H (bento): the least step that reads as a separate area | 26 |

### Motion

| Token | Value | Basis | Use |
|---|---|---|---|
| `motion.duration.press` | 100 ms | R 44; Nielsen 0.1 s | the press is answered on the control |
| `motion.duration.hover` | 200 ms | R 40 (200–300 ms band) | hover, small state change |
| `motion.duration.swap` | 240 ms | R 40 | a control's answer: icon swap, toggle, tab |
| `motion.duration.exit` | 300 ms | R 40 | leaving, faster than arriving |
| `motion.duration.enter` | 480 ms | H (Beneath) | an arrival; also the stagger cap |
| `motion.duration.scene` | 720 ms | H (Beneath) | camera moves, count-ups, headline rise |
| `motion.duration.spin` | 1000 ms | H | one spinner turn |
| `motion.duration.loop` | 2600 ms | H (Beneath) | the one period of every breathing loop |
| `motion.loader.delay` | 300 ms | R 32 | no loader for a shorter wait; keep the label and the last answer |
| `motion.loader.hold` | 500 ms | R 32 | a shown loader stays at least this long |
| `motion.stagger.step` | 45 ms | R 40 | between items of a group |
| `motion.ease.out` | cubic-bezier(0.22, 1, 0.36, 1) | R 40 | every arrival and answer |
| `motion.ease.inOut` | cubic-bezier(0.65, 0, 0.35, 1) | R 40 | breathing loops only |
| `motion.ease.linear` | cubic-bezier(0, 0, 1, 1) | R 40 | scroll-driven, rotation and instant only |
| `motion.press.scale` | 0.96 | H (Beneath; never under 0.95) | a pressed control sinks |
| `motion.press.layer` | 0.1 | H (Material pressed layer) | the press shown without movement |

Transitions (DTCG `transition`): `transition.control` (hover, ease.out), `transition.swap`,
`transition.enter`, `transition.exit`.

No overshoot: a data mark never passes its value (house, bento-lab). Beneath's rolling digits overshoot by 16 % (§7).

### Size, targets, icons, focus

| Token | Value | Basis | Reels |
|---|---|---|---|
| `size.tap` | 2.75rem | S (Apple 44 pt; Material 48 dp is larger) | 12, 42 |
| `size.control.dense` | 2rem | H | 42 |
| `size.tapGap` | derived (0.75rem) | | 42 |
| `size.tapGapEdge` | derived: tapGap ÷ 2, the room a row of dense controls keeps past its end | | 42 |
| `size.control.padInline` / `.padInlineDense` / `.gap` | 1.25rem / 0.75rem / 0.5rem | H (Beneath) | |
| `size.icon.default` / `.small` | 1rem / 0.875rem | H | 37, 42 |
| `size.icon.stroke` | 1.75 | H | 37 |
| `size.icon.opticalMin` | 0.5px | H: an optical shift under half a pixel is not drawn | 37 |
| `size.icon.opticalInset` | 2px | H: the icon side of a control pads this much less than the label side | 37 |
| `size.focus.width` / `.offset` | 2px / 3px | S (WCAG 2.4.13: at least 2 px); H offset (Beneath); inward where the box clips | 22 |
| `size.input.text` | 1rem | S (iOS zooms typed text under 16 px) | |
| `size.scrollFade` | derived | | 22 |

### Radius family (reel 29: one family; reel 38: concentric)

| Token | Value |
|---|---|
| `radius.mark` | 0.125rem |
| `radius.chip` | 0.25rem (also the floor of a nested radius) |
| `radius.field` | 0.5rem: the innermost corner the holders derive from (reel 29: a card's contents 8) |
| `radius.card` | derived: field + pad.card = 1.5rem (24 px) |
| `radius.tile` | derived: field + pad.tile = 1.75rem (28 px) |
| `radius.pill` | 9999px |

### Space

Base 0.25rem; steps `space.1`…`space.16` (`seed.space.maxStep`). Roles (`seed.space.roles`):
`space.near` (label to value, step 1), `space.row` (2), `space.gutter` (3),
`space.pad.row` (3), `space.pad.card` (4), `space.pad.tile` (5), `space.group` (5),
`space.pad.dialog` (6, even on every side: reel 08).

### Type

Roles and steps: caption −2, small −1, body 0, lead 1, subhead 2, heading 3, title 4,
display 5. A figure's unit or denominator stands two steps under its value (reel 35):
`type.figurePart` = 2. Weights `font.weight.text` 400, `.control` 500 (a card's name told
apart by weight, reel 36), `.heading` 600 (a sum's total, reel 30): three weights (house).
Leading, tracking and the floor are house values (Beneath, bento-lab). Families: `font.family.sans`, `font.family.mono` (brand seeds;
system stacks by default). Changing figures and columns of figures use tabular digits
(reel 02): `font-variant-numeric: tabular-nums` on the figure role, given in CSS by the
consumer's figure class, since DTCG has no font-feature type.

### Layout

| Token | Value | Reels |
|---|---|---|
| `layout.measure.text` / `.tight` / `.narrow` | 66 / 46 / 34 characters (house) | |
| `layout.measure.name` | derived (17 characters) | 23, 41 |
| `layout.measure.advance` | 0.45 em per character: converts a measure to a width; face-specific (brand seed) | 41 |
| `layout.breakpoint.thumb` | 40rem: under it the frequent act sits in thumb reach | 09 |
| `layout.breakpoint.desk` | 64rem | H |
| `layout.aspect.picture` | 1.3333: a card's picture, first, nearly square (4:3 in the house) | 36 |
| `layout.viewport.fluidMin` / `.fluidMax` | 22.5rem / 90rem | 17 |

### Elevation and layers

Heights: ground < cell < raised < float < top (reels 00, 26). `z.raised` 1, `z.shield` 10,
`z.float` 20, `z.top` 30: what is held over the page (float) under what opens over the
interface (top); a cover (shield) yields to the controls it covers (reel 42).

### State

`opacity.disabled` 0.5 (only what truly cannot run; work in flight stays at full
strength, reel 27), `state.tint` 0.12, `state.alertTint` 0.1, `opacity.outline` 0.1.

### Imagery (reel 28)

`image.halo.ratio` 0.125 (em), `image.halo.min` 1px, `image.halo.soft` 0.3 (em). Words on a
picture are judged on the pixels under the glyphs, at the 5th percentile, for the
brightest picture the place can hold.

## 5. Policy (counts and fixtures, not tokens)

Counts are component policy and audit fixtures, not design values. They live in
`src/uxy/policy.ts` (`UXY_POLICY`), typed, each with its reel.

| Policy | Value | Reel |
|---|---|---|
| choices shown whole | ≤ 4; 5 or more may fold into a select; data-length lists take a select | 18 |
| page size | 50, `?page=N`, "1–50 of 2,431" | 21 |
| recent section | 6, linked to the whole | 21 |
| actions per row | 1; the row opens the rest | 01 |
| loud actions per screen | 1 | 17 |
| visible actions | 4, the rest one step away | 35 |
| ways back per screen | 1 | 30 |
| accents | 1 | 39 |
| figure column | 3 or more figures on one edge | 02, 30 |
| type sizes per screen | 3 | 17 |
| translation growth fixture | 1.7 × every word | 11 |
| text-scale fixture | 2 (200 %) | 11, 41 |
| middle cut threshold | the name parts from its nearest neighbour in its second half (0.5) | 23 |
| settings grouped past | 5 rows | 10 |
| check widths | 360, 390, 1440 px | 06, 09, 22 |
| categorical series | ≤ 8, each entity keeps its slot (a filter never repaints the survivors) and a ninth folds into "other" (the neutral mark). A chart whose marks touch only their neighbours in slot order (stacks, bars, lines, a strip) may use all 8; a chart where any two marks can touch (a map, bubbles, small multiples) colours ≤ 3 slots, or names each mark's series in words (its label, its accessible name, a panel that names the chosen one), as the Taruu home's town map does with every topic family. The thresholds are house gates, not a universal accessibility guarantee: identity is never colour alone | 39 |

## 6. Behavioural rules (no token)

| Reel | Rule | Held by |
|---|---|---|
| 01 | Name the row by what people remember; status in words after a middle dot | product list components |
| 05 | Ask a device permission in the handler of the press that needs it | product test (Beneath `ask-on-use.test.ts`) |
| 07, 13 | Empty and failed are separate states with separate words; one next step named for the act | product copy |
| 08, 31 | A confirmation names the act; what can be put back goes at once with Undo, in place, untimed | product |
| 14 | Separate things take bars; a level over time takes a line | chart components |
| 15 | Errors show on leaving an edited field or on submit, clear on the fixing keystroke | product forms |
| 16, 19, 20 | Slider vs field; calendar vs field; switch acts at once, checkbox waits for its button | product controls |
| 24 | Skeleton only where the shape is known | product loaders |
| 27, 44 | A committing button answers at once, says its wait in place, confirms on itself | product Button |
| 33 | Placeholder is an example; rules go in a hint; no stars | product forms |
| 34 | The person's own message lands at once, idempotent by client id | product messaging |
| 06 | An exact figure (money, a balance, a depth) is never cut: it keeps its width and the name beside it wraps or takes the ellipsis; a rough figure (counts, views) goes compact (1.2M) | product figures, checked at 360 px |
| 11, 41 | Words that can grow (translation, input, place names) stack or wrap; only fixed short words sit side by side; controls take a least height, never a fixed one | product controls; the 1.7 × and 200 % fixtures (§5) |
| 22 | An error line: the danger ink and an icon, the field's weight, no larger than the field's text, sentence case | product forms |
| 39 | A figure outranks its label: larger; or as large and heavier; or as large, as heavy and inkier. Equal fails | product figures |
| 02 | A figure that changes in place keeps the room of its final width (99 → 100 does not reflow) | product figures |
| A1, A2 | A motion passes the frequency gate (a hundred a day: platform; tens: press/hover; occasional: swap/enter; delight only where rare) and names its purpose in one word, or it is not built | review (UI_DELIGHT §3) |
| M05, W07 | A fill or a menu grows from where it was pressed or from its trigger; a centred dialog is exempt | product controls (`lib/press-origin.ts`) |
| M14 | A target is never narrower than its longest word; words break between words, never inside one | product controls; the 1.7 × fixture (§5) |
| M03 | A control that changes ink under a moving fill prints its words twice, one per ink, so no frame blends them | product controls |
| M17 | A running move can be taken back: state moves retarget mid-flight; keyframes are for loops | product motion |
| M06, M10 | A wait past `motion.loader.delay` shows on the control that started it | product Button |
| W04 | A segmented control's chosen mark glides along a row and lands at once across rows; without script the segment draws its own | `useGlide` |
| M18 | A run of tasks has an end that names itself and points onward | product flows |
| — | A figure that changes with every reading is shown, not announced; a live region carries only what changes on purpose | product live regions |

## 7. Product defaults that differ

Each product keeps its own seed. Where a product departs from a house default it says so
in its seed with its reason.

| Product | Departure |
|---|---|
| Shaya | keeps the 300 ms loader delay but not the 500 ms hold (the art stays still); 4.6:1 solve target for hex rounding is unnecessary here, since inks are checked on the 8-bit value |
| AnyVet | every confirmation opens as a modal over the page (owner, 2026-11-28) |
| Beneath | night step 1.15:1 per height (`contrast.well`, its own calibration); a fixed base, `type.baseMax` 1 rem (the workbench's height budget); its night in the water's hue under a warm ink (`seed.night.hue`); rolling digits overshoot by 16 % (`--ease-roll`); press release on a spring curve |
| Taruu | the canvas token sheet (§11.6): its neutral ladder, nine hue families, vote and status meanings, info focus, an anchored type scale (the opening's sizes, ratio 1.2334 between lead and display), tracked headlines, an 80px edge; the Heebo/Assistant faces (`uxy/taruu.seed.json`, §11); the legacy `colors`, `spacing`, `animations` exports remain until migrated |

## 8. Acceptance

`pnpm --filter @sync/design-tokens test` holds all of these; turbo runs it in CI.

- D1 Drift: `generated/*` equals what derive and Terrazzo produce from the seed now.
- D0 Generation: `pnpm tokens` runs every invariant below on the derived set (house or
  product seed) and writes nothing when one breaks.
- D2 DTCG: every token is typed, described and carries its provenance (`reels`, `basis`); Terrazzo builds with `core/required-type`,
  `core/descriptions` and `core/valid-*` at error (a lint error fails the build).
- C1 Every text pair (text.primary, text.secondary, action inks, action fills with
  their `on`) reads ≥ 4.5:1 on every surface it can stand on, in both themes, on the
  8-bit value.
- C2 line.strong, action marks, action fills and focus ≥ 3:1 on every surface they sit on, both themes.
- C3 Night ladder: each adjacent pair ≥ `contrast.well` after gamut mapping and
  rounding; lightness rises with height.
- E1 Shadows: offset and blur rise with height, alpha never rises, no layer is black.
- M1 Every moving duration of a control's answer sits in 200–300 ms; press ≤ 100 ms;
  loader delay < hold; reduced mode zeroes movement, loops and the spinner and keeps
  delay and hold.
- E2 Scrim: by day the dimmed page reads ≥ 3:1 against the modal at the least share; by
  night a raised surface under it falls to the ground.
- G1 Space roles: near < row < group; pad.row < pad.card < pad.tile.
- G2 Radius family strictly ascending; a card and a tile hold a field concentrically at
  their own padding (reel 12's 24/16/8); tap ≥ 44 px at 16 px/rem; tapGap = tap − dense.
- T1 Type: ratio within [1.2, 1.25] at both endpoints; figurePart two steps under;
  every size ≥ floor.
- B1 A second brand fixture and a population of 24 seeds (inks from near-black to slate,
  warm and cool; night grounds from 0.10 to 0.34; accents that fail 4.5:1 with white as
  given) derive, and every invariant holds for each.
- C4 An ink never crosses to the other side of the grounds it stands on.
- C5 The accent and danger never share a hue reserve (reels 39, 43).
- R1 The runtime entry imports neither colorjs.io nor Terrazzo.
- N1 `generated/uxy.native.cjs` loads with `require()` and gives one complete set per
  theme and motion, in numbers and painted colours.
- W1 The Tailwind v4 bridge compiles with Tailwind's own `compile()`; every property it
  reads is defined by `uxy.css`; its utilities resolve to `--uxy-*`.
- D3 An alias to a themed token is declared in every theme's file.
- F1 Palette mode, by day: a family's text band reads ≥ 4.5:1 on every surface but the well, where
  it reads ≥ 3:1 (marks and large text there), and carries white words ≥ 4.5:1.
- F2 By day a family's tint is opaque, and its text band reads ≥ 4.5:1 on it.
- F3 By night a family reads in its bright band ≥ 4.5:1 on the night ground and ≥ 3:1 on the raised
  night surfaces and its own tint.
- F4 A family sits inside only the reserve its `shares` entry names, and every `shares` entry is used.
- F5 A deprecated series slot keeps the contrast its role promised (marks and fills apart from the
  surfaces).
- K1 The Taruu product reproduces the committed canvas sheet (`taruu-canvas.contract.test.ts`):
  authored colours and alias targets exactly, derived colours to their painted hex, sizes to 0.1px
  at 1440px and 390px; every sheet token is mapped or classified with its reason, and a token the
  sheet adds fails until it is.

## 9. Sequencing

1. This package: seed, derive, generated set, tests (this change).
2. Taruu mobile: the NativeWind config reads `@sync/design-tokens/uxy.native` for
   `min-h-tap`/`min-w-tap`, the radius family and motion durations and easings (first
   real consumer, this change).
3. Products on Tailwind v4 (Beneath, bento-lab) import `uxy.css` then
   `uxy.tailwind.css` after `tailwindcss` (this change ships the bridge; a compile test
   holds it).
4. Taruu web (light-only today): import `uxy.css` beside the current tokens (it stays light until a
   page sets `data-theme`); move components role by role
   onto `--uxy-*`; then retire the legacy `colors`/`animations` exports (their `#000`
   shadows and bounce/elastic easings break reels 00 and 40).
5. Other products: each adds a product seed and copies or installs the generated set;
   the package is private today, so delivery across repos is a copy of `generated/`
   until it is published.

## 10. Open questions

- Terrazzo's CSS plugin comments an alias with its target's description
  (`--uxy-space-group` reads "5 x the 4 px base"); the DTCG and JS files carry the right one.
  Upstream option, or a post-process in the CSS plugin step?

- Publish `@sync/design-tokens` (or a house-named package) so other repos install rather
  than copy?
- Which house name and CSS prefix should outlive Taruu's `@sync` scope?

## 11. Taruu

### 11.1 The product seed

`uxy/taruu.seed.json`, merged over the house seed; built by
`pnpm --filter @sync/design-tokens tokens:taruu` to `products/taruu/` and exported as
`@sync/design-tokens/taruu/uxy.css`, `/taruu/uxy.tailwind.css`, `/taruu/uxy.native` and
`/taruu/uxy.tokens.json`. `generated/` stays the house set.

| Input | Taruu | Why |
|---|---|---|
| `seed.color.ink` / `paper` / `ground` | ink #191816, paper #FDFDFC, stone-2 #EFEDE8 (sRGB with the hex, as the sheet paints them) | the canvas sheet's neutrals (§11.6): the page and a section's ground |
| `seed.color.well` / `white` | stone #E4E2DD / white #FFFFFF | the opening's panel (`surface.well`, checked one `contrast.well` step under the ground) and cards (`surface.raised`, within a well step of paper, so height is still told by shadow; also the words on a fill where they read) |
| `seed.color.neutral.*` | ink-4, line, line-strong, mist, night | the sheet's reference neutrals: `color.neutral.*` for marks, never a solved ink; each reserves no hue |
| `seed.color.accent` | brand red #E0301E | Taruu's one accent (owner, 2026-12-16); derive solves its ink to 4.5:1 |
| `seed.color.info` | info blue #2563EB | `color.focus` (the hue as given where it reads 3:1 on every surface) and `color.link` (its nearest lightness reading 4.5:1 on every ground) |
| `seed.color.danger` | house red | the hue reserve moves it off the accent's hue |
| `seed.night.groundL` / `hue` / `chroma`; `inkL` / `inkHue` / `inkChroma` | the sheet's night #26251F; its mist #F0EEEB | a region set `data-theme="dark"` reads as the dark panel, its words in mist |
| `seed.series.families` / `bands` / `tint` | red, amber, brown, green, vote, teal, blue, purple, magenta; text 0.49, bright 0.68; 0.09 | palette mode (§11.6): the hero's families as given, a missing band derived; red shares the accent's hue and magenta the danger's, each by the owner's leave; the meanings (for, against, mid) and the deprecated series slots (the sheet's topic order) are named in the seed |
| `seed.type.anchors` / `fill` / `beyond` / `phone` | caption 12, small 14, label 15, body 18, strong 21, lead 23.4, display 66.8 px; lead → display through subhead, heading, figure, title (ratio 1.2334); mega three steps past display; a 16 px phone body | anchored-type mode (§11.6): the opening's sizes at 1440 px, each phone size the rounded wide size × 16/18, never under `type.floor` |
| `seed.type.leading` / `track` | title 1.05 / −0.04 em, display 1 / −0.05 em | the sheet's headline and display; other headings follow the house leading rule |
| `seed.type.trackingHeading*` | 0 | headings the sheet does not name keep their spacing: Hebrew letters join when tightened |
| `layout.viewport.fluidMin` | 24.375 rem | the sheet's phone (390 px): fluid type and the gutter run from its sizes to the 1440 px ones |
| `font.family.sans` / `display` | Assistant / Heebo, Hebrew fallbacks | the press faces; `display` is a Taruu token |
| `font.weight.heading` | 700 | press headings are bold |
| `font.family.meta` | IBM Plex Sans Hebrew | the press's third face: kickers, labels, figures |
| `font.weight.display` | 800 | the display role sits a step over the headings |
| `layout.page.max` / `gutterMin` / `gutterMax` | 90 rem / 1.5 rem / 5 rem | the page's measure and its inline edge, shared by every section; derive adds `layout.page.gutter`, fluid between the two over the fluid viewport (24 px at 390, 80 px at 1440), and `layout.page.content`, the measure less both widest gutters (80 rem) |

D1 covers the product set: `pipeline.test.ts` builds every `uxy/<name>.seed.json` and compares it
with `products/<name>/`. Mobile reads `taruu/uxy.native`.

### 11.2 Web binding

- `apps/web/src/styles/globals.css` imports `@sync/design-tokens/taruu/uxy.css` before the
  legacy `tokens.css`; both stay loaded until the legacy names are gone.
- Fonts: next/font renames a family and exposes the loaded face as `--font-assistant` and
  `--font-heebo` on `<html>`. One unlayered rule on `html:root` (it outranks the set's
  `:root` and `[data-theme]` blocks whatever the order) binds `--uxy-font-family-sans`,
  `--uxy-font-family-display` and `--uxy-font-family-meta` to those variables, with the seed's family name as the `var()`
  fallback and the Hebrew stack after it.
- Dark tiles set `data-theme="dark"` as a whole boundary: the region states its own
  `color-scheme`, foreground and background from `--uxy-color-*`, and its links, focus and
  states move with it. Night surfaces carry no lift (`--uxy-shadow-*` falls to the ground
  tone), a paper cut inside an ink tile sets `data-theme="light"`, and a portalled menu
  takes the theme of the node it mounts in, not of its trigger.
- The Tailwind bridge is not imported: the site styles with CSS modules, and the bridge's
  utility names (`text-body`, `rounded-card`) would sit beside the legacy Tailwind theme.

### 11.3 Moving a stylesheet (the codemod)

`apps/web/scripts/uxy-migrate.mjs` writes only what is certain and reports the rest:

- Writes: a legacy reference named in `apps/web/scripts/uxy-map.json`, the reviewed map from
  each legacy token to the Uxy token that plays its role (surfaces, inks, lines, type roles,
  radii, motion, weights); and a space length equal to a Uxy space step (`--space-N` and
  `N × 4 px` lengths up to the largest step, whole multiples above it as
  `calc(var(--uxy-space-16) * n)`).
- Suggests (`--suggest`): for anything else, the nearest tokens in the property's family
  (size by log distance, colour by OKLCH ΔE, length and time by absolute distance), never
  written. Several light surfaces share a value and part in the night set, and two lengths
  can round to one step, so value alone cannot choose a role.
- A new map entry is a review: it names the role, not the nearest value.

### 11.4 The chrome's own stylesheet

`Bento.module.css` holds two things: the chrome and the Bento kit every page's sheets and tiles
are built from. The bar, the account and menu, and the colophon move to
`press/bento/Chrome.module.css` with their responsive and state selectors; `BentoBar`,
`BentoFoot`, the menu and `LogoMark` import it. The pulse and readout styles the kit shares
stay in the kit. The stage geometry the bar feeds (`--bento-bar` into `--bento-above`, the
opening's floor) moves in the same pass, so the chrome reaches 0 without inheriting legacy
values through an alias.

### 11.5 The guard (a ratchet)

`apps/web/src/styles/uxy-guard.test.ts` holds every stylesheet under `apps/web/src` (modules,
`globals.css`, `tokens.css` excepted as the legacy source, `tailwind.css`) and, for the
migrated scope, its TSX:

- CSS is parsed with postcss: every declaration, custom-property definitions, declarations in
  `@keyframes`, and the arguments of `calc()` and of `var()` fallbacks. A violation is a
  legacy token family (`--text-`, `--space-`, `--radius-`, `--np-`, `--font-`, `--leading-`,
  `--shadow-`, `--bento-` lengths, …), a raw length, time or colour, or a bare number where a
  family is tokened (`font-weight`, `line-height`, `letter-spacing`, `z-index`, durations).
  Exempt: `0`, `%`, `fr`, viewport and container units, `1px` hairline borders, the `1` and
  `-1` of a flip, and at-rule preludes (a media query cannot read a custom property).
- TSX in scope: `style={{…}}` objects and SVG presentation props (`fill`, `stroke`,
  `strokeWidth`, `fontSize`) carry no literal colour or length.
- The baseline (`uxy-baseline.json`) lists each violation by identity, file plus selector plus
  property plus the offending piece of the value, not a count: one removal never pays for an
  addition, and a partial fix of a value is not a new entry. A violation not in the baseline
  fails; a baseline entry no longer present fails too, so the baseline falls with the code.
  `pnpm --filter @sync/web uxy:baseline` rewrites it and refuses to add entries.
- The migrated scope is data (`src/styles/uxy-scope.json`): the home's modules, the app-join
  band, `Chrome.module.css`, `SubscribeForm.module.css` and `LogoMark`. With
  `enforced` set, a scope file with any violation fails.
- next/font's own variables (`--font-heebo`, …, read from the `next/font` calls) are the binding of
  §11.2, not a legacy family, and pass.
- The desk's vote palette (`home/desk/Tones.module.css`) keeps the press data tones until
  §10's question is answered: vote tones fill pressed keys that carry text, so the answer is
  paired fills and foregrounds, not one 3:1 target.

### 11.6 The canvas token sheet is Taruu's palette

The owner's design canvas carries Taruu's design system as a token sheet (`ds/taruu/tokens.css`,
the board "הפלטה מגיעה מהפתיחה"): every value read from the home's opening (the hero) or derived from
it by one rule. The Taruu product reproduces that sheet; it is not a second token system on the web.
A copy is committed as the reference (`uxy/taruu.canvas.css` and `.json`, with the canvas version it
was taken from), and a contract test (`taruu-canvas.contract.test.ts`) holds the product to it:
authored colours and alias targets exactly; a derived colour to its painted hex; sizes to the sheet's
own rounding (0.1px), at 1440px and at 390px. The sheet changes on the canvas first; the copy is
refreshed from it and the test says what moved.

**Modes.** A seed with `series.families` is in palette mode: derive takes the families as given and
emits `color.family.*` in place of the derived `color.series.*` (§3, which the house keeps). A seed
with `type.anchors` is in anchored-type mode: the levels are the anchors and a geometric fill between
two of them, in place of `base × ratio^step`. Neither mode reads the product's name.

**The sheet's rules, and where each lives:**

| Sheet rule | Seed (`uxy/taruu.seed.json`) | Derive |
|---|---|---|
| One warm neutral family (hue about 85, chroma under 0.012); only lightness moves | `color.ink`, `paper`; `color.ground` = stone-2 #EFEDE8 (a section's ground); `color.well` = stone #E4E2DD (the opening's panel); `color.white` #FFFFFF (cards) | `surface.ground`, `.well`, `.raised` take them; text inks still solved and validated on every ground |
| Hue families: the hero's own colours; a text band at lightness 0.49, a bright band at 0.68 | `series.families`: the nine in the sheet's order, each its hero text colour and, where the hero has one, its bright colour; `series.bands` text 0.49, bright 0.68 | a band the hero lacks: the band's lightness at the family's chroma, chroma shrunk by 5% steps into sRGB (the sheet's rule) |
| A tint is the family mixed into paper at 9%, in OKLab | `series.tint` 0.09, `oklab` | `color.family.<name>.tint`, opaque; for paper and white grounds only |
| For green, against red, abstain grey; good = for, mid = amber, bad = against | `vote` and `status` as family references | `color.vote.{for,against,abstain}.{ink,mark,tint}`, `color.status.{good,mid,bad}.{ink,mark,tint}`, aliases redeclared in every theme; `status.neutral` stays |
| The brand red for calls to action and live marks; the red family for meaning | the red family's group `$extensions` names `shares: accent`, magenta's `shares: danger`, each with the owner's source | a family may share only the hue its entry names; `action.primary` and `action.danger` stay apart as before; no reserve is turned off |
| Info for links, focus, the active topic | `color.info` #2563EB | `color.focus`, `color.link` |
| Type: the opening's sizes, one ratio filling the levels between lead and display | `type.anchors` at 1440 (caption 12, small 14, label 15, body 18, strong 21, lead 23.4, display 66.8); `type.fill` lead → display through subhead, heading, figure, title; `type.beyond` mega three steps past display; `type.phone` 16/18 with a 12px floor | ratio (display ÷ lead)^(1/5) = 1.2334: subhead 28.9, heading 35.6, figure 43.9, title 54.2, mega 125.3; rounded to 0.1px, the phone from the rounded sizes; fluid from 390px (the phone plateau) to 1440px |
| Headline tracking −0.04em, display −0.05em; leading 1.05 and 1; heavy 800 | per-role `type.track` and `type.leading` | |
| One inline edge for every section: 80px, content 1280px; the phone 24px | `layout.page.gutterMin` 1.5rem, `gutterMax` 5rem, `max` 90rem | every section reads `layout.page.gutter`; no `vw` gutter of its own |

**Names.** Taruu keeps Uxy's size roles in their order (each larger than the one before) and adds the
sheet's four the house lacks; a component keeps its meaning across products:

| Sheet | Uxy (Taruu) |
|---|---|
| micro, small, label, body, strong, lead | `type.size.caption`, `small`, `label`, `body`, `strong`, `lead` |
| title (a card's), subhead, figure, headline (a section's), display, mega | `type.size.subhead`, `heading`, `figure`, `title`, `display`, `mega` |
| ink, ink-2, ink-3 | `color.text.primary`, `.secondary`, `.quiet` (solved; within the sheet's hex where contrast allows) |
| ink-4, line, line-strong | reference neutrals for marks only (`color.neutral.*`); `color.line.subtle` / `.strong` stay solved (≥ 3:1 where a line carries meaning) |
| paper, white, stone, stone-2, night, mist | `surface.cell`, `.raised`, `.well`, `.ground`, the dark set's `.ground`, the dark set's `text.primary`; the home's page is paper |
| `<family>`, `<family>-bright`, tints | `color.family.<name>.text`, `.bright`, `.tint` |
| topic-*, chapter-* | tables in `@sync/civic` naming a family (category → family; chapter → family, the summary the opening's own night and stone) |

**What the sheet does not promise, said where it is used:** the red family reads 4.48:1 on stone, so
on stone it marks or sets large text; blue and purple (infrastructure, governance) are close for a
deuteranope, so a chart where they can touch names each mark's category in words (its label, its
panel), never by colour alone.

### 11.7 Sequencing

1. The seed, its build, exports, D1 and mobile (this section).
2. The web binding, the codemod, the guard with its baseline.
3. The home's modules and the chrome to 0.
4. The Bento kit, then page by page, each lowering the baseline.
5. Retire `tokens.css`'s legacy families when the baseline reaches 0 and a repository-wide
   search finds no consumer, the exempt palette included.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| codex (codex-cli 0.173.0) | shape, tooling, naming, value conflicts, consumer wiring | 2026-12-16 | incorporated |
| Claude agent, coverage audit | every reel 00-44 against the set | 2026-12-16 | incorporated |
| Claude agent, architecture review | derive, colour solver, outputs, exports, tests | 2026-12-16 | incorporated |
| codex (codex-cli) | §11: web binding, codemod, chrome split, guard | 2026-12-16 | incorporated |
| codex (gpt-6-astra) | data colours: series derivation, order, status aliases, slot contract, gates | 2026-12-23 | incorporated |
| Claude agent, architecture review | data colours as built: hue placement, tolerance, invariants, order, palette types, civic table | 2026-12-23 | incorporated |
| codex (gpt-6-astra) | Taruu palette and anchored-type modes from the canvas token sheet: modes, names, the shared-hue exception, the contract gate, risks | 2026-12-24 | incorporated |
| codex (gpt-6-astra) | the palette and anchored-type implementation: night gates, slot contrast, frozen aliases, pinned departures, reversed fills | 2026-12-24 | incorporated |
