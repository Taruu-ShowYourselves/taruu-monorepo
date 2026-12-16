/**
 * The trend (docs/HOME_VOTE_DESK.md §2): the first option's share of each
 * stretch's answers, oldest first, as one line over the even mark, drawn
 * from the reading side's start. Before the visitor answers, the line is
 * the veil's and the chart is silent. A live trend marks its newest point
 * and glimmers as one stroke (glimmer.ts). Pure SVG, no state.
 */
import { GLIMMER_VARS } from './glimmer';
import glimmerStyles from './Glimmer.module.css';
import { toneOf } from './tones';
import palette from './Tones.module.css';
import styles from './Trend.module.css';

interface TrendProps {
  /** Shares 0-1, oldest first. */
  readonly points: readonly number[];
  readonly rtl: boolean;
  readonly revealed: boolean;
  readonly aria: (first: number, last: number) => string;
  /** A ground's own size for the chart, layered after the trend's. */
  readonly className?: string;
  /**
   * A trend still taking answers: its newest point is marked and the line
   * glimmers as a whole, since its strokes carry the reading.
   */
  readonly glimmer?: boolean;
}

const WIDTH = 100;
const HEIGHT = 24;

export function Trend({ points, rtl, revealed, aria, className, glimmer = false }: TrendProps) {
  const xOf = (index: number) => {
    const x = Math.round((index / Math.max(1, points.length - 1)) * WIDTH * 100) / 100;
    return rtl ? WIDTH - x : x;
  };
  /* Two places is a hundredth of the chart: the server's and the browser's trig agree there. */
  const yOf = (share: number) => Math.round((HEIGHT - share * HEIGHT) * 100) / 100;
  const line = points.map((share, index) => `${xOf(index)},${yOf(share)}`).join(' ');
  const last = points[points.length - 1] ?? 0;
  const first = points[0] ?? 0;
  const head = `M${xOf(points.length - 1)},${yOf(last)}h0`;

  return (
    <svg
      className={className ? `${styles.chart} ${className}` : styles.chart}
      data-revealed={revealed}
      viewBox={`0 -2 ${WIDTH} ${HEIGHT + 4}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={revealed ? aria(Math.round(first * 100), Math.round(last * 100)) : undefined}
      aria-hidden={revealed ? undefined : true}
      style={glimmer ? GLIMMER_VARS : undefined}
    >
      <line className={styles.mid} x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} />
      {/* The first option's tone, the veil's until the visitor answers. */}
      <g
        className={[styles.trace, palette.tone, glimmer ? glimmerStyles.glimmer : null]
          .filter(Boolean)
          .join(' ')}
        data-tone={revealed ? toneOf(0) : 'veiled'}
      >
        <polyline className={styles.line} points={line} />
        {/* A zero-length run with round caps: a dot the stretched chart never squashes. */}
        {glimmer && points.length > 0 ? <path className={styles.head} d={head} /> : null}
      </g>
    </svg>
  );
}
