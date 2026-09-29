/**
 * Taruu's homepage (docs/REAL_TIME_DIFFUSION_UI.md §11), composed in the
 * readable homepage's order from the copy modules the site prints: the
 * opening, the masthead, the town's desk, the locality desk, the Knesset's
 * desk, how to join, the score claim, the colophon. Pure: copy, the desks'
 * data and the theme in, an element tree out.
 */

import { composeQueue } from '@sync/civic/living-consensus/civic-votes';
import { countOf, formatCount } from '@sync/civic/living-consensus/civic-format';
import type { CivicScope } from '@sync/civic/living-consensus/domain';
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
  box,
  card,
  choice,
  column,
  door,
  filled,
  framed,
  heading,
  inked,
  kicker,
  ledger,
  paragraph,
  picture,
  queue,
  row,
  rule,
  runsOf,
  section,
  spacer,
  text,
  type Locale,
  type Target,
  type Theme,
} from '../components';
import type { BoxElement, Element, TextElement } from '../layout';
import { CSS_REM, fluid, type Fluid, type Surface } from '../tokens';
import type { DeskName, Desks, DeskState, Locality } from './desks';
import { opening, rulers, type OpeningInput, type Rulers } from './intro';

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

/** The site's button label weight (`NewsButton` `.btn`), where a door prints as text. */
const DOOR_LABEL_WEIGHT = 800;

/** The desk's two columns at `lg` (`.next`): the card's share and the rail's. */
const DESK_COLUMNS = { card: 2.2, rail: 1 } as const;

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
  desk: DeskName,
  state: DeskState,
  desks: Desks,
  empty: string,
  wide: boolean
): Element[] {
  const copy = CIVIC_VOTES_COPY[locale];
  const { now } = desks;
  if (state.kind === 'loading') return [label(t, copy.opening)];
  if (state.kind === 'unavailable') return [paragraph(t, copy.unavailable, { step: STEPS.body })];
  const day = composeQueue(state.ballots, now);
  const record = state.record
    ? [spacer(t.space(8)), ledger(t, state.record, { id: `${desk}:record`, locale, copy })]
    : [];
  // The question the reader brought onto the card, or the day's first.
  const at = Math.max(
    0,
    day.queue.findIndex((item) => item.vote.id === desks.showing[desk])
  );
  const current = day.queue[at];
  if (!current) return [paragraph(t, empty, { step: STEPS.standfirst }), ...record];
  const card = ballot(t, current, {
    id: `${desk}:ballot`,
    locale,
    copy,
    now,
    desk,
    position: at + 1,
    total: day.total,
    previous: day.queue[at - 1] ?? null,
    next: day.queue[at + 1] ?? null,
  });
  const rail = queue(t, day.queue, {
    id: `${desk}:queue`,
    locale,
    copy,
    now,
    desk,
    current: current.vote.id,
    total: day.total,
  });
  const body = wide
    ? row({ gap: t.space(8), align: 'start' }, [
        column({ basis: 0, grow: DESK_COLUMNS.card, shrink: 1 }, [card]),
        column({ basis: 0, grow: DESK_COLUMNS.rail, shrink: 1 }, [rail]),
      ])
    : column({ gap: t.space(8) }, [card, rail]);
  return [
    paragraph(t, copy.openNow(countOf(day.total, locale)), { step: STEPS.standfirst }),
    spacer(t.space(6)),
    body,
    ...record,
  ];
}

/**
 * The town band (`.towns`): every town with open votes, the busiest first,
 * each a choice of that town with its count; the reader's own in the ink
 * with the site's rule under it in the red, the rest in the soft ink; and
 * the door to every town.
 */
function townBand(
  t: Theme,
  locale: Locale,
  towns: readonly CivicScope[],
  town: string,
  open: number
): BoxElement {
  const copy = CIVIC_VOTES_COPY[locale];
  const listed = towns.some((scope) => scope.id === town)
    ? towns
    : [{ kind: 'municipality' as const, id: town, openCount: open }, ...towns];
  const chips = listed.map((scope) => {
    const chip = choice(t, `${scope.id} (${formatCount(scope.openCount, locale)})`, {
      id: `consensus-desk:town:${scope.id}`,
      target: { kind: 'acts', act: 'town', town: scope.id },
      role: 'meta',
      style: { padding: { vertical: t.space(2) } },
    });
    return scope.id === town
      ? column({}, [chip, filled('red', { height: t.rule('rule') }, [])])
      : inked('soft', {}, [chip]);
  });
  return column({ gap: t.space(2) }, [
    row({ gap: { row: t.space(1), column: t.space(4) }, wrap: true, align: 'center' }, chips),
    choice(t, copy.allTowns, {
      id: 'consensus-desk:all-towns',
      target: { kind: 'leaves', path: chapterDoor('desk', null, locale).path },
      role: 'meta',
    }),
  ]);
}

/** The town's desk (V1 with the record beneath it), only once the reader has a town. */
function localDesk(
  t: Theme,
  locale: Locale,
  desks: Desks,
  town: string,
  towns: readonly CivicScope[],
  wide: boolean
): BoxElement {
  const copy = CIVIC_VOTES_COPY[locale];
  const open = desks.local.kind === 'ready' ? desks.local.ballots.length : 0;
  return section(t, { id: 'consensus-desk', surface: 'desk' }, [
    tabs(t, locale, 'local', true),
    rule(t, 'hair', { margin: { vertical: t.space(3) } }),
    kicker(t, copy.kicker),
    heading(t, town, { step: STEPS.headline, id: 'consensus-desk:town' }),
    inked('soft', {}, [paragraph(t, copy.deck, { step: STEPS.standfirst })]),
    spacer(t.space(4)),
    townBand(t, locale, towns, town, open),
    rule(t, 'heavy', { margin: { vertical: t.space(4) } }),
    ...deskBody(t, locale, 'local', desks.local, desks, copy.noneOpen(town), wide),
  ]);
}

/**
 * The locality desk's sizes: the stylesheet's rows (`LocalityDesk.module.css`)
 * in rem, vw and CSS px, read at the theme's zoom.
 */
const LOCALITY = {
  /** `.inner`: the panel column's bounds, the columns' gap, the inner width. */
  panelMinRem: 20,
  panelMaxRem: 26,
  columnGap: { minRem: 2, vw: 4, maxRem: 3 },
  rowGapRem: 1.5,
  innerMaxRem: 74,
  /** `.desk`: the block padding. */
  padding: { minRem: 1.5, vw: 5, maxRem: 3 },
  /** `@media (max-width: 800px) .inner`: one column under this CSS width. */
  stackBelowPx: 800,
  /** `.chip`: the body face at this weight. */
  chipWeight: 600,
} as const;

/** The site's small steps: `text-sm` and `text-xs` are one and two steps under the base. */
const SMALL = -1;
const SMALLER = -2;

/** A hair-ruled quiet link (`.quiet`): the label in the meta face over its own rule. */
const quiet = (t: Theme, label: string, id: string, target: Target): BoxElement =>
  column({ alignSelf: 'center' }, [
    choice(t, label, { id, target, role: 'meta', step: SMALLER }),
    rule(t, 'hair'),
  ]);

/**
 * The locality panel's face: what the reader can do about their town. A
 * settled reader may change it or read the whole country; a detected town
 * asks to be confirmed; otherwise the ask - the red locate door, "או", the
 * quick picks as pills, the town field (which takes no typing on the
 * canvas) with its bordered door, the country, the privacy line - and the
 * device's failure, if any, in the red.
 */
function localityPanel(t: Theme, locale: Locale, locality: Locality): Element[] {
  const words = LOCALITY_DESK_COPY[locale];
  const country = quiet(t, words.readAll, 'locality:all', {
    kind: 'leaves',
    path: chapterDoor('desk', null, locale).path,
  });
  if (locality.detected) {
    return [
      door(t, `${words.confirmYes} ${words.confirmGlyph}`, {
        id: 'locality:confirm',
        target: { kind: 'acts', act: 'town', town: locality.detected },
        stretch: true,
      }),
      door(t, words.confirmNo, {
        id: 'locality:dismiss',
        target: { kind: 'acts', act: 'dismiss' },
        variant: 'outline',
        stretch: true,
      }),
    ];
  }
  if (locality.town && !locality.asking) {
    return [
      door(t, words.change, {
        id: 'locality:change',
        target: { kind: 'acts', act: 'change' },
        variant: 'ink',
        stretch: true,
      }),
      country,
    ];
  }
  const failure = locality.failed
    ? {
        unsupported: words.errNoGeoSupport,
        nearby: words.errNoMatchNearby,
        permission: words.errNoPermission,
      }[locality.failed]
    : null;
  const orFont = t.font(SMALLER, 'meta', DOOR_LABEL_WEIGHT);
  const divider = row({ align: 'center', gap: t.space(2) }, [
    rule(t, 'hair', { grow: 1, alignSelf: 'center' }),
    inked('faint', {}, [text(runsOf(words.or, orFont), { lineHeight: t.lineHeight(orFont) })]),
    rule(t, 'hair', { grow: 1, alignSelf: 'center' }),
  ]);
  const chips = row(
    { gap: t.space(2), wrap: true, justify: 'center' },
    quickPicksFor(locality.town).map(({ name }, index) =>
      framed(
        t,
        'hair',
        { padding: { vertical: t.space(2), horizontal: t.space(4) } },
        [
          choice(t, name, {
            id: `locality:town:${index}`,
            target: { kind: 'acts', act: 'town', town: name },
            step: SMALL,
            weight: LOCALITY.chipWeight,
          }),
        ],
        { radius: t.radius('pill') }
      )
    )
  );
  const fieldFont = t.font(STEPS.standfirst, 'body');
  const field = row({ align: 'end', gap: t.space(3) }, [
    column({ grow: 1, shrink: 1, gap: t.space(2) }, [
      inked('soft', {}, [
        text(runsOf(words.townPlaceholder, fieldFont), { lineHeight: t.lineHeight(fieldFont) }),
      ]),
      rule(t, 'rule'),
    ]),
    // The site's disabled button: paper, a hair outline, the label let up.
    framed(t, 'hair', { padding: { vertical: t.space(3), horizontal: t.space(6) } }, [
      inked('faint', {}, [
        paragraph(t, words.openBoard, { role: 'display', weight: DOOR_LABEL_WEIGHT }),
      ]),
    ]),
  ]);
  const privacyFont = t.font(SMALLER, 'meta');
  return [
    locality.locating
      ? label(t, words.locating)
      : door(t, words.locateCta, {
          id: 'locality:locate',
          target: { kind: 'acts', act: 'locate' },
          stretch: true,
        }),
    ...(failure ? [paragraph(t, failure, { step: SMALL, ink: 'red' })] : []),
    divider,
    chips,
    field,
    country,
    inked('faint', { alignSelf: 'stretch' }, [
      text(runsOf(words.privacy, privacyFont), {
        lineHeight: t.lineHeight(privacyFont),
        textAlign: 'center',
      }),
    ]),
  ];
}

/**
 * The locality desk: whose day this is. The story column asks for the
 * reader's town - or, once they chose, names it in the red - and the panel
 * beside it (a card, 20 to 26rem, under the story on a narrow frame) holds
 * what they can do about it. Heavy rules close the desk above and below.
 */
function localityDesk(t: Theme, locale: Locale, locality: Locality, frame: FrameSize): BoxElement {
  const words = LOCALITY_DESK_COPY[locale];
  const r = rulers(t, frame);
  const headline = { step: STEPS.headline, id: 'locality-desk:headline' } as const;
  const face = locality.detected
    ? {
        kicker: words.kicker,
        headline: accented(t, words.confirmLede, locality.detected, headline),
        lede: words.confirmAsk,
      }
    : locality.town && !locality.asking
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
  const story = column({ gap: t.space(3), grow: 1, shrink: 1, basis: 0 }, [
    kicker(t, face.kicker, { tick: true }),
    face.headline,
    inked('soft', {}, [paragraph(t, face.lede, { step: STEPS.body })]),
  ]);
  const panel = card(
    t,
    'rule',
    {
      padding: t.space(6),
      gap: t.space(3),
      basis: r.rem(LOCALITY.panelMaxRem),
      minWidth: r.rem(LOCALITY.panelMinRem),
      shrink: 1,
    },
    localityPanel(t, locale, locality),
    { id: 'locality:panel', radius: t.radius('card') }
  );
  const stacked = r.css.width <= LOCALITY.stackBelowPx;
  const inner = stacked
    ? column({ gap: r.rem(LOCALITY.rowGapRem), alignSelf: 'stretch' }, [story, panel])
    : row(
        {
          gap: r.fl(LOCALITY.columnGap),
          align: 'start',
          alignSelf: 'center',
          width: '100%',
          maxWidth: r.rem(LOCALITY.innerMaxRem),
        },
        [story, panel]
      );
  return section(
    t,
    {
      id: 'locality-desk',
      surface: 'desk',
      style: { padding: { horizontal: t.space(6), vertical: 0 } },
    },
    [
      rule(t, 'heavy'),
      spacer(r.fl(LOCALITY.padding)),
      inner,
      spacer(r.fl(LOCALITY.padding)),
      rule(t, 'heavy'),
    ]
  );
}

/** The Knesset's desk: the national edition, read as the town's is. */
function nationalDesk(t: Theme, locale: Locale, desks: Desks, wide: boolean): BoxElement {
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
      : deskBody(t, locale, 'national', desks.national, desks, words.emptyLede, wide)),
  ]);
}

/**
 * The join section's sizes: the stylesheet's rows (`HowToJoin.module.css`) in
 * rem, vw, vh and ch, read at the theme's zoom.
 */
const JOIN = {
  /** `.inner`: the column's width and the gap between the lead, the doors and the routes. */
  innerMaxRem: 64,
  innerGap: { minRem: 2, vh: 5, maxRem: 3.5 },
  /** `.lead`, `.headline`, `.standfirst`, `.kicker`. */
  leadGap: { minRem: 0.75, vh: 1.6, maxRem: 1.25 },
  headlineFont: { minRem: 2.2, vw: 3.6, maxRem: 4 },
  headlineWeight: 900,
  headlineCh: 16,
  standfirstFont: { minRem: 1, vw: 1.35, maxRem: 1.22 },
  standfirstCh: 46,
  kickerFont: { minRem: 0.6, vw: 0.75, maxRem: 0.72 },
  kickerWeight: 800,
  /** `.leadActions`. */
  actionsGap: { minRem: 0.85, vw: 1.6, maxRem: 1.5 },
  actionsTop: { minRem: 0.5, vh: 1.2, maxRem: 1 },
  /** `.routes`: three across, then one under 1000 CSS px (`@media (max-width: 1000px)`). */
  routesMaxRem: 68,
  routesGap: { minRem: 1.25, vw: 2.5, maxRem: 2.5 },
  stackBelowPx: 1000,
  stackedMaxRem: 42,
  stackedGap: { minRem: 1.1, vh: 3, maxRem: 1.75 },
  /** `.route`: the rule above, the gap within. */
  routeTop: { minRem: 0.85, vh: 1.8, maxRem: 1.35 },
  routeGapRem: 0.55,
  /** `.routePlate`: the plate's height and the space under it (its 26% border is under the veil floor). */
  plateHeight: { minRem: 6, vh: 15, maxRem: 9.5 },
  plateBottomRem: 0.35,
  /** `.routeIndex`, `.routeLabel`, `.routeBody`, `.routeCta`. */
  indexFont: { minRem: 0.62, vw: 0.8, maxRem: 0.76 },
  indexWeight: 800,
  labelFont: { minRem: 1.15, vw: 1.8, maxRem: 1.55 },
  labelWeight: 850,
  bodyFont: { minRem: 0.94, vw: 1.15, maxRem: 1.05 },
  bodyCh: 34,
  ctaFont: { minRem: 0.68, vw: 0.82, maxRem: 0.78 },
  ctaWeight: 800,
  ctaTopRem: 0.35,
} as const;

/** Where the site keeps the routes' plates. */
const ROUTE_PLATES = '/press/routes/';

/** The plates the join section prints, by source. */
export const routePlates = (locale: Locale): string[] =>
  HOW_TO_JOIN_COPY[locale].routes.map((route) => `${ROUTE_PLATES}${route.art}`);

/** The widest a plate prints, model px: a route's third of the routes' width at the theme's zoom. */
export const plateWidthPx = (t: Theme): number =>
  Math.ceil((JOIN.routesMaxRem / HOW_TO_JOIN_COPY.he.routes.length) * CSS_REM * t.zoom);

/** A line at a stylesheet size: the face at the clamp's CSS px, its weight, its ink, its measure. */
function styled(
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

/**
 * How to join (`.section`, centred): the lead - the kicker in the red, the
 * headline, the standfirst in the soft ink - the red door and the quiet link
 * beside it, then the three routes across (one under 1000 CSS px), each a
 * rule, its **plate** (the site's illustration as lightness in the glyph
 * channel, bench30; its border's share is under the veil floor), the index
 * in the red, the label, the body and the door in the red over its rule.
 */
function join(t: Theme, locale: Locale, frame: FrameSize): BoxElement {
  const words = HOW_TO_JOIN_COPY[locale];
  const r = rulers(t, frame);
  const stacked = r.css.width <= JOIN.stackBelowPx;
  const routes = words.routes.map((route) => {
    return column(
      {
        gap: r.rem(JOIN.routeGapRem),
        basis: 0,
        grow: 1,
        shrink: 1,
        ...(stacked ? { alignSelf: 'stretch' } : {}),
      },
      [
        rule(t, 'rule'),
        spacer(r.fl(JOIN.routeTop) - r.rem(JOIN.routeGapRem)),
        // The site's border on the plate (26% ink) is under the veil floor: the plate alone prints.
        picture(
          `${ROUTE_PLATES}${route.art}`,
          { height: r.fl(JOIN.plateHeight), alignSelf: 'stretch' },
          { id: `join:plate:${route.href}` }
        ),
        spacer(r.rem(JOIN.plateBottomRem)),
        styled(r, route.index, JOIN.indexFont, 'meta', JOIN.indexWeight, { ink: 'red' }),
        styled(r, route.label, JOIN.labelFont, 'display', JOIN.labelWeight, { lead: 'tight' }),
        inked('soft', {}, [
          styled(r, route.body, JOIN.bodyFont, 'body', undefined, { ch: JOIN.bodyCh }),
        ]),
        box({ height: r.rem(JOIN.ctaTopRem), grow: 1 }, []),
        column({ alignSelf: 'start' }, [
          choice(t, route.cta, {
            id: `join:${route.href}`,
            target: { kind: 'leaves', path: route.href },
            role: 'meta',
            ink: 'red',
          }),
          rule(t, 'rule'),
        ]),
      ],
      { id: `join:route:${route.href}` }
    );
  });
  const lead = column({ gap: r.fl(JOIN.leadGap), align: 'center' }, [
    styled(r, words.kicker, JOIN.kickerFont, 'meta', JOIN.kickerWeight, {
      ink: 'red',
      align: 'center',
    }),
    styled(r, words.headline, JOIN.headlineFont, 'display', JOIN.headlineWeight, {
      align: 'center',
      ch: JOIN.headlineCh,
      id: 'join:headline',
      lead: 'tight',
    }),
    inked('soft', { alignSelf: 'center' }, [
      styled(r, words.standfirst, JOIN.standfirstFont, 'body', undefined, {
        align: 'center',
        ch: JOIN.standfirstCh,
      }),
    ]),
    row(
      {
        gap: r.fl(JOIN.actionsGap),
        align: 'center',
        wrap: true,
        justify: 'center',
        margin: { top: r.fl(JOIN.actionsTop) },
      },
      [
        door(t, words.primaryCta, {
          id: 'join:door',
          target: { kind: 'leaves', path: JOIN_DOOR },
        }),
        choice(t, words.secondaryCta, {
          id: `join:${JOIN_ASIDE}`,
          target: { kind: 'leaves', path: JOIN_ASIDE },
          role: 'meta',
        }),
      ]
    ),
  ]);
  const grid = stacked
    ? column(
        { gap: r.fl(JOIN.stackedGap), maxWidth: r.rem(JOIN.stackedMaxRem), alignSelf: 'center' },
        routes
      )
    : row(
        {
          gap: r.fl(JOIN.routesGap),
          align: 'stretch',
          alignSelf: 'center',
          width: '100%',
          maxWidth: r.rem(JOIN.routesMaxRem),
        },
        routes
      );
  return section(t, { id: 'join' }, [
    column(
      {
        gap: r.fl(JOIN.innerGap),
        alignSelf: 'center',
        width: '100%',
        maxWidth: r.rem(JOIN.innerMaxRem),
        align: 'stretch',
      },
      [lead, grid]
    ),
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
  const breakpoint = t.breakpoint(frame.width);
  const wide = breakpoint === 'lg' || breakpoint === 'xl';
  const sections = [
    opening(t, frame, input),
    masthead(t, locale),
    ...(town !== null ? [localDesk(t, locale, desks, town, input.field.towns, wide)] : []),
    localityDesk(t, locale, desks.locality, frame),
    nationalDesk(t, locale, desks, wide),
    join(t, locale, frame),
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
