/**
 * Who may vote on a town's ballot (docs/HOME_CANVAS_BUILD.md §4.2, the map
 * chapter's "reach" view): the country's outline, the ballot's town marked
 * and named, and every other town with a ballot open on the desk as one
 * equal mark. The marks say where a vote is open, not how many answered:
 * no size, no majority colour. Geography, so never mirrored for the page's
 * direction (docs/HOME_VOTE_DESK.md §2 Location).
 */
import {
  DESK_FRAME,
  DESK_VIEWBOX,
  ISRAEL_MAP_PATH,
  pointForMunicipality,
  type MapPoint,
} from '@sync/civic/press/israel-map';
import type { ReachView } from './chapters';
import styles from './DeskBriefing.module.css';

/** A town's mark, and the ballot's own, as shares of the map's width. */
const MARK_SHARE = 0.018;
const OWN_SHARE = 0.04;
/** A coordinate as printed: the server's and the browser's arithmetic agree to four places. */
const at4 = (value: number): number => Math.round(value * 1e4) / 1e4;

export function ReachMap({ where, label }: { readonly where: ReachView; readonly label: string }) {
  const own = pointForMunicipality(where.town);
  const others = where.open
    .map((town) => pointForMunicipality(town))
    .filter((point): point is MapPoint => point !== null);
  if (!own) return null;
  const mark = DESK_FRAME.width * MARK_SHARE;
  const ownMark = DESK_FRAME.width * OWN_SHARE;
  return (
    <svg className={styles.reachMap} viewBox={DESK_VIEWBOX} role="img" aria-label={label}>
      <path className={styles.reachLand} d={ISRAEL_MAP_PATH} />
      {others.map((point, index) => (
        <circle
          key={`${point.x}:${point.y}:${index}`}
          className={styles.reachOther}
          cx={at4(point.x)}
          cy={at4(point.y)}
          r={at4(mark)}
        />
      ))}
      <circle className={styles.reachOwn} cx={at4(own.x)} cy={at4(own.y)} r={at4(ownMark)} />
    </svg>
  );
}
