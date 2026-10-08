'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { PortalContainerContext } from '@/components/site-diffusion/SiteDiffusionContext';
import styles from './Bento.module.css';

/** How the bento prints: the press design, or the greyscale wireframe of the same tree. */
export type BentoPrint = 'design' | 'wire';

interface BentoStageState {
  readonly print: BentoPrint;
  readonly setPrint: (print: BentoPrint) => void;
}

const BentoStageContext = createContext<BentoStageState>({
  print: 'design',
  setPrint: () => undefined,
});

export const useBentoPrint = (): BentoStageState => useContext(BentoStageContext);

/**
 * The site's root: one component tree printed two ways (docs/SITE_BENTO.md
 * §3). `data-print` swaps the press tokens for greyscale ones in CSS; the
 * riso fields read the same state and stop drawing. It lives in the locale
 * layout, so the print survives navigation. It is also where overlays
 * portal (`PortalContainerContext`, docs/SITE_BENTO_LIVE.md §7), so a menu
 * or a dialog keeps the stage's tokens and its print; Site Diffusion, inside
 * it, hands its own subtree a host of its own.
 */
export function BentoStage({ children }: { readonly children: ReactNode }) {
  const [print, setPrint] = useState<BentoPrint>('design');
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const state = useMemo(() => ({ print, setPrint }), [print]);
  return (
    <BentoStageContext.Provider value={state}>
      <PortalContainerContext.Provider value={portal}>
        <div ref={setPortal} className={styles.stage} data-print={print}>
          {children}
        </div>
      </PortalContainerContext.Provider>
    </BentoStageContext.Provider>
  );
}

interface PrintToggleProps {
  /** The toggle's one name; `aria-pressed` alone says whether the wireframe shows. */
  readonly label: string;
  readonly className?: string;
}

/** The design/wireframe switch: the bento's counterpart of a theme toggle. */
export function PrintToggle({ label, className }: PrintToggleProps) {
  const { print, setPrint } = useBentoPrint();
  return (
    <button
      type="button"
      className={className}
      aria-pressed={print === 'wire'}
      aria-label={label}
      title={label}
      onClick={() => setPrint(print === 'design' ? 'wire' : 'design')}
    >
      <span className={styles.toggleGlyph} aria-hidden />
    </button>
  );
}
