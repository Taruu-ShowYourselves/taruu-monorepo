import type { ElementType, ReactNode } from 'react';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import { wordsOf } from '@sync/civic/press/OpeningHero.copy';
import styles from './FittedHeadline.module.css';

interface FittedHeadlineProps {
  /** The line, in the copy's emphasis grammar: `*text*` is its stress. */
  readonly text: string;
  readonly as?: ElementType;
  /** The headline's own type: face, weight, leading, colour. Its size is the fit's. */
  readonly className?: string;
  /** How a stressed run prints. */
  readonly stressClassName?: string;
}

/**
 * A headline fitted to its column (docs/HOME_CANVAS_BUILD.md §3 Phone): its
 * longest word fills the column's width, and the line wraps between words at
 * that size, under a cap. CSS measures it, so it holds for any copy, either
 * edition and any face, prints the same on the server and the client, and
 * never moves once laid out: the line's words, stacked in one cell beside the
 * line and hidden, give the widest word's width at the base size; the line's
 * room is what the column leaves beside them, and the column over the widest
 * word is the scale (FittedHeadline.module.css). The words are a picture of
 * the line for the measure only, so no reader hears them twice.
 */
export function FittedHeadline({
  text,
  as: Element = 'h2',
  className,
  stressClassName,
}: FittedHeadlineProps) {
  const line: ReactNode[] = emphasisParts(text).map(({ text: part, stressed }, index) =>
    stressed ? (
      <em key={index} className={stressClassName}>
        {part}
      </em>
    ) : (
      <span key={index}>{part}</span>
    )
  );

  return (
    <Element className={[styles.fit, className].filter(Boolean).join(' ')}>
      <span className={styles.room}>
        <span className={styles.line}>{line}</span>
      </span>
      <span className={styles.measure} aria-hidden="true">
        {wordsOf(text).map((word) => (
          <span key={word}>{word}</span>
        ))}
      </span>
    </Element>
  );
}
