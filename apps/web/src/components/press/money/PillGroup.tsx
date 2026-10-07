'use client';

import type { ReactNode } from 'react';
import styles from './Money.module.css';

interface Pill<T extends string> {
  readonly value: T;
  readonly label: ReactNode;
}

interface PillGroupProps<T extends string> {
  readonly pills: readonly Pill<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** The group's accessible name. */
  readonly label: string;
  readonly className?: string;
}

/**
 * A choice among labels, printed as the kit's pills (docs/SITE_BENTO.md §3:
 * chips and filters are pills). Each pill is a toggle button; the pressed one
 * inverts to ink.
 */
export function PillGroup<T extends string>({ pills, value, onChange, label, className }: PillGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className={`${styles.pills} ${className ?? ''}`}>
      {pills.map((pill) => (
        <button
          key={pill.value}
          type="button"
          className={styles.pill}
          aria-pressed={pill.value === value}
          onClick={() => onChange(pill.value)}
        >
          {pill.label}
        </button>
      ))}
    </div>
  );
}
