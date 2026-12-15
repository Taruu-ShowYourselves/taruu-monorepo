import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { LiveLedger } from '@/components/press/home/LiveLedger';
import { BentoBar } from './BentoBar';
import { BentoFoot, BentoFootQuiet } from './BentoFoot';
import { BentoStage } from './BentoStage';
import { LedgerTicker } from './LedgerTicker';
import { QuietSwitch } from './QuietSwitch';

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
        <QuietSwitch quiet={null}>
          <LedgerTicker locale={locale} />
        </QuietSwitch>
        {children}
        <QuietSwitch quiet={<BentoFootQuiet locale={locale} />}>
          <BentoFoot locale={locale} />
        </QuietSwitch>
      </LiveLedger>
    </BentoStage>
  );
}

export { BentoMain } from './BentoMain';
