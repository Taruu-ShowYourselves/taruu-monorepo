import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { BentoBar } from './BentoBar';
import { BentoFoot } from './BentoFoot';
import { BentoStage } from './BentoStage';
import styles from './Bento.module.css';

/**
 * Every page's chrome, owned by the locale layout (docs/SITE_BENTO.md §3):
 * the stage, the bar above the page, the colophon band below it. Pages bring
 * only their sheets, inside `BentoMain`.
 */
export function BentoChrome({ locale, children }: { readonly locale: Locale; readonly children: ReactNode }) {
  return (
    <BentoStage>
      <BentoBar locale={locale} />
      {children}
      <BentoFoot locale={locale} />
    </BentoStage>
  );
}

interface BentoMainProps {
  /** Names the page for tests and wireframe captures. */
  readonly page: string;
  readonly children: ReactNode;
}

/** A page's sheets, stacked at the stage's rhythm: the page's one `main`. */
export function BentoMain({ page, children }: BentoMainProps) {
  return (
    <main id="main" className={styles.main} data-page={page}>
      {children}
    </main>
  );
}
