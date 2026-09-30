# The animation engine

The canvas homepage (`apps/real-time-diffusion-ui-poc`, docs/REAL_TIME_DIFFUSION_UI.md)
paints every pixel with a diffusion model. This document specifies how it
moves: the engine that gives every component its feedback and every section
its motion, at the capability level of GSAP, anime.js and Motion (formerly
Framer Motion), without a DOM. It extends docs/RTD_ENGINES.md §7 (the motion
table) and §2 (the state sheet).

## 1. The problem

The site answers a pointer inside one frame: its `:hover` and `:active`
rules change colours and transforms over its snap transition
(`--np-dur-snap`, `--np-ease`). A painted state on the canvas is a variant
keyframe the model paints on demand, and it lands a model round trip after
the pointer arrives; a press is over before one could land. So feedback
within a frame has to be an operation on pixels the model has already
painted, and every feedback the site uses is one.

## 2. What the site does, and what the canvas does with it

The site's feedback, read off its stylesheets, is declared by each component
beside its state sheet; no amount is chosen here.

| Component | State | The site's rule | The canvas's operation |
|---|---|---|---|
| Answer (`CivicVotes.module.css` `.answer`) | hover | ink fill, paper text | reprint the box in ink with its glyphs to paper |
| Answer | press (`:active`) | red fill, paper text, `translateY(var(--np-rule))` | reprint in red, move the cell down one rule |
| Button (`NewsButton` `.btn`) | hover | the other ink's fill, paper label | reprint in the other ink |
| Button | press | `translateY(1px)` | move down one hair rule |
| Chip (`LocalityDesk` `.chip`) | press | `scale(0.96)` | scale the chip about its centre |
| Red and ink links (`.quiet`, `.routeCta`, the dock's links) | hover | the label in another ink | reprint the label's ink |
| Answer | disabled (`[aria-disabled]`) | `opacity: 0.6` | fade toward the surface's paper |
| Every rule above | transition | `var(--np-dur-snap) var(--np-ease)` | the `snap` transition |
| Every rule above | reduced motion | `transition: none` | instant |

Every operation is either a **warp** (where the presenter reads the
keyframe: move, scale, rotate) or a **palette map** of the pixels it reads.
The model's pixels are moved and reprinted, never drawn from nothing: an
underline or a ring the site adds to a choice arrives with the painted
variant, and a wash the site lays on paper - a pulse, a halo, a shadow - is
a palette map of the model's paper under a geometric weight.

## 3. Capability target

The engine offers the vocabulary GSAP, anime.js and Motion share, named as
they name it, so a transition written for any of them is written the same
way here. The matrix of the three libraries' current capabilities, with its
sources, is §9.

| Capability | This engine |
|---|---|
| Eases | Every Penner family in, out, in-out and out-in; power by exponent; back with overshoot; elastic with amplitude and period; bounce; steps with CSS jump terms; cubic Bézier; CSS `linear()` points; Motion's `anticipate`. `parseEase` reads GSAP's (`power2.out`, `back.out(1.7)`), anime.js's (`outQuad`, `out(3)`, `inOutElastic(1, .5)`) and Motion's (`easeOut`, `backOut`, `[x1, y1, x2, y2]`) spellings, and refuses a name none of them uses. |
| Springs | Closed-form damped oscillator: stiffness, damping, mass, initial velocity, rest delta and speed; Motion's perceptual spring (visual duration and bounce). Seekable: a spring is a function of time, not a stepped state. |
| Tweens and keyframes | `fromTo`; keyframes with positions (Motion's `times`) and an ease per segment; delay; speed (GSAP `timeScale`, anime.js `playbackRate`); reverse; repeat with count or for ever, `loop`, `reverse` (GSAP `yoyo`, anime.js `alternate`) and `mirror`, and a delay between passes. |
| Timelines | GSAP's position grammar: absolute, `+=`/`-=` from the end, `<`/`>` from the previous start and end with an offset or a share (`<25%`), labels with offsets, a share of the placed animation after `+=`/`-=`; nesting. anime.js's and Motion's positions translate onto it. |
| Stagger | `each` or `amount`; from the start, the centre, the end, the edges, an index, or a seeded random order; a grid measured by distance or along one axis; an ease; a start offset. |
| Values | Numbers; colours mixed in OKLab, where the three mix in RGB (§9); records key by key. |
| Live values | A value that follows a moving target from where it is, carrying its velocity into a spring (Motion's motion values and `useSpring`, anime.js `createAnimatable`, GSAP `quickTo`). Interruptible by construction. |
| Gestures | hover, press, keyboard focus, disabled, in view: the interaction engine's state (RTD_ENGINES §6) selects each choice's pose. |
| Scroll | A section's progress through the viewport drives a timeline (GSAP ScrollTrigger's scrub, anime.js `onScroll`, Motion `scroll()`); entering the viewport plays a reveal once. |
| Layout | An element whose box moves between two layouts animates from the old box to the new one (Motion's `layout`, GSAP Flip). |
| Presence | A root that leaves plays its exit pose before it goes (Motion's `AnimatePresence`). |
| Ambient loops | A mark that moves for ever - a pulse, a halo, a shimmer, a breath - on the page's clock, with its delay, while it is on screen (CSS `infinite`, GSAP `repeat: -1`, anime.js `loop: true`, Motion `repeat: Infinity`). |
| Reduced motion | Every transition is instant, as the site's stylesheet makes them. |

## 4. Architecture

The engine is layered, each layer pure and tested on its own, and it lands
inside the layers that already own each concern.

**The core** (`engine/motion/`): `easing`, `spring`, `animation` (the
`Animation<T>` type: a duration and a value at every elapsed ms, and its
combinators), `mix`, `timeline`, `stagger`, `value` (live values and their
`Transition`: spring, tween, instant). No clock, no DOM, no canvas; every
function takes the time it answers for.

**Poses** (`pose.ts`). A pose is what the presenter can do to an element's
pixels:

```ts
interface Pose {
  x: number; y: number;          // model px
  scale: number;                 // about the body's centre
  rotate: number;                // degrees
  opacity: number;               // 1 the painted pixel, 0 the surface's paper
  back: Rgb; fore: Rgb; accent: Rgb;  // the palette it prints in
}
```

A painted element is its paper (`back`), its ink (`fore`) and its accent
(the red of its marks, or the ink where the red is its paper or ink). Rest
is the identity: the palette it was painted in, nothing moved.

**Palette maps** (`palette.ts`). A pixel is a mix of the three colours plus
what no mix explains (the paper's grain, the encoder's noise). The map from
a painted palette to a posed one is the affine map of colour space that
takes each colour to its counterpart and leaves the rest alone: with S the
painted inks less the paper and D the posed ones, A = D·S⁺ + (I − S·S⁺) and
out = A·(c − back) + back′, computed in the texture's sRGB-encoded values,
where a glyph's coverage mixes its ink and paper linearly. The same palettes
give the identity. Opacity rides beside the map: the presenter shows the
mapped pixel over what lies under the element, by its opacity.

**The motion sheet** (`sheet.ts`). Each choice's pose per state, derived
once from what its component declares: the state sheet's rows (a `fill` row
prints the box in that ink with glyphs and marks to the knockout's paper, an
`ink` row prints the label in that ink, underlines and edges alone pose
nothing) and its `press` (`Meta.choice.press`: a fill, and a move by a rule
or a scale), which starts from the hover as the site's `:active` wins the
cascade over its `:hover`. The press sits on the meta beside the state
sheet; the digest does not read it, so declaring motion re-keys nothing.
Each choice's painting (its palette at rest and its knockout's paper) and
body (its box, or the frame or fill that holds only it: an answer's cell)
come from the box tree when choices are flattened (`runtime/hit.ts`).

**The driver** (`drive.ts`): a pure reducer. Each tick the runtime aims the
choice the reader presses at its press pose, the one pointed at at its
hover, the one the keyboard focuses at its focus row (the state sheet's
focus falls back to hover); the driver retargets their live values from
where they are, sends every element no longer aimed back to rest on its last
transition, and drops what is at rest and settled. Colours travel in OKLab.
A touch that turns into a scroll presses nothing.

**The presenter's pose layer** (`runtime/present.ts`). For up to `poses`
elements a frame, ranked by what the reader presses, then points at, then
focuses, then what is returning, nearer the viewport's centre first within
each, the fragment shader:

1. finds, per space (document and viewport), the pose whose moved body
   holds the point and reads the keyframes at the body point it shows;
2. where a moved body left the point, reads the surface just past the
   body's nearest edge, mirrored in, so the paper keeps its grain;
3. puts each layer's pixels in the element's box through the palette map
   from the palette that layer was painted in (the rest palette, or the
   painted state's for its variant keyframe) to the pose's;
4. shows the result over what lies under the element by its opacity: its
   paper, or for an entrance row whose before frames are held, those frames
   read where the row rests.

The rest and variant layers then crossfade as they always have, so the
model's own painting takes over from the map with no coupling between the
two: once the variant has landed, its map is the identity. Moves land on
whole texels, so a pressed label is not resampled soft. Covering frames
crossfade within their stack; nothing under them is combined in. The box a
palette prints in is the choice's own box, the rect its painted variant
fills; the body that moves is its cell.

**Entrances** (`engine/motion/entrance.ts`, `runtime/entrances.ts`). The
site's `<Reveal />`: a section declares its entrance beside its composition
(`SectionProps.entrance`: the observer's threshold, the duration, the rise
in CSS px and each row's delay, read off the section's component with the
source beside each number), and its rows are boxes inside it, found by id in
the laid tree. The reducer is pure. A host on screen and not yet seen holds
its rows back - at opacity 0, lowered by the rise (a row that `fades`, a
backdrop, is not lowered) - once what lies under every row is the model's
painting, and keeps them held while it is on screen. It is due once its
on-screen share, IntersectionObserver's ratio, reaches the share it plays at
(its threshold, or the most of it the view can hold when it is taller than
its threshold allows, so no host stays hidden) with the keyframes over its
band held; from then it is seen for good. Held back, it plays: each row
tweens to rest over the host's duration after its own delay, on the site's
ease, and is dropped settled. Never held back - reached before the model
painted what lies under it - it is shown as it stands: a row is never held
over a flat fill. Rows are poses clipped to their bodies: a row reads only
inside its own body, and where its lowered body leaves the top of its box,
it shows what lies under it. Reduced motion shows every host as it stands.

What lies under a row is the model's painting of its section with every
entrance row left unprinted: the before frame, the rest frame's sibling
under `${rest}:b`, sketched with the rows unprinted and ordered at the rest
frame's phase once the rest frame is held. Before frames are prefetched
behind the rest frames ahead of the scroll, and each is kept until its
host's last row settles. The shader reads before layers at the unmoved point,
only inside an entrance row's body, and shows `mix(under, row, opacity)`,
where `under` is the before frames, faded in as they land, over the
section's paper; a row whose before frames are not all held reads the paper,
which only a host held back before one of its before frames left can show.
Drift does not re-phase a frame under a host that is armed or playing, so
the before frame and the rest frame share their noise.

**The handoff** (`HomepageExperience`: the homepage's one scroll-driven
motion). The opening is the stage and every section after it the site
layer, stacked above it. As the site layer's top rises from the viewport's
bottom to its top (ScrollTrigger `top bottom` to `top top`), a progress
p = (scroll + H − siteTop) / H runs 0 to 1, H the viewport's height and
siteTop the stage's bottom in the laid tree (the opening sets only a
minimum height). The shown progress p̃ follows p as GSAP's numeric scrub
does: an `expo` (out) tween of the scrub's span retargeted from where it is
on every scroll (ScrollTrigger 3.13 `scrubDuration`, `resetTo`), which is a
live value with a tween transition; a jump (a restored place, a resize)
stands it at p. The site's stage is sticky and moves up by p̃·H
(`yPercent: -100`), so on the canvas the stage is drawn where normal
scrolling puts it, lowered by (p − p̃)·H: it lags. The site layer is scaled
from its declared scale to 1 about its top centre and casts its declared
box shadow onto the stage, both interpolated by p̃ (the timeline's ease is
none); the shadow is a Gaussian of the declared blur (σ = blur / 2, scaled
with the layer) under the layer's box moved up by its offset, in the
declared shade (the press `shade`, the site's rgb(20, 17, 14)) at its
alpha, a palette map of the stage's pixels toward that ink, drawn only
where a keyframe shows. Where the scaled layer does not reach (its side
gutters), the stage shows. Scrolling back, the stage lags above the layer
and leaves a gap the site fills with its stage's paper: the canvas reads
the bare strip about the stage's bottom there - the rows above it and
below it no box prints on (`paint/inked.ts`, the guide's own rule for what
inks), as the stage's last frames painted them past their clip - folded
back into the strip beyond its end, so the gap is the model's paper. Each
layer's frames are wanted and shown over the document band that layer
shows, and the entrances and the nav dock's reveal see the site layer's
sections through its scale, as the site's bounding boxes do. A pointer is
mapped through the same transform, so what it hits is what it is over.
Past the end with p̃ at rest, and under reduced motion (the site skips the
handoff), nothing is drawn differently. The opening declares its handoff
(`SectionProps.handoff`: the scrub's span, the scale, the two shadows and
the shade, read off `HomepageExperience.tsx` with the source beside each
number); `runtime/stage.ts` reads the stage, its bottom and its bare strip
off the laid tree, and `engine/motion/handoff.ts` is the geometry the
presenter draws and the pointer is mapped through.

The opening's load splash (`CinematicIntro`'s GSAP timeline after its
chunk loads) is not ported: rows held back before the first painting would
hold back the first paint behind their before frames.

**Layout.** On a recompose, a choice whose body moved plays from its old box
to its new one: its pose starts at the old offset and scale and springs to
none.

**Presence.** An overlay root that stops being composed keeps its last frame
while its exit pose plays, then goes.

A box keyed by a face plays the site's `AnimatePresence mode="wait"` when a
recompose changes its face: the locality desk's story and its card's face
(`LocalityDesk.tsx` `faceMotion`: out to opacity 0 and 6 px up, in from
opacity 0 and 6 px down, 200 ms on the press ease; none under reduced
motion). The box declares it (`Motion.presence`: its face and its two
poses, the source beside each number); `runtime/faces.ts` reads the boxes
off the laid tree with their section and the paper under them, and the
reducer (`engine/motion/presence.ts`) takes a box whose face differs from
the last compose's as a change - one that appears plays nothing, as the
site's `initial={false}`.
Every face change moves the desk's rules or the section itself (the card's
height is the face's; a town brings its desk in above), so the section
repaints whole: presence runs beside that repaint, not through a patch.

What lies under a face is the model's painting of it. Each rest frame of a
section with a presence box has one before frame, painted with every
presence box unprinted as well as every entrance row of a host still to
settle (`:b=` over the union), prefetched behind the rest frames at their
phase as an entrance's are, and not for a provisional rest. The exit plays
only when the old face's before frames are held at the change, as an
entrance plays only underlaid: the stale painting and its before frame are
pinned - never evicted to make room, the wanted set leaving room for them -
and the face's body moves up and fades to its before frame over the exit,
a clipped pose ranked after feedback and before an entrance's rows. At the
exit's end the before frame takes the stale painting's place under its own
key and the pose drops: the section stands without the face until its new
frames land, and they crossfade in from the later of their landing and the
exit's end, over the enter's time and ease - the enter, by crossfade; the
stale paintings they cover leave on the same span. A new face's painting
that never showed goes when its section changes again. A face that changes
again while leaving keeps leaving; the plan returning to the old keys
brings the stale painting back, and the pose returns from where it is. The
choices inside a face follow the new frames: until they show, the input
engine finds them unreachable - its reachability holds for the document's
choices as for an overlay's - and they pose nothing.

Not yet drawn: the enter's 6 px rise (a posed enter needs the new layout
without its face, a whole frame after the new rests); the layout's timing -
the site keeps the old face in its layout while it leaves, so the page
below moves at the exit's end, where here it moves at the change; and the
motion the site nests inside an entering face - the confirm face's doors
rising 180 ms after it, the second 60 ms on, the town's stamp and rise.
Poses do not nest.

**Ambient loops.** The homepage keeps nine kinds of mark moving for ever
(CSS `infinite`), and the canvas holds every one at rest. The population,
read from the site's stylesheets and the components the homepage mounts
(the opening story only: its question and comparison scenes, the desk pan
and the dead `.liveSentence` rules never render):

| Loop | Where, when | Motion | Timing | Reduced motion (site) | On the canvas |
|---|---|---|---|---|---|
| `thesis-metric-pulse` | the pin head of each of the eight ledger readings, wide layouts (`CinematicIntro.module.css`) | a red ring (box-shadow spread 0 to 0.75rem, alpha 0.26 to 0 by 70%) grows from the head | 2.8 s ease-out; each reading delayed 0.13 s by its index | none | the head, no ring |
| `ledger-bar-breathe` | the bars glyph's seven rects (Knesset topics) | scaleY 1 to 1.14 about each rect's foot | 2.9 s ease-in-out, alternate; rects delayed 0, 0.45, 0.9, 0.45, 1.4, 0.9, 0 s | none | the rects, still |
| `ledger-shimmer` | the dots (18), hatch and tally strokes | opacity 1, 0.55 at half, 1 | 3.4 s ease-in-out; strokes delayed by nth-child (0.7, 1.5, 2.2 s) | none | the strokes, still |
| `ledger-gauge-pulse` | the ring and trace glyphs, whole | opacity 1, 0.68 at 55%, 1 | 3.1 s ease-in-out | none | the glyphs, still |
| `live-dashboard-pulse` | the dock's live dot, while the dock stands | a white ring (spread 0 to 0.42rem, alpha 0.34 to 0 by 60%) | 1.8 s ease-out | none | the dot, no ring |
| `map-halo` | the active pin of the map desk, always one | its halo ring scales 0.7 to 1.8 and fades 0.7 to 0 about the pin | 1.8 s on the press ease | held at scale 1.3, opacity 0.5 | no ring at all |
| `blink` | the subscribe field's cursor | opacity 1, 0 at half, stepped | 1.1 s `steps(2, jump-none)` | none | no cursor |
| `np-ping` | the locate door's radar, while locating | two rings scale 0.5 to 1.9 and fade | 1.4 s, the second 0.7 s on | a 0.9 s opacity pulse | the door gives way to a label |
| `dots` | the subscribe door, while sending | an ellipsis stepping in | 900 ms `steps(1, end)` | none | the door leaves for the site |

The global reduced-motion rule (`globals.css`: every animation 0.01 ms,
once) leaves each mark at its unanimated style; the map halo's own rule
holds it at scale 1.3 and opacity 0.5. CSS starts each loop when its element
mounts, so the page's loops share one clock from load, offset by their
delays.

Every loop in it does one of three things to the model's pixels, and none
leaves a hole behind it: it *fades* ink toward the paper (the shimmer, the
gauge, the cursor), lays a translucent *wash* on the paper (the pulses, the
live dot's ring, the halo, the radar), or *stretches* ink outward (the bars,
which only grow). So a loop is a palette map of what shows under a
geometric weight - the handoff shadow's method - in a **loop layer** of its
own, beside the poses: no before frame, no painted state, no key, no layer,
no model time, and none of the pose budget. A pose would not serve: it
replaces its body's pixels, so a ring cannot grow beside a head that stays,
it scales uniformly, and each costs ten uniform vectors against feedback's.

- A *fade* is CSS opacity over the paper: every ink toward it, `c → p +
  α (c − p)`, the pose layer's own rule (`mix(beneath, shown, opacity)`)
  and the identity on bare paper. Nested fades multiply about the one
  paper, so they commute. A region's α is the product of the opacities its
  element sits under: each printed veil's share - a veil at or above the
  floor prints its subtree in full ink, so the presenter lends it back its
  share - each static opacity the site sets (the ledger's 0.62, declared
  once, on the field's root), and the animated fades (the gauge, the
  shimmer groups). Over a whole glyph the glyph is the region; over strokes
  timed apart, labels split it into its groups, each pixel the group of its
  nearest stroke.
- A *wash* maps the paper toward a tint about a centre, `back → mix(back,
  tint, α)`, the ink and the red held, over a shadow's spread - from its
  round element's edge out, never under it, as CSS paints an outer box
  shadow - or a ring straddling its radius; a leader crossing the spread
  stays on top as CSS paints the shadow under the element's neighbours. Its
  α is what the site composites: the pulse's 0.26 under the reading's own
  opacity and the field's.
- A *stretch* reads each column of a glyph a second time, at the point its
  scale about the foot moves the pixel from, and lays what that read finds
  past the fades' gate - ink - over the pixel, so ink grows up from the foot
  and bare paper stays as the model painted it; it only ever covers more.

The layer reads the pixel once, before any loop, as `base`. Fades multiply
it about the paper; each wash then adds `k (W(base) − base)`, its map of
the unfaded pixel less the pixel, at a weight `k` that carries the
opacities over it. For ink coverage q under an opacity β the site shows
`p + βq(i − p) + aβ(1 − q)(t − p)`, and so does this, for any mix of paper,
ink and red - an anti-aliased edge, a faded head, an occluder's ink inside
a spread - in any order; only washes that overlap add where CSS would lay
one over the other, and none do.

The fades' regions are one map over the document, a cell to each latent
cell (8 model px, the model's own resolution step): its red channel the
fade's α, its green the index of the paper it fades toward (the region's
ground). It is drawn when the page is composed, on the GPU, from a pure
list in paint order (`fadesOf`): each ink rect under a fade or a printed
veil, padded by one latent cell - what the model may bleed past its sketch
- at the product of the opacities over it; then each rect painted after it
that covers it - later ink, a paper, an opaque frame, a fill - at none,
cut as the site's claim sits over its ledger. Nothing is subtracted,
ordered by hand or counted against the entries; the entries stay the
washes. A fade acts only where the pixel stands off its paper farther than the
model's bare paper ever strays, whole from twice that: the opening's
textured stage strays up to 63 levels at 1440 CSS px (50 at its 99.9th
percentile) - far past bench31's mean grain of 4 to 10 - while the guide
prints its glyphs in full ink, about 230 off, and the red 222. Bare paper
is left as the model painted it, so a region's edge shows no step on it,
and the map needs no feather. The field's
dust and plates sit under veils below the floor and print nothing, so they
draw nothing; phones hide the field. Veils print whole across the page -
the readings at 0.27 to 0.60 under the field, the score cards at 0.50 to
0.98, the desks' faint lines at 0.89 and 0.97 - and each takes its share
back here.

An animated fade moves its region's α and nothing else, so the map is
drawn once and the motion rides the table: a fade entry is keyed by its
ground, its ink and the animated fades over it, and each frame the
presenter writes every entry's factor - the product of those fades' loop
values at their clocks, 1 where none - into a vector of factors beside the
table, which the shader multiplies into the cell's α. A pulse costs one
float a frame, no draw into the map, and none of the loop entries; a wash
under an animated fade takes the same factor into its weight. The gauge's
two glyphs (`ledger-gauge-pulse`: 1, 0.68 at 55%, 1 over 3.1 s
ease-in-out, from mount) are one such fade each, over the instrument's
box, under the reading's veil and the field's 0.62; under reduced motion
the factor is the loop's base, 1, as the site's `animation: none` leaves it.

A *sheer* paper is a paper the site lays translucent: the claim's wash
(`.thesisCopy::before`) is the paper at 0.74 under a mask of two linear
ramps intersected - each edge dissolving over 13% of its width and 15% of
its height - so what lies under it shows at `1 − 0.74 m`, `m` the ramps'
product at the point. That is a fade of everything painted before it,
varying over its box, and the floor decides it as it decides a veil, box
by box: the guide lays no paper for it, and prints each ink box painted
before it that it meets whole where the share at the box's centre is at
or above the floor, and not at all below it - so no glyph is cut where the
feather meant none. The fades evaluate it per pixel: on reaching a sheer,
`fadesOf` lists again every rect it has walked that meets it, in their
order, each padded and marked with the sheer's index, so what paints over
the sheer (the claim) still covers them; the map keeps the index in the
top three bits of its green beside the five of the entry, and the shader
multiplies the cell's α by `1 − a h(x) v(y)` from the document point and
the sheer's rect, alpha and feathers, held in the block. So a box crossing
into the core dissolves as CSS dissolves it, with no cell steps. A wash
painted before a sheer is marked the same way and takes the factor per
pixel into its weight; one whose element the guide drops is dropped. The
site's backdrop blur (14 px, carried by the same mask) the canvas does not
draw: what shows through prints sharp at its share. The sheer's alpha and
ramps are the site's declaration, read into the paper's meta; the homepage
lays one sheer (`RUNTIME.present.sheers`), and a rect under two would take
only the later's factor, so none may lie under two.

An instrument's strokes carry their own opacities (`ledger-marks`), and
the guide prints each at or above the floor in full. Where a glyph's
printed strokes share one - the bars at 0.85, the ring's arc at 0.9, the
trace at its line's 0.9, the plate at its frame's - that opacity joins its
rect's α in the map. The shimmer (`ledger-shimmer` on the dots, the hatch
and the tally) is finer than a cell and moves: its keyframes replace each
stroke's own opacity while it runs - 1, 0.55 at half, 1 - so with motion
every such stroke shows at the shimmer's value from its delay on and at
its own opacity only before it, and under reduced motion at its own
opacity. So the guide prints every shimmering stroke (the hollow dots, the
hatch's baseline and the empty tally's line among them, at 0.55 to 1 while
the page moves), and those three instruments are *labelled glyphs*: each
takes a fade table entry of its own, and a label map, drawn on the GPU
when the page is composed, gives each pixel of its box - padded as its
fade is - the group and the own opacity of its nearest stroke: each stroke
drawn as a quad over the box writing its distance as depth, the nearest
kept by the depth test, from one `strokesIn(kind, value)` and one
`strokeGroup(kind, index)` (the site's nth-child cascade: of the rules
matching a stroke's place among its siblings, 2n at 0.7 s, 3n at 1.5 s, 5n
at 2.2 s, the last declared wins; the tally has the first alone) that the
guide walks too. Each frame each group's phase is the shimmer's value at
its delay, or - before the delay, and under reduced motion - the stroke's
own opacity; where a cell carries a labelled glyph's entry and its pixel
lies in the glyph's box, the shader reads the label and multiplies its
phase into the cell's α. A fade is the identity on paper, so the labels
need not be crisp: the model may paint a stroke off its sketch by half the
gap to a stroke of another group (about 2 px for the dots and the tally at
1440 CSS px, 2.5 for the hatch), and a bench of the model's own paintings
of the instruments at the opening's scales holds it: at least 95% of each
stroke's ink falls nearer its own group's strokes. The bench
(`scripts/label-bench.mjs`) paints each stroke alone where the page lays
its glyph, with the page's own style, palette and control, and weighs each
pixel by the fades' gate: over the page's labelled glyph and the dots, the
hatch and the tally at ten readings in its box, 99.85% of the ink falls
nearer its own group, 99.1% for the least stroke, the stray ink within 2 px
of its stroke; ink where a stroke crosses one of another group (5% of it)
is left aside, the nearest one's phase standing for both. Painted with the
rest, the model repaints the others about as much as the stroke adds, so
that reading bounds nothing. Where strokes of two
groups cross (the tally's gate over its verticals) the nearest one's phase
stands for the site's `1 − Π(1 − a)`; the count-up that adds the tally's
and the hatch's strokes one by one, each starting its own clock, the canvas
shows at its count, every stroke on its group's clock. Nothing is
uploaded: the map is drawn, as the fades' map is, so A2's census holds.

The bars breathe (`ledger-bar-breathe`): each of the seven rects scales 1 to
1.14 about its own foot, 2.9 s ease-in-out, alternate, delayed by the
nth-child cascade - 2n at 0.45 s, 3n at 0.9 s, 5n at 1.4 s, the last
declared wins - so 0, 0.45, 0.9, 0.45, 1.4, 0.9 and 0 s; under reduced
motion not at all. The declaration sits beside the shimmer's in
`ledger-marks` (`BREATHE`), one cascade lookup serving both by each
stroke's place among the glyph's children, and both, with the gauge's
pulse, belong to the ledger's *live* glyphs - the field's instruments,
marked so in their meta - and not to the score cards'. A stretch shows it,
one *column* to a printed rect: its x-range the rect padded by half the gap
to its neighbours; its foot; the band it reads from, from the foot up to a
latent cell (the model's bleed) past the rect's top, cut at the lowest ink
above it in the column (the reading's label); and its scale. Where a
document pixel lies in the band grown by the scale, `[foot − h s, foot]`
for a band of height `h`, the layers that paint the document are read again
at `foot − (foot − y) / s`, and that read, where it stands off the column's
paper past the fades' gate, lays over the pixel before the pose, the fades
and the washes, which read the pixel where it stands; a covering overlay's
pixel is never moved. So the grown bar lays over its label's descenders as
the site's later SVG does, the paper's grain does not slide, and there is
no seam where a column ends, paper being the same on both sides. The fades'
region of a live bars glyph reaches its ink at its peak (the tallest rect
stands 33 of the box's 30 units at rest, 37.6 at 1.14). A later cover
across a column that begins below its rect's top clips it there - nothing
moves from or to past it, as the site's card lies over the rects' feet -
and any other cover over its band at the peak hides it, as the sheer's core
and the empty bars (0.28, under the floor) do. The columns ride the loops'
block after the fades - three vectors a column, its bounds, its paper with
its scale, and its clip - written each frame behind their count, up to
`RUNTIME.present.stretches` (eight: one bars glyph's seven in whole
vectors). Each column's clock starts when its
instrument is first composed, as the site's rects mount with their
animation before the count-up lands.

A loop's values are pure functions of the clock - the declared keyframes,
delay and repeat (`loopAt`, over `animation.ts`) - not tracks in the
driver. A loop's clock starts when its element is first composed, as CSS
starts an animation when its element mounts, and runs on through scrolls,
recomposes and a hidden tab, as the document timeline does; a loop is drawn
only while its box is in view. The halo is timed from when its pin became active, as
`[data-active]` starts it. Under reduced motion nothing loops: each mark
shows its unanimated style, and the halo its held ring at scale 1.3 and
opacity 0.5. A static opacity the site sets (the ledger field's 0.62) is a
fade that does not move.

The presenter takes the loops in a uniform block of up to 32 entries
(`RUNTIME.present.loops`) behind their count: five vectors an entry - its
centre and radii; its space, layer and weight; its palette map's three
columns - written once a frame, so a loop costs no texture, no upload and
none of the default uniforms the poses budget. Each entry reads where the
pose it lies in reads, so a loop rides a pose (the map's pins enter and are
chosen); it is evaluated where the handoff maps the pixel, in its own
layer, under a covering overlay not at all, and on the dock with the dock's
slide. The CPU passes only the entries in view and drops a wash whose
weight or spread is nothing; the shader's work is a distance test per entry
per pixel, and past a regression of the frame time a tile mask bins them.

The cursor, the ellipsis and the typewriter placeholder are marks the canvas
does not print yet; each lands with its mark.

## 5. Budget and performance

A layer takes three uniform vectors and a pose ten (body, box, warp, its
paper with its flags and opacity, two palette maps of three). The presenter
reads the device's `MAX_FRAGMENT_UNIFORM_VECTORS` when it compiles and takes
`RUNTIME.present.poses` (twenty: four for feedback - the pressed or pointed
choice, the focused one, and two a snap leaves returning - two for the faces
one change sets leaving, and seven rows for each of the two entrances a view
can show at once), or fewer where the device holds fewer; WebGL2's
guaranteed 224 holds 32 layers and 12 poses. Feedback ranks first, then the
faces leaving; entrance rows past the budget show at rest. The shader tests at most two passes over the
poses per space, then one 3×3 map per layer read. The driver's work per tick
is one retarget per changed aim and one sample per moving pose. Nothing in
the engine asks the model for pixels. A3 holds with the pose layer on.

## 6. Accessibility

Reduced motion makes every transition instant: poses still change (a pressed
answer still shows pressed), they do not move. Focus shows under the painted
ring, as the state sheet prints it; its pose prints the focus row until the
ring lands. Nothing animates that the reader did not cause or that the site
does not animate.

## 7. Acceptance

Unit: the core under every builder and combinator; the palette map (each
colour to its counterpart, mixes to the same mix, grain through, identity,
fade); the motion sheet from each row and press; the driver (aim, retarget
mid-move, return to rest, drop when settled, instant, ranking); the reducer
(a touch scroll presses nothing).

E2E A16: pointed at, the join door's pose is aimed within two frames and,
over the snap transition, its red prints as the ink before its painted
variant can land; pressed, it moves down one hair rule; left while held, it
returns to rest within the snap and its pose is dropped; with reduced motion
the pose is the hover's at once; the document stays one canvas. A17: a
section entering the viewport the first time reveals its rows in order from
the top: while armed, once its before frames are held, every row is held
back over them, lowered by the rise, the row that shows most holding many
colours (the model's paper, not a flat fill) and less of the ink than it
prints once in; once in, each row starts after its own delay and within
half its tween of it, and the last is at rest and dropped within its delay
and the tween;
scrolled away and back, nothing is held back or played again; with reduced
motion every host is seen at once and no row is held; the document stays
one canvas. A18: at the top the layer stands at its declared scale and its
shadow mixes the stage's last rows toward the shade by the Gaussian's
share, row by row, against the same keyframes under reduced motion, and
rows far above it not at all; wheeled into the site layer, the stage lags
the scroll by the scrub, never leads it, and settles, the layer's scale and
shadow running with the scrub; at rest partway, a point just outside where
a choice is drawn - inside its box as laid - does not hit it, and just
inside does; past the end the page is the page reduced motion shows; with
reduced motion none of it is drawn.

A20: presence, under A2's stand-in, which paints each before frame a
marker of its own and the locality desk's new frames another, held until
released. With the desk on screen and its before frames held, each whole,
at its rest's phase and after it: a change of face poses the old face's
body within two frames of the change and before any request made after it
is answered; over the exit it reaches opacity 0 and 6 px up, and its body
reads the before frame's marker, never the paper; at the exit's end the
before frame stands under its own key and the old rest key is gone; while
the new frames are held the body stays the before frame and its choices
answer nothing; released, every pixel of the body lies between the before
frame's marker and the new one's and ends on the new. The new rests are
asked for before any new before frame. Under reduced motion nothing is
posed and no before frame is asked for the desk.

A21: the loops, under A2's stand-in painting the paper, with the loop clock
pinned by a test hook. Five seconds idle at the top, the loops running, make
no request and hold the same layers. At a set of clock readings each pulse
stands on the head of the site's own pulse, within 4 px, and its spread and
alpha are that animation's paused at the same time (Web Animations), ± 0.5
px and ± 0.01. Along four rays from each head, a pixel more than a pixel
inside the spread reads the predicted map of what lies under it, at its
weight times the share a sheer over it leaves there, ± 2 levels,
and the head's interior and everything past the spread read as they do
with the clock pinned at nought, where every spread is nothing; each head
lags the one before by 130 ms. Over a stand-in painting one flat marker,
every pixel of the first viewport reads what its cell of the fades' map
predicts - the last rect over its latent cell in paint order, its ink map,
its α toward its paper times its sheer's share at the pixel, its gate - ± 3
levels, the claim's sheer over more than twenty of them, the screen with the fades
switched off by a test hook for what lies under it; the field's heads lie
in rects at the ledger's opacity times their reading's, as the site at rest
(under reduced motion) composes them, ± 0.01. At nought every animated
fade's factor is 1; at a set of clock readings each gauge's is the site's
`ledger-gauge-pulse` paused at the same time (Web Animations), ± 0.01; at
the trough, the washes off, every cell a gauge shows in reads its share
times its factor ± 3 levels. Each labelled glyph's strokes, at a set of
clock readings, read the site's own with its animations paused at the same
time, ± 0.01 - the shimmer's value from each stroke's delay on, its own
opacity before it; at the reference sizes each labelled glyph lies under
the ballot card or where the claim's sheer leaves it unprinted, as on the
site, so no pixel of one shows. Every pixel outside the loops' boxes and spreads
equals the screenshot with the loops off. Each column in view
(`stats.stretches`) stands on its site rect's foot and its band's top at
its scale on the site rect's top under its paused animation, ± 1 model px,
its scale the rect's computed scaleY ± 0.005, at readings before each
delay, just after it, at each peak, on the way back and past a whole
cycle; at least one printed column is in view. Over a stand-in painting a
ramp that stays past the gate's reach off the paper inside each column's
band, a column at its peak reads the ramp at foot − (foot − y) / 1.14 ± 2
levels; over a stand-in whose paper grain stays under the gate, every
pixel of every column equals the screen with the loops off ± 1 level, and
so does the label above it but where the grown bar covers it. Mid-scrub a wash is centred on the lowered
head and none lies on the site layer. Under reduced motion only the halo
shows, at scale 1.3 and opacity 0.5, within two frames of the change, and
no column is listed. The
phase runs on across a scroll away and back and a recompose, and A3's frame
time holds with the first viewport's loops and feedback's poses.

## 8. Landing order

1. The core: easing, spring, animation, mix, timeline, stagger, live values.
   Standing.
2. Poses, palette maps, motion sheets, the driver and the presenter's pose
   layer, in place of the lift. A16. Standing.
3. Entrances: the reducer, the declarations, row poses clipped to their
   bodies over the before frame. A17. Standing.
4. The handoff: the scrub, the stage's lag, the site layer's scale and
   shadow, the gap's paper, the pointer through the same transform. A18.
   Standing.
5. Presence: the declaration, the face reader, the reducer, before frames
   over the faces, pinning, promotion at the exit's end, the enter by
   crossfade, the new face's choices held back. A20. Standing.
6. Ambient loops: the declarations from the site's stylesheets and
   `loopAt`; the loop layer with the washes (the ledger's pin pulses, the
   dock's live dot, the map's halo and its held ring); the whole-glyph
   fades, the field's static fade and the claim's sheer paper; the labels
   and the grouped fades, then their bench; the bars' stretch; the
   opening's static parity - at 1440 x 1200 the canvas's ballot card
   stands 643 CSS px tall where the site's stands 532, and at wide sizes
   the canvas's field keeps its place where the site's spreads, so the
   card lies over the bars at every size - which brings the bars into
   view. A21.
7. Layout.

A painted `fill`
covers the choice's box where the site fills the whole cell; the state sheet's fill moves to the body with the civic
section's next re-key. `.titleLink:hover` grows its underline across the
title over `--np-dur` (`background-size` 0% to 100% from the inline end);
the painted variant prints it whole, and the growth is a wipe pose the
presenter does not yet have.
A pose's palette map is linear in the ink's direction, and the model's
paper grain lies partly along it: a label posed from the ink to the red
tints the paper's creases in its box toward the red until the painted
variant lands. The map is to weigh each pixel by its ink coverage past the
paper's own grain, the grain measured from the model's paper (its coverage
spread in painted keyframes, a table with its bench) rather than chosen.

## 9. The three libraries' current capabilities

Checked 2026-09-29 against GSAP 3.15.0, anime.js 4.5.0 and Motion 13.4.5:
GSAP and anime.js from their documentation, Motion from its published
source (`motion-dom`, `framer-motion`, `motion-utils`) and changelog, and
versions from the npm registry. Sources at the end of the section.

| Area | GSAP | anime.js | Motion | This engine |
|---|---|---|---|---|
| Default tween | 500 ms, `power1.out` | 1000 ms, `out(2)` | transforms spring; other values 300 ms | the site's `snap` (120 ms, `--np-ease`); defaults are the site's, not a library's |
| Eases | Penner families in/out/inOut, `back(s)`, `elastic(a, p)`, `steps(n)`; CustomEase | `in`/`out`/`inOut`/`outIn` by power (1.675 unnamed); Penner families in all four; `cubicBezier`, `linear()`, `steps` | `easeIn`/`easeOut`/`easeInOut` Béziers (.42, .58), circ, back, `anticipate`; Bézier arrays; `steps(n, jump)` | every family in the four directions; `parseEase` reads the three spellings |
| Spring | none (elastic ease, physics plugins) | `spring()`: perceived (bounce, duration) or physical (mass 1, stiffness 100, damping 10) | stiffness 100, damping 10, mass 1; or visual duration and bounce; rest speed and delta | closed form, physical or perceptual, settled by energy |
| Keyframes, repeat | keyframe arrays or percentages; `repeat`, `yoyo`, `repeatDelay` | value and percentage keyframes; `loop`, `alternate`, `loopDelay` | values with `times` and per-segment eases; `repeatType` loop, reverse, mirror | the union: positions, per-segment eases, loop, reverse, mirror, delay |
| Timeline positions | absolute, `+=`/`-=`, `<`/`>` (previous start/end) with offsets and shares, labels | `<` the previous end, `<<` its start, `+=`/`-=`, labels | `at`: seconds, `+x`/`-x` from the previous end, `<` its start, labels | GSAP's grammar natively; `animePosition` and `motionAt` translate the other two |
| Stagger | `each`/`amount`, `from` (start, centre, end, edges, random, index), grid and axis, ease | value or range, `from`, grid in two or three axes, ease, `jitter`, `seed` | `stagger(each, {from, ease, startDelay})` | `each`/`amount`, every `from`, grid by distance or axis, ease, seeded random |
| Colour | gamma RGB (HSL when given HSL) | approximately linear RGB | approximately linear RGB; modern formats via the browser | OKLab: lightness holds through the mix |
| Live values | `quickTo` (restarts, no velocity) | `createAnimatable` (numbers) | motion values; new animations inherit velocity | tracks retarget from where they are and carry velocity into a spring |
| Gestures | Observer (events, no states) | draggable only | `whileHover`, `whileTap`, `whileFocus`, `whileInView`, `whileDrag` | the interaction engine's state selects each choice's pose |
| Scroll | ScrollTrigger (`top bottom` to `bottom top`, scrub, pin, snap) | `onScroll` (enter, leave, sync) | `scroll()`, `inView`, native scroll timelines | section progress drives a timeline; a reveal on first entry |
| Layout, presence | Flip | `createLayout` (350 ms, `inOut(3.5)`), enter and leave | `layout`, `layoutId`, `AnimatePresence` | box-to-box on recompose; an exit pose before a root goes |
| Reduced motion | `matchMedia`, by hand | scope media queries, by hand | `reducedMotion: "user"` makes transforms instant, other values still move | every transition instant, as the site's stylesheet makes them |
| Output | JavaScript on requestAnimationFrame | JavaScript, WAAPI opt-in | WAAPI for opacity, transform, filter, colour; JavaScript otherwise | the presenter's shader: every pose is a uniform, no pixels re-painted |

Not carried: GSAP's CustomEase and friends (a curve here is a function or
CSS `linear()` points), anime.js's `'*='` position multiplier, and text
splitting (the model paints the text; per-glyph motion needs glyph boxes the
guide does not yet export).

Sources: gsap.com/docs/v3 (Tween, Timeline, Eases, Staggers, keyframes,
quickTo, InertiaPlugin, Observer, Draggable, ScrollTrigger, Flip, SplitText,
matchMedia, ticker) and gsap.com/blog/3-15; animejs.com/documentation
(tween parameters, easings and spring, time position, stagger, keyframes,
colour values, animatable, draggable, onScroll, layout, splitText, scope,
web animation API) and the v4.5.0 release notes; github.com/motiondivision/motion
CHANGELOG and the npm source of `motion-dom`, `framer-motion`, `motion-utils`
13.4.5; registry.npmjs.org for `gsap`, `animejs`, `motion`.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| Plan agent (second opinion) | Pose layer, handover with painted variants, colour transform on model pixels, stacking, uniform budget, driver | 2026-09-29 | Incorporated: per-layer palette maps, mirrored vacated reads, covering-stack crossfade, priority ranking, device uniform check, whole-texel moves, touch-scroll press |
| Plan agent (second opinion) | Entrance rows' underlay: the before frame's shape, its seam against the rest frame, uniform packing, derived keys, layer capacity and order, the hover crossfade and overlays | 2026-09-30 | Incorporated: one before frame per section, its phase from the rest frame, drift held under armed and playing hosts, opacity packed beside the pose's flags, one parser for derived keys, before frames kept to the last row's settle and prefetched behind the rest frames, a per-row flag for a complete underlay |
| Plan agent (second opinion) | Handoff: presentation-time layers against a layout primitive, the scrub's home, the shader's layers and gap, the pointer, the uniform budget, the acceptance | 2026-09-30 | Incorporated: the range from the laid tree, the scrub as a live value snapped on jumps, off under reduced motion, the gap filled from model pixels, reads held to each layer, the shadow scaled with the layer in the site's shade and only over keyframes, per-layer bands for the wanted and shown frames, the entrances and the nav reveal through the layer's scale, A2 measured where the handoff is not drawn |
| Plan agent (second opinion), read-only | The bars' stretch: the read point's remap against a second, gated read; seams at the foot, the tops, JPEG ringing and device pixels; the column against the label, later covers and the sheer; the block's layout and the version; the cascade and the live flag; the acceptance | 2026-09-30 | Incorporated: the second read gated past the fades' gate, laid over the pixel before the pose, the fades and the washes; the band cut at the label; columns dropped under later covers, the sheer and the floor; the fades' region grown to the peak ink; the columns after the fades in the block, their count in its head, no version; one cascade lookup and the live flag; the column numbers against the site's paused rects, the ramp and the grain clauses, the non-vacuity and reduced-motion clauses |
| Plan agent (second opinion), fresh context, read-only | Ambient loops: the population, the three drafted shapes, the mask's source and tolerance, the rings, the budget and shader cost, the handoff and drift, the clock, the acceptance, the order | 2026-09-30 | Incorporated: the loop layer - fades, washes and stretches as palette maps under geometric weights, beside the poses - in place of poses, painted ring states and flipbooks; the label map from the guide's own strokes with its bench; the composited wash alpha; the clock from the first frame, the halo's from activation; A21; the landing order |
| Plan agent (second opinion), fresh context, read-only | Fades: the map, the region and its occluders, the order against the washes, the entry budget and cost, reduced motion | 2026-09-30 | Incorporated: the base-relative wash, order-free and exact over any mix of paper, ink and red; the fade as the pose layer's opacity rule, its α from the veil chain with the ledger's 0.62 declared once on the field's root; one group map with a feathered coverage channel, drawn in paint order with covers writing none, in place of rectangles less occluders; derivatives taken in uniform control flow; no entry dropped unseen |
| Plan agent (second opinion) | Presence: the locality faces' geometry, the underlay's source and cost, keys and layers, sequencing on the one-request channel, the presenter, where the declaration lives, what the site nests, the acceptance | 2026-09-30 | Incorporated: presence beside the whole repaint (every face change reflows, checked by layout), the underlay as the prefetched before frame over the union of presence boxes and entrance rows, the exit only when underlaid, pinning, promotion at the exit's end, the enter by crossfade on its own time and ease, choices unreachable until their frames show, the gaps named, A20 |
| Plan agent (second opinion), fresh context, read-only | The claim's sheer paper: the compositing of faded, unfaded and covering rects under it, the floor's rule, the cells and their cost, the map's channels, the washes | 2026-09-30 | Incorporated: the factor evaluated per pixel in the shader from a sheer index in the map's spare bits, the rects re-listed whole and in order, every re-listed rect given its ground's entry, the floor decided per ink box at its centre with no cover drawn, washes marked the same way and dropped with their element |
| Plan agent (second opinion), fresh context, read-only | The labels: the shimmer against the strokes' own opacities, the guide's floor under motion, the groups and the cascade, covers inside a glyph's box, the uniform strokes against a drawn map, the cost | 2026-09-30 | Incorporated: the shimmer's value standing for a stroke's opacity while it runs, every shimmering stroke printed, the uniform-opacity glyphs in the coarse α, a table entry of its own for each labelled glyph with labels read only in its cells, the label map drawn on the GPU with the nearest stroke kept by depth, one stroke-group table shared with the guide |
