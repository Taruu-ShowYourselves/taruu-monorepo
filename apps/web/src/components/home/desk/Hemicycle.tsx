'use client';

/**
 * A chamber drawn as a hemicycle (docs/HOME_VOTE_DESK.md §4): one dot per
 * seat, the owners' blocks laid from the reading side's start. Owners are
 * keys into the desk's palette (Tones.module.css), so it colours on any
 * ground; `null` is an empty seat. A live chamber glimmers, seat by seat on
 * the site's shimmer (glimmer.ts). Pure SVG; its one mark of history is
 * `data-swept`: the fill sweeps seat by seat when the chamber is unveiled,
 * and a reading after that swaps each seat in place (docs/UI_DELIGHT.md §5.5).
 */
import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { hemicycle } from '@sync/civic/living-consensus/chamber';
import { GLIMMER_VARS, glimmerPhase } from './glimmer';
import glimmerStyles from './Glimmer.module.css';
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
  /** A chamber taking answers: its seats glimmer, as a dot swarm on the ledger does. */
  readonly glimmer?: boolean;
}

const PAD = 0.04;

/**
 * A coordinate as printed: four places is a ten-thousandth of the drawing,
 * far under a pixel, and the server's and the browser's trig agree there.
 */
const at = (value: number): number => Math.round(value * 1e4) / 1e4;

export function Hemicycle({
  seats,
  tones,
  rtl,
  label,
  size = 'large',
  glimmer = false,
}: HemicycleProps) {
  const layout = useMemo(() => hemicycle(seats), [seats]);
  const chamber = useRef<SVGSVGElement>(null);
  const veiled = tones.length < layout.seats.length || tones.some((tone) => tone === 'veiled');

  // Once unveiled, later readings swap undelayed; a chamber veiled again
  // sweeps on its next unveil. A press flushes this effect before the browser
  // has styled the new tones, so the style is read first: that starts the
  // unveil's seat transitions with their delays, which a later change of
  // `transition-delay` no longer reaches.
  useEffect(() => {
    const element = chamber.current;
    if (!element) return;
    if (veiled) {
      delete element.dataset.swept;
      return;
    }
    void element.getBoundingClientRect();
    element.dataset.swept = 'true';
  }, [veiled]);
  const flip = rtl ? 1 : -1;
  const seatClass = [styles.seat, palette.tone, glimmer ? glimmerStyles.glimmer : null]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      ref={chamber}
      className={size === 'large' ? styles.hemicycle : styles.hemicycleSmall}
      viewBox={`${-1 - PAD} ${-1 - PAD} ${2 + 2 * PAD} ${1 + 2 * PAD}`}
      role="img"
      aria-label={label}
      style={
        { '--seats': layout.seats.length, ...(glimmer ? GLIMMER_VARS : null) } as CSSProperties
      }
    >
      {layout.seats.map((seat, index) => (
        <circle
          key={`${seat.row}-${seat.angle}`}
          className={seatClass}
          data-tone={tones[index] ?? 'veiled'}
          style={
            {
              '--seat': index,
              ...(glimmer ? { '--glimmer-phase': glimmerPhase('dots', index) } : null),
            } as CSSProperties
          }
          cx={at(seat.x * flip) || 0}
          cy={at(-seat.y)}
          r={at(layout.dot)}
        />
      ))}
    </svg>
  );
}
