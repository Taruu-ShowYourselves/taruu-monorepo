import type { MapCopy } from '@sync/civic/press/IsraelMap.copy';
import type { MapPin, MapStats } from '@sync/civic/press/map-pins';
import type { PlanRow } from '@/components/press/bento/PlanList';

/** One figure of the map's ledger: its reading, or null when it was not read. */
export interface MapFigure {
  readonly key: 'signups' | 'topics' | 'towns' | 'ballots';
  readonly value: number | null;
  readonly label: string;
}

/**
 * The map's ledger figures (docs/HOME_SHEETS.md §3.5): the residents
 * registered (unread prints withheld), the topics open and the towns with
 * one. The ballots join only once any were cast: a bold zero there is a
 * count that never started, not a measurement of the country.
 */
export function mapFigures(stats: MapStats, t: MapCopy): MapFigure[] {
  return [
    { key: 'signups', value: stats.signups, label: t.figSignups },
    { key: 'topics', value: stats.topics, label: t.figTopics },
    { key: 'towns', value: stats.towns, label: t.figTowns },
    ...(stats.ballots > 0
      ? [{ key: 'ballots' as const, value: stats.ballots, label: t.figBallots }]
      : []),
  ];
}

/**
 * The chosen town's docket as plan rows: each open topic, hottest first, and
 * its ballots once it has any. The topics carry no address of their own, so
 * the rows are printed, and the town's desk is the one way on.
 */
export function docketRows(pin: MapPin, t: MapCopy, format: (n: number) => string): PlanRow[] {
  return pin.topics.map((topic, index) => ({
    key: `${index}:${topic.title}`,
    label: topic.title,
    side: topic.ballots > 0 ? t.ballotsUnit(format(topic.ballots)) : undefined,
  }));
}
