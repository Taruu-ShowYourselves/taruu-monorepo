'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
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

interface BentoStageProps {
  readonly variant: string;
  readonly label: string;
  readonly children: ReactNode;
}

/**
 * The bento's root: one component tree printed two ways
 * (docs/HOME_BENTO_STUDY.md §3). `data-print` swaps the press tokens for
 * greyscale ones in CSS; the riso fields read the same state and stop drawing.
 */
export function BentoStage({ variant, label, children }: BentoStageProps) {
  const [print, setPrint] = useState<BentoPrint>('design');
  const state = useMemo(() => ({ print, setPrint }), [print]);
  return (
    <BentoStageContext.Provider value={state}>
      <section className={styles.stage} data-print={print} data-variant={variant} aria-label={label}>
        {children}
      </section>
    </BentoStageContext.Provider>
  );
}

interface PrintToggleProps {
  readonly wireLabel: string;
  readonly designLabel: string;
  readonly className?: string;
}

/** The design/wireframe switch: the bento's counterpart of a theme toggle. */
export function PrintToggle({ wireLabel, designLabel, className }: PrintToggleProps) {
  const { print, setPrint } = useBentoPrint();
  const next: BentoPrint = print === 'design' ? 'wire' : 'design';
  return (
    <button
      type="button"
      className={className}
      aria-pressed={print === 'wire'}
      onClick={() => setPrint(next)}
    >
      <span className={styles.toggleGlyph} aria-hidden />
      <span className={styles.srOnly}>{print === 'design' ? wireLabel : designLabel}</span>
    </button>
  );
}
