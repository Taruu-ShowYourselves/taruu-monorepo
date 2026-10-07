'use client';

import { useId, useState } from 'react';
import styles from './Explain.module.css';

export interface Question {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

interface QuestionListProps {
  readonly items: readonly Question[];
  /** The question open on arrival; the first by default. */
  readonly initiallyOpen?: string | null;
  readonly label?: string;
}

/**
 * A page's own questions as an accordion: one answer open at a time, each
 * question a button that names its panel (aria-expanded, aria-controls).
 */
export function QuestionList({ items, initiallyOpen, label }: QuestionListProps) {
  const base = useId();
  const [open, setOpen] = useState<string | null>(
    initiallyOpen === undefined ? (items[0]?.id ?? null) : initiallyOpen
  );

  return (
    <ol className={styles.questions} aria-label={label}>
      {items.map((item, index) => {
        const expanded = open === item.id;
        const buttonId = `${base}-q-${index}`;
        const panelId = `${base}-a-${index}`;
        return (
          <li key={item.id} className={styles.question}>
            <button
              type="button"
              id={buttonId}
              className={styles.questionButton}
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpen(expanded ? null : item.id)}
            >
              <span className={styles.stepNo} aria-hidden>
                {String(index + 1).padStart(2, '0')}
              </span>
              <span>{item.question}</span>
              <span className={styles.questionToggle} aria-hidden>
                {expanded ? '−' : '+'}
              </span>
            </button>
            <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!expanded}>
              <p className={styles.answer}>{item.answer}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
