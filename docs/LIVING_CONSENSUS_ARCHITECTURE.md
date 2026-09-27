# Living Consensus Canvas — Architecture Note (Phase 0)

Companion to [LIVING_CONSENSUS_CANVAS.md](./LIVING_CONSENSUS_CANVAS.md). That
document is the product specification; this one maps it onto the repository
as it exists, names the conflicts, and fixes the Phase 1 slice.

## 1. Repository facts

| # | Concern | What the repo uses |
|---|---------|--------------------|
| 1 | Framework | Next.js 15.5 (App Router), React 19, deployed as an OpenNext Cloudflare Worker |
| 2 | Routing | `app/[locale]/…`; `he` is the root edition, `en` under `/en`. Canonical civic routes: `/municipality/[slug]` (slug = Hebrew name), `/votes/[id]` |
| 3 | State | Local React state; `zustand` is installed but the homepage desks do not use it |
| 4 | Server data | Server components + request-memoised reads in `src/server/read/*` (`react` `cache`); client re-polls `/api/votes` every 30 s |
| 5 | Styling | CSS Modules + design tokens (`var(--…)`), press components under `components/press` |
| 6 | Components | Repo-native press kit (`NewsButton`, desks, docks); MUI/Radix for isolated widgets |
| 7 | Localisation | `Locale = 'he' \| 'en'`, per-component `COPY` records, RTL-first |
| 8 | Section being replaced | Homepage `DeskTabs` → local panel → `ConsensusDesk` (server) → `ConsensusDeskClient` → `DeskStream` of `DeskTopicRow` cards + `MunicipalityDock` scope dial |
| 9 | Its data | `activeVotesWithOptions()` (one ledger read shared by both desks) + `municipalityCivicStats()` + `activeVoteCardArt()` |
| 10 | Types | `Vote`, `VoteOption`, `VoteSource` (`lib/supabase/types`), `DeskTopic` (`sections/DeskTopicRow`) via `toDeskTopic` |
| 11 | Identity | Custom Google OAuth + JWT session; votes cast only through `POST /api/votes/[id]/participate` |
| 12 | Realtime | Supabase Realtime on `vote_options` (`hooks/useLiveTallies`) + 30 s polling |
| 13 | Analytics | GA4 via `gtag`, production only (`app/[locale]/layout.tsx`) |
| 14 | Tests | Vitest (unit, `*.test.ts` beside source), Playwright (`tests/e2e`) |
| 15 | Lint / types | ESLint flat config, `tsc --noEmit` strict |

Rendering libraries present: `gsap`, `animejs`, `framer-motion`. No PixiJS,
Three.js or d3.

## 2. Mapping the spec's hierarchy onto the ledger

The spec's hierarchy is country → city → neighbourhood → topic → issue →
proposal → vote. The ledger holds fewer levels:

| Spec level | Repository entity | Notes |
|------------|------------------|-------|
| country | the network | `MUNICIPALITY_GEO` |
| city | `votes.municipality_id` | Hebrew municipality name; `KNESSET_SCOPE` is the national desk and stays out of the local canvas |
| neighbourhood | — | No data. Deferred. |
| topic (cluster) | `votes.category` | See §3 |
| issue | `votes` row | A civic topic under vote |
| proposal | the same `votes` row, opened | Proposal panel = the vote, its options and its existing ballot flow |
| vote | `vote_options` + `/api/votes/[id]/participate` | Unchanged |

Issue and proposal collapse into one entity: a published topic is the thing
residents vote on. The canvas therefore has three interactive levels (scope,
category cluster, vote) plus the proposal panel.

## 3. The category layer

The clusters need a category per vote. The taxonomy already exists upstream:
`discovery.topics.category` — `safety`, `infrastructure`, `governance`,
`sanitation`, `traffic`, `education`, `green_space`, `budget`, `housing`,
`culture`, `other` — assigned by the discovery pipeline that publishes
`votes`. The public ledger does not carry it, and the web app does not read
`discovery`.

Decision: **`votes.category` becomes a nullable, check-constrained column on
the public ledger, written at publish time.**

- The taxonomy lives once, in `@sync/shared` (`CIVIC_CATEGORIES`, with Hebrew
  and English labels). The migration's check constraint lists the same
  values; a unit test asserts the two agree.
- Schema and data are separate steps. The migration adds the column only.
  The backfill is an audited script that joins
  `discovery.topics` on **municipality + title**
  (`discovery.municipalities.name_he = votes.municipality_id`,
  `topics.municipality_slug = municipalities.slug`,
  `topics.title_he = votes.title`) and writes only votes whose matches agree
  on one category. Measured on the production snapshot: 2,375 matched,
  0 conflicting; the 19 unmatched municipal votes stay `null`.
- `POST /api/ingest/topics` accepts an optional `category`, validates it
  against `CIVIC_CATEGORIES`, persists it on create, and on a deduplicated
  retry fills a `null` category without overwriting a set one.
- `null` is rendered as its own "uncategorised" group, distinct from the real
  `other` category. The canvas never guesses a category.
- No index until a query needs one: the scene reads all active votes of a
  scope and groups in memory.

Rejected: a read-time join into `discovery` from the web worker — it couples
the public read path to the pipeline schema and repeats the publisher's
classification on every render.

## 3a. Public read contract

`activeVotesWithOptions()` is not reused as-is: it uses the privileged
client, filters on status only, ignores moderation (`hidden_at`), is subject
to the PostgREST row cap (1,000; production has more active rows than that
when the ledger is live), and turns failures into an empty list.

The canvas reads through `server/read/civic-scene.ts`:

- visibility: `status = 'active'` and `hidden_at is null`, municipal scopes
  only (`KNESSET_SCOPE` excluded);
- completeness: paged with `range()` until a short page, so counts are exact;
- failure: `ResultAsync<CivicSceneInput, AppError>`; the component renders an
  explicit unavailable state, never an empty canvas that claims "nothing is
  open";
- payload: the server sends the client only the fields the scene needs
  (id, title, municipality, category, heat, participant count, end date) —
  descriptions and options stay on `/votes/[id]`.

## 4. Prominence (visual weight)

The desk already ranks by heat: `hotnessOf(comments, reactions)` in
`@sync/shared`, `100·e / (e + 400)` with `e = 3·comments + reactions`. It is
bounded, structural and stance-free. **The canvas keeps that ordering and
introduces no new ranking.**

| Quantity | Definition | Used for |
|----------|------------|----------|
| vote order | `hotnessOf` desc, then `end_date` asc, then `id` | order within a cluster (same order `/feed` prints) |
| vote weight | `heat / 100` | node size inside a focused cluster |
| cluster size | `logScale(openCount, R) = min(1, log1p(n) / log1p(R))` | region radius |
| cluster order | open count desc, then category key | which clusters are shown, and label priority |

`logScale` is absolute, not scope-relative: adding a vote to one cluster
never resizes another, and the log keeps a 2-topic group and a 40-topic
group visibly different. `R` and the radius bounds live in
`lib/living-consensus/params.ts`.

Inside a region, each open topic is drawn as one dot on a golden-angle
spiral, hottest nearest the centre, dot size from `heat`. The dots carry no
text; the topics themselves are the DOM list the region opens.

Participation (`participant_count`) is displayed, not weighted, until the
product decides to change the ranking; that change would be made in the
shared ranking, once, for every surface. `updated_at` / `fetched_at` are not
treated as activity signals.

Neutrality is enforced on the whole pipeline, not a single function. The
property test builds scenes, then varies option tallies at a fixed total,
option labels, and the split of reaction kinds at a fixed total, and asserts
identical cluster membership, weights, visibility, order and positions.

## 5. Layout

Pure function `layoutScene(scene, viewport, { direction, labelOf, previous, hub }) → SceneLayout`.

- Clusters: at most 8 regions per scope on a wide field and 6 on a field
  narrower than 600 px (spec §20). When groups exceed the cap, the field shows
  the top `cap − 1` by cluster order plus an overflow region ("more topics");
  overflow is a navigation affordance that lists every omitted cluster and
  vote, never merged into `other`.
- Hub: the scope's name and open count sit at the field's centre as DOM text,
  answering "where am I" first. The layout treats the hub as an immovable
  obstacle, so no region or label covers it.
- Anchors: each category has a stable angle from
  `hash32("${scopeId}:${category}")`, so a category keeps its side of the
  field as other clusters come and go. Ties break on the category key.
- Placement: ring at `anchor angle`, radius from `saturate(openCount)`, then
  a fixed-iteration separation pass over **label-aware bounds** (region circle
  ∪ label box measured from the label's character count and the type scale),
  clamped to the padded viewport, down to 320 px wide.
- Stability: when membership changes, each surviving cluster may move at most
  `maxShift` from its previous position (previous layout is an input).
- RTL: x mirrored for `he`.
- Output is NaN-free and bounded; a layout exception falls back to a stable
  grid.

## 6. Rendering

- `CivicRenderer` interface as spec §32.
- **Canvas 2D procedural renderer**, no new dependency. The static grid is
  CSS (it never changes, so it is never redrawn). The canvas draws the
  cluster regions (seeded irregular polygons, 1–2 px ink stroke, low-alpha
  fill), hairline edges to the scope centre, and a slow activity pulse.
- Frame: the field is the desk's one-screen frame — the same height calc
  the card river uses (screen minus top air, tab bar and the measured
  municipality dock) — and is measured once on mount and then by
  `ResizeObserver`, so it lays out even in a background tab.
- Budget: backing store capped at DPR 2 and 2.5 MP; the loop pauses when the
  canvas is offscreen (`IntersectionObserver`), the tab is hidden, or the
  local desk panel is inactive (`useDeskPanelActive`). Profiled on a
  mid-range phone profile in Phase 1.
- All text, numbers and controls are DOM: each cluster is a `<button>`
  positioned from the layout; the open cluster lists its votes as ordinary
  `<a href="/votes/[id]">` links, keyboard-reachable, in the order of §4.
- Fallback: if canvas is unavailable or the renderer throws, the same DOM
  renders as a plain grouped list — every vote still reachable.
- Reduced motion: no pulse, transitions ≤ 100 ms fades.
- Resources released on unmount.

## 6a. Shareable state

Spec §38: a copied link reopens the same view. The field carries three query
parameters, owned by `lib/living-consensus/url-state.ts`:

| Parameter | Value | Validation |
|-----------|-------|------------|
| `scope` | municipality id (Hebrew name, URL-encoded) | must be a scope with open topics, else ignored |
| `topic` | region key: a `CivicCategory`, `uncategorised` or `overflow` | ignored when unknown or when `scope` is absent |
| `vote` | the proposal open in the topic dialog (UUID) | ignored when not a UUID or when `scope` is absent; a vote that is not open and public simply does not open |

On mount a valid link takes precedence over the stored locality. The field
writes the URL with `history.replaceState` only after the reader acts (choosing
a scope, opening or closing a group), so an untouched homepage keeps a clean
address and the page stays statically cacheable. Unrelated parameters survive
every write. No visual frame is encoded.

History follows `historyModeFor`: opening a group or a proposal pushes an
entry, so browser back closes the innermost open thing; switching scope and
moving between groups or proposals replace the current entry. Closing exactly
what the last push opened (Close, Escape) steps back instead of rewriting, so
no duplicate entry is left for Back to walk through. `popstate` re-reads the
URL and applies it; after a step the reader took with the browser the push
record is cleared, and closes then replace.

## 6b. Keyboard and focus

Region buttons are native `<button>`s in a list ordered by prominence, so Tab
order equals visual priority. Inside the list, ↑/↓ move between regions
(wrapping) and Home/End jump to the ends. Opening a group from the field moves
focus to the panel heading (`tabIndex=-1`); closing it (button, Escape) returns
focus to the region that opened it. A group restored from a link or from
history never takes focus. Focus rings use `:focus-visible` only.

## 6c. Opening a topic in place

A topic row in the open group is a real link to `/votes/<id>` and stays one:
modified clicks (new tab, new window) and no-JS readers follow it. A plain
click fetches `GET /api/civic-scene/topic/<id>` - one open, public vote mapped
by the desks' own `toDeskTopic` (options, source, plate) into a `DeskEntry` -
and opens the desks' `TopicDialog` over the field, with its participation flow
unchanged. The route answers 404 for a topic that is not open and public and
400 for a malformed id; any failed read lets the click continue to the page.
The dialog is loaded lazily on first open, as `DeskStream` loads it. Escape
inside the dialog closes the dialog only; the group behind it stays open (the
field hears Escape in the capture phase, before the dialog removes itself, and
ignores keys that land inside a dialog).

On phones `TopicDialog` is a near-full-screen sheet shared with the desks.
Whether it becomes a bottom-anchored sheet on both surfaces is an open design
question (§20 asks for a bottom sheet, not a floating card).

## 6d. Live layer

Spec §17 and Phase 3, behind its own gate `LIVING_CONSENSUS_LIVE` (requires
the field gate). Both halves run only while the field is watched: in view,
tab visible, desk panel active.

**Recent activity.** The only realtime feed is Supabase Realtime on
`vote_options` (published by migration `20260728000003`, replica identity
full). `useCivicLive` subscribes to the scene's own votes on one channel, the
ids split by `chunkIds` so every `in` filter stays under both Supabase's
100-value cap and a character budget (`LIVE.filterMaxChars`). The realtime
server refuses long filters well before the value cap - against realtime
v2.135, 70 UUIDs subscribe and 75 fail - and reports that as a
`postgres_changes` system error after `SUBSCRIBED`, so the hook treats a system
error as a failed connection. Every change passes through `toLiveEvent`, which
keeps only the vote id: the event is the same whichever option was chosen and
however many chose it. Activity per region jumps to full on an event and
halves every `LIVE.activityHalfLifeMs`; a burst reads the same as one event,
so the pulse carries no volume. The renderer draws it as a red ring
travelling out as it fades (still, fading only, under reduced motion),
published at no more than 4 Hz. Activity never changes a region's size, order
or place. An update is "recent activity" - a ballot cast or changed - not
proof of a new participant.

Stripping counts protects the scene, not the transport: the browser still
receives the `vote_options` row, as it already may read it under RLS.

**Scene refresh.** Membership, participation counts, closes and moderation
have no event the anonymous client can receive (`votes` is not published, and
RLS hides a vote the moment it stops being active). `useSceneRefresh` re-reads
`/api/civic-scene`: on a slow safety cadence while watched, on return to the
tab, and after a reconnect. One request is in flight at a time, a requested
read waits out a quiet period and never lands inside the edge-cache window of
the last read, a response for a scope the reader has left is dropped, and a
failed read keeps the last known scene. The endpoint's cache is
`s-maxage=30, stale-while-revalidate=30`, so a refreshed scene is at most about
a minute old, and a close or new topic reaches a watched field within about
two minutes. Layout re-runs on every read, deterministically, bounded by
`maxShift`, and is reached by moving (§6e).

**Connection.** A channel that errors, times out, closes or has its filter
refused is removed and rebuilt with doubling backoff (`LIVE.reconnect*`). The
corner status reads live, connecting, or reconnecting with the last known
field kept; transport health is reported separately from scene freshness.

## 6e. Layout motion

`lib/living-consensus/motion.ts`. One curve and one duration: `MOTION.easingPoints`
(cubic-bezier control points) and `MOTION.transitionMs`. The canvas evaluates
the curve with `cubicBezier`; the DOM receives it as `--lc-move-ease` and
`--lc-move-ms` on the field, derived from the same constants.

`shouldAnimate` makes the one decision both surfaces follow: a new layout is
reached by moving only inside the same view - same scope, same viewport, same
direction, neither end the grid fallback, and no reduced-motion preference. A
first paint, a resize, a scope switch or a change of direction snaps. The
renderer tweens from whatever it last drew, so a change arriving mid-move
continues from where the regions are; re-renders for hover, selection and
activity keep a move in progress. `interpolateLayout` matches regions by key;
the destination decides what exists. The DOM region boxes carry a CSS
transition only while `data-moving` is set, so labels and hit targets travel
with the shapes they name.

## 6f. Generated frame (real-time diffusion)

Spec §15-16. A one-step, sketch-conditioned image model paints the whole desk
continuously; the procedural canvas and the DOM stay authoritative above it.

**Model.** SDXS-512-DreamShaper (328M-parameter one-step UNet, tiny
autoencoder, openrail++) with its sketch ControlNet
`IDKiro/sdxs-512-dreamshaper-sketch`: black strokes on white in, one step,
guidance 0. SDXS is distilled for its final timestep only, so structure comes
from the ControlNet generating from noise, never from partial-noise img2img.
The prompt is style-only and versioned (`config.PROMPTS`, current `taruu-v2`,
topographic survey map); every frame carries its prompt version.

**Guide sketch** (`lib/living-consensus/guide.ts`). The whole desk in desk
coordinates, at `DIFFUSION.guideWidth` and the desk's aspect on the 8-px latent
grid, in three layers:

| Layer | Drawn from | Strokes |
|-------|-----------|---------|
| Structure | layout mid-tween, breathing, selection, live activity | outlines, spokes, heavier selected outline, settling activity ring |
| Data | `regionData(votes)` - heat only | one mark per open topic (sunflower spiral, radius from the topic's heat, capped at `marksMax`); `contourCount(mean heat)` relief rings inside the outline |
| Interface | every element marked `data-guide-chrome` | `frame` → rectangle (hub, open panel, dock); `rule` → underline (region labels, panel rows) |

Neutrality holds as in §4: heat and open-topic count are the only data inputs;
participation and anything a ballot carries never reach the sketch
(`guide.test.ts`). Live activity reaches the sketch only as the settling
ring (§6d); it never changes geometry that carries order or size. No text or
numbers are drawn; every word stays DOM. Any
new interface element joins the frame by carrying `data-guide-chrome` - the
sketch has no list of components.

**Stream** (`useDiffusionStream`). Binary WebSocket, `[u32 BE header length]
[JSON header][image bytes]` both ways (`frame-protocol.ts`, `protocol.py`).
Self-paced: up to `DIFFUSION.maxInFlight` guides in flight; the service keeps
one waiting request per connection and answers a replaced one with
`dropped`, so the client never waits on a frame that will not come. Temporal
coherence: the prompt embedding is computed once, and the starting noise is
`cos(2πφ)·n₀ + sin(2πφ)·n₁` for fixed n₀, n₁ - a unit Gaussian for every φ - with
φ = t / `driftPeriodS`, so texture drifts while the sketch holds structure.
Reduced motion freezes φ and refines at most every `idleRefineMs`. Each frame
crossfades in over `crossfadeMs`.

**Display.** One canvas under the entire desk. While streaming, the field
drops its paper and grid, and the hub, panel and dock turn to a paper wash
(`--lc-surface-over-diffusion`) with a light backdrop blur; the procedural
ink stays at `proceduralOverlayAlpha`. Any failure or no URL leaves the
procedural desk exactly as without the layer.

**Service** (`services/diffusion-renderer`, Python 3.12, uv, FastAPI). One
model per process, one render at a time on the device, origin allowlist
(`DIFFUSION_ALLOWED_ORIGINS`), 2 MB message cap, guide side cap. Measured on
Apple M2 Pro (MPS, fp16): about 110-120 ms per render in isolation, 4 fps
end-to-end in the page. CoreML is the known path to higher rates on Apple
Silicon; a hosted GPU is the production path.

## 6g. Front-page compositions

The same public read set as a newspaper front page instead of a field of
groups: the scope's open topics in order of **pressure**, the most pressing
largest. Built on the desks' own vocabulary - lead, feature, brief and index
weights (`deskBento.ts`), the heat badge, the TopicDialog opened in place, the
municipality dock and the edition tabs.

**Pressure** (`lib/living-consensus/pressure.ts`). A normalised mix of two
structural facts, each 0-1: heat (the desk's `hotnessOf`, /100) and urgency,
which is 1 at the ballot's close and halves every `PRESSURE.urgencyHalfLifeHours`
before it. Weights live in `PRESSURE`. Ties fall back to desk order, so the
running order is total. Live activity is ballot timing, so under §4 it may
pulse a story (its top rule flushes red and fades) but never reorders the page;
participation is printed, never weighted. `pressure.test.ts` asserts both.

**Compositions** (`lib/living-consensus/front-page.ts`), pure functions from
the running order to blocks of stories; geometry is CSS grid:

| Composition | Blocks | Rule |
|-------------|--------|------|
| `broadsheet` | lead · features · briefs · index | tier sizes in `FRONT.broadsheet`; the lead prints its standfirst and card art |
| `columns` | today · week · later | a story files under the first horizon in `FRONT.columnHorizonsHours` its ballot closes within; the first story of a column is a feature, the next `FRONT.columnStories` briefs, the rest index |
| `collage` | collage · index | headlines only; type step `floor(log2(rank + 1))`, so step k holds 2^k stories, capped at `FRONT.collageSteps`; the first `FRONT.collageMax` are set |

Every composition prints every open topic exactly once and keeps pressure
order inside each block (`front-page.test.ts`). Re-ranking as heat and the
clock move animates each story to its new place (shared layout, respecting
reduced motion). The server renders from its own clock (`renderedAt`); the
client adopts it for hydration and advances every `FRONT.clockMs`.

**Generated frame.** The page has no field, so its sketch is interface only
(`drawSurfaceGuide`): every story is a `frame` whose `data-guide-pressure`
shades it with diagonal hatching, up to `DIFFUSION.hatchMax` lines - the
engraver's tone for how pressing it is. Index lines, the masthead rule and the
dock join as before. Meta prints on one line at every weight, so participation
text can never change a story's footprint in the sketch.

**Preview.** `/front/{broadsheet|columns|collage}` renders one composition in
the homepage's slot (masthead, tabbed desk with the national edition),
`noindex`, behind `LIVING_CONSENSUS_ENABLED`.

## 7. Module layout

```
packages/shared/src/constants/civic-categories.ts   taxonomy + labels (shared with ingest)
apps/web/src/lib/living-consensus/                  pure core, no React, no DB types
  domain.ts        SceneVote (readonly input contract), CivicScope, CivicNode, CivicSceneState
  params.ts        caps, K, radii, maxShift
  metrics.ts       saturate, voteOrder, clusterOrder
  build-scene.ts   SceneVote[] → CivicSceneState
  seed.ts          hash32, seeded rng
  layout.ts        layoutScene
  explain.ts       VisualExplanation per node
  *.test.ts
apps/web/src/server/read/civic-scene.ts             public read contract (§3a) → SceneVote[]
apps/web/src/components/press/sections/living-consensus/
  LivingConsensusDesk.tsx      server: read → scene payload
  LivingConsensusField.tsx     client: viewport, DOM overlay, focus state, list fallback
  procedural-renderer.ts       CivicRenderer (Canvas 2D)
  LivingConsensus.module.css
apps/web/src/lib/features/living-consensus.ts       rollout gate
supabase/migrations/…_votes_category.sql            schema only
scripts/backfill-vote-category.sql                  audited backfill
```

The core depends only on `SceneVote`; database rows are adapted in
`civic-scene.ts`, never inside the core or the press components.

## 8. Flags and rollout

| Flag | Env | Default |
|------|-----|---------|
| `livingConsensus.enabled` | `LIVING_CONSENSUS_ENABLED` | off |
| `livingConsensus.debugOverlay` | `?canvasDebug=1`, non-production only | off |
| `livingConsensus.liveUpdates` | `LIVING_CONSENSUS_LIVE` (requires `enabled`) | off |
| `livingConsensus.diffusionRenderer` | `LIVING_CONSENSUS_DIFFUSION_URL` (`ws://` or `wss://`; requires `enabled`) | unset |

The debug overlay shows, beside the layout explanation, sampled once a second
while open: the renderer's draw time (moving average and worst frame, from
`CivicRenderer.metrics`), the live feed's status and event rate, and the age
of the last successful scene read with read and failure counts, and the
generated frame's status, frame rate and last render time
(`lib/living-consensus/debug.ts`). Nothing is pushed per event or per frame.

The flag gates only `DeskTabs.localPanel`; the section's landmarks and the
national panel are untouched. Off → the existing `ConsensusDesk`.

The homepage keeps its 60 s ISR. The reader's locality is restored on the
client (as `ConsensusDeskClient` does today); reading the locality cookie on
the server would make the route dynamic. The server renders the scene for
every municipality with open votes (compact payload, §3a) and the client
selects the scope.

Rollback: set the variable to `false` and redeploy (or purge the ISR cache);
an environment change is not live until the worker's next deploy and the
cached page's next revalidation, so the effective kill-switch latency is one
deploy plus ≤ 60 s.

## 9. Phase 1 slice

Deliver behind the flag, homepage local panel:

1. `CIVIC_CATEGORIES` in `@sync/shared`; schema migration; audited backfill
   script; ingest accepts `category`; `Vote` type updated.
2. `server/read/civic-scene.ts` (§3a).
3. Pure core (§7) with unit and property tests: determinism, bounds at
   320 px–ultrawide, radius range, no NaN, stable anchors, bounded shift,
   full-pipeline neutrality.
4. Client field: procedural renderer, DOM cluster buttons with open counts,
   an opened cluster's votes as links to `/votes/[id]`, scope switching via
   the existing `MunicipalityDock`, list fallback, reduced motion.
5. Typecheck, lint, unit tests, build.

Phase 2 adds the in-place proposal panel, URL state, keyboard focus model
and the mobile bottom sheet; Phase 3 wires `useLiveTallies` and
interpolation.

## 10. Rollout dependencies

- The `votes.category` migration must be applied to production before the
  flag is turned on there. Repository migrations do not currently replay
  from zero (`0052` references the `discovery` schema created outside the
  repo; production carries two migrations absent from `supabase/migrations`)
  — reconciling that is a precondition for a clean `db push`.
- The publisher must write `category` on publish.

## Second-opinion log

| Reviewer | Scope | Date | Outcome |
|----------|-------|------|---------|
| Codex (codex-cli 0.154) | Architecture note vs spec and repository: category layer, read contract, prominence, renderer, placement, rollout | 2026-09-27 | Incorporated |
| Codex (codex-cli 0.154) | Live layer: realtime source, neutrality of activity, refresh policy, connection handling, migration deferral | 2026-09-27 | Incorporated |
| Codex (codex-cli 0.154) | Diffusion layer: guide sketch as sole civic channel, neutrality of sketch inputs, stream lifecycle, service admission and device ownership, performance path | 2026-09-27 | Incorporated |
