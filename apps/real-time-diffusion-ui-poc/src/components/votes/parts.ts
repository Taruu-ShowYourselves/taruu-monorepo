/**
 * The parts every version of the votes section shares (docs/REAL_TIME_DIFFUSION_UI.md
 * §13.12; the site's `parts.tsx`): the answers row at its two sizes, the source
 * line, the time left, the topic's title, a meta line. A version prints its
 * composition with these, so an answer, a source and a deadline print alike on
 * every version, and the invariants of docs/CIVIC_VOTES_SECTION.md §3 are
 * kept here once: the answers in the order given, one ink style and one size
 * per topic, the red on the deadline alone.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { countOf, formatAgo, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import type { CivicVotesCopy } from '@sync/civic/press/CivicVotes.copy';
import { sourceFacts } from '@sync/civic/press/sourceFacts';
import type { BoxElement, Element, TextElement } from '../../layout';
import type { FontSpec } from '../../text';
import { ANSWER_SYMBOLS } from '../../tokens';
import type { DeskName, Press, Target } from '../meta';
import {
  choice,
  column,
  framed,
  paragraph,
  row,
  runsOf,
  text,
  type HoverSpec,
} from '../primitives';
import type { Locale, Theme } from '../theme';

/** Hierarchy as relative rules (§4). */
export const STEPS = { standfirst: 1, body: 0, meta: 0 } as const;
/** Answer cells: the option count up to four across, every cell one size (CIVIC §3). */
const MAX_COLUMNS = 4;
const PERCENT = 100;
/** The site's count of answers here (`.here`) and its prompt (`.prompt`): bold. */
export const BOLD = 700;

/** The readable site's page for a topic; an answer arrives on it as `?option=`. */
export const topicPath = (voteId: string, optionId?: string): string =>
  optionId === undefined
    ? `votes/${voteId}`
    : `votes/${voteId}?${new URLSearchParams({ option: optionId }).toString()}`;

/** The site's separator between the parts of one meta line. */
export const SEPARATOR = ' · ';

/** Parts of one line, the empty ones left out. */
export const joined = (...parts: readonly (string | null | false | undefined)[]): string =>
  parts
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(SEPARATOR);

/** `items` in runs of `size`, the last run shorter. */
export const chunked = <T>(items: readonly T[], size: number): T[][] =>
  items.reduce<T[][]>((runs, item, index) => {
    if (index % size === 0) runs.push([]);
    runs[runs.length - 1]?.push(item);
    return runs;
  }, []);

/** A question of the day brought onto the card, in place. */
export const question = (desk: DeskName, item: CivicBallot): Target => ({
  kind: 'acts',
  act: 'question',
  desk,
  vote: item.vote.id,
});

/** An answer cell's hover (§13.5): the cell fills with ink, its label punched to paper. */
export const ANSWER_HOVER: HoverSpec = { fill: { ink: 'ink' } };
/** `.answer:active`: the red, its label to paper, down by the rule (`translateY(var(--np-rule))`). */
export const ANSWER_PRESS: Press = { fill: { ink: 'red' }, move: { rule: 'rule' } };
/** `.titleLink:hover`: an ink underline at the rule's weight under the title, its ink unchanged. */
export const TITLE_LINK_HOVER: HoverSpec = { underline: { rule: 'rule' } };
/** `.topicLink`, `.sourceLink`: the ink, underlined at the hair rule. */
export const LINK_REST: HoverSpec = { underline: { rule: 'hair' } };
/** `.topicLink:hover`, `.sourceLink:hover`: the underline to the red at the rule's weight; the label stays ink. */
export const LINK_HOVER: HoverSpec = { underline: { rule: 'rule', ink: 'red' } };
/** `.navButton`: a heavy rule under it (`border-block-end`). */
export const NAV_REST: HoverSpec = { edge: { rule: 'heavy', ink: 'ink', side: 'below' } };
/** `.navButton:hover`: its label and its rule to the red. */
export const NAV_HOVER: HoverSpec = {
  ink: 'red',
  edge: { rule: 'heavy', ink: 'red', side: 'below' },
};
/** `.briefMore:hover`: the ink. */
export const MORE_HOVER: HoverSpec = { ink: 'ink' };

/** A meta line (`.source`, `.deadline` beside it): the meta face at the meta step. */
export const meta = (t: Theme, copy: string, id?: string): TextElement =>
  paragraph(t, copy, { step: STEPS.meta, role: 'meta', ...(id !== undefined ? { id } : {}) });

/** One part of a meta line; `red` where the site sets it in the drum (`.deadline`). */
export interface Part {
  readonly text: string;
  readonly red?: boolean;
}

const isPart = (part: Part | null | false | undefined): part is Part =>
  typeof part === 'object' && part !== null && part.text.length > 0;

/** A meta line of parts, each in its ink, the empty ones left out. */
export function metaLine(
  t: Theme,
  parts: readonly (Part | null | false | undefined)[]
): TextElement {
  const font = t.font(STEPS.meta, 'meta');
  const runs = parts
    .filter(isPart)
    .flatMap((part, index) => [
      ...(index > 0 ? runsOf(SEPARATOR, font) : []),
      ...runsOf(part.text, font, part.red ? 'red' : 'body'),
    ]);
  return text(runs, { lineHeight: t.lineHeight(font), style: { maxWidth: t.measure(STEPS.meta) } });
}

/**
 * The answers' two sizes (`.answer`, `.answers[data-size='compact'] .answer`):
 * the display face at its step and weight, the cell's minimum height and
 * padding in spacing rows, its frame.
 */
export const ANSWER_SIZES = {
  large: {
    step: 2,
    weight: 800,
    lead: 1.1,
    minHeightRow: 12,
    padRows: { vertical: 3, horizontal: 4 },
    frame: 'heavy',
  },
  compact: {
    step: 0,
    weight: 800,
    lead: 1.1,
    minHeightRow: 8,
    padRows: { vertical: 1, horizontal: 3 },
    frame: 'rule',
  },
} as const;
export type AnswerSize = keyof typeof ANSWER_SIZES;

export interface AnswersProps {
  /** The version's id for this topic; each answer's choice is `${id}:answer:${option}`. */
  readonly id: string;
  readonly size: AnswerSize;
}

/**
 * The answers as framed equal cells in rows of at most four, as the site's
 * auto-fit grid lays them: every option of a topic one size, in the order
 * given, marked by its authoring index, each leaving for the topic's page
 * with its option (CIVIC §3: no tally, no leader, one ink style).
 */
export function answers(t: Theme, item: CivicBallot, props: AnswersProps): BoxElement {
  const size = ANSWER_SIZES[props.size];
  const columns = Math.min(MAX_COLUMNS, Math.max(1, item.options.length));
  const cell = `${PERCENT / columns}%` as const;
  const cells = item.options.map((option, index) => {
    // The ten marks name ten slots; a ballot past them carries its labels alone.
    const symbol = ANSWER_SYMBOLS[index];
    return framed(
      t,
      size.frame,
      // One size for every answer of a topic: equal cells that give way together.
      {
        basis: cell,
        grow: 1,
        shrink: 1,
        minHeight: t.space(size.minHeightRow),
        padding: {
          vertical: t.space(size.padRows.vertical),
          horizontal: t.space(size.padRows.horizontal),
        },
        justify: 'center',
      },
      [
        choice(t, option.label, {
          id: `${props.id}:answer:${option.id}`,
          hover: ANSWER_HOVER,
          press: ANSWER_PRESS,
          target: { kind: 'leaves', path: topicPath(item.vote.id, option.id) },
          step: size.step,
          role: 'display',
          weight: size.weight,
          lead: size.lead,
          style: { justify: 'center' },
          ...(symbol !== undefined ? { symbol } : {}),
        }),
      ]
    );
  });
  return column(
    { gap: t.space(2) },
    chunked(cells, columns).map((run) => row({ align: 'stretch', gap: t.space(2) }, run))
  );
}

export interface PartProps {
  readonly id: string;
  readonly copy: CivicVotesCopy;
  readonly locale: Locale;
  readonly now: number;
}

/** The time left as the site's `.deadline`: "closes in 4 days" in the red, or nothing. */
export function timeLeft(item: CivicBallot, props: Omit<PartProps, 'id'>): Part | null {
  const left = formatTimeLeft(item.vote.endDate, props.now, props.locale);
  return left ? { text: props.copy.closes(left), red: true } : null;
}

/**
 * The source line (`SourceLine`): the interactions on the source post as
 * labelled counts, when they were counted, and the link to the post; the
 * site's line for a topic without a source; nothing when there is nothing to say.
 */
export function sourceLine(t: Theme, item: CivicBallot, props: PartProps): Element[] {
  const { copy, locale, now } = props;
  const source = item.source;
  if (!source) return [meta(t, copy.noSource)];
  const facts = sourceFacts(copy, source, locale);
  const ago = formatAgo(source.observedAt, now, locale);
  if (!facts && !source.url) return [];
  return [
    row({ gap: t.space(4), align: 'center', wrap: true }, [
      ...(facts ? [metaLine(t, [{ text: facts }, ago ? { text: copy.counted(ago) } : null])] : []),
      ...(source.url
        ? [
            choice(t, copy.sourceLink, {
              id: `${props.id}:source`,
              rest: LINK_REST,
              hover: LINK_HOVER,
              target: { kind: 'visits', url: source.url },
              role: 'meta',
            }),
          ]
        : []),
    ]),
  ];
}

/** Answers here (`AnsweredHere`): a count without a stance, and an honest zero. */
export const answeredHere = (item: CivicBallot, props: Omit<PartProps, 'id' | 'now'>): string =>
  item.vote.participants > 0
    ? props.copy.answered(countOf(item.vote.participants, props.locale))
    : props.copy.answeredNone;

export interface TitleProps {
  readonly id: string;
  /** The title's face; a version's row title at its step and weight when no face is given. */
  readonly font?: FontSpec;
  readonly step?: number;
  readonly weight?: number;
  readonly lead?: number;
}

/** The topic's title (`TopicTitle`): a choice that leaves for the topic's page. */
export const topicTitle = (t: Theme, item: CivicBallot, props: TitleProps): BoxElement =>
  choice(t, item.vote.title, {
    id: `${props.id}:title`,
    hover: TITLE_LINK_HOVER,
    target: { kind: 'leaves', path: topicPath(item.vote.id) },
    ...(props.font !== undefined ? { font: props.font } : {}),
    ...(props.step !== undefined ? { step: props.step } : {}),
    ...(props.weight !== undefined ? { weight: props.weight } : {}),
    ...(props.lead !== undefined ? { lead: props.lead } : {}),
  });
