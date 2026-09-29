/**
 * Taruu's homepage (docs/REAL_TIME_DIFFUSION_UI.md §11), composed in the
 * readable homepage's order from the copy modules the site prints: the
 * opening, the masthead, the town's desk, the locality desk, the Knesset's
 * desk, how to join, the score claim, the colophon. Pure: copy, the desks'
 * data and the theme in, an element tree out.
 */

import { composeQueue } from '@sync/civic/living-consensus/civic-votes';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { quickPicksFor } from '@sync/civic/locality';
import { CHAPTER_DOORS, chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { COLOPHON_COPY } from '@sync/civic/press/Colophon.copy';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import { KNESSET_DESK_COPY } from '@sync/civic/press/KnessetDesk.copy';
import { LOCALITY_DESK_COPY } from '@sync/civic/press/LocalityDesk.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { FRONT_PAGE_CHAPTERS, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import {
  accented,
  ballot,
  choice,
  column,
  door,
  heading,
  kicker,
  ledger,
  paragraph,
  queue,
  row,
  rule,
  section,
  spacer,
  type Locale,
  type Theme,
} from '../components';
import type { BoxElement, Element } from '../layout';
import type { Surface } from '../tokens';
import type { Desks, DeskState, Locality } from './desks';
import { opening, type OpeningInput } from './intro';

export interface HomeInput extends OpeningInput {
  readonly desks: Desks;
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

/**
 * The sections, in the readable homepage's order; the desks' ids are the
 * readable site's anchors, so its links into the page land.
 */
export const HOME_SECTIONS = [
  'opening',
  'masthead',
  'consensus-desk',
  'locality-desk',
  'knesset-desk',
  'join',
  'claim',
  'colophon',
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/**
 * Hierarchy as relative rules (§4): a section's headline sits this many steps
 * above its body, a display headline further, a kicker at the body.
 */
const STEPS = { display: 5, headline: 3, standfirst: 1, body: 0, kicker: 0 } as const;

/** Where the join section's red door and its quiet link lead (`HowToJoin`'s lead actions). */
const JOIN_DOOR = 'sign-up';
const JOIN_ASIDE = 'what-is-taruu';

/** The readable site's pages the colophon leaves for, in its order. */
const COLOPHON_PAGES = ['about', 'votes', 'faq', 'privacy', 'terms'] as const;

/** A small line in the meta face and the glyph ink: the masthead's edition and tags, a desk's name, a note. */
const label = (t: Theme, copy: string) => paragraph(t, copy, { step: STEPS.kicker, role: 'meta' });

function masthead(t: Theme, locale: Locale): BoxElement {
  const words = MASTHEAD_COPY[locale];
  return section(
    t,
    { id: 'masthead', style: { padding: { horizontal: t.space(6), vertical: t.space(6) } } },
    [
      row({ justify: 'between', align: 'center', gap: t.space(4), wrap: true }, [
        label(t, words.edition),
        label(t, words.region),
      ]),
      rule(t, 'hair', { margin: { vertical: t.space(3) } }),
      heading(t, words.wordmark, {
        step: STEPS.display,
        id: 'wordmark',
        style: { alignSelf: 'center' },
      }),
      row({ justify: 'between', align: 'center', gap: t.space(4), wrap: true }, [
        label(t, words.tagL),
        label(t, words.tagR),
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

/**
 * The desk tabs as two places on the page: the desk the reader is at prints
 * its name as a kicker, the other as a choice that opens it - never a choice
 * that scrolls to itself. Without a town the local tab opens the locality
 * desk, where a town is chosen.
 */
function tabs(t: Theme, locale: Locale, at: 'local' | 'national', hasTown: boolean): BoxElement {
  const words = DESK_TABS_COPY[locale];
  const local = { label: words.localTab, section: hasTown ? 'consensus-desk' : 'locality-desk' };
  const national = { label: words.nationalTab, section: 'knesset-desk' };
  const [here, there] = at === 'local' ? [local, national] : [national, local];
  return row({ gap: t.space(6), align: 'center', wrap: true }, [
    label(t, here.label),
    choice(t, there.label, {
      id: `tab:${at}:${there.section}`,
      target: { kind: 'opens', section: there.section },
      role: 'meta',
    }),
  ]);
}

/** A desk's body for its state: the loading copy, the unavailable copy, or the day's questions. */
function deskBody(
  t: Theme,
  locale: Locale,
  id: string,
  state: DeskState,
  now: number,
  empty: string
): Element[] {
  const copy = CIVIC_VOTES_COPY[locale];
  if (state.kind === 'loading') return [label(t, copy.opening)];
  if (state.kind === 'unavailable') return [paragraph(t, copy.unavailable, { step: STEPS.body })];
  const day = composeQueue(state.ballots, now);
  const [first, ...rest] = day.queue;
  const record = state.record
    ? [spacer(t.space(8)), ledger(t, state.record, { id: `${id}:record`, locale, copy })]
    : [];
  if (!first) return [paragraph(t, empty, { step: STEPS.standfirst }), ...record];
  return [
    paragraph(t, copy.openNow(countOf(day.total, locale)), { step: STEPS.standfirst }),
    spacer(t.space(6)),
    ballot(t, first, { id: `${id}:ballot`, locale, copy, now, first: true }),
    ...(rest.length > 0
      ? [
          spacer(t.space(8)),
          queue(t, rest, { id: `${id}:queue`, locale, copy, now, total: day.total }),
        ]
      : []),
    ...record,
  ];
}

/** The town's desk (V1 with the record beneath it), only once the reader has a town. */
function localDesk(t: Theme, locale: Locale, desks: Desks, town: string): BoxElement {
  const copy = CIVIC_VOTES_COPY[locale];
  return section(t, { id: 'consensus-desk', surface: 'desk' }, [
    tabs(t, locale, 'local', true),
    rule(t, 'hair', { margin: { vertical: t.space(3) } }),
    kicker(t, copy.kicker, { tick: true }),
    heading(t, town, { step: STEPS.headline, id: 'consensus-desk:town' }),
    paragraph(t, copy.deck, { step: STEPS.standfirst }),
    spacer(t.space(6)),
    ...deskBody(t, locale, 'local', desks.local, desks.now, copy.noneOpen(town)),
  ]);
}

/**
 * The locality desk: whose day this is. It asks for the reader's town - or,
 * once they chose, names it - and offers the device's position and the largest
 * towns as choices. A position the device matched asks before it counts.
 */
function localityDesk(t: Theme, locale: Locale, locality: Locality): BoxElement {
  const words = LOCALITY_DESK_COPY[locale];
  const failure = locality.failed
    ? {
        unsupported: words.errNoGeoSupport,
        nearby: words.errNoMatchNearby,
        permission: words.errNoPermission,
      }[locality.failed]
    : null;
  const headline = { step: STEPS.headline, id: 'locality-desk:headline' } as const;
  // The town in the red where the site names it (`.town`, `.townRise`).
  const face = locality.town
    ? {
        kicker: words.settledKicker,
        headline: accented(t, words.settledLede, locality.town, headline),
        lede: words.settledNote,
      }
    : {
        kicker: words.kicker,
        headline: heading(t, words.askHeadline, headline),
        lede: words.askLede,
      };
  const confirm: Element[] = locality.detected
    ? [
        spacer(t.space(6)),
        accented(t, words.confirmLede, locality.detected, {
          step: STEPS.standfirst,
          id: 'locality-desk:detected',
        }),
        paragraph(t, words.confirmAsk, { step: STEPS.body }),
        row({ gap: t.space(6), wrap: true, align: 'center' }, [
          choice(t, words.confirmYes, {
            id: 'locality:confirm',
            target: { kind: 'acts', act: 'town', town: locality.detected },
          }),
          choice(t, words.cancel, {
            id: 'locality:dismiss',
            target: { kind: 'acts', act: 'dismiss' },
          }),
        ]),
      ]
    : [];
  const locate = locality.locating
    ? label(t, words.locating)
    : choice(t, words.locateCta, {
        id: 'locality:locate',
        target: { kind: 'acts', act: 'locate' },
      });
  return section(t, { id: 'locality-desk', surface: 'paper-2' }, [
    kicker(t, face.kicker, { tick: true }),
    face.headline,
    spacer(t.space(4)),
    paragraph(t, failure ?? face.lede, { step: STEPS.standfirst }),
    label(t, words.privacy),
    ...confirm,
    spacer(t.space(6)),
    row({ gap: t.space(6), wrap: true, align: 'center' }, [
      locate,
      label(t, words.or),
      ...quickPicksFor(locality.town).map(({ name }, index) =>
        choice(t, name, {
          id: `locality:town:${index}`,
          target: { kind: 'acts', act: 'town', town: name },
        })
      ),
    ]),
  ]);
}

/** The Knesset's desk: the national edition, read as the town's is. */
function nationalDesk(t: Theme, locale: Locale, desks: Desks): BoxElement {
  const words = KNESSET_DESK_COPY[locale];
  const empty: Element[] =
    desks.national.kind === 'ready' && desks.national.ballots.length === 0
      ? [
          paragraph(t, words.emptyLede, { step: STEPS.standfirst }),
          paragraph(t, words.emptyNote, { step: STEPS.body }),
          choice(t, words.emptyCta, {
            id: 'knesset:about',
            target: { kind: 'leaves', path: 'knesset' },
          }),
        ]
      : [];
  return section(t, { id: 'knesset-desk', surface: 'desk' }, [
    tabs(t, locale, 'national', desks.locality.town !== null),
    rule(t, 'hair', { margin: { vertical: t.space(3) } }),
    kicker(t, words.kicker, { tick: true }),
    accented(t, words.headlineLead, words.headlineAccent, {
      step: STEPS.headline,
      id: 'knesset-desk:headline',
    }),
    paragraph(t, words.standfirst, { step: STEPS.standfirst }),
    spacer(t.space(6)),
    ...(empty.length > 0
      ? empty
      : deskBody(t, locale, 'national', desks.national, desks.now, words.emptyLede)),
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
    spacer(t.space(4)),
    row({ gap: t.space(6), align: 'center', wrap: true }, [
      door(t, words.primaryCta, {
        id: 'join:door',
        target: { kind: 'leaves', path: JOIN_DOOR },
      }),
      choice(t, words.secondaryCta, {
        id: `join:${JOIN_ASIDE}`,
        target: { kind: 'leaves', path: JOIN_ASIDE },
      }),
    ]),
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
    kicker(t, words.kicker, { tick: true }),
    accented(t, words.subHead, words.subHeadRed, {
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
    label(t, words.copyright),
  ]);
}

export function homePage(t: Theme, frame: FrameSize, input: HomeInput): HomePage {
  const { locale, desks } = input;
  const town = desks.locality.town;
  const sections = [
    opening(t, frame, input),
    masthead(t, locale),
    ...(town !== null ? [localDesk(t, locale, desks, town)] : []),
    localityDesk(t, locale, desks.locality),
    nationalDesk(t, locale, desks),
    join(t, locale),
    claim(t, locale, town),
    colophon(t, locale),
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
