/**
 * What was decided (docs/CIVIC_VOTES_SECTION.md §3, §5 V7; docs/REAL_TIME_DIFFUSION_UI.md
 * §13.12): the `ledger` the homepage's own version prints under the card,
 * and the `record` of V7 - the city's and the Knesset's closures side by
 * side, each opening on the window's figure. A closed ballot's final counts
 * print in authoring order, one ink, equal bars, no winner; nothing here
 * sorts by result.
 */

import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import {
  isUnanswered,
  sharesOf,
  type ClosedBallot,
  type ClosedRecord,
} from '@sync/civic/living-consensus/closed';
import { CIVIC_VOTES } from '@sync/civic/living-consensus/params';
import type { CivicVotesCopy } from '@sync/civic/press/CivicVotes.copy';
import type { BoxElement, Element } from '../../layout';
import type { FontSpec } from '../../text';
import type { Fluid } from '../../tokens';
import {
  bar,
  choice,
  column,
  framed,
  inked,
  paragraph,
  row,
  rule,
  runsOf,
  text,
} from '../primitives';
import type { Locale, Theme } from '../theme';
import { MORE_HOVER, STEPS, joined, meta } from './parts';

export interface LedgerProps {
  readonly id: string;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
}

/** The record's type and air (`CivicVotes.module.css`), the stylesheet named per row. */
export const RECORD = {
  /** `.record`, `.recordColumns`: the gaps, in spacing rows. */
  gapRow: 8,
  /** `.concernsTitle`: the display face at `--text-3xl`, black; `.deck` under it at `--text-lg`, light, soft. */
  title: { step: 4, weight: 900 },
  deck: { step: 1, weight: 300 },
  /** `.chapterTitle`: the display face at `--text-2xl`, black. */
  heading: { step: 3, weight: 900 },
  /** `.figure`: the display face, black, `clamp(var(--text-4xl), 6vw, var(--text-7xl))`, set tight. */
  figure: { font: { minRem: 2.488, vw: 6, maxRem: 4.3 } satisfies Fluid, weight: 900, lead: 0.9 },
  /** `.recordLine`: the display face at `--text-lg`, bold, leaded at 1.3; `.recordSummary` between heavy rules. */
  line: { step: 1, weight: 700, lead: 1.3, padRow: 3, gapRow: 1 },
  /** `.closure`: its parts' gap and block padding, in rows. */
  closure: { gapRow: 2, padRow: 4 },
  /** `.stampLine`: a heavy frame, the meta face at `--text-sm`, black; its padding in rows. */
  stamp: { step: -1, weight: 800, padRows: { vertical: 1, horizontal: 3 } },
  /** `.chapterMore`: the meta face at `--text-sm`, black, a touch target tall. */
  onward: { step: -1, weight: 800, minHeightRow: 12 },
} as const;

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

/** The site's record beneath the card: the window's summary, then the recent closures. */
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

/** One column of V7: a scope's heading and its record, or null when that read failed. */
export interface RecordColumn {
  readonly key: string;
  readonly heading: string;
  readonly record: ClosedRecord | null;
}

export interface RecordProps extends LedgerProps {
  /** The figure's face at the frame (`RECORD.figure`, resolved by the page). */
  readonly figureFont: FontSpec;
  /** The columns side by side (the site's two at `64rem`) or stacked. */
  readonly wide: boolean;
  /** The door onward to the open questions (`.chapterMore`). */
  readonly onward: { readonly path: string };
}

/**
 * V7 - מה הוכרע. One scope's column: its heading, the window's figure - how
 * many closed with no answer - over the line that says so, then the latest
 * closures; the empty window's line, or that the record could not be read.
 * A closure's stamp is left off where the figure already says every one
 * went unanswered.
 */
function recordColumn(t: Theme, column_: RecordColumn, props: RecordProps): BoxElement {
  const { copy, locale } = props;
  const days = countOf(CIVIC_VOTES.record.windowDays, locale);
  const { record } = column_;
  const heading = paragraph(t, column_.heading, {
    step: RECORD.heading.step,
    role: 'display',
    weight: RECORD.heading.weight,
  });
  if (record === null) {
    return column({ gap: t.space(3) }, [
      heading,
      paragraph(t, copy.unavailable, { step: STEPS.body }),
    ]);
  }
  if (record.closed === 0) {
    return column({ gap: t.space(3) }, [
      heading,
      inked('soft', {}, [paragraph(t, copy.recordEmpty(days), { step: -1, role: 'meta' })]),
    ]);
  }
  const stamped = !record.recent.every(isUnanswered);
  const closures = record.recent.flatMap((item) => {
    const shares = sharesOf(item);
    const closedOn = formatCivicDay(item.closedAt, locale);
    const results = isUnanswered(item)
      ? stamped
        ? [
            framed(
              t,
              'heavy',
              {
                alignSelf: 'start',
                padding: {
                  vertical: t.space(RECORD.stamp.padRows.vertical),
                  horizontal: t.space(RECORD.stamp.padRows.horizontal),
                },
              },
              [
                paragraph(t, copy.closedEmpty, {
                  step: RECORD.stamp.step,
                  role: 'meta',
                  weight: RECORD.stamp.weight,
                }),
              ]
            ),
          ]
        : []
      : [
          column(
            { gap: t.space(1) },
            item.results.map((result, index) =>
              row({ gap: t.space(3), align: 'center' }, [
                paragraph(t, result.label, { step: -1, role: 'meta', weight: 700 }),
                framed(t, 'hair', { grow: 1, shrink: 1, height: t.space(3) }, [
                  bar(t, shares[index] ?? 0, { height: t.space(3) }),
                ]),
                paragraph(t, countOf(result.votes, locale).text, { step: -1, role: 'meta' }),
              ])
            )
          ),
        ];
    return [
      column(
        {
          gap: t.space(RECORD.closure.gapRow),
          padding: { vertical: t.space(RECORD.closure.padRow) },
        },
        [
          meta(
            t,
            joined(
              closedOn ? copy.closedOn(closedOn) : null,
              isUnanswered(item) ? null : copy.answeredCount(countOf(item.participants, locale))
            )
          ),
          paragraph(t, item.title, { step: 2, role: 'display', weight: 800, lead: 1.15 }),
          ...results,
        ]
      ),
      rule(t, 'hair'),
    ];
  });
  return column({ gap: t.space(3) }, [
    heading,
    column({ gap: t.space(RECORD.line.gapRow) }, [
      rule(t, 'heavy'),
      column(
        { gap: t.space(RECORD.line.gapRow), padding: { vertical: t.space(RECORD.line.padRow) } },
        [
          text(runsOf(countOf(record.unanswered, locale).text, props.figureFont), {
            lineHeight: RECORD.figure.lead * props.figureFont.sizePx,
          }),
          paragraph(
            t,
            copy.recordSummary(
              countOf(record.unanswered, locale),
              countOf(record.closed, locale),
              days
            ),
            {
              step: RECORD.line.step,
              role: 'display',
              weight: RECORD.line.weight,
              lead: RECORD.line.lead,
            }
          ),
        ]
      ),
      rule(t, 'heavy'),
    ]),
    column({}, closures),
  ]);
}

/** V7: the title and its deck, the columns, and the door onward to the open questions. */
export function record(t: Theme, columns: readonly RecordColumn[], props: RecordProps): BoxElement {
  const { copy } = props;
  const laid = columns.map((column_) =>
    column({ basis: 0, grow: 1, shrink: 1 }, [recordColumn(t, column_, props)])
  );
  return column(
    { gap: t.space(RECORD.gapRow) },
    [
      column({ gap: t.space(2) }, [
        paragraph(t, copy.recordTitle, {
          step: RECORD.title.step,
          role: 'display',
          weight: RECORD.title.weight,
        }),
        inked('soft', {}, [
          paragraph(t, copy.recordDeck, { step: RECORD.deck.step, weight: RECORD.deck.weight }),
        ]),
      ]),
      props.wide
        ? row({ gap: t.space(RECORD.gapRow), align: 'start' }, laid)
        : column({ gap: t.space(RECORD.gapRow) }, laid),
      choice(t, copy.toOpen, {
        id: `${props.id}:open`,
        hover: MORE_HOVER,
        target: { kind: 'leaves', path: props.onward.path },
        step: RECORD.onward.step,
        role: 'meta',
        weight: RECORD.onward.weight,
        style: {
          minHeight: t.space(RECORD.onward.minHeightRow),
          justify: 'center',
          alignSelf: 'start',
        },
      }),
    ],
    { id: props.id }
  );
}
