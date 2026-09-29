/**
 * The civic components (docs/REAL_TIME_DIFFUSION_UI.md §8; docs/CIVIC_VOTES_SECTION.md
 * §3, §5 V1 and V7): a `Ballot` - one open question with its answers as
 * choices, marks by authoring index - the day's `queue` after it, and the
 * `Ledger` of what was decided. Each takes the section's copy and the theme;
 * nothing here reads a tally on an open ballot, and nothing in a closed one
 * sorts by result.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import {
  countOf,
  formatAgo,
  formatCivicDay,
  formatTimeLeft,
} from '@sync/civic/living-consensus/civic-format';
import {
  isUnanswered,
  sharesOf,
  type ClosedBallot,
  type ClosedRecord,
} from '@sync/civic/living-consensus/closed';
import { CIVIC_VOTES } from '@sync/civic/living-consensus/params';
import type { CivicVotesCopy } from '@sync/civic/press/CivicVotes.copy';
import { sourceFacts } from '@sync/civic/press/sourceFacts';
import type { BoxElement, Element, TextElement } from '../layout';
import type { FontSpec } from '../text';
import { ANSWER_SYMBOLS, type Fluid } from '../tokens';
import type { DeskName, Target } from './meta';
import {
  bar,
  choice,
  column,
  framed,
  paragraph,
  row,
  rule,
  runsOf,
  text,
  type HoverSpec,
} from './primitives';
import type { Locale, Theme } from './theme';

/** Hierarchy as relative rules (§4). */
const STEPS = { standfirst: 1, body: 0, meta: 0 } as const;
const SUMMARY_LINES = 3;
/** Answer cells: the option count up to four across, every cell one size (CIVIC §3). */
const MAX_COLUMNS = 4;
const PERCENT = 100;

/** The readable site's page for a topic; an answer arrives on it as `?option=`. */
export const topicPath = (voteId: string, optionId?: string): string =>
  optionId === undefined
    ? `votes/${voteId}`
    : `votes/${voteId}?${new URLSearchParams({ option: optionId }).toString()}`;

/** The site's separator between the parts of one meta line. */
const SEPARATOR = ' · ';

/** Parts of one line, the empty ones left out. */
export const joined = (...parts: readonly (string | null | false | undefined)[]): string =>
  parts
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(SEPARATOR);

const meta = (t: Theme, copy: string, id?: string) =>
  paragraph(t, copy, { step: STEPS.meta, role: 'meta', ...(id !== undefined ? { id } : {}) });

/** One part of a meta line; `red` where the site sets it in the drum (`.deadline`). */
interface Part {
  readonly text: string;
  readonly red?: boolean;
}

const isPart = (part: Part | null | false | undefined): part is Part =>
  typeof part === 'object' && part !== null && part.text.length > 0;

/** A meta line of parts, each in its ink, the empty ones left out. */
function metaLine(t: Theme, parts: readonly (Part | null | false | undefined)[]): TextElement {
  const font = t.font(STEPS.meta, 'meta');
  const runs = parts
    .filter(isPart)
    .flatMap((part, index) => [
      ...(index > 0 ? runsOf(SEPARATOR, font) : []),
      ...runsOf(part.text, font, part.red ? 'red' : 'body'),
    ]);
  return text(runs, { lineHeight: t.lineHeight(font), style: { maxWidth: t.measure(STEPS.meta) } });
}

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
  /** `.answer`: the display face at `--text-xl`, a touch target tall, its padding in spacing rows. */
  answer: {
    step: 2,
    weight: 800,
    lead: 1.1,
    minHeightRow: 12,
    padRows: { vertical: 3, horizontal: 4 },
  },
  /** `.navButton` and `.topicLink`: a touch target tall; the nav buttons over a heavy rule. */
  nav: { minHeightRow: 12, padRow: 2 },
} as const;
/** An answer cell's hover (§13.5): the cell fills with ink, its label punched to paper. */
const ANSWER_HOVER: HoverSpec = { fill: { ink: 'ink' } };
/** `.topicLink:hover`: the red, underlined at 0.08em. */
const TOPIC_LINK_HOVER: HoverSpec = { ink: 'red', underline: { em: 0.08 } };
/** `.sourceLink:hover`: the red, its hair underline in the red. */
const SOURCE_LINK_HOVER: HoverSpec = { ink: 'red', underline: { rule: 'hair', ink: 'red' } };
/** `.briefMore:hover`: the ink. */
const MORE_HOVER: HoverSpec = { ink: 'ink' };
/** The site's count of answers here (`.here`) and its prompt (`.prompt`): bold. */
const BOLD = 700;

/** `items` in runs of `size`, the last run shorter. */
export const chunked = <T>(items: readonly T[], size: number): T[][] =>
  items.reduce<T[][]>((runs, item, index) => {
    if (index % size === 0) runs.push([]);
    runs[runs.length - 1]?.push(item);
    return runs;
  }, []);

/** A question of the day brought onto the card, in place. */
const question = (desk: DeskName, item: CivicBallot): Target => ({
  kind: 'acts',
  act: 'question',
  desk,
  vote: item.vote.id,
});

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
  const left = formatTimeLeft(vote.endDate, now, locale);
  const columns = Math.min(MAX_COLUMNS, Math.max(1, item.options.length));
  const cell = `${PERCENT / columns}%` as const;
  const answers = item.options.map((option, index) => {
    // The ten marks name ten slots; a ballot past them carries its labels alone.
    const symbol = ANSWER_SYMBOLS[index];
    return framed(
      t,
      'heavy',
      // One size for every answer of a topic: equal cells that give way together.
      {
        basis: cell,
        grow: 1,
        shrink: 1,
        minHeight: t.space(CARD.answer.minHeightRow),
        padding: {
          vertical: t.space(CARD.answer.padRows.vertical),
          horizontal: t.space(CARD.answer.padRows.horizontal),
        },
        justify: 'center',
      },
      [
        choice(t, option.label, {
          id: `${props.id}:answer:${option.id}`,
          hover: ANSWER_HOVER,
          target: { kind: 'leaves', path: topicPath(vote.id, option.id) },
          step: CARD.answer.step,
          role: 'display',
          weight: CARD.answer.weight,
          lead: CARD.answer.lead,
          style: { justify: 'center' },
          ...(symbol !== undefined ? { symbol } : {}),
        }),
      ]
    );
  });
  const source = item.source;
  const facts = source ? sourceFacts(copy, source, locale) : null;
  const ago = source ? formatAgo(source.observedAt, now, locale) : null;
  const sourceLine: Element[] = !source
    ? [meta(t, copy.noSource)]
    : facts || source.url
      ? [
          row({ gap: t.space(4), align: 'center', wrap: true }, [
            ...(facts
              ? [metaLine(t, [{ text: facts }, ago ? { text: copy.counted(ago) } : null])]
              : []),
            ...(source.url
              ? [
                  choice(t, copy.sourceLink, {
                    id: `${props.id}:source`,
                    hover: SOURCE_LINK_HOVER,
                    target: { kind: 'visits', url: source.url },
                    role: 'meta',
                  }),
                ]
              : []),
          ]),
        ]
      : [];
  const answeredHere =
    vote.participants > 0 ? copy.answered(countOf(vote.participants, locale)) : copy.answeredNone;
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
        left ? { text: copy.closes(left), red: true } : null,
      ]),
      choice(t, vote.title, {
        id: `${props.id}:title`,
        hover: TOPIC_LINK_HOVER,
        target: { kind: 'leaves', path: topicPath(vote.id) },
        font: props.questionFont,
        lead: CARD.question.lead,
      }),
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
      // Rows of at most `MAX_COLUMNS` cells, as the site's auto-fit grid lays them: no row wraps.
      column(
        { gap: t.space(2) },
        chunked(answers, columns).map((cells) => row({ align: 'stretch', gap: t.space(2) }, cells))
      ),
      rule(t, 'hair'),
      ...sourceLine,
      paragraph(t, answeredHere, { step: STEPS.body, weight: BOLD }),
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
