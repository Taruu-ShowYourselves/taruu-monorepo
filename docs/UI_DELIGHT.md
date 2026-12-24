# Interface delight: motion and micro-interactions

Owner direction, 2026-12-21: read three sources on interface motion, find what they show,
and make Taruu's interface delightful by best practice. This document is the target. It
builds on the Uxy set (docs/DESIGN_TOKENS.md: reels 00-44, the motion tokens, the §6
behavioural rules), the desk (docs/HOME_VOTE_DESK.md), the spotlight
(docs/HOME_SPOTLIGHT.md) and the live site's tool split (docs/SITE_BENTO_LIVE.md §6), and
re-derives none of them.

## 1. Problem class and population

The class is **the felt quality of an interaction**: how a control answers a press, how a
state change carries the eye, how a live figure changes, how a wait and a run end. Every
lesson passes two gates before it is built (§3). Much of the catalogue is already held by
the house set; the work is the gaps.

| Population | Members on the home |
|---|---|
| Controls | the answer keys, the scope switch, the ground's cut chips, the "next" pill, the hero's call, the bar's menu |
| Live figures | `CountUp` (hero chambers, the ledger, bento pages), the bar's pulse, the keys' shares |
| Scenes | the spotlight ring, the hemicycle's fill sweep, the arrivals line |
| Waits | `PendingPiece`, `DeskWaiting`, the desk's casting state |

## 2. Sources

Lessons carry an id so tokens, rules and code can cite them, as the Uxy reels do.

| Ids | Source | What was read |
|---|---|---|
| M01-M19 | Instagram reel `DgtLoz2p3c7`, @bendoescareer (Dec 2026): nineteen named UI-motion terms | the caption's list, read through agent-reach (public page) |
| W01-W10 | Instagram reel `DhIwKPMp4m1`, @waithowstudio (2026-12-19): ten micro-interactions AI-built interfaces omit | the caption's list, read the same way |
| A1-A6 | X post `2133525344166834279`, @appllamaio (2026-12-17): Appllama, "the taste layer for apps you build with AI" | the post's body sits behind an X login; its method is read from the published `Appllama/appllama-skills` (MIT): `appllama-app-design-skill`, "Motion laws" and "Perceived performance" |

The reels' video frames were not read; their captions name each term and its one-line rule.

## 3. The gates (A1-A6) in house terms

Every motion is decided in this order. Passing a gate with no code is a result.

1. **Frequency (A1).** Met a hundred times a day (scroll, tab, back): the platform's own
   behaviour only. Tens a day (press, row): `motion.duration.press` / `.hover`. Occasional
   (a scope change, a menu): `.swap` / `.enter`. Delight only where a moment is rare: the
   desk offers twelve ballots a scope, so an answer is feedback, and the end of a run is
   the rare moment.
2. **Purpose (A2).** One word: feedback, continuity, state, explanation, delight. No word,
   no motion. Data the reader is reading never moves for style.
3. **A finger is a spring (A3).** Held by the spotlight: critically damped from the live
   value, the release velocity kept, the target projected so a flick commits
   (`spotlight.ts`).
4. **Everything else is timing (A4).** The house tokens: under 300 ms for controls, ease-out
   on every arrival (`motion.ease.out`, the same family as A4's curve), the press answered on
   press-in at `motion.press.scale`, exits faster than entrances, entrances from a near
   offset with a fade (never from zero), a menu from its trigger.
5. **Reduce Motion (A5).** The reduced Uxy set zeroes every duration token. CSS motion on the
   tokens lands at once; script motion reads the same tokens (`lib/motion-duration.ts`) and
   lands at once on a zero. Motion that hand-sets its own lengths (`AnimateIn`) is outside
   this and is listed in §8.
6. **Compositor first (A6).** Move with `transform`, `opacity`, `clip-path`. A box that
   changes size is the exception, and only where no sibling reflows.

The house's own rule stands over all of them: **no overshoot on a data mark**. A lesson that
needs a bounce (M08, M09, W01, W10) is built only on a mark a gesture carries, and never on a
figure, a bar or a seat.

### The canvas page's motions (docs/HOME_CANVAS_BUILD.md §4.9)

| Motion | Frequency (A1) | Purpose (A2) | Built with | Still state (A5) |
|---|---|---|---|---|
| Desk liquid merge: scrolling past the desk merges it into the ballot's briefing, and scrolling past the briefing parts it from what follows | once or twice a visit, as the reader scrolls past the desk | continuity | the board's geometry painted from the scroll position (a path, a translate, opacity), one passive rAF-throttled listener writing to refs, never React state per frame; no gesture, so no spring | merged |
| Listening: the town map and the phrases trade places | occasional: the switch; the scroll-linked enhancement is met once a visit, as the section passes | continuity | the switch is the motion; CSS scroll-driven animation on transforms and opacity behind `@supports`, never React state per frame (A6); under reduced motion the same drive as a cross-fade, nothing travelling or growing | the switch, the cue and its bar; both views reachable |
| Listening and the hero's heard strip: a category's examples take turns | while the section is in view, every 3.6s (`example-cycle.ts`, one pace for both) | explanation: more than one resident's words for one category | a timer swapping text, held by its own pause (44px, WCAG 2.2.2), by the page-wide pause and by a reader's choice; the live region is quiet while it turns | not turning; the examples listed, no pause control |
| Seam: the dark strip between the score and the people closes as it passes | once a visit | continuity | CSS scroll-driven animation on its `clip-path`, behind `@supports`; the open shape drawn in CSS, so nothing flashes before the frames | the open band with its label |
| Join: the app's notifications arrive on the lock screen | once a visit, when the phone enters the viewport | explanation | IntersectionObserver, then a transition on the motion tokens (`motion.stagger.step`, capped at `.enter`) | all four present |

## 4. Catalogue and verdicts

Verdicts: **Built** (this pass), Held (the house already does it, with where), Partial,
Declined (with the gate it fails), Open (§8).

| Id | Lesson | Verdict | Where | Purpose |
|---|---|---|---|---|
| M01 | Rolling numbers: only the changing places roll | Partial: `CountUp`'s lengths are the tokens (§5.3); a per-place roll is a trial (§8) | `CountUp` | state |
| M02 | Staggering | Held on the home: the arrivals on `motion.stagger.step`, capped at `.enter`. `AnimateIn` (explore, municipality) is off the tokens: §8 | `Arrivals` | continuity |
| M03 | Exaggeration: the answer reads larger than a routine press | **Built** §5.1: the tone opens across the key | answer keys | feedback |
| M04 | Shared element transition | Held inside the ring (one scene, faces trade); across pages: §8 | `useSpotlight` | continuity |
| M05 | Origin awareness: it grows from where it was pressed | **Built** §5.1 | answer keys | continuity |
| M06 | Morph: the button holds its own wait | **Built** §5.1: the chosen key's lamp breathes while casting; the words below name the wait (rules 27/44) | answer keys, `AfterAnswer` | feedback |
| M07 | Scroll snap: a flick rests on a whole card | Held | `settleAt`, `bento/snaps.ts` | continuity |
| M08 | Squash and stretch | Declined: no gesture on the home carries a mark that may deform | | |
| M09 | Rubber banding at an end | Held by design: the spotlight is a ring and has no end. A bounded drag added later resists past its end | `spotlight.ts` | feedback |
| M10 | Labour illusion | Rule: a wait past `motion.loader.delay` shows itself on the control and names its step | answer keys | explanation |
| M11 | Doherty threshold, under 400 ms | Held: the answer is optimistic; the press answers in 100 ms | `useDeskCast` | feedback |
| M12 | Anticipation | Declined on the home: no committing gesture; W02 is its form when one comes | | |
| M13 | Skeleton screens | Partial: `PendingPiece` holds a piece's height while it loads (rule 24). The chamber's veiled seats are a privacy veil (results open after an answer), not a loading skeleton | `RunningOrder` | continuity |
| M14 | Fitts's law | **Built** §5.1: no key is narrower than its longest word | answer keys | feedback |
| M15 | Von Restorff | Held: one loud action (policy 17), one accent (39) | `UXY_POLICY` | |
| M16 | Change blindness | Open (§8): a flight from key to chamber would compete with the sweep | | state |
| M17 | Interruptible motion | Held: state moves retarget mid-flight (transitions, the ring's spring); §5.1-5.2 keep it | | feedback |
| M18 | Peak-end rule | **Built** §5.4: a finished run names its end and points onward | the desk | delight |
| M19 | Fling | Held: `coastOf`, `settleAt` | the ring | continuity |
| W01 | Toggle squash | Declined: no switch on the home | | |
| W02 | Hold to confirm | Rule for an act that cannot be taken back (§6); not on the keys, whose answer the demo lets change | | |
| W03 | Magnetic button | Declined: it moves a target under the pointer (M14) for style (A2) | | |
| W04 | Tab pill glide | **Built** §5.2 on the scope switch. The cut chips change their words' ink with the choice, so a travelling mark would pass light ink over light chips: they keep their swap | scope switch | continuity |
| W05 | Skeleton handoff | Not applicable on the home: no loading skeleton hands off; the veil lifts in place (§5.5) | | |
| W06 | Button to progress | **Built**, as M06 | answer keys | feedback |
| W07 | Origin-aware menu | Rule (A4); the bar's menu: §8 | `navParts` | continuity |
| W08 | Search expand | Not applicable: no search on the home | | |
| W09 | Velocity tilt | Declined: it tilts cards whose text is being read (A2) | | |
| W10 | Liquid heart | Met by M03/M05: the civic answer is the key's fill; the site has no like | answer keys | delight |

## 5. Designs

### 5.1 The answer key (M03, M05, M06, M14, W06, W10)

- **Room.** The console's tracks are `1fr 1fr minmax(min-content, 0.62fr)` and the key has no
  zero least width, so every track keeps its words: for and against stay equal, abstain
  stays narrower, none narrower than its longest word. A key's label and its share wrap as
  whole items (`flex-wrap`; the share does not break), so in a narrow key the share drops
  under the label. Label over share stands under the key's least height
  (`space.14`), both in rem, so the box holds at 200 % text too.
- **Clear of the lamp.** The key pads `space.5` inline, past the lamp in its start corner.
- **The chosen face.** The key's words are printed twice: the key's own, in its ink on paper,
  and a face over them (`.keyFace`, hidden from assistive technology) in the ground's ink on
  the tone. The face opens as a circle from the press (`--press-x`, `--press-y`, written on
  pointer-down by `markPressOrigin`; a click with no pointer, `detail` 0, opens from the
  middle). Each word is one ink or the other at every frame, never a blend, so the label
  holds its contrast while the tone travels.
- **Motion.** Only the radius moves: `--key-fill`, a registered `<percentage>`, 0 % to
  150 % (past the farthest corner from any point). The centre is unregistered and lands at
  once. The face opens over `motion.duration.swap` and closes over `.hover`, faster than it
  opened; a second answer mid-fill retargets both keys. The face paints after the key's own
  words in tree order: no stacking index.
- **The wait on the key.** While a choice is casting (`data-cast="casting"`), the face's lamp
  breathes on the desk's one beat (`motion.duration.loop`, `ease.inOut`), starting only past
  `motion.loader.delay`, so a quick answer never flickers; recorded, it holds still.
- **Reduced motion.** The reduced set's zeros fill the key at once; the lamp holds still.

### 5.2 The glide (W04, M17)

- `useGlide(choice, layout)` (`apps/web/src/hooks/useGlide.ts`) keeps the mark on the
  chosen segment (`[aria-pressed="true"]`, a direct child of the group). The pure parts live
  in `lib/glide.ts`.
- **Coordinates.** The group is the segments' offset parent (`position: relative`). The
  chosen segment's offset box (`offsetLeft/Top/Width/Height`, physical) is written as
  `--glide-x`, `--glide-y`, `--glide-w`, `--glide-h`. The mark (`::before`) sits at the
  group's physical top-left and is translated by the box, so right to left needs no flip.
  A transform on a shared ancestor moves mark and segments together; a transform on one
  segment is not part of its offset box and is not followed.
- **When it travels.** A change of choice along a row travels over `motion.duration.swap`.
  A first placement, a move to another row, and a remeasure that finds a new box (the
  group or a segment resized, the fonts settled) land at once: the group is marked
  `placed`, the box written, the style flushed, then marked `ready`; only `ready` carries
  the transition. A remeasure that finds the same box does nothing, so an observer's first
  report never cuts a running glide.
- **Hand-over.** Without script, and until the first measure, the chosen segment draws its
  own lift. With `data-glide`, it yields the lift to the mark in the same frame.
- **Where.** The scope switch: its segments' words are one ink on the mark and on the
  ground. A group whose chosen segment changes its words' ink keeps an instant swap.

### 5.3 Count-ups on the tokens (M01)

- `CountUp` keeps its contract (SITE_BENTO_LIVE §6): the server prints the final figure, the
  motion gate (`useMotionAllowed`) decides, a first sight rises from zero once, and a new
  reading goes on from the figure on screen.
- Its lengths are the tokens, read at run time where the figure stands
  (`lib/motion-duration.ts`, the reader the spotlight uses too): a first sight is a
  `motion.duration.scene`; a new reading is a value changing in place, a `.swap`, so a live
  figure (the demo reads every 420 ms) settles before the next reading lands. A zero length
  prints the figure at once.
- A per-place roll is a trial (§8), not part of `CountUp`.

### 5.4 The run's end (M18)

- **Complete** (`runComplete`, `lib/vote-desk.ts`): a scope of more than one ballot, every
  one holding a given answer: one of its own options kept on the device for the demo, a
  recorded answer for the record. A choice casting, refused or unseen does not end the run;
  a single ballot has no run.
- **The end.** The after line, in the desk's polite region, adds "ענית על כל N ההצבעות." /
  "You answered all N." (`runDone`), said once when the run completes. It rises a step as it
  fades in over `motion.duration.enter` (`@starting-style`): the run ends once a scope, so it
  may arrive.
- **Onward.** The "next" pill becomes "לתמונה המלאה ↓" / "See the full picture"
  (`toGround`), a link to the ground (`#desk-ground`, `DESK_GROUND_ID`), the public's picture
  under the ballots. The ground takes focus as the landing place (`tabIndex` -1) and draws
  no ring: it is not a control. The words promise the picture, not a comparison the record
  may not hold.

### 5.5 Quiet readings

- **Shown, not announced.** The desk's polite region carries what changes on purpose: the
  answer given (`answered`), its state, the run's end. The share who answered alike
  (`agreed`) changes with every reading, so it is printed `aria-hidden`; each share stays
  available in the keys' own names.
- **The sweep is for the unveil.** A chamber's seats fill one by one across a scene when it
  is unveiled. Once painted, the chamber is marked `data-swept` and a later reading swaps
  each seat in place on the swap token; a chamber veiled again sweeps on its next unveil.

## 6. Rules for DESIGN_TOKENS §6

| Id | Rule | Held by |
|---|---|---|
| A1, A2 | A motion passes the frequency gate and names its purpose in one word, or it is not built | review; this document |
| M05, W07 | A fill or a menu grows from where it was pressed or from its trigger; a centred dialog is exempt | answer keys |
| M14 | A target is never narrower than its longest word; words break between words, never inside one | answer keys; the 1.7 x fixture |
| M03 | A control that changes ink under a moving fill prints its words twice, one per ink, so no frame blends them | answer keys |
| M17 | A running move can be taken back: state moves retarget mid-flight; keyframes are for loops | product motion |
| M06, M10 | A wait past the loader's delay shows on the control that started it | answer keys |
| W04 | A segmented control's chosen mark glides along a row and lands at once across rows; without script the segment draws its own | `useGlide` |
| M18 | A run of tasks has an end that names itself and points onward | the desk |
| — | A figure that changes with every reading is shown, not announced; a live region carries only what changes on purpose | the desk |
| W02 | An act that cannot be taken back asks a hold, not a second dialog | open: no such act on the web yet |

## 7. Acceptance

- Unit (vitest, node): `pressOrigin` / `pressOriginVars` (`lib/press-origin.test.ts`);
  `glideBoxOf`, `glideVars`, `sameBox`, `glidesTo` (`lib/glide.test.ts`); `parseDuration`
  (`lib/motion-duration.test.ts`); `runComplete` (`lib/vote-desk.test.ts`).
- The Uxy guard passes with no new baseline entry; `lint` and `typecheck` pass.
- In the browser at 1440 x 900 and 390 x 844, right to left:
  - after an answer, no key breaks a word, and the keys' boxes keep their size;
  - the tone opens from the press point and its centre does not travel; a keyboard press
    opens from the middle; the key let go closes faster than the new one opens;
  - the scope switch's mark travels between the scopes and lands at once on a resize;
  - the last answer of a scope names the end and its pill lands on the ground with focus;
  - with Reduce Motion on, each of these lands at once.

## 8. Open questions

- A per-place roll for live figures (M01): NumberFlow (`@number-flow/react`, MIT) is the
  strongest library, but its documentation excludes right-to-left locales. A trial behind
  `CountUp` would hold the figure in an isolated left-to-right slot with the Hebrew outside
  it, take token timings for spin, transform and opacity, keep a reserved width, and pass
  delayed hydration, Strict Mode, `null` to a number, a reading mid-roll, and the gate
  closing.
- `AnimateIn` (explore, municipality) staggers 60 ms uncapped over 500 ms on its own curve
  and reads Reduce Motion once: move it onto `motion.stagger.step` / `.cap`, `.enter` and
  `ease.out`, behind `useMotionAllowed`.
- Shared elements across pages (M04): React's `<ViewTransition>` behind Next's flag, or none
  until it is stable?
- A flight from the pressed key to its seat in the chamber (M16)?
- Hold to confirm (W02): which web act first needs it (a paid vote, erasing identity)?
- The bar's menu (W07): does it open from its trigger?
- The ground's cut bars change `inline-size` (A6): move them to `scaleX` from the start edge?

## 9. Sequencing

1. This document, and its rows in DESIGN_TOKENS §1 and §6.
2. The answer key (§5.1), the glide (§5.2), the count-ups' lengths (§5.3), the run's end
   (§5.4), quiet readings (§5.5).
3. Browser pass at both widths, with and without Reduce Motion.
4. The open questions in §8, each a decision before code.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|---|---|---|---|
| codex (codex-cli 0.173.0, gpt-6-astra, high) | verdicts, the gates, §5 designs, the NumberFlow choice, the run's completion, accessibility | 2026-12-21 | incorporated |
