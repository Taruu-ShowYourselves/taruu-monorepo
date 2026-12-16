/**
 * A chamber drawn as a hemicycle (docs/HOME_VOTE_DESK.md §4): one dot per
 * seat, the owners' blocks laid from the reading side's start. Owners are
 * keys into the desk's palette (Tones.module.css), so it colours on any
 * ground; `null` is an empty seat. Pure SVG, no state.
 */
import { useMemo, type CSSProperties } from 'react';
import { hemicycle } from '@sync/civic/living-consensus/chamber';
import styles from './Hemicycle.module.css';
import palette from './Tones.module.css';

export type SeatTone = 'for' | 'against' | 'abstain' | 'absent' | 'veiled';

interface HemicycleProps {
  readonly seats: number;
  /** One tone per seat in seat order; shorter arrays leave the rest veiled. */
  readonly tones: readonly SeatTone[];
  /** Right-to-left pages lay the first block on the right. */
  readonly rtl: boolean;
  readonly label: string;
  readonly size?: 'large' | 'small';
}

const PAD = 0.04;

/**
 * A coordinate as printed: four places is a ten-thousandth of the drawing,
 * far under a pixel, and the server's and the browser's trig agree there.
 */
const at = (value: number): number => Math.round(value * 1e4) / 1e4;

export function Hemicycle({ seats, tones, rtl, label, size = 'large' }: HemicycleProps) {
  const layout = useMemo(() => hemicycle(seats), [seats]);
  const flip = rtl ? 1 : -1;

  return (
    <svg
      className={size === 'large' ? styles.hemicycle : styles.hemicycleSmall}
      viewBox={`${-1 - PAD} ${-1 - PAD} ${2 + 2 * PAD} ${1 + 2 * PAD}`}
      role="img"
      aria-label={label}
    >
      {layout.seats.map((seat, index) => (
        <circle
          key={`${seat.row}-${seat.angle}`}
          className={`${styles.seat} ${palette.tone}`}
          data-tone={tones[index] ?? 'veiled'}
          style={{ '--seat': index } as CSSProperties}
          cx={at(seat.x * flip) || 0}
          cy={at(-seat.y)}
          r={at(layout.dot)}
        />
      ))}
    </svg>
  );
}
