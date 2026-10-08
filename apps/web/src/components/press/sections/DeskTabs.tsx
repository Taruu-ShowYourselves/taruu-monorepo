'use client';

import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { DeskPanelActiveContext } from './deskPanelActive';
import { DESK_TABS, deskPanelId, deskTabId, useDeskTabs } from './useDeskTabs';
import styles from './DeskTabs.module.css';
import { homeSectionAttr } from '@sync/civic/press/home-sections';

/**
 * The desk, as one section with two editions.
 *
 * The two carousels used to run as separate full sections, each with its own
 * kicker, headline and standfirst - two screens of argument in front of the
 * tiles. A reader arriving at the front page wants to see what is open, not
 * choose between headlines about headlines; the tabs carry the two names and
 * the section gives the whole viewport to the river itself.
 *
 * The panels are server-rendered children. Both stay in the DOM: the inactive
 * one is hidden with `visibility` rather than unmounted, so its Embla track
 * keeps its measurements and its position, and switching back is instant. It
 * is also `inert`, so the hidden desk holds neither focus nor a screen
 * reader's attention.
 */

const COPY = DESK_TABS_COPY;

interface DeskTabsProps {
  locale?: Locale;
  /** The municipal desk, embedded: stream and dial, no section chrome. */
  localPanel: ReactNode;
  /** The national desk, embedded. */
  nationalPanel: ReactNode;
}

export function DeskTabs({ locale = 'he', localPanel, nationalPanel }: DeskTabsProps) {
  const t = COPY[locale];
  const { active, ready, select, onKeyDown, tabRef } = useDeskTabs(locale);
  const tabId = deskTabId;
  const panelId = deskPanelId;

  return (
    /* No nav sentinel here on purpose: the pinned dock stays out of the
       carousel's frame - it stands over the locality desk and the thesis
       chapters instead (their data-nav-reveal="hold"). */
    <section
      id="consensus-desk"
      data-section={homeSectionAttr('consensus-desk')}
      className={styles.section}
      aria-labelledby="consensus-desk-headline"
    >
      {/* The desks' visible h2s went with their section chrome, and the tab
          buttons are display type, not headings - so the page outline gets
          its entry point back here, off-screen. Dozens of tile h3s with no
          h2 above them is a page a screen reader cannot skim. */}
      <h2 id="consensus-desk-headline" className={styles.srHeading}>
        {t.sectionLabel}
      </h2>
      <div className={styles.panels}>
        <div
          role="tabpanel"
          id={panelId('local')}
          aria-labelledby={tabId('local')}
          className={active === 'local' ? styles.panelActive : styles.panel}
          inert={active !== 'local' || undefined}
        >
          <DeskPanelActiveContext.Provider value={active === 'local'}>
            {localPanel}
          </DeskPanelActiveContext.Provider>
        </div>
        <div
          role="tabpanel"
          /* `panelId` resolves to the pre-tabs `#knesset-desk` anchor here:
             the Knesset page links back to it, and the hash effect above
             opens this tab when the anchor is followed. */
          id={panelId('national')}
          aria-labelledby={tabId('national')}
          className={`${
            active === 'national' ? styles.panelActive : styles.panel
          } ${styles.panelNational}`}
          inert={active !== 'national' || undefined}
        >
          <DeskPanelActiveContext.Provider value={active === 'national'}>
            {nationalPanel}
          </DeskPanelActiveContext.Provider>
        </div>
      </div>

      {/* The editions switch at the desk's foot, under the municipality rail:
          the rail picks the place, this picks the level - one control strip
          at the bottom of the screen, and the field above it uninterrupted.
          After the panels in the DOM too, so reading order matches. */}
      <div
        className={styles.tabs}
        role="tablist"
        aria-label={t.tablistLabel}
        aria-busy={!ready}
        onKeyDown={onKeyDown}
      >
        {DESK_TABS.map((tab) => (
          <button
            key={tab}
            ref={tabRef(tab)}
            type="button"
            role="tab"
            id={tabId(tab)}
            aria-selected={active === tab}
            aria-controls={panelId(tab)}
            tabIndex={active === tab ? 0 : -1}
            className={styles.tab}
            onClick={() => select(tab)}
          >
            {tab === 'local' ? t.localTab : t.nationalTab}
          </button>
        ))}
      </div>
    </section>
  );
}
