# The motion reels: everything they carry

The source material behind docs/UI_DELIGHT.md, gathered 2026-12-21. Each term is kept with its
meaning, in the house's words; the verdict for Taruu and where it lands live in UI_DELIGHT §4.
Ids match UI_DELIGHT (M = @bendoescareer, W = @waithowstudio, A = Appllama).

## Sources

| Source | Who | Date | What was readable |
|---|---|---|---|
| instagram.com/reel/DgtLoz2p3c7 | @bendoescareer | Dec 2026 | The caption: 19 named terms, each with a one-line rule. Hashtags: uiux, uidesign, uianimation, graphicdesign, claudecode. The author says a Claude skill that teaches all 19 is linked from the profile. |
| instagram.com/reel/DhIwKPMp4m1 | @waithowstudio | 2026-12-19 | The caption: ten micro-interactions, framed as what AI-built interfaces leave out ("working interfaces in seconds", without what makes a product feel expensive). The author offers a prompt pack by DM. |
| x.com/appllamaio/status/2133525344166834279 | @appllamaio (Appllama) | 2026-12-17 | The post sits behind an X login. The profile: "the taste layer for apps you build with AI", with an MCP server and an open skills repository. The method is read from that repository (`Appllama/appllama-skills`, MIT). |

The reels' video frames were not read: the captions are the text of both.

## M: nineteen motion terms (@bendoescareer)

| Id | Term | What it means |
|---|---|---|
| M01 | Rolling numbers | When a figure changes, only the digits that change roll; the rest stand still. |
| M02 | Staggering | A group arrives one item after another, not all at once. |
| M03 | Exaggeration | At the moment that matters, the feedback is bigger than a routine response, so the moment registers. |
| M04 | Shared element transition | An element present on both screens travels into the next one instead of vanishing and reappearing. |
| M05 | Origin awareness | Things grow out of the point that was clicked or tapped, not out of an arbitrary centre. |
| M06 | Morph | The control itself becomes its progress: a button turns into its own spinner. |
| M07 | Scroll snap | A flicked carousel always comes to rest on a whole card. |
| M08 | Squash and stretch | An element squashes on impact and stretches while it moves. |
| M09 | Rubber banding | Pulled past the end, content stretches and springs back. |
| M10 | Labour illusion | While people wait, show the work being done. |
| M11 | Doherty threshold | A response shows within 400 ms. |
| M12 | Anticipation | A small wind-up or charge before the main movement. |
| M13 | Skeleton screens | While loading, show the content's shape, not a spinning circle. |
| M14 | Fitts's law | Bigger and closer targets are faster and easier to hit. |
| M15 | Von Restorff effect | The one item that looks different is the one remembered. |
| M16 | Change blindness | A quiet change in a corner goes unseen; carry the eye to it (fly the item to the cart). |
| M17 | Interruptible motion | People can change their mind mid-animation, cancelling a press while it plays. |
| M18 | Peak-end rule | People remember an experience by its best moment and by its end. |
| M19 | Fling | A quick flick closes or commits, even if the element barely moved. |

## W: ten micro-interactions (@waithowstudio)

| Id | Name | What it is |
|---|---|---|
| W01 | Toggle squash | The switch's thumb stretches as it travels and settles at its end. |
| W02 | Hold to confirm | A destructive or final act completes only after a press is held while a fill runs. |
| W03 | Magnetic button | The button leans toward a nearby pointer. |
| W04 | Tab pill glide | The selected tab's pill slides between tabs rather than jumping. |
| W05 | Skeleton handoff | The skeleton turns into the content in place, with no cut between them. |
| W06 | Button to progress | The button that was pressed becomes the progress indicator of what it started. |
| W07 | Origin-aware menu | A menu opens out of the control that opened it. |
| W08 | Search expand | A search icon expands into the field. |
| W09 | Velocity tilt | A dragged card tilts with the speed and direction of the drag. |
| W10 | Liquid heart | The like control fills like liquid, with a small burst, when pressed. |

## A: the taste layer (Appllama)

Their published method for AI-built app screens. A means of judging motion, not a list of effects:

| Id | Law | What it says |
|---|---|---|
| A1 | Frequency gate | Decide by how often the moment is met. A hundred times a day (tabs, scroll, back): the platform's own motion only. Tens a day (press, row select): nearly invisible, under 150 ms. Occasional (sheets, menus, toasts): standard motion. Delight only at rare, first-time moments. Deleting an animation is often the strongest move. |
| A2 | Purpose in one word | Feedback, spatial continuity, state change, preventing a jarring cut, explanation or delight. If no word fits, it isn't built. Data being read never moves for style. |
| A3 | A finger is a spring | Gesture-driven motion starts from the live value, inherits the release velocity, targets where the momentum projects (so a flick commits), rubber-bands past bounds, and stays grabbable mid-flight. One spring vocabulary per app; bounce only when the gesture carried momentum. |
| A4 | Everything else is timing | Under 300 ms, a strong ease-out, never ease-in on an entrance. Press feedback lands on press-in (scale about 0.97 on buttons and cards, a highlight on list rows). Exits are faster than entrances and leave the way they came. Enter from a near scale with a fade, never from zero. Menus grow from their trigger. |
| A5 | Reduce Motion | Spatial motion collapses to cross-fades when the person asks for less motion. |
| A6 | Off the main thread | Animate transform and opacity; never animate layout (a header's height); measure at real frame rates on the slowest supported device. |

Around the motion laws the same method sets: study the best apps in the category before drawing;
optimistic state by default (taps reflect at once, reconcile in the background, roll back loudly on
failure); skeletons only where the shape is known, otherwise progressive reveal; never a
full-screen spinner for a partial update; preload the next screen on press-in; and a full-motion
review of whole flows, frame by frame, before a screen counts as done.

## How the three meet

- The two reels are vocabularies: what can move and how.
- Appllama is the gate: which of those earns its place on a given screen.
- The house rule over all of it: no overshoot on a data mark (DESIGN_TOKENS §4). A lesson that
  bounces is built only on a mark a gesture carries.
