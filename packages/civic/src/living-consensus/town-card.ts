/**
 * A town's card on the map (docs/SITE_BENTO_LIVE.md §4): what one town holds
 * on the record when a reader selects its mark - its newest heard topic, its
 * last closure with that closure's state, and how many of each it has. The
 * server reads it on demand (`/api/ledger/town`); the card prints it.
 */

import { RECORD_STATES, type RecordState } from '@sync/shared/contracts';
import { isCount, isInstant, isRecord } from './guards';
import { isHeardTopic, type HeardTopic } from './heard';

/** A town's last closure, as its card prints it. */
export interface TownClosure {
  readonly id: string;
  readonly title: string;
  /** When it closed (ISO), or null when the row carries no end. */
  readonly closedAt: string | null;
  readonly participants: number;
  readonly state: RecordState;
}

export interface TownCard {
  readonly town: string;
  /** When the record was read (ISO). */
  readonly at: string;
  /** The newest topic heard in the town; null when none has been. */
  readonly heard: HeardTopic | null;
  /** Every topic heard in the town: a head count. */
  readonly heardTotal: number;
  /** The town's most recent closure; null when none has closed. */
  readonly closure: TownClosure | null;
  /** Every closed vote of the town. */
  readonly closedTotal: number;
}

const isClosure = (value: unknown): value is TownClosure =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.title === 'string' &&
  (value.closedAt === null || isInstant(value.closedAt)) &&
  isCount(value.participants) &&
  (RECORD_STATES as readonly unknown[]).includes(value.state);

/** Whether a fetched body is a town's card. A body that is not is a failed read. */
export function isTownCard(value: unknown): value is TownCard {
  return (
    isRecord(value) &&
    typeof value.town === 'string' &&
    isInstant(value.at) &&
    (value.heard === null || isHeardTopic(value.heard)) &&
    isCount(value.heardTotal) &&
    (value.closure === null || isClosure(value.closure)) &&
    isCount(value.closedTotal)
  );
}
