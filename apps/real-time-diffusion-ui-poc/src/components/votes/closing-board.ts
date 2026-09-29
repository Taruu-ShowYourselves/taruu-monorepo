/**
 * V2 - נסגר בקרוב, the closing board (docs/CIVIC_VOTES_SECTION.md §5;
 * docs/REAL_TIME_DIFFUSION_UI.md §13.12): a departures board by deadline,
 * grouped by horizon, the time left as digits in ink cells, answers on every
 * row. The composition (`composeBoard`) sets the order; nothing here reads a
 * tally. Today is the one band in the red: the deadline is the story.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { formatCount, timeLeftOf, unitWord } from '@sync/civic/living-consensus/civic-format';
import type { BoardGroup, Horizon } from '@sync/civic/living-consensus/civic-votes';
import type { BoxElement, Element } from '../../layout';
import { column, filled, paragraph, row, rule, runsOf, text } from '../primitives';
import type { Theme } from '../theme';
import { STEPS, answers, meta, sourceLine, topicTitle, type PartProps } from './parts';

/** The board's type and air (`CivicVotes.module.css`), the stylesheet named per row. */
export const BOARD = {
  /** `.board`: the gap between horizons, in spacing rows. */
  gapRow: 8,
  /**
   * `.boardHead`: the meta face at `--text-base`, black, on its band; padding in
   * rows. The site's 0.04em tracking is not carried: the text engine sets none.
   */
  head: { step: 0, weight: 800, padRows: { vertical: 2, horizontal: 4 } },
  /** `.boardRow`: the gap between its columns and its block padding, in rows. */
  row: { gapRow: 6, padRow: 4 },
  /** `.rowTitle`: the display face at `--text-xl`, black, leaded at 1.15. */
  title: { step: 2, weight: 800, lead: 1.15 },
  /** `.flap`: a digit cell `--space-8` wide and `--space-12` tall, the mono face at `--text-2xl`, bold. */
  flap: { widthRow: 8, heightRow: 12, step: 3, weight: 700, gapRule: 'rule' },
  /** `.deadline` under the digits: the unit at `--text-sm`, bold, in the red. */
  unit: { step: -1, weight: 700 },
  /** The digits a time is shown in: two, as the board's cells are. */
  digits: 2,
} as const;

/** The band's ink: the red for today, the ink for the rest. */
const bandInk = (horizon: Horizon): 'ink' | 'red' => (horizon === 'today' ? 'red' : 'ink');

export interface BoardProps extends PartProps {
  /**
   * The columns of a wide row, resolved by the page from the site's `9rem` and
   * `14rem`, and the answers' growth against the topic's (its `0.8fr`).
   */
  readonly wide: {
    readonly time: number;
    readonly answers: number;
    readonly answersGrow: number;
  } | null;
}

/**
 * The split-flap cells: the time left as digits in ink cells, captioned by its
 * unit. A cell prints its digit punched to paper (`filled`); the canvas has no
 * mono face, so the digits sit in cells of one width.
 */
function flaps(t: Theme, item: CivicBallot, props: BoardProps, horizon: Horizon): Element[] {
  const left = timeLeftOf(item.vote.endDate, props.now);
  if (!left) return [];
  const font = t.font(BOARD.flap.step, 'meta', BOARD.flap.weight);
  const digits = String(left.value).padStart(BOARD.digits, '0').split('');
  // The digits read left to right whatever the page's direction (`.flaps { direction: ltr }`).
  const ordered = t.direction === 'rtl' ? [...digits].reverse() : digits;
  return [
    row({ gap: t.rule(BOARD.flap.gapRule) }, [
      ...ordered.map((digit) =>
        filled(
          bandInk(horizon),
          {
            width: t.space(BOARD.flap.widthRow),
            height: t.space(BOARD.flap.heightRow),
            justify: 'center',
            align: 'center',
          },
          [text(runsOf(digit, font), { lineHeight: t.lineHeight(font), textAlign: 'center' })]
        )
      ),
    ]),
    paragraph(t, unitWord(left.value, left.unit, props.locale), {
      step: BOARD.unit.step,
      role: 'meta',
      weight: BOARD.unit.weight,
      ink: 'red',
    }),
  ];
}

/** One row: the time left, the topic and its source, the answers compact. */
function boardRow(t: Theme, item: CivicBallot, props: BoardProps, horizon: Horizon): BoxElement {
  const id = `${props.id}:${item.vote.id}`;
  const time = column({ gap: t.space(1), align: 'start' }, flaps(t, item, props, horizon));
  const topic = column({ gap: t.space(1), shrink: 1 }, [
    topicTitle(t, item, {
      id,
      step: BOARD.title.step,
      weight: BOARD.title.weight,
      lead: BOARD.title.lead,
    }),
    ...sourceLine(t, item, { ...props, id }),
  ]);
  const cells = answers(t, item, { id, size: 'compact' });
  const air = { padding: { vertical: t.space(BOARD.row.padRow) } };
  const laid = props.wide
    ? row({ gap: t.space(BOARD.row.gapRow), align: 'center', ...air }, [
        column({ basis: props.wide.time, shrink: 0 }, [time]),
        column({ basis: 0, grow: 1, shrink: 1 }, [topic]),
        column({ basis: props.wide.answers, grow: props.wide.answersGrow, shrink: 1 }, [cells]),
      ])
    : column({ gap: t.space(3), ...air }, [time, topic, cells]);
  return column({}, [laid, rule(t, 'hair')]);
}

/** The board: a band per horizon in the order composed, its rows, and how many more wait. */
export function closingBoard(
  t: Theme,
  board: readonly BoardGroup[],
  props: BoardProps
): BoxElement {
  const { copy, locale } = props;
  if (board.length === 0) return column({}, [paragraph(t, copy.empty, { step: STEPS.body })]);
  const headFont = t.font(BOARD.head.step, 'meta', BOARD.head.weight);
  return column(
    { gap: t.space(BOARD.gapRow) },
    board.map((group) =>
      column({}, [
        filled(
          bandInk(group.horizon),
          {
            padding: {
              vertical: t.space(BOARD.head.padRows.vertical),
              horizontal: t.space(BOARD.head.padRows.horizontal),
            },
          },
          [
            text(runsOf(copy.horizons[group.horizon], headFont), {
              lineHeight: t.lineHeight(headFont),
            }),
          ]
        ),
        ...group.rows.map((item) => boardRow(t, item, props, group.horizon)),
        ...(group.more > 0 ? [meta(t, copy.more(formatCount(group.more, locale)))] : []),
      ])
    ),
    { id: props.id }
  );
}
