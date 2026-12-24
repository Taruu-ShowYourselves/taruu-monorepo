import type { ListenView } from '@sync/civic/press/ListenSection.copy';
import { GLYPH_BOX, VIEW_GLYPHS } from './icons';
import styles from './ListenStage.module.css';

/**
 * The switch between the phrases and the map (board `Listen-B`): two toggle buttons in a group,
 * the chosen one pressed. It changes the words' ink with the choice, so the chosen segment draws
 * its own fill and swaps it (docs/UI_DELIGHT.md, W04: no travelling mark over changing ink).
 */
export function ViewSwitch({
  label,
  views,
  names,
  chosen,
  onChoose,
}: {
  readonly label: string;
  readonly views: readonly ListenView[];
  readonly names: Readonly<Record<ListenView, string>>;
  readonly chosen: ListenView;
  readonly onChoose: (view: ListenView) => void;
}) {
  return (
    <div role="group" aria-label={label} className={styles.switch}>
      {views.map((view) => (
        <button
          key={view}
          type="button"
          className={styles.segment}
          aria-pressed={view === chosen}
          onClick={() => onChoose(view)}
        >
          <svg className={styles.glyph} viewBox={GLYPH_BOX} aria-hidden focusable="false">
            <path d={VIEW_GLYPHS[view]} />
          </svg>
          {names[view]}
        </button>
      ))}
    </div>
  );
}
