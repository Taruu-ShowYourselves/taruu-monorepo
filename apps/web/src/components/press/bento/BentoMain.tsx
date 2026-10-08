import type { ReactNode } from 'react';
import styles from './Bento.module.css';

interface BentoMainProps {
  /** Names the page for tests and wireframe captures. */
  readonly page: string;
  readonly children: ReactNode;
}

/**
 * A page's sheets, stacked at the stage's rhythm: the page's one `main`. A
 * module of its own so a client surface (the error boundary's notice) can
 * print it without taking the server chrome with it.
 */
export function BentoMain({ page, children }: BentoMainProps) {
  return (
    <main id="main" className={styles.main} data-page={page}>
      {children}
    </main>
  );
}
