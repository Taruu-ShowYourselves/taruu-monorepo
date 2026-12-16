'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface BarSlotState {
  /** The slot's element once the bar has mounted it. */
  readonly node: HTMLElement | null;
  /** The bar's ref for the slot. */
  readonly attach: (node: HTMLElement | null) => void;
}

const BarSlotContext = createContext<BarSlotState>({ node: null, attach: () => undefined });

/**
 * The quiet bar's one slot, beside the app icon (docs/HOME_VOTE_DESK.md §2
 * Chrome): a page prints its live figure there without the chrome knowing
 * what it is. The chrome holds the slot; the bar mounts it; the page fills
 * it through `BarSlotFill`, so only the page re-renders when its figure moves.
 */
export function BarSlotProvider({ children }: { readonly children: ReactNode }) {
  const [node, attach] = useState<HTMLElement | null>(null);
  return <BarSlotContext.Provider value={{ node, attach }}>{children}</BarSlotContext.Provider>;
}

/** The bar's ref for the slot. */
export const useBarSlotRef = (): BarSlotState['attach'] => useContext(BarSlotContext).attach;

/** Prints `children` in the bar's slot; nothing until the bar has mounted it. */
export function BarSlotFill({ children }: { readonly children: ReactNode }) {
  const { node } = useContext(BarSlotContext);
  return node ? createPortal(children, node) : null;
}
