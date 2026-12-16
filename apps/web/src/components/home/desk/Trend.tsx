/**
 * The trend (docs/HOME_VOTE_DESK.md §2): the first option's share of each
 * stretch's answers, oldest first, as one line over the even mark, drawn
 * from the reading side's start. Before the visitor answers, the line is
 * the veil's and the chart is silent. A running trend (`live`) slides with
 * the filling stretch, opens its scale to the line (trend-geometry.ts),
 * marks its newest point and glimmers as one stroke (glimmer.ts). Pure SVG,
 * no state.
 */
import { GLIMMER_VARS } from './glimmer';
import glimmerStyles from './Glimmer.module.css';
import { toneOf } from './tones';
import palette from './Tones.module.css';
import { trendHalfSpan, trendPlaces } from './trend-geometry';
import styles from './Trend.module.css';

interface TrendProps {
  /** Shares 0-1, oldest first; on a running trend the last is the stretch still filling. */
  readonly points: readonly number[];
  readonly rtl: boolean;
  readonly revealed: boolean;
  readonly aria: (first: number, last: number) => string;
  /** A ground's own size for the chart, layered after the trend's. */
  readonly className?: string;
  /**
   * A trend still taking answers: its scale opens to the line, its newest
   * point is marked, and the line glimmers as a whole, since its strokes
   * carry the reading.
   */
  readonly live?: boolean;
  /** How far the filling stretch has run, 0-1: a running trend slides by it. */
  readonly drift?: number;
}

const WIDTH = 100;
const HEIGHT = 24;
/** Two places is a hundredth of the chart: the server's and the browser's arithmetic agree there. */
const at = (value: number): number => Math.round(value * 100) / 100;

export function Trend({ points, rtl, revealed, aria, className, live = false, drift }: TrendProps) {
  // A running trend's scale reads its settled points only, so the stretch
  // filling never rescales the line; it is held inside the scale instead.
  const half = trendHalfSpan(live ? points.slice(0, -1) : points, live);
  const xOf = (across: number) => at(rtl ? WIDTH - across * WIDTH : across * WIDTH);
  const yOf = (share: number) => {
    const held = Math.min(0.5 + half, Math.max(0.5 - half, share));
    return at(HEIGHT / 2 - ((held - 0.5) / half) * (HEIGHT / 2));
  };
  const places = trendPlaces(points, live ? drift : undefined);
  // One move and a run of lines, the same commands every tick, so a browser
  // that eases `d` glides the line from one reading to the next.
  const line = places
    .map(({ across, share }, index) => `${index === 0 ? 'M' : 'L'}${xOf(across)},${yOf(share)}`)
    .join(' ');
  const first = points[0] ?? 0;
  const last = points[points.length - 1] ?? 0;
  const head = `M${xOf(1)},${yOf(last)}h0`;

  return (
    <svg
      className={className ? `${styles.chart} ${className}` : styles.chart}
      data-revealed={revealed}
      viewBox={`0 -2 ${WIDTH} ${HEIGHT + 4}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={revealed ? aria(Math.round(first * 100), Math.round(last * 100)) : undefined}
      aria-hidden={revealed ? undefined : true}
      style={live ? GLIMMER_VARS : undefined}
    >
      <line className={styles.mid} x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} />
      {/* The first option's tone, the veil's until the visitor answers. */}
      <g
        className={[styles.trace, palette.tone, live ? glimmerStyles.glimmer : null]
          .filter(Boolean)
          .join(' ')}
        data-tone={revealed ? toneOf(0) : 'veiled'}
      >
        <path className={styles.line} d={line} />
        {/* A zero-length run with round caps: a dot the stretched chart never squashes. */}
        {live && points.length > 0 ? <path className={styles.head} d={head} /> : null}
      </g>
    </svg>
  );
}
