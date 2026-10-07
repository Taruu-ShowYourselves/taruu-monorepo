# The homepage film

A muted ~29 s film of the running product for the home's second section
(docs/SITE_BENTO.md §4.3), cut with video-shotcraft's Ink Press template in
Remotion. Standalone package: not a pnpm workspace member, own lockfile.

```bash
cd apps/web/scripts/film
npm ci                                              # Remotion only; Playwright comes from apps/web
FILM_BASE_URL=http://localhost:3601 npm run capture # textures, plates, boxes -> public/captures/
npm run typecheck                                   # tsc over src/ and capture.mjs (checkJs, strict)
npm run studio                                      # preview
npm run render                                      # out/taruu-film-master.mp4 (1920 x 1080, 30 fps)
npm run encode                                      # ../../public/press/film/taruu-film.{mp4,webm}, poster
```

- `capture.mjs` opens the search desk (/explore), a town's desk, the Knesset
  roster and a bill's ballot, and writes `public/captures/layout.json`. Every
  position and every caption the film prints is read from it; re-capture and
  re-render and the film follows the product. `capture.mjs search desk` reruns some shots.
- Words: brand lines and the mechanism's steps come from
  `packages/civic/src/press/{Masthead,Bento}.copy.ts`; colours and faces from
  `packages/design-tokens` (press.ts, fonts/). No audio is mounted.
- The source is `.jsx`/`.mjs` with `// @ts-check` on purpose: apps/web's
  tsconfig includes every `**/*.ts(x)` under it, so TypeScript files here would
  join the app's typecheck and `next build` without Remotion installed.
- `public/captures/`, `out/` and `node_modules/` are not committed.
