/**
 * @sync/design-tokens/uxy: the runtime face of the Uxy house set.
 * Token values: `@sync/design-tokens/uxy.css` (web), `/uxy.native` (React Native),
 * `/uxy.tokens.json` + `/uxy.resolver.json` (DTCG). Spec: docs/DESIGN_TOKENS.md.
 */
export {
  FAMILIES,
  SERIES_SLOTS,
  UXY_POLICY,
  type Family,
  type SeriesSlot,
  type UxyPolicy,
} from './policy.ts';
export { fluidClamp, nestedRadius, remToPx } from './scale.ts';
export { cssVariable, kebabPath } from './css.ts';
export { CSS_PX_PER_REM, EXT, PREFIX } from './constants.ts';
