'use client';

import React from 'react';
import clsx from 'clsx';
import type { Locale } from '@/lib/i18n';
import styles from './SealCard.module.css';

interface SealCardProps {
  /** The blockchain hash / transaction id (mono, wraps, breakable). */
  hash: string;
  /** Status; defaults to sealed. */
  status?: 'sealed' | 'pending';
  /** Optional explorer URL for the transaction. */
  href?: string;
  /** Extra mono meta rows under the hash (e.g. block height, timestamp). */
  meta?: Array<{ label: string; value: string }>;
  /**
   * The heading and the record's label for a record that is not a chain
   * transaction (a completed verification), so it does not read as sealed
   * on the blockchain.
   */
  record?: { readonly title: string; readonly label: string };
  locale?: Locale;
  className?: string;
}

interface SealCardCopy {
  sealed: string;
  pending: string;
  hashLabel: string;
  viewTransaction: string;
}

const COPY: Record<Locale, SealCardCopy> = {
  he: {
    sealed: 'חתום בבלוקצ׳יין',
    pending: 'ממתין לחתימה',
    hashLabel: 'HASH',
    viewTransaction: 'צפו בעסקה ↗',
  },
  en: {
    sealed: 'Sealed on the blockchain',
    pending: 'Awaiting seal',
    hashLabel: 'HASH',
    viewTransaction: 'View transaction ↗',
  },
};

/**
 * Press blockchain-seal view: ink block with a halftone field, ✓ verified
 * glyph, and the transaction hash in breakable mono. The proof-of-record
 * furniture at the end of the participation flow. Mobile-first full-width.
 */
export function SealCard({ hash, status = 'sealed', href, meta, record, locale = 'he', className }: SealCardProps) {
  const t = COPY[locale];
  const sealed = status === 'sealed';
  return (
    <div className={clsx(styles.seal, sealed ? styles.sealed : styles.pending, className)}>
      <div className={styles.head}>
        <span className={styles.glyph} aria-hidden>
          {sealed ? '✓' : '●'}
        </span>
        <span className={styles.title}>
          {record?.title ?? (sealed ? t.sealed : t.pending)}
        </span>
      </div>
      <p className={styles.hashLabel}>{record?.label ?? t.hashLabel}</p>
      <p className={styles.hash}>{hash}</p>
      {meta && meta.length > 0 ? (
        <dl className={styles.meta}>
          {meta.map((m) => (
            <div key={m.label} className={styles.metaRow}>
              <dt>{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {href ? (
        <a className={styles.link} href={href} target="_blank" rel="noreferrer">
          {t.viewTransaction}
        </a>
      ) : null}
    </div>
  );
}
