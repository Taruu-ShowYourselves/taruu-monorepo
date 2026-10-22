/**
 * Taruu's homepage (docs/REAL_TIME_DIFFUSION_UI.md §11; docs/RTD_ENGINES.md
 * §4): the site's section list composed in order, each section by its
 * composer (`pages/sections/`), the page's surfaces read off their meta.
 * Pure: copy, the desks' data and the theme in, an element tree out.
 */

import { type VoteVariant } from '@sync/civic/living-consensus/civic-votes';
import { column, type Theme } from '../components';
import type { BoxElement } from '../layout';
import { type Surface } from '../tokens';
import type { Desks } from './desks';
import { opening, type OpeningInput } from './intro';
import type { FrameSize } from './rules';
import { claim } from './sections/claim';
import { colophon } from './sections/colophon';
import { localDesk, nationalDesk } from './sections/desk';
import { join } from './sections/join';
import { localityDesk } from './sections/locality';
import { mapDesk } from './map-desk';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { HOME_SECTIONS, type HomeSection } from '@sync/civic/press/home-sections';

export { HOME_SECTIONS, type HomeSection };

export { routePlates, plateWidthPx } from './sections/join';
export type { FrameSize } from './rules';

export interface HomeInput extends OpeningInput {
  readonly desks: Desks;
  /** The version of the votes section the local desk prints (§13.12); null for its own. */
  readonly version: VoteVariant | null;
}

export interface HomePage {
  readonly root: BoxElement;
  /** Each section's material. */
  readonly surfaces: ReadonlyMap<string, Surface>;
}

/** What a section's composer reads: the theme, the frame, the page's input, and the page's width class. */
export interface ComposeContext {
  readonly t: Theme;
  readonly frame: FrameSize;
  readonly input: HomeInput;
  readonly wide: boolean;
}

/**
 * A section's composer (docs/RTD_ENGINES.md §4): the section as a box with
 * its section meta, or nothing when the page has no such section yet (the
 * town's desk before a town is chosen).
 */
export type Composer = (ctx: ComposeContext) => BoxElement | null;

/** The composers, one per section of the site's list; the page is the list composed in order. */
export const COMPOSERS: Record<HomeSection, Composer> = {
  opening: ({ t, frame, input }) => opening(t, frame, input),
  'consensus-desk': ({ t, frame, input, wide }) => {
    const town = input.desks.locality.town;
    return town === null
      ? null
      : localDesk(
          t,
          input.locale,
          input.desks,
          town,
          input.field.towns,
          frame,
          wide,
          input.version
        );
  },
  'locality-desk': ({ t, frame, input }) =>
    localityDesk(t, input.locale, input.desks.locality, frame),
  'knesset-desk': ({ t, frame, input, wide }) =>
    nationalDesk(t, input.locale, input.desks, frame, wide),
  join: ({ t, frame, input }) => join(t, input.locale, frame),
  claim: ({ t, frame, input }) =>
    claim(t, input.locale, input.desks.locality.town, frame, input.field.scores),
  'map-desk': ({ t, frame, input }) =>
    mapDesk(t, input.locale, frame, input.field.map, input.desks),
  /* The national status board (docs/HOME_SHEETS.md §3.6) has no canvas
     sheet yet; the canvas's page (`HOME_SECTIONS`) does not compose it. */
  'national-board': () => null,
  colophon: ({ t, frame, input }) => colophon(t, input.locale, frame, input.desks.now),
};

export function homePage(t: Theme, frame: FrameSize, input: HomeInput): HomePage {
  const breakpoint = t.breakpoint(frame.width);
  const wide = breakpoint === 'lg' || breakpoint === 'xl';
  const ctx: ComposeContext = { t, frame, input, wide };
  const sections = HOME_SECTIONS.flatMap((id) => {
    const composed = COMPOSERS[id](ctx);
    return composed === null ? [] : [composed];
  });
  const surfaces = new Map<string, Surface>();
  for (const box of sections) {
    const meta = box.meta as { role: 'section'; surface: Surface } | undefined;
    if (box.id !== undefined && meta) surfaces.set(box.id, meta.surface);
  }
  return {
    root: column({ width: frame.width, align: 'stretch' }, sections, { id: 'home' }),
    surfaces,
  };
}
