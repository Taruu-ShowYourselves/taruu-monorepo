/**
 * Taruu's homepage (docs/REAL_TIME_DIFFUSION_UI.md §11), composed in the
 * readable homepage's order from the copy modules the site prints: the
 * opening (the nav dock stands over the page as the site's masthead, §13.6),
 * the town's desk, the locality desk, the Knesset's desk, how to join, the
 * score claim, the map desk, the colophon. Pure: copy, the desks'
 * data and the theme in, an element tree out.
 */

import {
  composeBoard,
  composeQueue,
  type VoteVariant,
} from '@sync/civic/living-consensus/civic-votes';
import { CIVIC_VOTES } from '@sync/civic/living-consensus/params';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import type { CivicScope } from '@sync/civic/living-consensus/domain';
import { quickPicksFor } from '@sync/civic/locality';
import { formatScore, scoreBand } from '@sync/civic/living-consensus/score';
import { STAGE_COPY, type StageCopy } from '@sync/civic/press/BeatStages.copy';
import { CHAPTER_CTA_COPY, CHAPTER_DOORS, chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { atDepth, CARD_DEPTH, CARD_MARKS, CARD_SLOTS } from '@sync/civic/press/field';
import type { LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import {
  bandGlyph,
  scoreCards,
  type ScoreCard,
  type ScoreSource,
} from '@sync/civic/press/score-cards';
import { CONTACT_EMAIL, KNESSET_SCOPE, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { COLOPHON_COPY, type ColophonCopy } from '@sync/civic/press/Colophon.copy';
import { hasLaunched } from '@sync/civic/launch';
import { SUBSCRIBE_FORM_COPY } from '@sync/civic/press/SubscribeForm.copy';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import { KNESSET_DESK_COPY } from '@sync/civic/press/KnessetDesk.copy';
import { LOCALITY_DESK_COPY } from '@sync/civic/press/LocalityDesk.copy';
import { FRONT_PAGE_CHAPTERS, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import {
  accented,
  ballot,
  box,
  CARD,
  card,
  choice,
  chunked,
  column,
  door,
  filled,
  framed,
  ground,
  heading,
  inked,
  instrument,
  kicker,
  paragraph,
  picture,
  queue,
  row,
  rule,
  runsOf,
  section,
  spacer,
  text,
  veil,
  type Locale,
  type Target,
  type Theme,
  type HoverSpec,
  type SectionProps,
} from '../components';
import { closingBoard } from '../components/votes/closing-board';
import type { BoxElement, Edges, Element, Style, TextElement } from '../layout';
import { CSS_REM, fluid, type Fluid, type Surface } from '../tokens';
import type { DeskName, Desks, DeskState, Locality } from './desks';
import { sheetReserve } from './dock';
import { opening, rulers, slotInset, type OpeningInput, type Rulers } from './intro';
import { mapDesk } from './map-desk';

export interface HomeInput extends OpeningInput {
  readonly desks: Desks;
  /** The version of the votes section the local desk prints (§13.12); null for its own. */
  readonly version: VoteVariant | null;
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
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { HOME_SECTIONS, type DeskTab, type HomeSection } from '@sync/civic/press/home-sections';

export { HOME_SECTIONS, type HomeSection };

/**
 * Hierarchy as relative rules (§4): a section's headline sits this many steps
 * above its body, a display headline further, a kicker at the body.
 */
const STEPS = { display: 5, headline: 3, standfirst: 1, body: 0, kicker: 0 } as const;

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
const SHEETS: ReadonlySet<HomeSection> = new Set<HomeSection>([
  'consensus-desk',
  'locality-desk',
  'knesset-desk',
  'join',
  'claim',
  'map-desk',
]);

/** A section's props on the homepage: a sheet's floor, reserve and centring where the site gives them. */
const sheet = (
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
const DOOR_LABEL_WEIGHT = 800;

/** The desk's two columns at `lg` (`.next`): the card's share and the rail's. */
const DESK_COLUMNS = { card: 2.2, rail: 1 } as const;

/** Where the join section's red door and its quiet link lead (`HowToJoin`'s lead actions). */
const JOIN_DOOR = 'sign-up';
const JOIN_ASIDE = 'what-is-taruu';

/**
 * The colophon's table (`Colophon.module.css`, `SubscribeForm.module.css`,
 * `NewsButton.module.css`): its breakpoints, sizes, shares and the site's
 * opacities on the ink paper.
 */
const COLOPHON = {
  /** `.subscribe` and `.imprint` set in two columns from this CSS width (`@media (min-width: 900px)`). */
  twoColumnsFromPx: 900,
  /** `.cols` drops to two columns under this width (`@media (max-width: 600px)`). */
  narrowColsBelowPx: 600,
  /** `.colophon` `padding-block: clamp(--space-10, 4vw, --space-16)`. */
  padBlock: { minRem: 2.5, vw: 4, maxRem: 4 } satisfies Fluid,
  /** `.subHead`: the display face at 900, `clamp(--text-4xl, 5.5vw, --text-8xl)`, line-height 0.88. */
  subHeadFont: { minRem: 2.488, vw: 5.5, maxRem: 5.16 } satisfies Fluid,
  subHeadWeight: 900,
  subHeadLead: 0.88,
  /** `.imprint` at two columns: `1.4fr 2fr`, the brand to the columns of pages. */
  imprint: { brand: 1.4, nav: 2 },
  /** `.tagline` `max-width: 22rem`. */
  taglineMaxRem: 22,
  /** `.input`: the meta face, `clamp(--text-base, 1.6vw, --text-xl)`, `min-inline-size: 16rem`. */
  inputFont: { minRem: 1, vw: 1.6, maxRem: 1.44 } satisfies Fluid,
  inputMinRem: 16,
  /** The site's opacities on the ink paper, each a veil (`.tagline`, `.col a`, `.contactMail`, `.bottom`, `.fieldKicker`). */
  alpha: { tagline: 0.75, link: 0.82, mail: 0.92, bottom: 0.55, fieldKicker: 0.7 },
  /** `.contactMail` `padding-block-end: 0.12em` over its red hair rule. */
  mailRuleGapEm: 0.12,
  /** `NewsButton` `.sm` and `.lg`: a door's step on the scale and its padding rows. */
  door: {
    sm: { step: -1, padding: { vertical: 2, horizontal: 4 } },
    lg: { step: 1, padding: { vertical: 4, horizontal: 8 } },
  },
  /** The site's mono weights on the ink paper: `.kicker` and the heads at 800, `.fieldKicker` and `.contactMail` at 700. */
  weight: { head: 800, field: 700, link: 500, liveFlag: 800 },
  /** The scale's steps the colophon sets: `--text-xs`, `--text-sm`, `--text-lg`, `--text-5xl`. */
  step: { xs: -2, sm: -1, lg: 1, wordmark: 6 },
} as const;

/** The colophon's three columns of pages (`.cols`): each head's copy and its pages' copy and paths, in the site's order. */
const COLOPHON_COLUMNS = [
  {
    head: 'productHead',
    pages: [
      ['about', 'about'],
      ['votes', 'votes'],
      ['economics', 'economics'],
      ['treasury', 'treasury'],
    ],
  },
  {
    head: 'supportHead',
    pages: [
      ['faq', 'faq'],
      ['pricing', 'pricing'],
      ['contact', 'support'],
    ],
  },
  {
    head: 'legalHead',
    pages: [
      ['privacy', 'privacy'],
      ['terms', 'terms'],
      ['refund', 'refund'],
    ],
  },
] as const satisfies readonly {
  readonly head: keyof ColophonCopy;
  readonly pages: readonly (readonly [keyof ColophonCopy, string])[];
}[];

/** The site's anchor for the subscribe form on its homepage. */
const SUBSCRIBE_ANCHOR = '#subscribe';

/** A small line in the meta face and the glyph ink: a desk's name, a note. */
const label = (t: Theme, copy: string) => paragraph(t, copy, { step: STEPS.kicker, role: 'meta' });

/**
 * The desks' tab strip (`DeskTabs.module.css`): the block sits a `--space-3`
 * under the dock, not the sheet's reserve (`.section.section` outranks the
 * site layer); its editions switch at the foot, under a heavy rule, the two
 * tabs centred and hanging from it folder-style - the open one a solid ink
 * block with its name in the paper, the resting one an outline on the
 * paper's edge, rounded away from the rule, that opens the other desk
 * (never a choice that scrolls to itself; without a town the local tab opens
 * the locality desk, where a town is chosen).
 */
const DESK_TABS_STRIP = {
  /** `--np-desk-top-pad`: the block's own top padding, a spacing row. */
  topPadRow: 3,
  /** `--np-desk-tabs-h`: the strip's height at least. */
  minHeightRem: 3.25,
  /** `.tabs` gap, a spacing row. */
  gapRow: 2,
  /** `.tab`: the display face at `clamp(var(--text-base), 2vw, var(--text-xl))`, black. */
  font: { minRem: 1, vw: 2, maxRem: 1.44 } satisfies Fluid,
  weight: 900,
  /** `.tab` padding: em above and below, a spacing row aside; the corners away from the rule. */
  padEm: { top: 0.3, bottom: 0.25 },
  padRow: 6,
  radiusRow: 2,
} as const;

function deskTabs(t: Theme, r: Rulers, locale: Locale, at: DeskTab, hasTown: boolean): BoxElement {
  const words = DESK_TABS_COPY[locale];
  const font = t.fontPx(r.fl(DESK_TABS_STRIP.font) / t.zoom, 'display', DESK_TABS_STRIP.weight);
  const pad = {
    top: DESK_TABS_STRIP.padEm.top * font.sizePx,
    bottom: DESK_TABS_STRIP.padEm.bottom * font.sizePx,
    horizontal: t.space(DESK_TABS_STRIP.padRow),
  };
  const radius = t.space(DESK_TABS_STRIP.radiusRow);
  const editions = {
    local: { label: words.localTab, section: hasTown ? 'consensus-desk' : 'locality-desk' },
    national: { label: words.nationalTab, section: 'knesset-desk' },
  } as const;
  const tab = (edition: DeskTab): BoxElement => {
    const { label: name, section: opens } = editions[edition];
    return edition === at
      ? filled(
          'ink',
          { padding: pad },
          [text(runsOf(name, font), { lineHeight: t.lineHeight(font) })],
          { radius }
        )
      : card(
          t,
          'hair',
          { padding: pad },
          [
            inked('soft', {}, [
              choice(t, name, {
                id: `tab:${at}:${opens}`,
                target: { kind: 'opens', section: opens },
                font,
                hover: INK_HOVER,
              }),
            ]),
          ],
          { radius }
        );
  };
  return column({ alignSelf: 'stretch' }, [
    rule(t, 'heavy'),
    row(
      {
        justify: 'center',
        align: 'start',
        gap: t.space(DESK_TABS_STRIP.gapRow),
        minHeight: r.rem(DESK_TABS_STRIP.minHeightRem),
      },
      [tab('local'), tab('national')]
    ),
  ]);
}

/** A desk's body for its state: the loading copy, the unavailable copy, or the day's questions. */
/**
 * The site's wide board row (`.boardRow`: `9rem minmax(0, 1fr) minmax(14rem, 0.8fr)`): the
 * time column in rems, the answers' floor in rems and their share of the topic's growth.
 */
const BOARD_COLUMNS = { timeRem: 9, answersRem: 14, answersGrow: 0.8 } as const;

/**
 * The desk's body in the version the URL names (§13.12): the closing board,
 * or the homepage's own - the card and its queue - for V1 and every version
 * not yet printed on the canvas.
 */
function deskBody(
  t: Theme,
  r: Rulers,
  locale: Locale,
  desk: DeskName,
  state: DeskState,
  desks: Desks,
  empty: string,
  wide: boolean,
  version: VoteVariant | null
): Element[] {
  const copy = CIVIC_VOTES_COPY[locale];
  const { now } = desks;
  if (state.kind === 'loading') return [label(t, copy.opening)];
  if (state.kind === 'unavailable') return [paragraph(t, copy.unavailable, { step: STEPS.body })];
  if (version === 'closing') {
    return [
      closingBoard(t, composeBoard(state.ballots, now), {
        id: `${desk}:closing`,
        copy,
        locale,
        now,
        wide: wide
          ? {
              time: r.rem(BOARD_COLUMNS.timeRem),
              answers: r.rem(BOARD_COLUMNS.answersRem),
              answersGrow: BOARD_COLUMNS.answersGrow,
            }
          : null,
      }),
    ];
  }
  const day = composeQueue(state.ballots, now);
  // The question the reader brought onto the card, or the day's first.
  const at = Math.max(
    0,
    day.queue.findIndex((item) => item.vote.id === desks.showing[desk])
  );
  const current = day.queue[at];
  if (!current) return [paragraph(t, empty, { step: STEPS.standfirst })];
  const card = ballot(t, current, {
    id: `${desk}:ballot`,
    locale,
    copy,
    now,
    desk,
    // "1 מתוך 12": the site counts the day's queue (`NextQuestion`), not every open question.
    position: at + 1,
    total: day.queue.length,
    questionFont: t.fontPx(r.fl(CARD.question.font) / t.zoom, 'display', CARD.question.weight),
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
  return [body];
}

/**
 * The town band (`.towns`): the towns with open votes, the busiest first,
 * the site's `scopeLinks` of them set as choices with their counts (the
 * rest wait behind "כל הרשויות"); the reader's own in the ink with the
 * site's rule under it in the red, the others in the soft ink; and the door
 * to every town.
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
  // The site sets `scopeLinks` towns as links; the rest wait behind "כל הרשויות" (`SectionHead`).
  const chips = listed.slice(0, CIVIC_VOTES.scopeLinks).map((scope) => {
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
    // `.allTowns summary`: bold in the ink, a touch target tall; here the door to every town.
    choice(t, copy.allTowns, {
      id: 'consensus-desk:all-towns',
      hover: RED_HOVER,
      target: { kind: 'leaves', path: chapterDoor('desk', null, locale).path },
      role: 'meta',
      weight: 700,
      style: { minHeight: t.space(12), justify: 'center' },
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
  frame: FrameSize,
  wide: boolean,
  version: VoteVariant | null
): BoxElement {
  const copy = CIVIC_VOTES_COPY[locale];
  const open = desks.local.kind === 'ready' ? desks.local.ballots.length : 0;
  const r = rulers(t, frame);
  return section(t, deskSheet(t, frame, 'consensus-desk'), [
    // The desk's own section (`CivicVotes.module.css` `.section`): its block padding and the gap to the card.
    column(
      {
        gap: t.space(DESK_SECTION.gapRow),
        padding: {
          top: t.space(DESK_SECTION.padRows.top),
          bottom: t.space(DESK_SECTION.padRows.bottom),
        },
      },
      [
        column({}, [
          kicker(t, copy.kicker),
          heading(t, town, { step: STEPS.headline, id: 'consensus-desk:town' }),
          inked('soft', {}, [paragraph(t, copy.deck, { step: STEPS.standfirst })]),
          spacer(t.space(4)),
          townBand(t, locale, towns, town, open),
        ]),
        column({}, [
          rule(t, 'heavy'),
          ...deskBody(
            t,
            r,
            locale,
            'local',
            desks.local,
            desks,
            copy.noneOpen(town),
            wide,
            version
          ),
        ]),
      ]
    ),
    box({ grow: 1 }, []),
    deskTabs(t, r, locale, 'local', true),
  ]);
}

/** The town desk's section (`CivicVotes.module.css` `.section`): its grid gap and block padding, in spacing rows. */
const DESK_SECTION = { gapRow: 6, padRows: { top: 6, bottom: 12 } } as const;

/** A desk's sheet: the tab block's own top padding, its content from the top, the strip flush at its foot. */
const deskSheet = (t: Theme, frame: FrameSize, id: HomeSection): SectionProps =>
  sheet(t, frame, {
    id,
    surface: 'desk',
    reserve: t.space(DESK_TABS_STRIP.topPadRow),
    padding: { horizontal: t.space(6), bottom: 0 },
    style: { justify: 'start' },
  });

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
/** `.textLink:hover` and `.leadQuiet:hover` (the quiet links): the red. */
const RED_HOVER: HoverSpec = { ink: 'red' };
/** `.routeCta:hover` and `.questionSecondary:hover`: a red link turns ink. */
const INK_HOVER: HoverSpec = { ink: 'ink' };
/** `.voteCta:hover`: its rule under the label turns red. */
const VOTE_CTA_HOVER: HoverSpec = { underline: { rule: 'rule', ink: 'red' } };

/** A hair-ruled quiet link (`.quiet`): the label in the meta face over its own rule. */
const quiet = (t: Theme, label: string, id: string, target: Target): BoxElement =>
  column({ alignSelf: 'center' }, [
    choice(t, label, { id, target, role: 'meta', step: SMALLER, hover: RED_HOVER }),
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
    sheet(t, frame, {
      id: 'locality-desk',
      surface: 'desk',
      padding: { horizontal: t.space(6), bottom: 0 },
    }),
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
function nationalDesk(
  t: Theme,
  locale: Locale,
  desks: Desks,
  frame: FrameSize,
  wide: boolean
): BoxElement {
  const words = KNESSET_DESK_COPY[locale];
  const empty: Element[] =
    desks.national.kind === 'ready' && desks.national.ballots.length === 0
      ? [
          paragraph(t, words.emptyLede, { step: STEPS.standfirst }),
          paragraph(t, words.emptyNote, { step: STEPS.body }),
          choice(t, words.emptyCta, {
            id: 'knesset:about',
            hover: VOTE_CTA_HOVER,
            target: { kind: 'leaves', path: 'knesset' },
          }),
        ]
      : [];
  const r = rulers(t, frame);
  return section(t, deskSheet(t, frame, 'knesset-desk'), [
    kicker(t, words.kicker, { tick: true }),
    accented(t, words.headlineLead, words.headlineAccent, {
      step: STEPS.headline,
      id: 'knesset-desk:headline',
    }),
    paragraph(t, words.standfirst, { step: STEPS.standfirst }),
    spacer(t.space(6)),
    ...(empty.length > 0
      ? empty
      : deskBody(t, r, locale, 'national', desks.national, desks, words.emptyLede, wide, null)),
    box({ grow: 1 }, []),
    deskTabs(t, r, locale, 'national', desks.locality.town !== null),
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
            hover: INK_HOVER,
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
          hover: INK_HOVER,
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
  return section(t, sheet(t, frame, { id: 'join' }), [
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

/**
 * The score claim (`ThesisChapters` `.chapter`, `.copy`, `.head`, `.note`,
 * `.cta`) and its stage (`BeatStages` `.stage`, `.stageKicker`, `.scoreCard`
 * and its rows), as the site's stylesheets write them. Past 1100 CSS px the
 * cards hang at their slots behind the centred claim, each at its depth;
 * from there down the site stacks them under the claim as a grid at full
 * depth - three across, two on a phone with the last cards folded away.
 */
const CLAIM = {
  /** `.chapter` padding-block-end: clamp(space-8, 8vh, space-16). */
  padBottom: { minRem: 2, vh: 8, maxRem: 4 },
  /** `.copy`: inline-size min(100% - 2 gutters, 52rem), row gap space-4. */
  copyMaxRem: 52,
  copyGapRem: 1,
  /** `.head`: clamp(text-2xl, 4.6vw, text-5xl), 900, line-height 1.12. */
  headFont: { minRem: 1.728, vw: 4.6, maxRem: 2.986 },
  headWeight: 900,
  headLead: 1.12,
  /** `.note`: clamp(text-base, 1.6vw, text-lg) over 44ch, line-height 1.55. */
  noteFont: { minRem: 1, vw: 1.6, maxRem: 1.2 },
  noteCh: 44,
  noteLead: 1.55,
  /** `.cta`: margin-block-start space-2, mono text-sm 800, padding 0.7em 1.5em, the glyph 0.5em on. */
  ctaTopRem: 0.5,
  ctaPadEm: { vertical: 0.7, horizontal: 1.5 },
  /** `.stage` inset: clamp(5rem, 11vh, 7.5rem) 0 clamp(2.5rem, 7vh, 5rem). */
  stageTop: { minRem: 5, vh: 11, maxRem: 7.5 },
  stageBottom: { minRem: 2.5, vh: 7, maxRem: 5 },
  /** `.stageKicker`: bottom clamp(1.6rem, 4vh, 3.5rem), end max(50% - 42rem, 4vw), mono clamp(0.54rem, 0.66vw, 0.68rem) 800. */
  kickerBottom: { minRem: 1.6, vh: 4, maxRem: 3.5 },
  kickerEndHalfRem: 42,
  kickerEndVw: 4,
  kickerFont: { minRem: 0.54, vw: 0.66, maxRem: 0.68 },
  kickerWeight: 800,
  /** `.scoreCard`: min(17vw, 13rem) wide, gap 0.34rem, padding 0.85rem 0.95rem; its 24% border is under the veil floor. */
  cardWidth: { minRem: 0, vw: 17, maxRem: 13 },
  cardGapRem: 0.34,
  cardPadRem: { vertical: 0.85, horizontal: 0.95 },
  /** `.scoreLabel`: body 0.68rem 750 in the soft ink. */
  labelFontRem: 0.68,
  labelWeight: 750,
  /** `.demoStamp`: 0.4rem on, padding 0.05rem 0.32rem, mono 0.5rem 800 punched from the red. */
  stampGapRem: 0.4,
  stampPadRem: { vertical: 0.05, horizontal: 0.32 },
  stampFontRem: 0.5,
  stampWeight: 800,
  /** `.scoreValue`: display clamp(1.3rem, 2vw, 2rem) 900, line-height 0.98, in the red when the band is down. */
  valueFont: { minRem: 1.3, vw: 2, maxRem: 2 },
  valueWeight: 900,
  valueLead: 0.98,
  /** `.scoreBandGlyph`: 0.55em of the value. */
  glyphEm: 0.55,
  /** `.scoreMark`: min(8vw, 5.5rem) wide at 68% of the ink. */
  markWidth: { minRem: 0, vw: 8, maxRem: 5.5 },
  markShare: 0.68,
  /** `.scoreTrack`: 0.38rem tall (its 12% ground is under the floor); the zero mark 1px, 0.12rem past each edge. */
  trackRem: 0.38,
  zeroPastRem: 0.12,
  zeroPx: 1,
  /** `.scoreSub`: mono 0.52rem in the soft ink. */
  subFontRem: 0.52,
  /** Stacked (`max-width: 1100px`): three columns, gap space-3, row gap clamp(space-6, 5vh, space-10), padding-block-end clamp(space-8, 8vh, space-12), the kicker 0.6rem. */
  stackBelowPx: 1100,
  stackedColumns: 3,
  stackedGapRem: 0.75,
  stackedRowGap: { minRem: 1.5, vh: 5, maxRem: 2.5 },
  stackedPadBottom: { minRem: 2, vh: 8, maxRem: 3 },
  stackedKickerRem: 0.6,
  /** A phone (`max-width: 800px`): two columns, gap space-2, the first four cards, gap 0.22rem, padding 0.6rem 0.7rem, the kicker 0.5rem. */
  phoneBelowPx: 800,
  phoneColumns: 2,
  phoneGapRem: 0.5,
  phoneCards: 4,
  phoneCardGapRem: 0.22,
  phoneCardPadRem: { vertical: 0.6, horizontal: 0.7 },
  phoneKickerRem: 0.5,
} as const;

/** The signed track's length in score points: −100 to +100. */
const TRACK_SPAN = 200;

/** The glyph stands off its label by an en space: the site's `gap: 0.5em`. */
const EN_SPACE = ' ';
const THIN_SPACE = ' ';

const PERCENT_UNIT = 100;

/** How a stacked stage sets at a CSS width: the site's two narrow grids. */
interface Stacking {
  readonly columns: number;
  readonly gapRem: number;
  readonly cards: number;
  readonly cardGapRem: number;
  readonly cardPadRem: { readonly vertical: number; readonly horizontal: number };
  readonly kickerRem: number;
}

const stackingAt = (cssWidth: number): Stacking | null =>
  cssWidth <= CLAIM.phoneBelowPx
    ? {
        columns: CLAIM.phoneColumns,
        gapRem: CLAIM.phoneGapRem,
        cards: CLAIM.phoneCards,
        cardGapRem: CLAIM.phoneCardGapRem,
        cardPadRem: CLAIM.phoneCardPadRem,
        kickerRem: CLAIM.phoneKickerRem,
      }
    : cssWidth <= CLAIM.stackBelowPx
      ? {
          columns: CLAIM.stackedColumns,
          gapRem: CLAIM.stackedGapRem,
          cards: CARD_SLOTS.length,
          cardGapRem: CLAIM.cardGapRem,
          cardPadRem: CLAIM.cardPadRem,
          kickerRem: CLAIM.stackedKickerRem,
        }
      : null;

interface ScoreCardProps {
  readonly id: string;
  readonly mark: LedgerMarkKind;
  /** The depth's scale on every size; 1 where the card sets at full depth. */
  readonly scale: number;
  /** The card's outer width, model px. */
  readonly width: number;
  readonly gapRem: number;
  readonly padRem: { readonly vertical: number; readonly horizontal: number };
}

/** A card's padding, model px, at its scale. */
const cardPadding = (r: Rulers, props: ScoreCardProps) => ({
  vertical: r.rem(props.padRem.vertical) * props.scale,
  horizontal: r.rem(props.padRem.horizontal) * props.scale,
});

/**
 * One score card's face: the label with its stamp where the score is a
 * demonstration, the signed score with its arrow (both in the red when the
 * band is down), the instrument on the magnitude, the track whose bar runs
 * from zero by the deviation, and the scope line.
 */
function scoreCardFace(
  r: Rulers,
  words: StageCopy,
  card: ScoreCard,
  props: ScoreCardProps
): Element[] {
  const { t } = r;
  const { scale, id } = props;
  const band = scoreBand(card.score);
  const red = band === 'down';
  const labelFont = t.fontPx(CLAIM.labelFontRem * CSS_REM * scale, 'body', CLAIM.labelWeight);
  const stampFont = t.fontPx(CLAIM.stampFontRem * CSS_REM * scale, 'meta', CLAIM.stampWeight);
  const valueFont = t.fontPx(fluid(CLAIM.valueFont, r.css) * scale, 'display', CLAIM.valueWeight);
  const glyphFont = t.fontPx(
    (valueFont.sizePx / t.zoom) * CLAIM.glyphEm,
    'display',
    CLAIM.valueWeight
  );
  const subFont = t.fontPx(CLAIM.subFontRem * CSS_REM * scale, 'meta');
  const label = row({ align: 'center', gap: r.rem(CLAIM.stampGapRem) * scale }, [
    inked('soft', {}, [
      text(runsOf(card.label, labelFont), { lineHeight: t.lineHeight(labelFont) }),
    ]),
    ...(card.demo
      ? [
          filled(
            'red',
            {
              padding: {
                vertical: r.rem(CLAIM.stampPadRem.vertical) * scale,
                horizontal: r.rem(CLAIM.stampPadRem.horizontal) * scale,
              },
            },
            [text(runsOf(words.demoStamp, stampFont), { lineHeight: t.lineHeight(stampFont) })],
            { id: `${id}:stamp` }
          ),
        ]
      : []),
  ]);
  const value = text(
    [
      { text: formatScore(card.score), font: valueFont, key: red ? 'red' : 'body' },
      { text: `${THIN_SPACE}${bandGlyph(band)}`, font: glyphFont, key: red ? 'red' : 'body' },
    ],
    { lineHeight: valueFont.sizePx * CLAIM.valueLead },
    { id: `${id}:value` }
  );
  const magnitude = card.score === null ? null : Math.abs(card.score);
  const mark = veil(CLAIM.markShare, {}, [
    instrument(r.fl(CLAIM.markWidth) * scale, props.mark, magnitude),
  ]);
  // Zero is drawn and the bar runs from it: its length is the deviation, not the value.
  const trackHeight = r.rem(CLAIM.trackRem) * scale;
  const past = r.rem(CLAIM.zeroPastRem) * scale;
  const from = card.score === null ? 0.5 : 0.5 + Math.min(0, card.score) / TRACK_SPAN;
  const span = card.score === null ? 0 : Math.abs(card.score) / TRACK_SPAN;
  const inner = props.width - 2 * cardPadding(r, props).horizontal;
  const track = box(
    { position: 'relative', height: trackHeight, alignSelf: 'stretch' },
    [
      filled(
        'ink',
        {
          position: 'absolute',
          inset: { top: 0, bottom: 0, start: inner * from },
          width: inner * span,
        },
        [],
        { id: `${id}:bar` }
      ),
      rule(t, 'hair', {
        position: 'absolute',
        inset: { top: -past, start: inner / 2 },
        width: t.zoom * CLAIM.zeroPx,
        height: trackHeight + 2 * past,
      }),
    ],
    { id: `${id}:track` }
  );
  const sub = inked('soft', {}, [
    text(runsOf(card.score === null ? words.scoreUnmeasured : card.sub, subFont), {
      lineHeight: t.lineHeight(subFont),
    }),
  ]);
  return [label, value, mark, track, sub];
}

const cardStyle = (r: Rulers, props: ScoreCardProps): Style => ({
  width: props.width,
  gap: r.rem(props.gapRem) * props.scale,
  padding: cardPadding(r, props),
  align: 'start',
});

/** The scattered stage: each card at its slot, scaled and veiled by its depth, the kicker at the foot. */
function scatteredStage(
  r: Rulers,
  words: StageCopy,
  cards: readonly ScoreCard[],
  frame: FrameSize
): BoxElement[] {
  const top = r.fl(CLAIM.stageTop);
  const bottom = r.fl(CLAIM.stageBottom);
  const height = Math.max(0, frame.height - top - bottom);
  const stage = box(
    { position: 'absolute', inset: { top, bottom, left: 0, right: 0 } },
    cards.flatMap((card, index) => {
      const slot = CARD_SLOTS.at(index);
      const mark = CARD_MARKS.at(index);
      if (!slot || !mark) return [];
      const scale = atDepth(CARD_DEPTH.scale, slot.depth);
      const props = {
        id: `claim:card:${card.key}`,
        mark,
        scale,
        width: r.fl(CLAIM.cardWidth) * scale,
        gapRem: CLAIM.cardGapRem,
        padRem: CLAIM.cardPadRem,
      };
      return [
        veil(
          atDepth(CARD_DEPTH.opacity, slot.depth),
          {
            ...cardStyle(r, props),
            position: 'absolute',
            inset: slotInset(slot, frame.width, height),
          },
          scoreCardFace(r, words, card, props),
          { id: props.id }
        ),
      ];
    }),
    { id: 'claim:stage' }
  );
  const end =
    r.t.zoom *
    Math.max(
      r.css.width / 2 - CLAIM.kickerEndHalfRem * CSS_REM,
      (r.css.width * CLAIM.kickerEndVw) / PERCENT_UNIT
    );
  const kicker_ = box(
    { position: 'absolute', inset: { bottom: r.fl(CLAIM.kickerBottom), end } },
    [styled(r, words.scoresKicker, CLAIM.kickerFont, 'meta', CLAIM.kickerWeight, { ink: 'red' })],
    { id: 'claim:kicker' }
  );
  return [stage, kicker_];
}

/** The stacked stage: the kicker over the cards in rows, each on its own rounded paper at full depth. */
function stackedStage(
  r: Rulers,
  words: StageCopy,
  cards: readonly ScoreCard[],
  stacking: Stacking,
  frame: FrameSize
): BoxElement {
  const { t } = r;
  const kickerFont = t.fontPx(stacking.kickerRem * CSS_REM, 'meta', CLAIM.kickerWeight);
  const gap = r.rem(stacking.gapRem);
  // The grid's width is the copy's; its columns share it less the gaps between them.
  const width = Math.min(frame.width - 2 * t.space(6), r.rem(CLAIM.copyMaxRem));
  const columnWidth = (width - (stacking.columns - 1) * gap) / stacking.columns;
  const shown = cards.slice(0, stacking.cards).flatMap((card, index) => {
    const mark = CARD_MARKS.at(index);
    if (!mark) return [];
    const props = {
      id: `claim:card:${card.key}`,
      mark,
      scale: 1,
      width: columnWidth,
      gapRem: stacking.cardGapRem,
      padRem: stacking.cardPadRem,
    };
    return [ground(cardStyle(r, props), scoreCardFace(r, words, card, props), { id: props.id })];
  });
  return column(
    { alignSelf: 'center', width, gap },
    [
      text(runsOf(words.scoresKicker, kickerFont, 'red'), { lineHeight: t.lineHeight(kickerFont) }),
      ...chunked(shown, stacking.columns).map((cells) => row({ gap, align: 'stretch' }, cells)),
    ],
    { id: 'claim:stage' }
  );
}

/** A chapter's copy: the headline (its stress in the red), the note, the door with its glyph. */
function chapterCopy(
  r: Rulers,
  locale: Locale,
  index: number,
  town: string | null
): BoxElement | null {
  const { t } = r;
  const beat = THESIS_BEATS[locale][index];
  const kind = CHAPTER_DOORS[index];
  if (!beat || !kind) return null;
  const chapterDoor_ = chapterDoor(kind, town, locale);
  const headFont = t.fontPx(fluid(CLAIM.headFont, r.css), 'display', CLAIM.headWeight);
  const noteFont = t.fontPx(fluid(CLAIM.noteFont, r.css), 'body');
  const ctaFont = t.font(SMALL, 'meta', DOOR_LABEL_WEIGHT);
  return column(
    {
      align: 'center',
      alignSelf: 'center',
      width: '100%',
      maxWidth: r.rem(CLAIM.copyMaxRem),
      gap: r.rem(CLAIM.copyGapRem),
    },
    [
      text(
        runsOf(beat.head, headFont),
        { lineHeight: headFont.sizePx * CLAIM.headLead, textAlign: 'center', balance: 0.5 },
        { id: `claim:${index}` }
      ),
      ...(beat.note !== undefined
        ? [
            inked('soft', { maxWidth: t.ch(noteFont, CLAIM.noteCh) }, [
              text(runsOf(beat.note, noteFont), {
                lineHeight: noteFont.sizePx * CLAIM.noteLead,
                textAlign: 'center',
                balance: 0.5,
              }),
            ]),
          ]
        : []),
      box({ margin: { top: r.rem(CLAIM.ctaTopRem) } }, [
        door(t, `${chapterDoor_.label}${EN_SPACE}${CHAPTER_CTA_COPY[locale].glyph}`, {
          id: `claim:${index}:door`,
          target: { kind: 'leaves', path: chapterDoor_.path },
          face: 'meta',
          step: SMALL,
          padding: {
            vertical: ctaFont.sizePx * CLAIM.ctaPadEm.vertical,
            horizontal: ctaFont.sizePx * CLAIM.ctaPadEm.horizontal,
          },
        }),
      ]),
    ],
    { id: `claim:copy:${index}` }
  );
}

/**
 * The score claim: a full-height chapter with its copy centred, and the
 * score cards behind it - or, stacked, under it - where the chapter is the
 * score's.
 */
function claim(
  t: Theme,
  locale: Locale,
  town: string | null,
  frame: FrameSize,
  scores: ScoreSource
): BoxElement {
  const r = rulers(t, frame);
  const words = STAGE_COPY[locale];
  const copies = FRONT_PAGE_CHAPTERS.flatMap((index) => {
    const copy = chapterCopy(r, locale, index, town);
    return copy ? [copy] : [];
  });
  const scored = FRONT_PAGE_CHAPTERS.some((index) => CHAPTER_DOORS[index] === 'score');
  const cards = scored ? scoreCards(scores, words, KNESSET_SCOPE) : [];
  const stacking = stackingAt(r.css.width);
  const stage = !scored
    ? []
    : stacking
      ? [stackedStage(r, words, cards, stacking, frame)]
      : scatteredStage(r, words, cards, frame);
  return section(
    t,
    {
      id: 'claim',
      surface: 'paper-2',
      full: true,
      frameHeight: frame.height,
      // The chapter is full-bleed: its field scatters to the frame's edges, not the container's.
      style: {
        position: 'relative',
        justify: 'center',
        maxWidth: frame.width,
        padding: {
          horizontal: t.space(6),
          top: sheetReserve(r),
          bottom: r.fl(stacking ? CLAIM.stackedPadBottom : CLAIM.padBottom),
        },
        gap: stacking ? r.fl(CLAIM.stackedRowGap) : 0,
      },
    },
    stacking ? [...copies, ...stage] : [...stage, ...copies]
  );
}

/** A small mono line in the red: the colophon's heads (`.contactLabel`, `.colHead`). */
const redHead = (t: Theme, copy: string, style: Style = {}): TextElement =>
  paragraph(t, copy, {
    step: COLOPHON.step.xs,
    role: 'meta',
    weight: COLOPHON.weight.head,
    ink: 'red',
    style,
  });

/**
 * The subscribe half's ask: the kicker with its square and the accented
 * headline, its second line the next vote's once the site has launched.
 */
function colophonAsk(t: Theme, r: Rulers, words: ColophonCopy, launched: boolean): BoxElement {
  const face = t.fontPx(r.fl(COLOPHON.subHeadFont) / t.zoom, 'display', COLOPHON.subHeadWeight);
  return column({ grow: 1, shrink: 1, basis: 0 }, [
    kicker(t, words.kicker, { tick: true, step: COLOPHON.step.sm }),
    text(
      [
        ...runsOf(words.subHead, face),
        { text: ` ${launched ? words.subHeadRedLive : words.subHeadRed}`, font: face, key: 'red' },
      ],
      {
        lineHeight: face.sizePx * COLOPHON.subHeadLead,
        balance: 0,
        style: { margin: { top: t.space(3), bottom: t.space(4) } },
      },
      { id: 'colophon:head' }
    ),
  ]);
}

/**
 * The subscribe half's form: the live flag as a red band once launched (the
 * clock's slot), the field's kicker, and the slab - the field printing its
 * label on paper beside the red door - each leaving for the site's form.
 */
function colophonForm(t: Theme, r: Rulers, locale: Locale, launched: boolean): BoxElement {
  const words = SUBSCRIBE_FORM_COPY[locale];
  const flagFace = t.font(COLOPHON.step.lg, 'meta', COLOPHON.weight.liveFlag);
  const inputFace = t.fontPx(r.fl(COLOPHON.inputFont) / t.zoom, 'meta');
  const leaves: Target = { kind: 'leaves', path: SUBSCRIBE_ANCHOR };
  const flag = filled(
    'red',
    {
      padding: { vertical: t.space(3), horizontal: t.space(4) },
      alignSelf: 'stretch',
      justify: 'center',
      margin: { bottom: t.space(6) },
    },
    [
      text(runsOf(COLOPHON_COPY[locale].liveFlag, flagFace), {
        lineHeight: t.lineHeight(flagFace),
        textAlign: 'center',
        style: { grow: 1 },
      }),
    ]
  );
  // The field: the site's paper input, printed as a glyph-ink fill with its label punched to the ink paper.
  const field = box(
    { grow: 1, shrink: 1, minWidth: r.rem(COLOPHON.inputMinRem) },
    [
      filled(
        'ink',
        {
          padding: { vertical: t.space(4), horizontal: t.space(5) },
          grow: 1,
          justify: 'center',
        },
        [text(runsOf(words.emailLabel, inputFace), { lineHeight: t.lineHeight(inputFace) })]
      ),
    ],
    { id: 'colophon:field', meta: { role: 'choice', target: leaves } }
  );
  const { lg } = COLOPHON.door;
  return column({ gap: t.space(2), grow: 1, shrink: 1, basis: 0 }, [
    ...(launched ? [flag] : []),
    veil(COLOPHON.alpha.fieldKicker, {}, [
      paragraph(t, words.fieldKicker, {
        step: COLOPHON.step.xs,
        role: 'meta',
        weight: COLOPHON.weight.field,
      }),
    ]),
    row({ align: 'stretch', wrap: true }, [
      field,
      door(t, words.submit, {
        id: 'colophon:subscribe',
        target: leaves,
        step: lg.step,
        stretch: true,
        padding: {
          vertical: t.space(lg.padding.vertical),
          horizontal: t.space(lg.padding.horizontal),
        },
      }),
    ]),
  ]);
}

/** The imprint's brand: the wordmark, the tagline, the founders' door, the desk's address. */
function colophonBrand(t: Theme, r: Rulers, words: ColophonCopy): BoxElement {
  const mailFace = t.font(0, 'meta', COLOPHON.weight.field);
  const { sm } = COLOPHON.door;
  return column({ grow: COLOPHON.imprint.brand, shrink: 1, basis: 0, align: 'start' }, [
    choice(t, words.wordmark, {
      id: 'colophon:home',
      target: { kind: 'opens', section: 'opening' },
      step: COLOPHON.step.wordmark,
      role: 'display',
      weight: COLOPHON.subHeadWeight,
    }),
    veil(
      COLOPHON.alpha.tagline,
      { maxWidth: r.rem(COLOPHON.taglineMaxRem), margin: { vertical: t.space(3) } },
      [paragraph(t, words.tagline, { step: COLOPHON.step.lg })]
    ),
    box({ margin: { top: t.space(2) } }, [
      door(t, `${words.foundersCta} ${words.arrow}`, {
        id: 'colophon:founders',
        target: { kind: 'visits', url: WHATSAPP_FOUNDERS_LINK },
        step: sm.step,
        padding: {
          vertical: t.space(sm.padding.vertical),
          horizontal: t.space(sm.padding.horizontal),
        },
      }),
    ]),
    column({ gap: t.space(1), margin: { top: t.space(4) }, align: 'start' }, [
      redHead(t, words.contactLabel),
      veil(COLOPHON.alpha.mail, {}, [
        column({ align: 'start' }, [
          choice(t, CONTACT_EMAIL, {
            id: 'colophon:mail',
            target: { kind: 'visits', url: `mailto:${CONTACT_EMAIL}` },
            role: 'meta',
            weight: COLOPHON.weight.field,
            hover: RED_HOVER,
            style: { padding: { bottom: mailFace.sizePx * COLOPHON.mailRuleGapEm } },
          }),
          // The address's rule is the red (`border-block-end` in the red): a red fill a hair high.
          filled('red', { height: t.rule('hair'), alignSelf: 'stretch' }, []),
        ]),
      ]),
    ]),
  ]);
}

/** The imprint's three columns of pages, two on a narrow phone. */
function colophonColumns(t: Theme, r: Rulers, words: ColophonCopy): BoxElement {
  const narrow = r.css.width < COLOPHON.narrowColsBelowPx;
  return row(
    { gap: t.space(6), grow: COLOPHON.imprint.nav, shrink: 1, basis: 0, wrap: narrow },
    COLOPHON_COLUMNS.map((col) =>
      column({ gap: t.space(2), grow: 1, shrink: 1, basis: 0, align: 'start' }, [
        redHead(t, words[col.head], { margin: { bottom: t.space(1) } }),
        ...col.pages.map(([key, path]) =>
          veil(COLOPHON.alpha.link, {}, [
            choice(t, words[key], {
              id: `colophon:${path}`,
              target: { kind: 'leaves', path },
              role: 'display',
              weight: COLOPHON.weight.link,
            }),
          ])
        ),
      ])
    )
  );
}

/**
 * The colophon (`Colophon`, §13.7): the site's dark footer on the ink paper -
 * the subscribe half over the masthead rule, the imprint, the hair, the
 * bottom row. The site's faint inks are veils above the floor, so they print
 * whole; its hair rule at 30% prints whole too, as structure.
 */
function colophon(t: Theme, locale: Locale, frame: FrameSize, now: number): BoxElement {
  const words = COLOPHON_COPY[locale];
  const r = rulers(t, frame);
  const twoColumns = r.css.width >= COLOPHON.twoColumnsFromPx;
  const launched = hasLaunched(now);
  const halves = (style: Style, children: readonly Element[]) =>
    twoColumns
      ? row({ ...style, gap: t.space(8) }, children)
      : column({ ...style, gap: t.space(8) }, children);
  return section(
    t,
    {
      id: 'colophon',
      surface: 'ink',
      style: { padding: { horizontal: t.space(6), vertical: r.fl(COLOPHON.padBlock) } },
    },
    [
      halves({ align: twoColumns ? 'end' : 'stretch', padding: { bottom: t.space(8) } }, [
        colophonAsk(t, r, words, launched),
        colophonForm(t, r, locale, launched),
      ]),
      rule(t, 'heavy'),
      halves({ padding: { top: t.space(8) } }, [
        colophonBrand(t, r, words),
        colophonColumns(t, r, words),
      ]),
      rule(t, 'hair', { margin: { top: t.space(6), bottom: t.space(4) } }),
      veil(COLOPHON.alpha.bottom, {}, [
        row({ justify: 'between', align: 'center', gap: t.space(3), wrap: true }, [
          paragraph(t, words.copyright, { step: COLOPHON.step.xs, role: 'meta' }),
          paragraph(t, words.credit, { step: COLOPHON.step.xs, role: 'meta' }),
        ]),
      ]),
    ]
  );
}

export function homePage(t: Theme, frame: FrameSize, input: HomeInput): HomePage {
  const { locale, desks } = input;
  const town = desks.locality.town;
  const breakpoint = t.breakpoint(frame.width);
  const wide = breakpoint === 'lg' || breakpoint === 'xl';
  const sections = [
    opening(t, frame, input),
    ...(town !== null
      ? [localDesk(t, locale, desks, town, input.field.towns, frame, wide, input.version)]
      : []),
    localityDesk(t, locale, desks.locality, frame),
    nationalDesk(t, locale, desks, frame, wide),
    join(t, locale, frame),
    claim(t, locale, town, frame, input.field.scores),
    mapDesk(t, locale, frame, input.field.map, desks),
    colophon(t, locale, frame, desks.now),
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
