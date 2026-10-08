import type { ReactNode } from 'react';
import Link from 'next/link';
import { Arrow } from './parts';
import styles from './Bento.module.css';

/** One row of a plans list. */
export interface PlanRow {
  readonly key: string;
  /** Where the row opens; a row without one is printed, not followed. */
  readonly href?: string;
  /** What the row is, set in the pill. */
  readonly label: string;
  /** What sits at the row's end: its place, its date, its score. */
  readonly side?: ReactNode;
  /** The expanded row's detail, printed under it and outside its link. */
  readonly detail?: ReactNode;
}

/**
 * A plans list (the PillarCap primitive): each row a pill with its dot, a
 * side value and the arrow that opens it; the first row, when it carries a
 * detail, is printed expanded. One link per row, so a row reads once; a row
 * with nowhere to go prints the same, without the arrow.
 */
export function PlanList({
  rows,
  label,
}: {
  readonly rows: readonly PlanRow[];
  /** The list's accessible name, when no heading names it. */
  readonly label?: string;
}) {
  return (
    <ol className={styles.plans} aria-label={label}>
      {rows.map((row, index) => (
        <li
          key={row.key}
          className={styles.plan}
          data-open={index === 0 && row.detail ? '' : undefined}
        >
          {row.href === undefined ? (
            <div className={styles.planRow}>
              <RowBody row={row} />
            </div>
          ) : (
            <Link href={row.href} className={styles.planRow}>
              <RowBody row={row} />
              <span className={styles.planGo} aria-hidden>
                <Arrow />
              </span>
            </Link>
          )}
          {index === 0 && row.detail ? <div className={styles.planDetail}>{row.detail}</div> : null}
        </li>
      ))}
    </ol>
  );
}

function RowBody({ row }: { readonly row: PlanRow }) {
  return (
    <>
      <span className={styles.planPill}>
        <i className={styles.planDot} aria-hidden />
        <span className={styles.planLabel}>{row.label}</span>
      </span>
      {row.side !== undefined ? <span className={styles.planSide}>{row.side}</span> : null}
    </>
  );
}

