/** How the set reads in CSS: the house prefix, and fluid type as clamp(). */
import type { TokenNormalized } from '@terrazzo/parser';

import { EXT } from './dtcg';
import { fluidClamp } from './scale';

export const PREFIX = 'uxy';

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

/** A fluid type role becomes clamp() between its endpoints; everything else keeps Terrazzo's value. */
export const fluidValue = (token: TokenNormalized): string | undefined => {
  const f = fluidOf(token);
  return f ? fluidClamp({ min: f.min, max: f.max }, f.from, f.to) : undefined;
};
