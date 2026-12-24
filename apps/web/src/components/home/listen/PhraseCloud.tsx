import type { CSSProperties } from 'react';
import type { CivicCategory } from '@sync/shared';
import type { ListenWord } from './listen-model';
import { familyVars } from '@/components/home/family-ink';
import styles from './ListenStage.module.css';

/**
 * The phrase cloud (board `Listen-B`): every category heard, its name sized by its share and its
 * share beside it. The chosen phrase wears its category's family (the text band, the neutral's
 * second ink where it has none); the rest recede to the board's pale stone, the panel beside them
 * naming the chosen category in words. A phrase is a button: it selects its category.
 */
export function PhraseCloud({
  words,
  chosen,
  onChoose,
  label,
  hidden,
}: {
  readonly words: readonly ListenWord[];
  readonly chosen: CivicCategory | null;
  readonly onChoose: (category: CivicCategory) => void;
  readonly label: string;
  /** The other view is shown: the cloud can be neither reached nor read. */
  readonly hidden: boolean;
}) {
  return (
    <div className={styles.cloud} role="group" aria-label={label} inert={hidden}>
      {words.map((word) => (
        <span
          key={word.key}
          className={styles.wordSlot}
          data-word={word.key}
          style={
            { '--r': word.reach, '--o': word.order, ...familyVars(word.family) } as CSSProperties
          }
        >
          <button
            type="button"
            className={styles.word}
            aria-pressed={word.key === chosen}
            onClick={() => onChoose(word.key)}
          >
            <span className={styles.wordName}>{word.label}</span>
            <span className={styles.wordShare}>{word.share}</span>
          </button>
        </span>
      ))}
    </div>
  );
}
