/**
 * Taruu's homepage (docs/REAL_TIME_DIFFUSION_UI.md §11), composed in the
 * readable homepage's order from the copy modules the site prints. Pure: copy
 * and the theme in, an element tree out. The desks follow when @sync/civic
 * carries the living-consensus core.
 */

import { CHAPTER_DOORS, chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { COLOPHON_COPY } from '@sync/civic/press/Colophon.copy';
import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { FRONT_PAGE_CHAPTERS, OPENING_COPY, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import {
  choice,
  column,
  heading,
  paragraph,
  row,
  rule,
  section,
  spacer,
  type Locale,
  type Theme,
} from '../components';
import type { BoxElement, Element } from '../layout';
import type { Surface } from '../tokens';

export interface HomeInput {
  readonly locale: Locale;
  /** The reader's town, when they have one: the doors become theirs. */
  readonly town?: string;
}

export interface FrameSize {
  readonly width: number;
  readonly height: number;
}

export interface HomePage {
  readonly root: BoxElement;
  /** Each section's material. */
  readonly surfaces: ReadonlyMap<string, Surface>;
}

/** The sections, in the readable homepage's order. */
export const HOME_SECTIONS = ['masthead', 'opening', 'join', 'claim', 'colophon'] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/**
 * Hierarchy as relative rules (§4): a section's headline sits this many steps
 * above its body, a display headline further, a kicker at the body.
 */
const STEPS = { display: 5, headline: 3, standfirst: 1, body: 0, kicker: 0 } as const;

/** The readable site's pages the colophon leaves for, in its order. */
const COLOPHON_PAGES = ['about', 'votes', 'faq', 'privacy', 'terms'] as const;

const kicker = (t: Theme, copy: string, id?: string) =>
  paragraph(t, copy, { step: STEPS.kicker, role: 'meta', ...(id !== undefined ? { id } : {}) });

function masthead(t: Theme, locale: Locale): BoxElement {
  const words = MASTHEAD_COPY[locale];
  return section(
    t,
    { id: 'masthead', style: { padding: { horizontal: t.space(6), vertical: t.space(6) } } },
    [
      row({ justify: 'between', align: 'center', gap: t.space(4), wrap: true }, [
        kicker(t, words.edition),
        kicker(t, words.region),
      ]),
      rule(t, 'hair', { margin: { vertical: t.space(3) } }),
      heading(t, words.wordmark, {
        step: STEPS.display,
        id: 'wordmark',
        style: { alignSelf: 'center' },
      }),
      row({ justify: 'between', align: 'center', gap: t.space(4), wrap: true }, [
        kicker(t, words.tagL),
        kicker(t, words.tagR),
      ]),
      rule(t, 'masthead', { margin: { vertical: t.space(3) } }),
      row(
        { gap: t.space(6), wrap: true, justify: 'center' },
        words.nav.map((item) =>
          choice(t, item.label, {
            id: `nav:${item.href}`,
            target: { kind: 'leaves', path: item.href },
          })
        )
      ),
      rule(t, 'hair', { margin: { top: t.space(3) } }),
    ]
  );
}

function opening(t: Theme, locale: Locale): BoxElement {
  const words = OPENING_COPY[locale];
  return section(t, { id: 'opening' }, [
    heading(t, words.headline, { step: STEPS.display, id: 'headline' }),
    spacer(t.space(6)),
    paragraph(t, words.standfirst, { step: STEPS.standfirst, id: 'standfirst' }),
    spacer(t.space(8)),
    choice(t, words.cta, {
      id: 'opening:cta',
      target: { kind: 'leaves', path: 'feed' },
      step: STEPS.standfirst,
    }),
  ]);
}

function join(t: Theme, locale: Locale): BoxElement {
  const words = HOW_TO_JOIN_COPY[locale];
  const routes: Element[] = words.routes.flatMap((route) => [
    rule(t, 'hair'),
    row({ gap: t.space(4), align: 'start' }, [
      kicker(t, route.index),
      column({ gap: t.space(2), grow: 1, shrink: 1 }, [
        heading(t, route.label, { step: STEPS.standfirst, role: 'display' }),
        paragraph(t, route.body, { step: STEPS.body }),
        choice(t, route.cta, {
          id: `join:${route.href}`,
          target: { kind: 'leaves', path: route.href },
        }),
      ]),
    ]),
  ]);
  return section(t, { id: 'join' }, [
    kicker(t, words.kicker),
    heading(t, words.headline, { step: STEPS.headline, id: 'join:headline' }),
    spacer(t.space(4)),
    paragraph(t, words.standfirst, { step: STEPS.standfirst }),
    spacer(t.space(6)),
    column({ gap: t.space(4) }, routes),
  ]);
}

function claim(t: Theme, locale: Locale, town: string | null): BoxElement {
  const beats = THESIS_BEATS[locale];
  const chapters: Element[] = FRONT_PAGE_CHAPTERS.flatMap((index) => {
    const beat = beats[index];
    const kind = CHAPTER_DOORS[index];
    if (!beat || !kind) return [];
    const door = chapterDoor(kind, town, locale);
    return [
      heading(t, beat.head, { step: STEPS.headline, id: `claim:${index}` }),
      ...(beat.note !== undefined
        ? [spacer(t.space(4)), paragraph(t, beat.note, { step: STEPS.standfirst })]
        : []),
      spacer(t.space(6)),
      choice(t, door.label, {
        id: `claim:${index}:door`,
        target: { kind: 'leaves', path: door.path },
      }),
    ];
  });
  return section(t, { id: 'claim', surface: 'paper-2' }, chapters);
}

function colophon(t: Theme, locale: Locale): BoxElement {
  const words = COLOPHON_COPY[locale];
  return section(t, { id: 'colophon', surface: 'paper-2' }, [
    kicker(t, words.kicker),
    heading(t, `${words.subHead} ${words.subHeadRed}`, {
      step: STEPS.headline,
      id: 'colophon:head',
    }),
    spacer(t.space(6)),
    rule(t, 'rule'),
    spacer(t.space(6)),
    heading(t, words.wordmark, { step: STEPS.standfirst }),
    paragraph(t, words.tagline, { step: STEPS.body }),
    spacer(t.space(6)),
    row(
      { gap: t.space(6), wrap: true },
      COLOPHON_PAGES.map((page) =>
        choice(t, words[page], {
          id: `colophon:${page}`,
          target: { kind: 'leaves', path: page },
          role: 'meta',
        })
      )
    ),
    spacer(t.space(8)),
    kicker(t, words.copyright),
  ]);
}

export function homePage(t: Theme, frame: FrameSize, input: HomeInput): HomePage {
  const town = input.town ?? null;
  const sections = [
    masthead(t, input.locale),
    opening(t, input.locale),
    join(t, input.locale),
    claim(t, input.locale, town),
    colophon(t, input.locale),
  ];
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
