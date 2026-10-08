import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { LiveLedger } from '@/components/press/home/LiveLedger';
import { BentoBar } from './BentoBar';
import { BentoFoot } from './BentoFoot';
import { BentoStage } from './BentoStage';
import { LedgerTicker } from './LedgerTicker';
import styles from './Bento.module.css';

/**
 * Every page's chrome, owned by the locale layout (docs/SITE_BENTO.md §3):
 * the stage, the bar above the page with the live ticker under it, the
 * colophon band below it. Pages bring only their sheets, inside `BentoMain`.
 * The chrome holds the page's one live reading (docs/SITE_BENTO_LIVE.md §3):
 * a page surface that brings its own server reading adopts this one.
 */
export function BentoChrome({ locale, children }: { readonly locale: Locale; readonly children: ReactNode }) {
  return (
    <BentoStage>
      <LiveLedger initial={null}>
        <BentoBar locale={locale} />
        <LedgerTicker locale={locale} />
        {children}
        <BentoFoot locale={locale} />
      </LiveLedger>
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
