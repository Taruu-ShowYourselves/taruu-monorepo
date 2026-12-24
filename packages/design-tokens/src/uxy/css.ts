/** How the set reads in CSS: the house prefix, and fluid type as clamp(). */
import type { TokenNormalized } from '@terrazzo/parser';

import { EXT, PREFIX } from './constants.ts';
import { fluidClamp } from './scale.ts';

const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** A token path in kebab case: `motion.ease.inOut` → `motion-ease-in-out`. */
export const kebabPath = (id: string): string => id.split('.').map(kebab).join('-');

/** `color.surface.raised` → `--uxy-color-surface-raised`. */
export const cssVariable = (token: Pick<TokenNormalized, 'id'>): string =>
  `--${PREFIX}-${kebabPath(token.id)}`;

interface Fluid {
  readonly min: number;
  readonly max: number;
  readonly from: number;
  readonly to: number;
}

const fluidOf = (token: TokenNormalized): Fluid | undefined => {
  const ext = (token.$extensions as Record<string, { fluid?: Fluid }> | undefined)?.[EXT];
  return ext?.fluid;
};

/**
 * Letter spacing is a share of the font size: DTCG has no em dimension, so the set carries it as a
 * number, and CSS, where its one use is `letter-spacing`, reads it as a length in em.
 */
const TRACKING = 'type.tracking.';

/** The CSS value of a tracking token: its share of the em; zero stays a bare zero. */
export const trackingValue = (value: number): string => (value === 0 ? '0' : `${value}em`);

/**
 * A fluid type role becomes clamp() between its endpoints, a tracking share an em length;
 * everything else keeps Terrazzo's value.
 */
export const fluidValue = (token: TokenNormalized): string | undefined => {
  const f = fluidOf(token);
  if (f) return fluidClamp({ min: f.min, max: f.max }, f.from, f.to);
  const value = (token as { $value?: unknown }).$value;
  return token.id.startsWith(TRACKING) && typeof value === 'number'
    ? trackingValue(value)
    : undefined;
};
