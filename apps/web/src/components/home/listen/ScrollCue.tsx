import { ARROW_DOWN, GLYPH_BOX } from './icons';
import styles from './ListenStage.module.css';

/**
 * The scroll cue (board `Listen-B`): where the scroll turns the views, it says so, its arrow
 * turning once the views have changed, and a bar fills with the scroll. It prints only where the
 * stylesheet drives the views by scroll; anywhere else the switch is the only way, and it says
 * nothing. Both sentences stand in one cell, so the swap never moves the line.
 */
export function ScrollCue({
  forward,
  back,
  turned,
}: {
  readonly forward: string;
  readonly back: string;
  readonly turned: boolean;
}) {
  return (
    <div className={styles.cue} data-turned={turned ? '' : undefined}>
      <p className={styles.cueLine}>
        <svg className={styles.cueArrow} viewBox={GLYPH_BOX} aria-hidden focusable="false">
          <path d={ARROW_DOWN} />
        </svg>
        <span className={styles.cueWords}>
          <span data-on={turned ? undefined : ''}>{forward}</span>
          <span data-on={turned ? '' : undefined}>{back}</span>
        </span>
      </p>
      <span className={styles.bar} aria-hidden>
        <span className={styles.barFill} />
      </span>
    </div>
  );
}
