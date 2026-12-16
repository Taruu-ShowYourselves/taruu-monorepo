/**
 * The trend (docs/HOME_VOTE_DESK.md §2): the first option's share of each
 * stretch's answers, oldest first, as one line over the even mark, drawn
 * from the reading side's start. Before the visitor answers, the line is
 * the veil's and the chart is silent. Pure SVG, no state.
 */
import styles from './Trend.module.css';

interface TrendProps {
  /** Shares 0-1, oldest first. */
  readonly points: readonly number[];
  readonly rtl: boolean;
  readonly revealed: boolean;
  readonly aria: (first: number, last: number) => string;
  /** A ground's own size for the chart, layered after the trend's. */
  readonly className?: string;
}

const WIDTH = 100;
const HEIGHT = 24;

export function Trend({ points, rtl, revealed, aria, className }: TrendProps) {
  const xOf = (index: number) => {
    const x = Math.round((index / Math.max(1, points.length - 1)) * WIDTH * 100) / 100;
    return rtl ? WIDTH - x : x;
  };
  /* Two places is a hundredth of the chart: the server's and the browser's trig agree there. */
  const yOf = (share: number) => Math.round((HEIGHT - share * HEIGHT) * 100) / 100;
  const line = points.map((share, index) => `${xOf(index)},${yOf(share)}`).join(' ');
  const last = points[points.length - 1] ?? 0;
  const first = points[0] ?? 0;

  return (
    <svg
      className={className ? `${styles.chart} ${className}` : styles.chart}
      data-revealed={revealed}
      viewBox={`0 -2 ${WIDTH} ${HEIGHT + 4}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={revealed ? aria(Math.round(first * 100), Math.round(last * 100)) : undefined}
      aria-hidden={revealed ? undefined : true}
    >
      <line className={styles.mid} x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} />
      <polyline className={styles.line} points={line} />
    </svg>
  );
}
