'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { NewsButton } from '@/components/press/NewsButton';
import styles from './error.module.css';

/**
 * The correction notice.
 *
 * The ledger read already degrades to an empty edition rather than throwing,
 * so anything that reaches here is a real fault in the render - and a page
 * whose whole point is a live ballot has to say so in plain Hebrew instead of
 * showing a blank sheet.
 */
export default function VariantThreeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[homepage/3]', error);
  }, [error]);

  return (
    <div className="np-page">
      <section className={styles.notice} role="alert">
        <p className={styles.kicker}>תיקון</p>
        <h1 className={styles.heading}>הגיליון לא נדפס.</h1>
        <p className={styles.body}>
          משהו נכשל בטעינת ההצבעה החיה. נסו שוב - ואם זה חוזר, ההצבעות עצמן
          פתוחות בארכיון.
        </p>
        {error.digest ? (
          <p className={styles.digest}>מזהה תקלה · {error.digest}</p>
        ) : null}
        <div className={styles.actions}>
          <NewsButton variant="red" size="lg" onClick={reset}>
            נסו שוב
          </NewsButton>
          <Link className={styles.secondary} href="/votes">
            לארכיון ההצבעות
          </Link>
        </div>
      </section>
    </div>
  );
}
