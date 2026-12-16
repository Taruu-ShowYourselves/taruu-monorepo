'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import { chime } from '@/lib/feedback/chime';
import { requestLocality } from '@/lib/locality';
import { useHydrated } from '@/hooks/useHydrated';
import { DESK_TABS, type DeskTab } from './deskTabsModel';

export { DESK_TABS, deskPanelId, deskTabId, type DeskTab } from './deskTabsModel';

/**
 * The desk's tablist: which edition is open, and the keyboard of the tabs
 * pattern. The first render is the local edition; `#knesset-desk` (the
 * Knesset page links back to it) opens the national one in an effect. The
 * arrows rove between the tabs and wrap, Home and End jump; the arrow keys
 * are physical, so RTL flips which one is "next" - a reader's right arrow
 * moves toward the tab printed to the right. The tick marks a change of
 * edition, never a press on the open one. Moving to the local edition asks
 * for the reader's town (`requestLocality`), an offer that never holds the
 * tab. `ready` is false until the tabs answer; the tablist prints it as
 * `aria-busy`.
 */
export function useDeskTabs(locale: Locale) {
  const [active, setActive] = useState<DeskTab>('local');
  const ready = useHydrated();
  const tabRefs = useRef<Partial<Record<DeskTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const applyHash = () => {
      if (window.location.hash === '#knesset-desk') setActive('national');
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  const select = useCallback(
    (tab: DeskTab) => {
      if (tab !== active) chime('tick');
      setActive(tab);
      if (tab === 'local' && tab !== active) requestLocality();
    },
    [active]
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const rtl = locale === 'he';
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
      const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
      const at = DESK_TABS.indexOf(active);
      const next =
        event.key === forward
          ? DESK_TABS[(at + 1) % DESK_TABS.length]
          : event.key === backward
            ? DESK_TABS[(at + DESK_TABS.length - 1) % DESK_TABS.length]
            : event.key === 'Home'
              ? DESK_TABS[0]
              : event.key === 'End'
                ? DESK_TABS[DESK_TABS.length - 1]
                : null;
      if (!next) return;
      event.preventDefault();
      select(next);
      tabRefs.current[next]?.focus();
    },
    [active, locale, select]
  );

  /** The ref callback each tab button takes, so the arrows can move focus to it. */
  const tabRef = (tab: DeskTab) => (node: HTMLButtonElement | null) => {
    tabRefs.current[tab] = node;
  };

  return { active, ready, select, onKeyDown, tabRef };
}
