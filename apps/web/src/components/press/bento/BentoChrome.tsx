import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { LiveLedger } from '@/components/press/home/LiveLedger';
import { BarSlotProvider } from './BarSlot';
import { BentoBar } from './BentoBar';
import { BentoFoot } from './BentoFoot';
import { BentoStage } from './BentoStage';

/**
 * Every page's chrome, owned by the locale layout (docs/SITE_BENTO.md §3,
 * docs/HOME_VOTE_DESK.md §2): the stage, the quiet bar above the page, the
 * quiet colophon below it. Pages bring only their sheets, inside `BentoMain`.
 * The chrome holds the page's one live reading (docs/SITE_BENTO_LIVE.md §3):
 * a page surface that brings its own server reading adopts this one. The
 * bar holds one slot beside the app icon that a page may fill (`BarSlot`).
 */
export function BentoChrome({
  locale,
  children,
}: {
  readonly locale: Locale;
  readonly children: ReactNode;
}) {
  return (
    <BentoStage>
      <LiveLedger initial={null}>
        <BarSlotProvider>
          <BentoBar locale={locale} />
          {children}
          <BentoFoot locale={locale} />
        </BarSlotProvider>
      </LiveLedger>
    </BentoStage>
  );
}

export { BentoMain } from './BentoMain';
