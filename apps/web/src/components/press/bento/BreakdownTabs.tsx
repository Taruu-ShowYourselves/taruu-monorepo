'use client';

import { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  breakdownOf,
  type BreakdownTable as Table,
  type DimensionId,
} from '@sync/civic/living-consensus/breakdown';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
import { BREAKDOWN_COPY } from '@sync/civic/press/Breakdown.copy';
import { useHeld } from '@/hooks/useLivePause';
import type { BreakdownState } from '@/hooks/useVoteBreakdown';
import type { Locale } from '@/lib/i18n';
import { BreakdownTable } from './BreakdownTable';
import { pillClass, pillsClass } from './type';
import styles from './Bento.module.css';

/** What a breakdown prints: the tables over the surface's own options, and their key, as one frame. */
export type BreakdownPrint =
  | { readonly status: 'loading' }
  | { readonly status: 'absent' }
  | { readonly status: 'failed' }
  | {
      readonly status: 'ready';
      readonly floor: number;
      readonly key: Tally;
      readonly tables: readonly Table[];
    };

/**
 * A vote's breakdown as one held frame (docs/LIVE_TALLY.md §4.4): each value's
 * split as the server let it leave and `breakdownOf` prints it over the
 * surface's own options, so a surface can only withhold more than the
 * server. While the reader pauses what is live the frame holds, options and
 * tables together; the first frame a read settles on prints at once. Every
 * surface that prints a breakdown (the vote's page, the spotlight's card)
 * prints through this one frame.
 */
export function useBreakdownFrame(
  voteId: string,
  state: BreakdownState,
  options: readonly TallyOption[]
): BreakdownPrint {
  const print = useMemo(
    (): BreakdownPrint =>
      state.status === 'ready'
        ? {
            status: 'ready',
            floor: state.reading.floor,
            key: tallyOf(options),
            tables: breakdownOf(state.reading, options),
          }
        : { status: state.status },
    [state, options]
  );
  return useHeld(print, `${voteId}:${print.status !== 'loading'}`);
}

/** The dimension a reader lands on: the first that prints a row, else the first. */
const landingOf = (tables: readonly Table[]): DimensionId | undefined =>
  (tables.find((table) => table.rows.some((row) => row.split)) ?? tables[0])?.dimension;

interface BreakdownTabsProps {
  readonly tables: readonly Table[];
  /** The options keyed once above the rows. */
  readonly keyTally: Tally;
  readonly locale: Locale;
}

/**
 * One dimension at a time, switched by tabs that move in the reading
 * direction, each printing its table (`BreakdownTable`). Never a cross-tab.
 */
export function BreakdownTabs({ tables, keyTally, locale }: BreakdownTabsProps) {
  const t = BREAKDOWN_COPY[locale];
  const [chosen, setChosen] = useState<DimensionId | null>(null);
  const active = tables.find((table) => table.dimension === chosen)?.dimension ?? landingOf(tables);

  return (
    <Tabs.Root
      value={active}
      onValueChange={(value) =>
        setChosen(tables.find((table) => table.dimension === value)?.dimension ?? null)
      }
      dir={locale === 'he' ? 'rtl' : 'ltr'}
      className={styles.breakdownTabs}
    >
      <Tabs.List aria-label={t.dimensionsLabel} className={pillsClass}>
        {tables.map((table) => (
          <Tabs.Trigger key={table.dimension} value={table.dimension} className={pillClass}>
            {t.dimensions[table.dimension]}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tables.map((table) => (
        <Tabs.Content
          key={table.dimension}
          value={table.dimension}
          className={styles.breakdownPanel}
        >
          <BreakdownTable table={table} options={keyTally} locale={locale} />
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
