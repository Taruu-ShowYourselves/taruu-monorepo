import type { CSSProperties } from 'react';
import type { ListenSectionCopy } from '@sync/civic/press/ListenSection.copy';
import type { ListenLegend, ListenTown } from './listen-model';
import { familyVars } from '@/components/home/family-ink';
import styles from './ListenStage.module.css';

/**
 * The town map (docs/HOME_CANVAS_BUILD.md §3, §4.3; board `Listen-B`): a solid disc a town, its
 * area its count, in its leading category's family (the text band) with its name and count in
 * white; a category with no family takes the neutral disc. Two families can look alike to a
 * colour-blind reader, so the words carry the category: each bubble's name says it, and the
 * legend names every family shown. A bubble is a button: it selects its town.
 */
export function TownMap({
  towns,
  legend,
  legendRest,
  chosen,
  onChoose,
  copy,
  hidden,
}: {
  readonly towns: readonly ListenTown[];
  readonly legend: readonly ListenLegend[];
  readonly legendRest: boolean;
  readonly chosen: number;
  readonly onChoose: (index: number) => void;
  readonly copy: ListenSectionCopy;
  /** The other view is shown: the map can be neither reached nor read. */
  readonly hidden: boolean;
}) {
  return (
    <div className={styles.map} inert={hidden}>
      <div className={styles.field} role="group" aria-label={copy.mapLabel} data-field="">
        {towns.map((town, index) => (
          <span
            key={town.key}
            className={styles.bubbleSlot}
            data-bubble={town.leading}
            style={
              { '--r': town.reach, '--o': town.order, ...familyVars(town.family) } as CSSProperties
            }
          >
            <button
              type="button"
              className={styles.bubble}
              aria-pressed={index === chosen}
              aria-label={copy.bubbleAria(town.key, town.count, town.leadingLabel)}
              onClick={() => onChoose(index)}
            >
              <span className={styles.bubbleName}>{town.key}</span>
              <span className={styles.bubbleCount}>{town.count.text}</span>
            </button>
          </span>
        ))}
      </div>
      <div className={styles.legend} data-legend="">
        <p className={styles.legendTitle}>{copy.legendLabel}</p>
        <ul className={styles.legendList}>
          {legend.map((entry) => (
            <LegendEntry key={entry.key} label={entry.label} family={entry.family} />
          ))}
          {legendRest ? <LegendEntry label={copy.legendRest} family={null} /> : null}
        </ul>
      </div>
    </div>
  );
}

function LegendEntry({
  label,
  family,
}: {
  readonly label: string;
  readonly family: ListenLegend['family'] | null;
}) {
  return (
    <li className={styles.legendEntry} style={familyVars(family) as CSSProperties}>
      <span className={styles.swatch} aria-hidden />
      {label}
    </li>
  );
}
