'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { PortalContainerContext } from '@/components/site-diffusion/SiteDiffusionContext';
import { LivePauseContext, useLivePause } from '@/hooks/useLivePause';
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
 * layout, so the print survives navigation, and so does the reader's pause
 * on everything live (`useLivePause`): `data-live` stills the stage's
 * running parts in CSS while the live values hold. It is also where overlays
 * portal (`PortalContainerContext`, docs/SITE_BENTO_LIVE.md §7), so a menu
 * or a dialog keeps the stage's tokens and its print; Site Diffusion, inside
 * it, hands its own subtree a host of its own.
 */
export function BentoStage({ children }: { readonly children: ReactNode }) {
  const [print, setPrint] = useState<BentoPrint>('design');
  const [paused, setPaused] = useState(false);
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const state = useMemo(() => ({ print, setPrint }), [print]);
  const pause = useMemo(() => ({ paused, setPaused }), [paused]);
  return (
    <BentoStageContext.Provider value={state}>
      <LivePauseContext.Provider value={pause}>
        <PortalContainerContext.Provider value={portal}>
          <div
            ref={setPortal}
            className={styles.stage}
            data-print={print}
            data-live={paused ? 'held' : 'on'}
          >
            {children}
          </div>
        </PortalContainerContext.Provider>
      </LivePauseContext.Provider>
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

/**
 * The pause on everything live (WCAG 2.2.2): the stage's switch, printed in
 * the bar on every page. Its one name says what pressing it does;
 * `aria-pressed` says whether the live print is held.
 */
export function LiveToggle({ label, className }: PrintToggleProps) {
  const { paused, setPaused } = useLivePause();
  return (
    <button
      type="button"
      className={className}
      aria-pressed={paused}
      aria-label={label}
      title={label}
      data-live-toggle=""
      onClick={() => setPaused(!paused)}
    >
      <span className={styles.liveGlyph} aria-hidden />
    </button>
  );
}
