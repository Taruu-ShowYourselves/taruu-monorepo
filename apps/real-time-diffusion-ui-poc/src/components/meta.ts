/**
 * What an element means beyond its box (docs/REAL_TIME_DIFFUSION_UI.md §8):
 * a choice and what it does, a mark, a rule, a bar, a section. Paint reads it
 * to pick an ink; the runtime reads it to hit-test and to act.
 */

import type { LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import type { MotifKind } from '@sync/civic/press/field';
import type { Element } from '../layout';
import type { AnswerSymbol, Ink, Look, Surface } from '../tokens';

/** The `opens | leaves | acts` grammar: one choice does one thing. */
/** The two desks the page composes, by the reads that fill them. */
export type DeskName = 'local' | 'national';

export type Target =
  | { readonly kind: 'opens'; readonly section: string }
  | { readonly kind: 'leaves'; readonly path: string }
  /** Leaves for an address off the site, in a new tab. */
  | { readonly kind: 'visits'; readonly url: string }
  | { readonly kind: 'acts'; readonly act: 'locate' }
  | { readonly kind: 'acts'; readonly act: 'town'; readonly town: string }
  /** Lets go of the town the device's position matched, before it counts. */
  | { readonly kind: 'acts'; readonly act: 'dismiss' }
  /** Opens the locality desk's ask again, the town kept until another is chosen. */
  | { readonly kind: 'acts'; readonly act: 'change' }
  /** The live map: a pin or a town row chooses the docket's town. */
  | { readonly kind: 'acts'; readonly act: 'map'; readonly town: string }
  /** Brings a question of the day onto its desk's card, in place (the rail, prev, next). */
  | {
      readonly kind: 'acts';
      readonly act: 'question';
      readonly desk: DeskName;
      readonly vote: string;
    }
  /** Chooses the page's look (§13.2). */
  | { readonly kind: 'acts'; readonly act: 'look'; readonly look: Look }
  /** Folds or unfolds the style control's chips. */
  | { readonly kind: 'acts'; readonly act: 'fold' }
  /** Switches the reading locale: the same page in the other language. */
  | { readonly kind: 'acts'; readonly act: 'locale'; readonly locale: 'he' | 'en' };

/** The inks a state prints in: the glyph ink or the red; the layout ink is the model's. */
export type StateInk = Extract<Ink, 'ink' | 'red'>;

/**
 * A choice's hover, painted (§13.5): the site's `:hover` and `:focus-visible`
 * restated in the inks - the box filled with its glyphs punched to paper, the
 * label's runs in another ink, an underline under its lines, a rule at its
 * start edge; any together. Only what the drums print: the site's tints
 * (`--np-paper-box`, `--np-ink-soft`) are no state here.
 */
export interface Hover {
  readonly fill?: { readonly ink: StateInk; readonly radius?: number };
  readonly ink?: StateInk;
  /** Under each of the label's lines, model px. */
  readonly underline?: { readonly weight: number; readonly ink?: StateInk };
  /** At the box's start edge, model px. */
  readonly edge?: { readonly weight: number; readonly ink: StateInk };
}

export type Meta =
  | { readonly role: 'choice'; readonly target: Target; readonly hover?: Hover }
  | { readonly role: 'mark'; readonly symbol: AnswerSymbol }
  /** A rule: printed in the glyph ink, since a line in the layout ink splits the scene. */
  | { readonly role: 'rule' }
  /** A result bar: layout ink, the model paints it. */
  | { readonly role: 'bar' }
  /**
   * A bordered box: its outline printed as rules of `weight` px in the glyph
   * ink. `opaque`: a card - its paper covers whatever the field drew under it.
   */
  | {
      readonly role: 'frame';
      readonly weight: number;
      readonly opaque?: boolean;
      /** Rounded corners (the site's card and pill radii), px. */
      readonly radius?: number;
    }
  /** A paper wash: covers what lies under it, no outline. */
  | { readonly role: 'paper' }
  /**
   * A filled box: its rect in the named ink, its glyphs punched out of the
   * fill so they print as paper (a knockout, §13.3). Only the ink and the red
   * fill: the layout ink is the model's to paint.
   */
  | { readonly role: 'fill'; readonly ink: Extract<Ink, 'ink' | 'red'>; readonly radius?: number }
  /** The country: the Israel outline in the layout ink, fitted to the box at the desk's frame. */
  | { readonly role: 'country' }
  /** A ledger instrument (`ledger-marks`): its strokes in the layout ink, scaled to the box. */
  | { readonly role: 'instrument'; readonly kind: LedgerMarkKind; readonly value: number | null }
  /** A motif plate (`field.ts`): its pattern in the layout ink over the box. */
  | { readonly role: 'plate'; readonly kind: MotifKind }
  /**
   * A picture plate: the site's illustration as lightness in the glyph
   * channel, covering the box (bench30); without the picture, a hatch block.
   */
  | { readonly role: 'picture'; readonly src: string }
  /** A dot the box's size: a pin head in the red, a bullet in the ink. */
  | { readonly role: 'dot'; readonly ink: Extract<Ink, 'ink' | 'red'> }
  /**
   * A veil: the site's opacity on a subtree - a far mark, the soft and faint
   * inks on a label. The guide prints a subtree at or above the veil floor
   * whole, in full ink, and one below it not at all (bench29); a nested veil
   * is judged on its own share, so a printed reading keeps its label.
   */
  | { readonly role: 'veil'; readonly alpha: number }
  | { readonly role: 'section'; readonly surface: Surface };

const ROLES: ReadonlySet<string> = new Set([
  'choice',
  'mark',
  'rule',
  'bar',
  'frame',
  'paper',
  'fill',
  'instrument',
  'plate',
  'picture',
  'country',
  'dot',
  'veil',
  'section',
]);

export const metaOf = (element: Element): Meta | null => {
  const meta = element.meta;
  if (typeof meta !== 'object' || meta === null) return null;
  const role = (meta as { role?: unknown }).role;
  return typeof role === 'string' && ROLES.has(role) ? (meta as Meta) : null;
};
