import type { ReactNode } from 'react';
import styles from './Money.module.css';

export interface TallyRow {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly strong?: boolean;
}

interface TallyProps {
  readonly rows: readonly TallyRow[];
  readonly className?: string;
}

/** Figures set as a ledger: label, dotted leader, value. A tile's receipt. */
export function Tally({ rows, className }: TallyProps) {
  return (
    <dl className={`${styles.tally} ${className ?? ''}`}>
      {rows.map((row, index) => (
        <div key={index} className={styles.tallyRow} data-strong={row.strong ? '' : undefined}>
          <dt>{row.label}</dt>
          <span className={styles.tallyLeader} aria-hidden />
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A placeholder bar while a read is in flight. */
export function Skeleton({ size = 'md' }: { readonly size?: 'sm' | 'md' | 'lg' | 'block' }) {
  return <span className={styles.skeleton} data-size={size} aria-hidden />;
}

/** A read that failed, said in words. */
export function Notice({ children }: { readonly children: ReactNode }) {
  return (
    <p className={styles.notice} role="status">
      <span className={styles.noticeGlyph} aria-hidden />
      {children}
    </p>
  );
}
