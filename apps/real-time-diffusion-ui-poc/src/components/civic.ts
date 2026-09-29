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
import { ANSWER_SYMBOLS } from '../tokens';
import {
  bar,
  choice,
  column,
  heading,
  paragraph,
  row,
  rule,
  runsOf,
  spacer,
  text,
} from './primitives';
import type { Locale, Theme } from './theme';

/** Hierarchy as relative rules (§4). */
const STEPS = { title: 3, standfirst: 1, body: 0, meta: 0 } as const;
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
  /** The day's first question teaches how to answer; the rest say what the source gathered. */
  readonly first: boolean;
}

/** One open question: headline, summary, what is known, how to answer, the answers. */
export function ballot(t: Theme, item: CivicBallot, props: BallotProps): BoxElement {
  const { copy, locale, now } = props;
  const { vote } = item;
  const left = formatTimeLeft(vote.endDate, now, locale);
  const facts = item.source ? sourceFacts(copy, item.source, locale) : null;
  const observed = item.source ? formatAgo(item.source.observedAt, now, locale) : null;
  const line = props.first ? copy.teach : (facts ?? copy.prompt);
  const columns = Math.min(MAX_COLUMNS, Math.max(1, item.options.length));
  const cell = `${PERCENT / columns}%` as const;
  const answers = item.options.map((option, index) => {
    // The ten marks name ten slots; a ballot past them carries its labels alone.
    const symbol = ANSWER_SYMBOLS[index];
    return choice(t, option.label, {
      id: `${props.id}:answer:${option.id}`,
      target: { kind: 'leaves', path: topicPath(vote.id, option.id) },
      step: STEPS.standfirst,
      // One size for every answer of a topic: equal cells, a cell never narrower than a word.
      style: { basis: cell, grow: 1, shrink: 0, padding: { vertical: t.space(2) } },
      ...(symbol !== undefined ? { symbol } : {}),
    });
  });
  return column({ gap: t.space(3) }, [
    metaLine(t, [
      left ? { text: copy.closes(left), red: true } : null,
      {
        text:
          vote.participants > 0
            ? copy.answered(countOf(vote.participants, locale))
            : copy.answeredNone,
      },
    ]),
    choice(t, vote.title, {
      id: `${props.id}:title`,
      target: { kind: 'leaves', path: topicPath(vote.id) },
      step: STEPS.title,
      role: 'display',
    }),
    ...(item.summary !== null
      ? [paragraph(t, item.summary, { step: STEPS.body, lines: SUMMARY_LINES })]
      : []),
    ...(facts !== null && !props.first
      ? [meta(t, joined(facts, observed ? copy.counted(observed) : null))]
      : []),
    spacer(t.space(2)),
    paragraph(t, line, { step: STEPS.body }),
    meta(t, copy.promptNote),
    row({ wrap: true, align: 'stretch' }, answers),
  ]);
}

export interface QueueProps {
  readonly id: string;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
  readonly now: number;
  /** How many open questions the queue ranks; those past it are one link away. */
  readonly total: number;
}

/** The day's other questions, in running order, each leaving for its page. */
export function queue(t: Theme, items: readonly CivicBallot[], props: QueueProps): BoxElement {
  const { copy, locale, now } = props;
  const entries: Element[] = items.flatMap((item, index) => {
    const position = index + 1;
    const left = formatTimeLeft(item.vote.endDate, now, locale);
    return [
      rule(t, 'hair'),
      row({ gap: t.space(4), align: 'start' }, [
        paragraph(
          t,
          copy.ofTotal(countOf(position, locale).text, countOf(props.total, locale).text),
          {
            step: STEPS.meta,
            role: 'meta',
            ink: 'red',
          }
        ),
        column({ gap: t.space(1), grow: 1, shrink: 1 }, [
          choice(t, item.vote.title, {
            id: `${props.id}:${item.vote.id}`,
            target: { kind: 'leaves', path: topicPath(item.vote.id) },
          }),
          ...(left ? [metaLine(t, [{ text: copy.closes(left), red: true }])] : []),
        ]),
      ]),
    ];
  });
  const beyond = props.total - items.length;
  return column({ gap: t.space(3) }, [
    heading(t, copy.queue, { step: STEPS.standfirst, id: `${props.id}:head` }),
    ...entries,
    ...(beyond > 0
      ? [
          rule(t, 'hair'),
          choice(t, copy.more(countOf(beyond, locale).text), {
            id: `${props.id}:more`,
            target: { kind: 'leaves', path: 'votes' },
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
