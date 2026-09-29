/**
 * The live map's pins - every open municipal topic pinned to its town on
 * the country - shared by the readable desk (IsraelMapDesk) and the
 * diffusion canvas. Pure: the open votes in, the pins and the section's
 * figures out; the projection is the caller's, so the map can never drift
 * from the data that placed it.
 */
import { hotnessOf, MUNICIPALITY_GEO } from '@sync/shared';
import type { MapPoint } from './israel-map';

/** One open vote as the map reads it: its town, its title, its heat and its ballots. */
export interface MapSignal {
  readonly title: string;
  readonly municipality: string | null | undefined;
  readonly source?: {
    readonly commentsCount?: number | null;
    readonly reactionsTotal?: number | null;
  } | null;
  /** Ballots cast on the vote, summed over its options. */
  readonly ballots: number;
}

/** One municipality on the map: place, weight, and its open topics. */
export interface MapPin {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /** Hottest topic's 0-100 heat - drives the pulse and the default pick. */
  readonly heat: number;
  readonly count: number;
  /** Hottest-first topic headlines with their ballot tallies, capped. */
  readonly topics: readonly { readonly title: string; readonly ballots: number }[];
}

/** Platform-wide aggregates printed as the section's figures. */
export interface MapStats {
  readonly signups: number;
  readonly topics: number;
  readonly towns: number;
  readonly ballots: number;
}

export interface MapReadings {
  readonly pins: readonly MapPin[];
  readonly stats: MapStats;
}

/** An empty ledger: no pins, every figure zero. */
export const NO_MAP: MapReadings = {
  pins: [],
  stats: { signups: 0, topics: 0, towns: 0, ballots: 0 },
};

/** The docket carries the town's real agenda; the cap only guards the payload. */
export const DOCKET_CAP = 24;

/** Pin radius from topic count, drawing units: legible floor, capped so Tel Aviv cannot eclipse the Galilee. */
export const pinRadius = (count: number): number => 4.5 + Math.min(6, count * 1.5);

/**
 * One pin per municipality, carrying its open topics hottest-first; the
 * hottest town first, since it is the default selection and the list
 * column prints in this order. The national rows have no single place on a
 * map and stay off it; an unplaceable topic is left off rather than pinned
 * somewhere it isn't.
 */
export function mapPins(
  votes: readonly MapSignal[],
  place: (municipality: string) => MapPoint | null,
  nationalScope: string,
  signups: number
): MapReadings {
  const byTown = new Map<
    string,
    {
      readonly point: MapPoint;
      heat: number;
      readonly topics: { title: string; heat: number; ballots: number }[];
    }
  >();
  let ballotsTotal = 0;
  let topicsTotal = 0;
  for (const vote of votes) {
    const town = vote.municipality;
    if (!town || town === nationalScope) continue;
    const point = place(town);
    if (!point) continue;
    const heat = vote.source
      ? hotnessOf(vote.source.commentsCount ?? 0, vote.source.reactionsTotal ?? 0)
      : 0;
    ballotsTotal += vote.ballots;
    topicsTotal += 1;
    const topic = { title: vote.title, heat, ballots: vote.ballots };
    const entry = byTown.get(town);
    if (entry) {
      entry.heat = Math.max(entry.heat, heat);
      entry.topics.push(topic);
    } else {
      byTown.set(town, { point, heat, topics: [topic] });
    }
  }
  const pins = [...byTown.entries()]
    .map(
      ([name, entry]): MapPin => ({
        name,
        x: entry.point.x,
        y: entry.point.y,
        heat: entry.heat,
        count: entry.topics.length,
        topics: [...entry.topics]
          .sort((a, b) => b.heat - a.heat)
          .slice(0, DOCKET_CAP)
          .map(({ title, ballots }) => ({ title, ballots })),
      })
    )
    .sort((a, b) => b.heat - a.heat || b.count - a.count);
  return {
    pins,
    stats: { signups, topics: topicsTotal, towns: pins.length, ballots: ballotsTotal },
  };
}

/** Roster entry for a town, by canonical name or any alias the reader typed. */
const geoOf = (name: string) =>
  MUNICIPALITY_GEO.find((entry) => entry.name === name || entry.aliases.includes(name));

/**
 * The town the map should open on for this reader: their own town when it
 * has open topics, otherwise the active town nearest to home. Squared
 * equirectangular distance - ordering is all that matters at this scale.
 * Null where the reader has no town, or it is nowhere on the roster.
 */
export function homePick(pins: readonly MapPin[], home: string | null): string | null {
  if (!home) return null;
  if (pins.some((pin) => pin.name === home)) return home;
  const homeGeo = geoOf(home);
  if (!homeGeo) return null;
  const stretch = Math.cos((homeGeo.lat * Math.PI) / 180);
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const pin of pins) {
    const pinGeo = geoOf(pin.name);
    if (!pinGeo) continue;
    const dLat = pinGeo.lat - homeGeo.lat;
    const dLng = (pinGeo.lng - homeGeo.lng) * stretch;
    const distance = dLat * dLat + dLng * dLng;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = pin.name;
    }
  }
  return best;
}

/** The town the map opens on: the reader's pick, their home's, or the hottest. */
export function openedTown(
  pins: readonly MapPin[],
  chosen: string | null,
  home: string | null
): MapPin | null {
  const byName = (name: string | null): MapPin | undefined =>
    name === null ? undefined : pins.find((pin) => pin.name === name);
  return byName(chosen) ?? byName(homePick(pins, home)) ?? pins.at(0) ?? null;
}
