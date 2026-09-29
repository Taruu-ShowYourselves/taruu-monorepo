/**
 * The civic components (docs/REAL_TIME_DIFFUSION_UI.md §8; docs/CIVIC_VOTES_SECTION.md
 * §3, §5 V1 and V7): a `Ballot` - one open question with its answers as
 * choices, marks by authoring index - the day's `queue` after it, and the
 * `Ledger` of what was decided. Each takes the section's copy and the theme;
 * nothing here reads a tally on an open ballot, and nothing in a closed one
 * sorts by result.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import {
  isUnanswered,
  sharesOf,
  type ClosedBallot,
  type ClosedRecord,
} from '@sync/civic/living-consensus/closed';
import { CIVIC_VOTES } from '@sync/civic/living-consensus/params';
import type { CivicVotesCopy } from '@sync/civic/press/CivicVotes.copy';
import type { BoxElement, Element } from '../layout';
import type { FontSpec } from '../text';
import type { Fluid } from '../tokens';
import type { DeskName } from './meta';
import { bar, choice, column, paragraph, row, rule } from './primitives';
import type { Locale, Theme } from './theme';
import {
  BOLD,
  MORE_HOVER,
  STEPS,
  TOPIC_LINK_HOVER,
  answeredHere,
  answers,
  joined,
  meta,
  metaLine,
  question,
  sourceLine,
  timeLeft,
  topicPath,
  topicTitle,
} from './votes/parts';

export { chunked, joined, topicPath } from './votes/parts';

const SUMMARY_LINES = 3;

export interface BallotProps {
  readonly id: string;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
  readonly now: number;
  /** The question's place in the day's queue, one-based, and the queue's length. */
  readonly position: number;
  readonly total: number;
  /** The queue's neighbours: where the card's previous and next bring in. */
  readonly previous: CivicBallot | null;
  readonly next: CivicBallot | null;
  readonly desk: DeskName;
  /** The question's face at the frame (`CARD.question`, resolved by the page). */
  readonly questionFont: FontSpec;
}

/**
 * The card's type and air (`CivicVotes.module.css`), the stylesheet named per
 * row; the question's face is fluid, so the page resolves it for the frame.
 */
export const CARD = {
  /** `.card`: the gap between its parts, the block padding above and below, in spacing rows. */
  gapRow: 4,
  padRows: { top: 2, bottom: 6 },
  /** `.question`: the display face, black, `clamp(var(--text-3xl), 4.6vw, var(--text-6xl))`, set tight. */
  question: {
    font: { minRem: 2.074, vw: 4.6, maxRem: 3.583 } satisfies Fluid,
    weight: 800,
    lead: 1.02,
  },
  /** `.summary`: the body face, light, at `--text-lg`, leaded open. */
  summary: { step: 1, weight: 300, lead: 1.55 },
  /** `.navButton` and `.topicLink`: a touch target tall; the nav buttons over a heavy rule. */
  nav: { minHeightRow: 12, padRow: 2 },
} as const;

/**
 * The card: the site's question card - meta (the place in the queue, the
 * closing time in the red), the title, the summary, the prompt and its note,
 * the answers as heavy-framed equal cells, the evidence (the source facts,
 * the link, the count of answers here) between hair rules, then previous /
 * the topic / next.
 */
export function ballot(t: Theme, item: CivicBallot, props: BallotProps): BoxElement {
  const { copy, locale, now } = props;
  const { vote } = item;
  const parts = { id: props.id, copy, locale, now };
  const tall = { minHeight: t.space(CARD.nav.minHeightRow), padding: t.space(CARD.nav.padRow) };
  const step = (neighbour: CivicBallot | null, label: string, name: string): Element[] =>
    neighbour
      ? [
          // `.navButton`: the label over a heavy rule.
          column({}, [
            choice(t, label, {
              id: `${props.id}:${name}`,
              target: question(props.desk, neighbour),
              hover: TOPIC_LINK_HOVER,
              style: tall,
            }),
            rule(t, 'heavy'),
          ]),
        ]
      : [];
  return column(
    {
      gap: t.space(CARD.gapRow),
      padding: { top: t.space(CARD.padRows.top), bottom: t.space(CARD.padRows.bottom) },
    },
    [
      metaLine(t, [
        {
          text: copy.ofTotal(
            countOf(props.position, locale).text,
            countOf(props.total, locale).text
          ),
        },
        timeLeft(item, parts),
      ]),
      topicTitle(t, item, { id: props.id, font: props.questionFont, lead: CARD.question.lead }),
      ...(item.summary !== null
        ? [
            paragraph(t, item.summary, {
              step: CARD.summary.step,
              weight: CARD.summary.weight,
              lead: CARD.summary.lead,
              lines: SUMMARY_LINES,
            }),
          ]
        : []),
      paragraph(t, copy.prompt, { step: STEPS.body, role: 'meta', weight: BOLD }),
      meta(t, copy.promptNote),
      answers(t, item, { id: props.id, size: 'large' }),
      rule(t, 'hair'),
      ...sourceLine(t, item, parts),
      paragraph(t, answeredHere(item, parts), { step: STEPS.body, weight: BOLD }),
      rule(t, 'hair'),
      row({ justify: 'between', align: 'center', gap: t.space(3), wrap: true }, [
        ...step(props.previous, copy.previous, 'previous'),
        choice(t, copy.readTopic, {
          id: `${props.id}:details`,
          hover: TOPIC_LINK_HOVER,
          target: { kind: 'leaves', path: topicPath(vote.id) },
          style: tall,
        }),
        ...step(props.next, copy.next, 'next'),
      ]),
    ],
    { id: props.id }
  );
}

export interface QueueProps {
  readonly id: string;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
  readonly now: number;
  readonly desk: DeskName;
  /** The question on the card: its index prints in the red. */
  readonly current: string;
  /** How many open questions the day ranks; those past the rail are one link away. */
  readonly total: number;
}

/** The rail's title (`.railTitle`) and indices (`.railIndex`): the meta face at this weight. */
const RAIL_WEIGHT = 700;
/** The rail's rows (`.railItem`): the index and the title at `--text-sm`, the title leaded at 1.35. */
const RAIL = { step: -1, lead: 1.35 } as const;

/** The day's questions in running order, each a choice that brings it onto the card. */
export function queue(t: Theme, items: readonly CivicBallot[], props: QueueProps): BoxElement {
  const { copy, locale } = props;
  const entries: Element[] = items.flatMap((item, index) => {
    const current = item.vote.id === props.current;
    return [
      rule(t, 'hair'),
      row({ gap: t.space(3), align: 'start', padding: { vertical: t.space(3) } }, [
        paragraph(t, countOf(index + 1, locale).text, {
          step: RAIL.step,
          role: 'meta',
          weight: RAIL_WEIGHT,
          lead: RAIL.lead,
          ...(current ? { ink: 'red' } : {}),
        }),
        choice(t, item.vote.title, {
          id: `${props.id}:${item.vote.id}`,
          target: question(props.desk, item),
          step: RAIL.step,
          lead: RAIL.lead,
          style: { grow: 1, shrink: 1 },
        }),
      ]),
    ];
  });
  const beyond = props.total - items.length;
  return column({}, [
    paragraph(t, copy.queue, {
      step: STEPS.meta,
      role: 'meta',
      weight: RAIL_WEIGHT,
      id: `${props.id}:head`,
      style: { padding: { bottom: t.space(2) } },
    }),
    rule(t, 'rule'),
    ...entries,
    ...(beyond > 0
      ? [
          rule(t, 'hair'),
          choice(t, copy.more(countOf(beyond, locale).text), {
            id: `${props.id}:more`,
            hover: MORE_HOVER,
            target: { kind: 'leaves', path: 'votes' },
            style: { padding: { vertical: t.space(3) } },
          }),
        ]
      : []),
  ]);
}

export interface LedgerProps {
  readonly id: string;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
}

/** A closed ballot's final counts: authoring order, one ink, equal bars. */
function closure(t: Theme, item: ClosedBallot, props: LedgerProps): Element[] {
  const { copy, locale } = props;
  const closedOn = formatCivicDay(item.closedAt, locale);
  const shares = sharesOf(item);
  const results = isUnanswered(item)
    ? [meta(t, copy.closedEmpty)]
    : item.results.flatMap((result, index) => [
        column({ gap: t.space(1) }, [
          meta(t, joined(result.label, countOf(result.votes, locale).text)),
          bar(t, shares[index] ?? 0),
        ]),
      ]);
  return [
    rule(t, 'hair'),
    column({ gap: t.space(2) }, [
      paragraph(t, item.title, { step: STEPS.body, role: 'display' }),
      meta(
        t,
        joined(
          closedOn ? copy.closedOn(closedOn) : null,
          item.participants > 0 ? copy.answeredCount(countOf(item.participants, locale)) : null
        )
      ),
      ...results,
    ]),
  ];
}

/** What was decided: the window's counts, then the latest closures. */
export function ledger(t: Theme, record: ClosedRecord, props: LedgerProps): BoxElement {
  const { copy, locale } = props;
  const days = countOf(CIVIC_VOTES.record.windowDays, locale);
  const summary =
    record.closed > 0
      ? copy.recordSummary(countOf(record.unanswered, locale), countOf(record.closed, locale), days)
      : copy.recordEmpty(days);
  return column({ gap: t.space(3) }, [
    meta(t, copy.recordTitle),
    paragraph(t, summary, { step: STEPS.standfirst, id: `${props.id}:summary` }),
    ...record.recent.flatMap((item) => closure(t, item, props)),
  ]);
}
