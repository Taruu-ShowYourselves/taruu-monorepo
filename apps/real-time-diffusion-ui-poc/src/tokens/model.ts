/**
 * The model's envelope as the canvas sees it (docs/REAL_TIME_DIFFUSION_UI.md
 * §3, docs/ZERO_DOM.md §2). Each row names what measured it.
 */
export const MODEL = {
  /** Glyph ink height, in model px, below which Hebrew stops reading (bench8). */
  inkFloor: 32,
  /**
   * Type weight by role: the site's own weights (bench24 holds Heebo at 400
   * to 900 at the floor under glyph injection, contrast 144-187 across 32-80
   * px of ink), so the display face prints headlines at 800 and the
   * wordmark at 900, the body face at 400, the meta face at 700.
   */
  weights: { display: 800, body: 400, meta: 700 },
  /** The weight the ink floor is measured at, the display face's. */
  weight: 800,
  /** The latent grid: frame sides are multiples of it (the VAE's factor). */
  grid: 8,
  /** The service's smallest side (pipeline `SNAP_MIN`). */
  minSide: 64,
  /**
   * The service's longest accepted side (`DIFFUSION_MAX_SIDE`). One frame per
   * viewport up to this side: bench23 found one 1472 x 896 frame faster than
   * four 768 x 480 tiles (1287 vs 1471 ms), without drift and without a seam.
   */
  maxSide: 1536,
  /**
   * Frames across at most: two 1536 px frames reach the site's lg composition
   * at any desktop width; each frame is a pass and a join (bench23, §13.1).
   */
  acrossMax: 2,
  /** Model time per pixel, ms, on the reference M2 Pro (bench16: 324 ms for 768 x 480). */
  msPerPixel: 324 / (768 * 480),
} as const;
