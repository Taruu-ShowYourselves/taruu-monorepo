# Real-time diffusion UI

Taruu's homepage as one canvas with nothing else in the document: web components
composed from the site's copy modules and design tokens, laid out by a real
layout engine, every pixel painted by a diffusion model in real time. The
specification is `docs/REAL_TIME_DIFFUSION_UI.md`; the design language is
`DESIGN.md` here.

## Layers

`src/tokens` (the site's tokens read at the model's zoom) → `src/text` (bidi,
line breaking, measure) → `src/layout` (flexbox over an element tree) →
`src/components` (primitives, the civic components) → `src/paint` (the guide
sketch) → `src/pages` (the homepage) → `src/runtime` (frame plan, presenter,
scroll, hit-test, URL, data). A layer imports only from below; lint holds it.

## Running it

The renderer (`services/diffusion-renderer`) must be up and allow this origin:

```bash
DIFFUSION_MAX_SIDE=1536 DIFFUSION_ALLOWED_ORIGINS=http://localhost:3200 \
  .venv/bin/python -m diffusion_renderer   # in services/diffusion-renderer
```

Its WebSocket URL goes in `apps/web/.dev.vars` as `ZERO_DOM_DIFFUSION_URL`
(see `.dev.vars.example`); this app's dev server reads it there and never prints
it. The readable site serves the civic API the desks read:

```bash
pnpm dev --filter @sync/web                        # :3000
pnpm dev --filter @sync/real-time-diffusion-ui-poc # :3200, proxies :3000
open http://localhost:3200/zero                    # or /en/zero
```

`RTD_UPSTREAM` and `RTD_PORT` move the two ports.

## Checks

```bash
pnpm --filter @sync/real-time-diffusion-ui-poc lint typecheck test
pnpm --filter @sync/real-time-diffusion-ui-poc test:e2e   # headed Chrome, the renderer up
```

The browser acceptance tests are the spec's A1–A6: the DOM census, model pixels
only, the frame rate under load, interaction and history, the choices against
the box tree, web parity.
