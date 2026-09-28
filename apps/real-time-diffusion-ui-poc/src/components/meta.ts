/**
 * What an element means beyond its box (docs/REAL_TIME_DIFFUSION_UI.md §8):
 * a choice and what it does, a mark, a rule, a bar, a section. Paint reads it
 * to pick an ink; the runtime reads it to hit-test and to act.
 */

import type { Element } from '../layout';
import type { AnswerSymbol, Surface } from '../tokens';

/** The `opens | leaves | acts` grammar: one choice does one thing. */
export type Target =
  | { readonly kind: 'opens'; readonly section: string }
  | { readonly kind: 'leaves'; readonly path: string }
  | { readonly kind: 'acts'; readonly act: 'locate' }
  | { readonly kind: 'acts'; readonly act: 'town'; readonly town: string }
  /** Lets go of the town the device's position matched, before it counts. */
  | { readonly kind: 'acts'; readonly act: 'dismiss' };

export type Meta =
  | { readonly role: 'choice'; readonly target: Target }
  | { readonly role: 'mark'; readonly symbol: AnswerSymbol }
  /** A rule: printed in the glyph ink, since a line in the layout ink splits the scene. */
  | { readonly role: 'rule' }
  /** A result bar: layout ink, the model paints it. */
  | { readonly role: 'bar' }
  | { readonly role: 'section'; readonly surface: Surface };

const ROLES: ReadonlySet<string> = new Set(['choice', 'mark', 'rule', 'bar', 'section']);

export const metaOf = (element: Element): Meta | null => {
  const meta = element.meta;
  if (typeof meta !== 'object' || meta === null) return null;
  const role = (meta as { role?: unknown }).role;
  return typeof role === 'string' && ROLES.has(role) ? (meta as Meta) : null;
};
