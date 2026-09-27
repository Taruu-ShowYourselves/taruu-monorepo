# Taruu Living Consensus Canvas
## Full Implementation Specification and Claude Code Execution Guide

**Purpose:** Replace the current static local-results / proposal-card section with a living, spatial, real-time civic interface inspired by real-time diffusion UI experiments, while preserving deterministic truth, accessibility, neutrality, and reliable interaction.

**Core rule:**

> Generative rendering may shape atmosphere, composition, texture, motion, and spatial transitions.  
> It must never generate or alter factual UI content, vote counts, percentages, proposal titles, labels, controls, ranking order, or voting state.

---

# 1. Product Goal

Taruu should stop feeling like a conventional feed of civic proposals and instead feel like a navigable map of collective public attention.

The user should be able to move through:

- country
- city
- neighborhood
- issue family
- issue
- proposal
- live vote state

as one continuous visual landscape.

The screen should feel alive as activity changes, but the underlying information must remain precise and auditable.

The experience should answer four questions immediately:

1. **Where am I?**
2. **What matters here right now?**
3. **What is gaining or losing public attention?**
4. **What can I actually act on?**

---

# 2. Non-Goals

Do **not** build any of the following:

- AI-generated vote counts
- AI-generated proposal titles
- AI-generated political summaries presented as factual
- generative text inside the interface
- generated button labels
- generated charts
- generated percentages
- generated rankings
- viewpoint-dependent visual salience
- candidate or party promotion logic
- hidden persuasion scoring
- black-box prioritization
- diffusion-rendered text as the primary readable interface
- a video stream that replaces HTML interaction
- a full-screen image with invisible click zones
- a system where the diffusion model decides layout semantics

The canvas is a visualization layer, not the system of record.

---

# 3. Experience Concept

The new section is called internally:

**Living Consensus Canvas**

Suggested public-facing language can remain simpler, such as:

- "מה קורה עכשיו"
- "מפת הנושאים"
- "מפת הקונצנזוס"
- "המרחב הציבורי"

Do not lock product copy during the engineering phase.

## 3.1 Mental model

Instead of:

```text
City
  -> ranked cards
      -> proposal
```

use:

```text
Country
  -> City landscape
      -> topic clusters
          -> active issues
              -> proposal
                  -> vote
```

The user navigates a civic field, not a list.

## 3.2 Example behavior

On Bat Yam:

- Housing, transport, safety, environment, public space, education appear as spatial clusters.
- Cluster size reflects a transparent metric such as recent verified participation or number of active issues.
- Cluster motion reflects current activity velocity.
- Cluster position should remain mostly stable between sessions to maintain spatial memory.
- New issues appear gently rather than reshuffling the whole screen.
- Selecting "Housing" focuses the field and reveals related issues.
- Selecting an issue expands a deterministic proposal card in HTML.
- Voting happens in a normal deterministic component.
- After voting, the canvas updates using the new aggregate state.

---

# 4. UX Principles

## 4.1 Deterministic truth over generative beauty

All factual content must be DOM-rendered.

The canvas may render:

- abstract topology
- city outlines
- geographic texture
- connection lines
- ambient gradients
- subtle architectural references
- heat / activity patterns
- depth
- transition effects
- topic "territories"
- motion fields

The DOM must render:

- city names
- neighborhood names
- issue titles
- proposal titles
- vote percentages
- participant counts
- verification state
- filters
- tabs
- accessibility text
- buttons
- calls to action

## 4.2 Spatial memory

A topic should not randomly move to another side of the screen every refresh.

Use stable seeded layout.

Seed examples:

```ts
seed = hash(`${scopeType}:${scopeId}:${topicId}`)
```

Layout may evolve, but movement should be damped and bounded.

## 4.3 Progressive disclosure

At city level:

- show 5-9 topic clusters

At topic level:

- show 4-12 issues

At issue level:

- show 1-6 proposals

Never render dozens of full proposal cards simultaneously.

## 4.4 Calm by default

The canvas should feel alive, not chaotic.

Animation policy:

- no constant zooming
- no flashing
- no large abrupt transformations
- no movement that resembles urgency unless the data explicitly represents recent activity
- no color treatment that implies moral value

## 4.5 Neutral visual semantics

Never make "for" visually more prestigious than "against".

If green/red are used for binary vote outcomes, they must be symmetric in visual weight.

Prefer Taruu's existing neutral identity:

- white
- black
- off-white
- red accent
- muted gray
- optional secondary neutral cyan/teal only for non-political state such as live/system state

Do not map ideological position to color.

---

# 5. Recommended Technical Architecture

## 5.1 High-level architecture

```text
                        ┌─────────────────────────────┐
                        │       Taruu backend         │
                        │ proposals / votes / scopes  │
                        └──────────────┬──────────────┘
                                       │
                                normalized DTOs
                                       │
                        ┌──────────────▼──────────────┐
                        │ Civic Scene State Builder   │
                        │ deterministic + testable    │
                        └──────────────┬──────────────┘
                                       │
                               CivicSceneState
                                       │
                 ┌─────────────────────┴─────────────────────┐
                 │                                           │
        ┌────────▼────────┐                         ┌────────▼────────┐
        │ Layout Engine   │                         │ DOM UI Layer    │
        │ deterministic   │                         │ deterministic   │
        └────────┬────────┘                         └────────┬────────┘
                 │                                           │
          SceneLayout[]                                React components
                 │                                           │
        ┌────────▼────────┐                                  │
        │ Visual Renderer │                                  │
        │ Canvas/WebGL    │                                  │
        └────────┬────────┘                                  │
                 │                                           │
        optional diffusion                                   │
        enhancement                                           │
                 │                                           │
                 └──────────────────┬────────────────────────┘
                                    │
                         composited user experience
```

## 5.2 Renderer strategy

Build three renderer modes behind one interface:

```ts
type RendererMode =
  | "procedural"
  | "diffusion-local"
  | "diffusion-remote";
```

### procedural

Required production baseline.

Use Canvas/WebGL/SVG for:

- cluster blobs
- grid
- topology
- subtle texture
- animated connections
- focus transitions
- zoom transitions

This mode must be fully usable without GPU inference.

### diffusion-local

Optional self-hosted GPU renderer using a streaming diffusion implementation.

Recommended research target: StreamDiffusionV2 or StreamDiffusion.

### diffusion-remote

Optional provider-backed image-to-image streaming renderer.

This must sit behind an adapter and never become a hard dependency.

---

# 6. Current Diffusion Technology Direction

Do not begin by integrating diffusion.

First implement the complete experience using the procedural renderer.

Then add diffusion as an enhancement.

Recommended experimental stack:

## Option A: StreamDiffusionV2

Use for a self-hosted prototype.

Capabilities to evaluate:

- streaming generation
- temporal consistency
- low-latency image transformation
- GPU scaling
- continuous frame generation

Repository:
https://github.com/lht728/StreamDiffusionV2

Alternative/current lineage:
https://github.com/chenfengxu714/StreamDiffusionV2

## Option B: StreamDiffusion

Repository:
https://github.com/daydreamlive/StreamDiffusion

Useful for:

- realtime img2img
- ControlNet
- IP-Adapter
- TensorRT acceleration
- browser demo reference

## Important

The first shipping version of Living Consensus Canvas should not require diffusion.

Diffusion should be feature-flagged:

```env
NEXT_PUBLIC_LIVING_CANVAS=true
NEXT_PUBLIC_DIFFUSION_RENDERER=false
```

---

# 7. Repository Discovery Phase for Claude

Before modifying code, inspect the repository.

Claude must produce a short internal report containing:

1. framework and version
2. router architecture
3. state management
4. query/data library
5. styling system
6. component library
7. localization solution
8. current city/local results implementation
9. current API endpoints used by the section
10. current proposal and vote types
11. authentication / identity constraints
12. websocket/SSE infrastructure if any
13. analytics tooling
14. test framework
15. lint and formatting configuration

Do not introduce a new framework when an existing one already solves the problem.

Prefer repository-native conventions.

---

# 8. Suggested Module Structure

Adapt naming to the existing repository.

```text
src/
  features/
    living-consensus/
      components/
        LivingConsensusCanvas.tsx
        ConsensusViewport.tsx
        ConsensusOverlay.tsx
        ScopeBreadcrumb.tsx
        TopicLabel.tsx
        IssueLabel.tsx
        ProposalPanel.tsx
        LiveActivityIndicator.tsx
        CanvasControls.tsx
        ReducedMotionFallback.tsx

      domain/
        civic-scene.ts
        civic-node.ts
        civic-edge.ts
        scene-metrics.ts
        scene-events.ts

      state/
        build-civic-scene.ts
        living-consensus.store.ts
        selectors.ts

      layout/
        layout-engine.ts
        layout-types.ts
        seeded-position.ts
        force-layout.ts
        collision.ts
        interpolate-layout.ts

      renderer/
        renderer.ts
        procedural/
          procedural-renderer.ts
          draw-grid.ts
          draw-clusters.ts
          draw-edges.ts
          draw-activity.ts
          shaders/
        diffusion/
          diffusion-renderer.ts
          diffusion-adapter.ts
          stream-diffusion-adapter.ts
          remote-diffusion-adapter.ts

      hooks/
        use-civic-scene.ts
        use-scene-layout.ts
        use-live-civic-events.ts
        use-renderer.ts
        use-prefers-reduced-motion.ts

      api/
        queries.ts
        subscriptions.ts
        dto.ts
        adapters.ts

      telemetry/
        events.ts
        performance.ts

      tests/
        scene-builder.test.ts
        layout-engine.test.ts
        metrics.test.ts
        neutrality.test.ts
```

---

# 9. Domain Model

The UI needs its own normalized scene model.

Do not couple WebGL/canvas code directly to backend DTOs.

```ts
type CivicScope =
  | {
      type: "country";
      id: string;
      label: string;
    }
  | {
      type: "city";
      id: string;
      label: string;
      parentId: string;
    }
  | {
      type: "neighborhood";
      id: string;
      label: string;
      parentId: string;
    };

type CivicNodeType =
  | "scope"
  | "topic"
  | "issue"
  | "proposal";

type CivicNode = {
  id: string;
  type: CivicNodeType;

  scopeId: string;
  parentId?: string;

  title: string;

  metrics: {
    participants: number;
    verifiedParticipants: number;
    activity24h: number;
    activity7d: number;
    createdAt?: string;
    updatedAt: string;
  };

  visual: {
    weight: number;
    activity: number;
    stability: number;
    seed: number;
  };
};

type CivicEdge = {
  id: string;
  sourceId: string;
  targetId: string;

  type:
    | "contains"
    | "related"
    | "same-area"
    | "same-topic";

  strength: number;
};

type CivicSceneState = {
  scope: CivicScope;

  nodes: CivicNode[];
  edges: CivicEdge[];

  selectedNodeId?: string;
  focusedNodeId?: string;

  generatedAt: string;
  revision: number;
};
```

---

# 10. Metric Rules

Visual metrics must be deterministic and documented.

Do not feed raw numbers directly into visual size.

Use bounded normalized metrics.

Example:

```ts
const participationWeight =
  logNormalize(node.metrics.verifiedParticipants, min, max);

const activityWeight =
  emaNormalize(node.metrics.activity24h, historicalActivity);

const visualWeight =
  0.65 * participationWeight +
  0.35 * activityWeight;
```

These coefficients are product parameters, not AI outputs.

## 10.1 Rules for neutrality

Visual prominence must not depend on:

- political ideology
- candidate
- party
- yes/no stance
- sentiment toward public officials
- model classification of political desirability

Prominence may depend on transparent structural metrics such as:

- verified participation
- number of active proposals
- recency of verified activity
- geographic scope
- explicit user selection

If Taruu has an existing ranking formula, use it only after documenting it and ensuring the canvas does not silently introduce a second ranking system.

---

# 11. Layout Engine

Use a deterministic force-directed or hybrid radial layout.

Recommended:

- topic nodes: anchored radial/ring positions
- issues: local force clusters around topic
- proposals: appear only under focus
- selected node: temporary center-of-attention transform

## 11.1 Requirements

The layout engine must:

- produce identical initial layout for same scene + viewport
- avoid label overlap as much as possible
- preserve positions across refreshes
- interpolate rather than jump
- support RTL
- work from 320px width to ultrawide
- cap visible nodes
- support reduced motion

Interface:

```ts
type Viewport = {
  width: number;
  height: number;
  dpr: number;
};

type PositionedNode = CivicNode & {
  x: number;
  y: number;
  radius: number;
  z: number;
  opacity: number;
};

type SceneLayout = {
  nodes: PositionedNode[];
  edges: Array<CivicEdge & {
    points: Array<{ x: number; y: number }>;
  }>;
};

interface LayoutEngine {
  calculate(
    scene: CivicSceneState,
    viewport: Viewport,
    previous?: SceneLayout
  ): SceneLayout;
}
```

---

# 12. Interaction Model

## Hover

Desktop only.

Hovering a cluster:

- slightly increases outline intensity
- shows deterministic tooltip
- does not trigger diffusion request
- no layout reflow

## Click / tap topic

- update selected node immediately
- animate camera/focus in 250-450 ms
- reveal issues
- update URL
- preserve browser back behavior

Example:

```text
/local/bat-yam
/local/bat-yam/topic/housing
/local/bat-yam/issue/123
/local/bat-yam/proposal/456
```

Use existing routing if possible.

## Click / tap issue

- focus cluster
- reveal proposal summaries
- keep issue title in DOM
- do not replace current route semantics if the existing application already has canonical routes

## Proposal open

Open a deterministic side panel / bottom sheet.

Desktop:

- side panel, approximately 420-520 px

Mobile:

- bottom sheet

Panel contains:

- title
- exact source information
- proposal body / summary
- participation
- result
- verification
- voting action

No generative content is allowed inside voting controls.

---

# 13. Rendering Stack

## 13.1 Preferred baseline

Choose based on current codebase.

Preferred order:

1. PixiJS
2. Canvas 2D if visual requirements are simple
3. React Three Fiber only if actual 3D is useful

Do not add Three.js merely for novelty.

PixiJS is likely sufficient.

## 13.2 DOM overlay

Use normal React DOM over the canvas.

Suggested composition:

```tsx
<div className="relative isolate">
  <ConsensusViewport />

  <div className="pointer-events-none absolute inset-0">
    <ConsensusOverlay />
  </div>

  <div className="absolute inset-0">
    <InteractiveLabels />
  </div>

  <ProposalPanel />
</div>
```

Labels/buttons that need interaction use `pointer-events-auto`.

---

# 14. Visual Design Specification

Preserve Taruu's identity from the existing screen.

## 14.1 Background

Base:

- warm off-white
- fine structural grid
- optional subtle map geometry
- low-contrast administrative boundaries

Dark focus mode may be used for a selected proposal, but do not invert the entire application constantly.

## 14.2 Grid

The existing technical-grid aesthetic is valuable.

Suggested:

```css
background-size: 64px 64px;
```

Use lower-opacity subgrid at 8px or 16px where appropriate.

## 14.3 Cluster representation

Topic cluster:

- irregular but stable region
- 1px to 2px border
- subtle fill
- label outside or above
- numeric activity indicator optional

Do not use bubble-chart aesthetics by default.

Taruu should feel civic / cartographic / infrastructural.

## 14.4 Typography

Text remains DOM rendered.

Hebrew:

- RTL aware
- never rasterized by generative renderer
- preserve existing font if already established

## 14.5 Motion

Standard transition:

```ts
duration: 320
easing: cubic-bezier(0.22, 1, 0.36, 1)
```

Ambient motion:

- 8-20 second periods
- sub-pixel or very small displacement
- no endless bouncing

Reduced motion:

- disable ambient movement
- replace zoom animation with <= 100 ms fade
- disable diffusion streaming

---

# 15. Diffusion Integration

Diffusion is phase 2 or 3.

It receives a **visual guide frame**, never raw civic data as the sole source of truth.

## 15.1 Input pipeline

```text
SceneLayout
   ↓
render semantic guide frame
   ↓
guide image
   +
style prompt
   +
previous generated frame
   ↓
diffusion renderer
   ↓
visual background frame
   ↓
DOM overlay remains authoritative
```

## 15.2 Semantic guide frame

Generate a low-resolution visual control image from deterministic layout.

Example channels:

- topic regions
- edge paths
- city boundary
- selected region
- activity intensity

Never include rendered vote text in the guide frame.

## 15.3 Prompt template

Keep prompt fixed and style-oriented.

Example:

```text
Taruu civic information landscape,
Israeli municipal cartographic interface,
architectural planning diagram,
clean black white and warm ivory,
thin technical grid,
precise red accents,
subtle urban topology,
editorial civic design,
minimal,
stable composition,
no text,
no typography,
no numbers,
no symbols,
no flags,
no political imagery,
no people,
no logos
```

Negative prompt:

```text
text, letters, Hebrew, English, numbers,
buttons, logos, flags, politicians,
faces, propaganda posters,
photorealistic people,
distorted UI,
fake charts,
fake maps,
watermarks
```

## 15.4 Diffusion adapter

```ts
export type DiffusionFrameRequest = {
  sessionId: string;
  guideFrame: Blob;
  previousFrame?: Blob;
  width: number;
  height: number;
  strength: number;
  promptVersion: string;
};

export type DiffusionFrame = {
  image: Blob;
  generatedAt: number;
  latencyMs: number;
};

export interface DiffusionAdapter {
  connect(): Promise<void>;

  render(
    request: DiffusionFrameRequest,
    signal: AbortSignal
  ): Promise<DiffusionFrame>;

  disconnect(): Promise<void>;
}
```

## 15.5 Request policy

Do not send inference on every pointer move.

Trigger diffusion only on:

- scope transition
- topic focus
- issue focus
- major scene revision
- idle refinement

Suggested debounce:

```text
interaction frame: immediate procedural render
diffusion request: 120-250ms debounce
idle quality refinement: 800-1500ms after interaction stops
```

## 15.6 Frame blending

Never hard-replace the previous frame.

Blend:

```text
old diffusion frame
        ↓
procedural frame transition
        ↓
new diffusion frame crossfade 150-300ms
```

If inference fails, stay procedural.

---

# 16. Diffusion Service Architecture

Recommended separation:

```text
apps/web
services/diffusion-renderer
```

Potential service:

```text
Python
FastAPI
WebSocket
CUDA
PyTorch
StreamDiffusionV2
```

Protocol:

```text
Web app
  -> WebSocket
     -> scene frame
     -> render params
  <- generated frame
```

Do not send private user information to the model service.

Use anonymous render session IDs.

## API example

```json
{
  "type": "render",
  "sessionId": "abc",
  "revision": 44,
  "width": 1024,
  "height": 576,
  "strength": 0.38,
  "promptVersion": "taruu-v1"
}
```

Binary image payload should use WebSocket binary frames rather than base64.

---

# 17. Live Data

The interface should update live when meaningful civic activity changes.

Use the repository's existing realtime technology.

Preferred:

1. existing WebSocket infrastructure
2. SSE
3. polling fallback

Do not add WebSockets if the backend already has SSE.

Event model:

```ts
type CivicLiveEvent =
  | {
      type: "proposal.created";
      proposalId: string;
      scopeId: string;
    }
  | {
      type: "proposal.updated";
      proposalId: string;
      scopeId: string;
    }
  | {
      type: "vote.aggregate.updated";
      proposalId: string;
      scopeId: string;
    }
  | {
      type: "activity.updated";
      nodeId: string;
      scopeId: string;
    };
```

Batch visual updates.

Do not rerun full layout for every vote.

Suggested policy:

- aggregate numeric UI: update immediately
- visual node activity: update at maximum 2-4 Hz
- full layout recalculation: only on topology change
- diffusion refresh: maximum approximately 1 update/sec during active changes, preferably slower

---

# 18. State Management

Keep domain state separate from renderer state.

```text
server state
  -> React Query / existing query layer

civic scene state
  -> derived selectors

interaction state
  -> focusedNodeId
  -> hoveredNodeId
  -> camera state

renderer state
  -> frame refs
  -> GPU state
  -> adapter connection
```

Do not store `Blob`, canvas contexts, WebGL resources, or model connections in global application state.

---

# 19. Performance Budgets

## Initial load

Target:

- no diffusion dependency in critical path
- first deterministic canvas render: < 500 ms after data available
- interaction ready: < 1.5 s on typical modern phone
- no large model JS dependency unless canvas is in viewport

## Interaction

Target:

- procedural animation: 60 FPS desktop
- >= 45 FPS modern mobile
- pointer/tap response: < 50 ms
- route transition feedback: < 100 ms

## Diffusion

Treat as enhancement.

Target experimental budgets:

- first enhanced frame: < 1.5 s
- subsequent frame latency: ideally < 500 ms
- if > 2 s, do not present it as "real-time"
- no UI blocking

## Memory

Destroy renderer resources on unmount.

No unbounded texture caching.

---

# 20. Mobile Design

Mobile is not a shrunk desktop canvas.

## City view

Show:

- 3-6 dominant clusters
- horizontal / radial navigation
- fixed scope header
- compact live indicator

## Focused view

When selecting a topic:

- transition to focused field
- secondary clusters recede
- issue labels become touch targets

Minimum touch target:

```text
44 x 44 CSS px
```

Proposal:

- bottom sheet
- not a tiny floating card

Diffusion:

- lower resolution
- lower update frequency
- disabled on low-power / data-saver mode if detectable

---

# 21. Accessibility

Canvas content must have an equivalent semantic DOM representation.

Requirements:

- keyboard navigation
- screen reader-compatible list of visible topics/issues
- visible focus state
- `prefers-reduced-motion`
- WCAG AA contrast
- no color-only meaning
- canvas has a concise accessible description
- proposal action remains reachable without canvas

Example hidden semantic navigation:

```tsx
<nav aria-label="Active civic topics">
  <ul>
    {topics.map(topic => (
      <li key={topic.id}>
        <button onClick={() => focus(topic.id)}>
          {topic.title}
        </button>
      </li>
    ))}
  </ul>
</nav>
```

The canvas itself is visualization, not the only navigation system.

---

# 22. Trust, Neutrality, and Auditability

For Taruu this is a core product requirement.

Every visual transformation must be explainable from deterministic metrics.

Create:

```ts
type VisualExplanation = {
  nodeId: string;
  sizeReason: string;
  activityReason: string;
  positionReason: string;
};
```

In development mode expose a debug inspector.

Example:

```text
Housing
size = 0.78
  participation = 0.72
  activity = 0.89

position
  stable seed = 183721
  topic anchor = north-east

No ideological or vote-position field used.
```

Add automated tests that ensure the visual scoring input never consumes:

- vote direction
- party metadata
- candidate metadata
- political sentiment
- ideology score

unless the user explicitly filters by one of those dimensions and the design has been separately reviewed.

---

# 23. Analytics

Track interaction, not political persuasion.

Suggested events:

```text
living_canvas_viewed
living_canvas_topic_opened
living_canvas_issue_opened
living_canvas_proposal_opened
living_canvas_scope_changed
living_canvas_renderer_mode
living_canvas_render_failure
living_canvas_diffusion_latency
living_canvas_reduced_motion
```

Do not create analytics such as:

- persuasion likelihood
- ideological vulnerability
- political influence score

---

# 24. Feature Flags

Required:

```ts
livingConsensus.enabled
livingConsensus.proceduralRenderer
livingConsensus.diffusionRenderer
livingConsensus.liveUpdates
livingConsensus.debugOverlay
```

Rollout:

```text
internal
→ staging
→ 5%
→ 25%
→ 50%
→ 100%
```

Diffusion flag remains independent.

---

# 25. Error Handling

The interface must degrade gracefully.

## Diffusion unavailable

Continue procedural renderer.

No user-facing fatal error.

## Canvas/WebGL unavailable

Fallback to deterministic card/list mode.

## Live updates disconnected

Show last-known state and reconnect.

## Layout error

Fallback to stable grid layout.

## API failure

Use existing application error state.

---

# 26. Testing Strategy

## Unit tests

Test:

- metric normalization
- scene building
- stable seeded positioning
- layout bounds
- node visibility
- neutrality rules
- selection transitions
- event reducers

## Property tests

Useful invariants:

```text
same scene + same viewport = same initial layout
all visible nodes remain within padded viewport
radius remains within min/max
no NaN positions
no negative participation
vote direction cannot affect visual weight
```

## Visual regression tests

Capture:

- desktop city
- desktop selected topic
- desktop selected proposal
- mobile city
- mobile selected topic
- RTL
- reduced motion
- dark selected state if implemented

Diffusion frames should **not** be pixel-regression tested.

Test procedural guide frame instead.

## E2E

Required flows:

1. load local view
2. choose city
3. choose topic
4. choose issue
5. open proposal
6. vote using existing vote flow
7. result updates
8. back navigation restores prior scene
9. refresh preserves canonical route
10. disable WebGL -> fallback works

---

# 27. Observability

Measure:

```text
scene_build_ms
layout_ms
canvas_render_ms
fps
dropped_frames
diffusion_request_ms
diffusion_failure_rate
websocket_reconnects
texture_memory_estimate
visible_node_count
```

Do not log:

- vote secrecy-sensitive data
- private identity data
- raw generated guide frames if they can contain sensitive context

---

# 28. Security

Diffusion service must receive only visual layout information needed for rendering.

Never send:

- auth token
- email
- phone
- identity document information
- device attestation payloads
- private user profile
- individual vote history

If remote diffusion is used, pass an anonymous render request.

All voting remains through the existing authenticated backend.

Canvas interaction must never invoke vote mutations directly.

---

# 29. Implementation Phases

## Phase 0: Discovery

Claude:

- inspect repository
- identify current section
- identify DTOs and routes
- identify test/lint conventions
- propose exact files to modify

**Exit condition:** architecture note created.

---

## Phase 1: Domain + static procedural canvas

Build:

- `CivicSceneState`
- backend DTO adapters
- seeded layout
- responsive canvas
- Taruu visual grid
- topic clusters
- labels in DOM

No live data.
No diffusion.

**Exit condition:** current card section can be replaced behind a flag.

---

## Phase 2: Interaction

Build:

- topic focus
- issue focus
- proposal panel
- route synchronization
- browser history
- keyboard support
- mobile bottom sheet
- reduced motion

**Exit condition:** all core navigation works without generative rendering.

---

## Phase 3: Live activity

Build:

- realtime events
- incremental metric updates
- layout interpolation
- activity animation
- stale/reconnect behavior

**Exit condition:** active scene changes without refresh.

---

## Phase 4: Diffusion prototype

Build separate renderer service.

Add:

- semantic guide frame
- WebSocket transport
- StreamDiffusion adapter
- frame blending
- timeout/fallback
- feature flag

**Exit condition:** diffusion can be toggled on/off without altering functional behavior.

---

## Phase 5: Hardening

Add:

- load tests
- performance telemetry
- accessibility audit
- mobile optimization
- GPU failure recovery
- neutrality tests
- visual QA

---

# 30. Claude Code Working Rules

Claude must follow these rules while implementing.

## Rule 1

Do not rewrite unrelated application architecture.

## Rule 2

Do not introduce a new state management library unless required.

## Rule 3

Do not introduce `any`.

Use strict TypeScript.

## Rule 4

Domain transformations should be pure functions.

Prefer:

```ts
backend DTO
  -> adapter
  -> normalized civic scene
  -> layout
  -> renderer
```

over components that perform all transformations inline.

## Rule 5

Effects are allowed only at boundaries:

- network
- renderer lifecycle
- subscriptions
- browser APIs

## Rule 6

Make invalid state hard to represent.

Prefer discriminated unions.

## Rule 7

Do not duplicate server state into global client state unnecessarily.

## Rule 8

All renderer implementations satisfy the same interface.

## Rule 9

Procedural mode must always work.

## Rule 10

Diffusion failure must never affect voting.

## Rule 11

Do not commit generated binary frames.

## Rule 12

Run the repository's existing:

- typecheck
- lint
- unit tests
- e2e tests where applicable

after each implementation milestone.

---

# 31. Suggested Functional Core

Example scene builder:

```ts
export const buildCivicScene = (
  scope: CivicScope,
  topics: readonly TopicDto[],
  issues: readonly IssueDto[],
  proposals: readonly ProposalDto[],
): CivicSceneState => {
  const topicNodes = topics.map(toTopicNode);
  const issueNodes = issues.map(toIssueNode);
  const proposalNodes = proposals.map(toProposalNode);

  return {
    scope,
    nodes: [
      ...topicNodes,
      ...issueNodes,
      ...proposalNodes,
    ],
    edges: buildEdges({
      topics,
      issues,
      proposals,
    }),
    revision: deriveRevision({
      topics,
      issues,
      proposals,
    }),
    generatedAt: new Date().toISOString(),
  };
};
```

Keep transformations deterministic.

---

# 32. Renderer Contract

```ts
export interface CivicRenderer {
  mount(target: HTMLElement): Promise<void> | void;

  resize(viewport: Viewport): void;

  render(
    scene: CivicSceneState,
    layout: SceneLayout,
    options: {
      selectedNodeId?: string;
      hoveredNodeId?: string;
      reducedMotion: boolean;
    },
  ): void;

  destroy(): Promise<void> | void;
}
```

Diffusion is an enhancement renderer, not the core renderer contract.

Recommended composition:

```text
ProceduralRenderer
        +
DiffusionEnhancer
        +
DOM Overlay
```

rather than:

```text
DiffusionRenderer does everything
```

---

# 33. Scene Update Algorithm

On fresh server data:

```text
1. adapt backend DTOs
2. build new CivicSceneState
3. compare revision
4. if metrics-only change:
     preserve topology and positions
     animate metric deltas
5. if nodes added/removed:
     recompute affected cluster
     preserve unaffected cluster positions
6. update DOM values immediately
7. update procedural renderer
8. optionally enqueue diffusion enhancement
```

This is important.

Do not recompute the entire world after one new vote.

---

# 34. Diffusion Quality Strategy

The visual target is not photorealism.

The target is:

**editorial civic cartography + technical planning diagram + living topology**

Keep denoise strength low.

Suggested experiment range:

```text
0.20 - 0.45
```

High strength will destroy spatial stability.

Prefer consistency over creativity.

Use previous frame conditioning where supported.

---

# 35. GPU Cost Controls

Diffusion should activate only when:

- canvas is visible
- browser tab is visible
- viewport exceeds minimum
- user is not in reduced motion
- feature flag is on
- GPU quota is available

Pause inference after inactivity.

Example:

```text
active interaction: up to 2 FPS diffusion enhancement
idle: one refinement frame
background tab: 0 FPS
offscreen canvas: 0 FPS
```

The procedural canvas remains 60 FPS.

This distinction is crucial.

"Real-time UI" does not require 60 diffusion frames per second.

---

# 36. Suggested Backend Aggregation Endpoint

If current APIs make the client perform many requests, consider an aggregated read endpoint.

Example:

```http
GET /api/civic-scene?scopeType=city&scopeId=bat-yam
```

Response:

```json
{
  "scope": {
    "type": "city",
    "id": "bat-yam",
    "label": "בת ים"
  },
  "topics": [],
  "issues": [],
  "proposals": [],
  "revision": 431
}
```

Do not create this endpoint if an existing endpoint already provides an equivalent efficient payload.

---

# 37. Caching

Use:

- normal HTTP/query caching for scene data
- memoized scene derivation
- cached stable layout by scene topology revision
- temporary GPU texture cache
- no permanent diffusion image cache unless product requires it

A visual frame is ephemeral.

The source data is authoritative.

---

# 38. URL and Shareability

Every meaningful state must be shareable without the generative layer.

A copied URL should open the same:

- scope
- topic
- issue
- proposal

Diffusion frame itself does not need to be reproduced pixel-for-pixel.

This is a web product, not a video stream.

---

# 39. Debug Mode

Add dev-only debug overlay.

Toggle:

```text
?canvasDebug=1
```

Show:

- node IDs
- node bounds
- force anchors
- visual weight
- activity weight
- layout revision
- renderer FPS
- diffusion status
- inference latency
- current route
- live event count

Never enable by default in production.

---

# 40. Design QA Checklist

Before calling the feature finished:

- Does it still look like Taruu?
- Is all Hebrew crisp?
- Can every visible item be selected without relying on generated pixels?
- Does motion remain calm?
- Is the interface understandable with diffusion disabled?
- Does the same topic remain in approximately the same place?
- Is the selected proposal obviously actionable?
- Are vote counts exact?
- Are "for" and "against" represented symmetrically?
- Can the experience be navigated by keyboard?
- Does mobile feel intentionally designed?
- Does the app survive renderer failure?
- Does browser back work?
- Can the feature be disabled instantly?

---

# 41. Acceptance Criteria

The implementation is complete only when all of the following are true.

## Functional

- Existing local proposal data appears in the new canvas.
- Scope navigation works.
- Topic navigation works.
- Issue navigation works.
- Proposal opening works.
- Existing voting flow remains unchanged in semantics.
- Browser back/forward works.
- Direct URLs work.
- Live update path works or is cleanly deferred behind a documented phase.

## Visual

- Existing Taruu brand identity is preserved.
- Labels are deterministic DOM text.
- No generated text is displayed as authoritative UI.
- Layout remains stable between refreshes.

## Technical

- strict TypeScript passes
- lint passes
- tests pass
- no memory leak after mount/unmount cycles
- renderer can be disabled
- diffusion can be disabled independently
- fallback list/card mode exists

## Accessibility

- keyboard navigation works
- reduced motion works
- screen reader can access current civic nodes
- touch targets satisfy minimum size

## Neutrality

- visual prominence algorithm is documented
- ideology / stance is not an input to prominence
- automated neutrality test exists
- generated imagery contains no political figures, flags, slogans, or campaign material

---

# 42. Initial Claude Code Prompt

Give Claude Code the repository and this specification, then use the following instruction:

```text
We are replacing the current local-results / proposal-card section in Taruu
with the Living Consensus Canvas described in LIVING_CONSENSUS_CANVAS.md.

Do not begin by writing implementation code.

First inspect the repository and identify:
1. the exact current page/component tree for the section,
2. the data sources and DTOs it consumes,
3. route structure,
4. state/query libraries,
5. styling and component conventions,
6. localization and RTL implementation,
7. vote flow,
8. realtime infrastructure,
9. analytics,
10. tests, lint, typecheck, and build commands.

Then produce:
- a concise architecture report,
- a proposed file-level implementation plan,
- exact existing modules that should be reused,
- any conflicts between the repository and the specification,
- the smallest safe Phase 1 vertical slice.

Do not introduce new architectural dependencies until you have confirmed the
existing repository does not already solve the same problem.

After the plan, implement Phase 1 only:
- normalized CivicSceneState,
- DTO adapter,
- deterministic seeded layout,
- procedural canvas renderer,
- DOM topic labels,
- responsive RTL support,
- feature flag,
- tests.

Do not implement diffusion yet.

Run typecheck, lint, tests, and build.
Fix all issues introduced by the change.

At the end, report:
- files changed,
- architectural decisions,
- commands run,
- test results,
- known limitations,
- exact next task for Phase 2.
```

---

# 43. Phase 2 Claude Prompt

```text
Continue Living Consensus Canvas Phase 2.

Read the existing implementation and LIVING_CONSENSUS_CANVAS.md first.

Implement:
- topic focus,
- issue focus,
- proposal panel,
- URL synchronization,
- browser history,
- keyboard navigation,
- mobile bottom sheet,
- reduced motion,
- semantic fallback navigation.

Keep the procedural renderer authoritative for spatial rendering.
Do not implement diffusion.

Preserve existing vote flow and existing server state management.

Use pure transformations for scene state and layout.
Keep renderer effects at the boundary.

Add/update tests for:
- routing,
- focus transitions,
- browser back,
- keyboard behavior,
- reduced motion,
- mobile proposal opening.

Run typecheck, lint, tests, and build.
```

---

# 44. Phase 3 Claude Prompt

```text
Continue Living Consensus Canvas Phase 3.

Implement live scene updates using the repository's existing realtime
mechanism. Do not introduce WebSockets if SSE or another subscription
mechanism already exists.

Requirements:
- numeric aggregates update immediately,
- visual activity updates are batched,
- metric-only changes preserve node positions,
- topology changes affect only necessary clusters,
- renderer does not fully reinitialize,
- disconnect/reconnect states are handled,
- no voting mutation is performed by canvas code.

Add performance instrumentation for scene build, layout, render, FPS, and
reconnect behavior.

Run all validation commands.
```

---

# 45. Diffusion Prototype Claude Prompt

```text
Implement the optional diffusion enhancement for Living Consensus Canvas.

Important:
The existing procedural renderer and DOM overlay remain authoritative.
Diffusion must be optional and removable.

Create a separate diffusion service and a client adapter.

Use a low-resolution deterministic semantic guide frame generated from the
existing SceneLayout.

Evaluate StreamDiffusionV2 first.

The model may generate:
- background topology,
- texture,
- architectural/civic visual atmosphere,
- abstract cluster regions.

The model must not generate authoritative:
- text,
- labels,
- numbers,
- vote results,
- buttons,
- charts,
- flags,
- political imagery.

Use a fixed Taruu style prompt with explicit negative prompts for text,
numbers, flags, people, politicians, propaganda, and logos.

Requirements:
- feature flag,
- AbortController cancellation,
- request debounce,
- binary WebSocket transport,
- previous-frame conditioning when supported,
- crossfade into returned frame,
- timeout and fallback,
- no blocking interaction,
- no PII sent to inference service,
- stop inference when tab is hidden or canvas is offscreen,
- reduced-motion disables diffusion.

Implement metrics:
- request latency,
- first-frame latency,
- error rate,
- active sessions.

Do not change existing civic domain rules or voting logic.
```

---

# 46. Recommended First Milestone

The first meaningful deliverable should be:

**Bat Yam, procedural only.**

Use the exact data currently shown in the existing Bat Yam card section.

Deliver:

- the full-width living canvas
- Bat Yam as active scope
- 5-8 topic clusters
- stable deterministic layout
- live-looking but procedural motion
- DOM labels
- click a cluster
- reveal issues
- click issue
- open existing proposal data
- preserve the exact vote UI

Do not build national navigation yet if it delays this vertical slice.

Once this feels right, generalize.

---

# 47. Final Product Principle

The new interface should not be impressive because "AI generated the UI."

It should be impressive because the user can **see society organize itself**.

Diffusion is only a rendering technique.

The product is the civic state graph, spatial interaction model, deterministic
truth layer, and live transition between levels of public attention.
