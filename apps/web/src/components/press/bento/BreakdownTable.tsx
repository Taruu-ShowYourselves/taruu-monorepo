'use client';

import type { BreakdownTable as Table } from '@sync/civic/living-consensus/breakdown';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import type { Locale } from '@/lib/i18n';
import { TallyBar, TallyKey } from './TallyBar';
import styles from './Bento.module.css';

/** A row with no split: the bar prints its empty track. */
const NO_SPLIT: Tally = { total: 0, segments: [] };

interface BreakdownTableProps {
  /** One dimension's rows, as `breakdownOf` prints them. */
  readonly table: Table;
  /** The vote's options in authoring order, keyed once above the rows. */
  readonly options: Tally;
  readonly locale: Locale;
}

/**
 * One dimension of a vote's breakdown (docs/LIVE_TALLY.md §4.4): the options
 * keyed once, then every value of the dimension in its order, each its split
 * with its counts and its total, or, withheld, the empty track and the words
 * that say why, with no count; and what the table does not print, as one
 * count of no group.
 */
export function BreakdownTable({ table, options, locale }: BreakdownTableProps) {
  const t = BREAKDOWN_COPY[locale];
  return (
    <div className={styles.breakdown}>
      <TallyKey tally={options} />
      <ol className={styles.breakdownRows}>
        {table.rows.map((row) => (
          <li
            key={row.value}
            className={styles.breakdownRow}
            data-withheld={!row.split || undefined}
          >
            <span className={styles.breakdownValue}>
              {valueLabel(t, table.dimension, row.value)}
            </span>
            {row.split ? (
              <span className={styles.breakdownTotal}>
                {t.rowTotal(countOf(row.split.total, locale))}
              </span>
            ) : null}
            <TallyBar
              tally={row.split ?? NO_SPLIT}
              locale={locale}
              labels={false}
              emptyLabel={t.withheld}
            />
          </li>
        ))}
      </ol>
      <p className={styles.breakdownNote}>{t.unprinted(countOf(table.unprinted, locale))}</p>
    </div>
  );
}
