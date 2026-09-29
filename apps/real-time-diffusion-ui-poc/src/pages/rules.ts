/**
 * The page rules every section composer shares (docs/RTD_ENGINES.md §4;
 * docs/REAL_TIME_DIFFUSION_UI.md §13.7): the hierarchy steps, the sheets
 * (a section a viewport tall with the dock's reserve), the labels and hovers
 * the site's stylesheets give more than one section, the fluid text at a
 * frame, and the frame's size.
 */

import {
  paragraph,
  runsOf,
  text,
  type Theme,
  type HoverSpec,
  type SectionProps,
} from '../components';
import type { Edges, TextElement } from '../layout';
import { fluid, type Fluid } from '../tokens';
import { sheetReserve } from './dock';
import { rulers, type Rulers } from './intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { type HomeSection } from '@sync/civic/press/home-sections';

/**
 * Hierarchy as relative rules (§4): a section's headline sits this many steps
 * above its body, a display headline further, a kicker at the body.
 */
export const STEPS = { display: 5, headline: 3, standfirst: 1, body: 0, kicker: 0 } as const;

/**
 * The homepage's sheets (`HomepageExperience.module.css` `.siteLayer main >
 * section`): every section inside the site's `<main>` is a viewport tall at
 * least, reserves the dock's height at its top (`sheetReserve`) and centres
 * its content in what is left (`align-content: center` in the desks', the
 * locality's and the join's stylesheets). The opening is the intro's own
 * stage and the colophon a footer outside `<main>`; the Knesset desk takes
 * the floor as the tab block's other edition (`DeskTabs.module.css`
 * `min-block-size: 100svh`).
 */
export const SHEETS: ReadonlySet<HomeSection> = new Set<HomeSection>([
  'consensus-desk',
  'locality-desk',
  'knesset-desk',
  'join',
  'claim',
  'map-desk',
]);

/** A section's props on the homepage: a sheet's floor, reserve and centring where the site gives them. */
export const sheet = (
  t: Theme,
  frame: FrameSize,
  props: SectionProps & {
    readonly id: HomeSection;
    readonly padding?: Edges;
    /** What the section reserves above its content instead of the sheet's (a stylesheet that outranks the site layer's). */
    readonly reserve?: number;
  }
): SectionProps => {
  const { padding, reserve, ...rest } = props;
  if (!SHEETS.has(props.id))
    return { ...rest, style: { ...rest.style, ...(padding ? { padding } : {}) } };
  return {
    ...rest,
    full: true,
    frameHeight: frame.height,
    style: {
      justify: 'center',
      ...rest.style,
      padding: {
        horizontal: t.space(6),
        bottom: t.space(12),
        ...padding,
        top: reserve ?? sheetReserve(rulers(t, frame)),
      },
    },
  };
};

/** The site's button label weight (`NewsButton` `.btn`), where a door prints as text. */
export const DOOR_LABEL_WEIGHT = 800;

/** A small line in the meta face and the glyph ink: a desk's name, a note. */
export const label = (t: Theme, copy: string) =>
  paragraph(t, copy, { step: STEPS.kicker, role: 'meta' });

/** The site's small steps: `text-sm` and `text-xs` are one and two steps under the base. */
export const SMALL = -1;
export const SMALLER = -2;
/** `.textLink:hover` and `.leadQuiet:hover` (the quiet links): the red. */
export const RED_HOVER: HoverSpec = { ink: 'red' };
/** `.routeCta:hover` and `.questionSecondary:hover`: a red link turns ink. */
export const INK_HOVER: HoverSpec = { ink: 'ink' };
/** `.voteCta:hover`: its rule under the label turns red. */
export const VOTE_CTA_HOVER: HoverSpec = { underline: { rule: 'rule', ink: 'red' } };

/** A line at a stylesheet size: the face at the clamp's CSS px, its weight, its ink, its measure. */
export function styled(
  r: Rulers,
  copy: string,
  size: Fluid,
  role: 'display' | 'body' | 'meta',
  weight: number | undefined,
  props: {
    readonly ink?: 'red';
    readonly align?: 'start' | 'center';
    readonly ch?: number;
    readonly id?: string;
    readonly lead?: 'tight';
  } = {}
): TextElement {
  const font = r.t.fontPx(fluid(size, r.css), role, weight);
  return text(
    runsOf(copy, font, props.ink ?? 'body'),
    {
      lineHeight: r.t.lineHeight(font, props.lead),
      ...(props.align !== undefined ? { textAlign: props.align } : {}),
      style: {
        ...(props.ch !== undefined ? { maxWidth: r.t.ch(font, props.ch) } : {}),
        ...(props.align === 'center' ? { alignSelf: 'center' } : {}),
      },
    },
    props.id !== undefined ? { id: props.id } : {}
  );
}

export interface FrameSize {
  readonly width: number;
  readonly height: number;
}
