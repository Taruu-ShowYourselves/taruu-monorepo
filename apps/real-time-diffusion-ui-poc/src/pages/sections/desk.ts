/**
 * The town's desk and the Knesset's (docs/REAL_TIME_DIFFUSION_UI.md §13.7,
 * §13.12): the desk sheet with its tab strip at the foot, the town band, the
 * desk body in the version the URL names - the card and its queue, the
 * closing board, the record - and the national desk as the tab block's
 * other edition. Pure: the desks' data and the theme in, a section out.
 */

import {
  composeBoard,
  composeQueue,
  type VoteVariant,
} from '@sync/civic/living-consensus/civic-votes';
import { CIVIC_VOTES } from '@sync/civic/living-consensus/params';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import type { CivicScope } from '@sync/civic/living-consensus/domain';
import { chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { KNESSET_DESK_COPY } from '@sync/civic/press/KnessetDesk.copy';
import {
  accented,
  ballot,
  box,
  CARD,
  card,
  choice,
  column,
  filled,
  heading,
  inked,
  kicker,
  paragraph,
  queue,
  row,
  rule,
  runsOf,
  section,
  spacer,
  text,
  type Locale,
  type Theme,
  type SectionProps,
} from '../../components';
import { closingBoard } from '../../components/votes/closing-board';
import { RECORD, record } from '../../components/votes/record';
import type { BoxElement, Element } from '../../layout';
import { type Fluid } from '../../tokens';
import type { DeskName, Desks, DeskState } from '../desks';
import { rulers, type Rulers } from '../intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { type DeskTab, type HomeSection } from '@sync/civic/press/home-sections';
import { INK_HOVER, RED_HOVER, STEPS, VOTE_CTA_HOVER, label, sheet } from '../rules';
import type { FrameSize } from '../rules';

/** The desk's two columns at `lg` (`.next`): the card's share and the rail's. */
export const DESK_COLUMNS = { card: 2.2, rail: 1 } as const;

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
export const DESK_TABS_STRIP = {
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

export function deskTabs(
  t: Theme,
  r: Rulers,
  locale: Locale,
  at: DeskTab,
  hasTown: boolean
): BoxElement {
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
export const BOARD_COLUMNS = { timeRem: 9, answersRem: 14, answersGrow: 0.8 } as const;

/**
 * The desk's body in the version the URL names (§13.12): the closing board,
 * or the homepage's own - the card and its queue - for V1 and every version
 * not yet printed on the canvas.
 */
export function deskBody(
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
  if (version === 'record') {
    // V7 prints both scopes' records side by side; the national desk's record is the Knesset's.
    const national = desks.national.kind === 'ready' ? desks.national.record : null;
    const town = desks.locality.town;
    return [
      record(
        t,
        [
          {
            key: 'city',
            heading: town !== null ? `${copy.recordCity} · ${town}` : copy.recordCity,
            record: state.record,
          },
          { key: 'knesset', heading: copy.recordKnesset, record: national },
        ],
        {
          id: `${desk}:record`,
          copy,
          locale,
          figureFont: t.fontPx(r.fl(RECORD.figure.font) / t.zoom, 'display', RECORD.figure.weight),
          wide,
          onward: { path: chapterDoor('desk', town, locale).path },
        }
      ),
    ];
  }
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
export function townBand(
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
export function localDesk(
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
export const DESK_SECTION = { gapRow: 6, padRows: { top: 6, bottom: 12 } } as const;

/** A desk's sheet: the tab block's own top padding, its content from the top, the strip flush at its foot. */
export const deskSheet = (t: Theme, frame: FrameSize, id: HomeSection): SectionProps =>
  sheet(t, frame, {
    id,
    surface: 'desk',
    reserve: t.space(DESK_TABS_STRIP.topPadRow),
    padding: { horizontal: t.space(6), bottom: 0 },
    style: { justify: 'start' },
  });

/** The Knesset's desk: the national edition, read as the town's is. */
export function nationalDesk(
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
