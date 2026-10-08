import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import type { TownCard } from '@sync/civic/living-consensus/town-card';
import type { AppError } from '@/server/http/errors';
import { heardTopics } from './heard-topics';
import { closedRecordPage } from './latest-closures';

/**
 * One town's card on the map (docs/SITE_BENTO_LIVE.md §4), from the reads
 * the town's own page prints: its newest heard topic with the town's head
 * count, and its latest closure with the town's closed count. A failed read
 * of either is a failure of the card, never a card that says "nothing".
 */
export const townCard = cache(
  (town: string): ResultAsync<TownCard, AppError> =>
    ResultAsync.combine([heardTopics(1, town), closedRecordPage(town, 0, 1)] as const).map(
      ([heard, record]) => {
        const last = record.entries[0];
        return {
          town,
          at: new Date().toISOString(),
          heard: heard.topics[0] ?? null,
          heardTotal: heard.total,
          closure: last
            ? {
                id: last.id,
                title: last.title,
                closedAt: last.closedAt,
                participants: last.participants,
                state: last.state,
              }
            : null,
          closedTotal: record.total,
        };
      }
    )
);
