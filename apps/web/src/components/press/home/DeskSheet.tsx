'use client';

import type { ReactNode } from 'react';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import {
  Kicker,
  pillClass,
  pillCountClass,
  pillsClass,
  scopeClass,
  scopesClass,
} from '@/components/press/bento/type';
import { DeskPanelActiveContext } from '@/components/press/sections/deskPanelActive';
import {
  DESK_TABS,
  deskPanelId,
  deskTabId,
  type DeskTab,
} from '@/components/press/sections/deskTabsModel';
import { useDeskTabs } from '@/components/press/sections/useDeskTabs';
import type { Locale } from '@/lib/i18n';
import styles from './DeskSheet.module.css';

/** One node per edition. */
type PerScope = Readonly<Record<DeskTab, ReactNode>>;

interface DeskSheetProps {
  readonly locale: Locale;
  readonly label: string;
  readonly tablistLabel: string;
  /** Each tab's name, and its open count as printed (null when unread). */
  readonly tabs: Readonly<
    Record<DeskTab, { readonly label: string; readonly open: string | null }>
  >;
  readonly head: PerScope;
  readonly wide: PerScope;
  readonly note: PerScope;
  readonly media: PerScope;
}

/**
 * The consensus desk's ribbon (docs/HOME_SHEETS.md §3.1), the client half:
 * the tablist, and which edition each tile prints. The wide tile keeps both
 * editions mounted and laid out (a carousel keeps its place across a
 * switch), the hidden one inert; it is the tabpanel each tab controls, and
 * the national one keeps `#knesset-desk` and its section name. The head,
 * the note and the media print the open edition's node only.
 */
export function DeskSheet({
  locale,
  label,
  tablistLabel,
  tabs,
  head,
  wide,
  note,
  media,
}: DeskSheetProps) {
  const { active, ready, select, onKeyDown, tabRef } = useDeskTabs(locale);
  return (
    <Sheet
      composition="ribbon"
      id="consensus-desk"
      label={label}
      data-section={homeSectionAttr('consensus-desk')}
    >
      <Tile area="head" kind="bare" mark={1}>
        {head[active]}
      </Tile>

      <Tile area="ctrl" mark={2}>
        <Kicker id="consensus-desk-tabs">{tablistLabel}</Kicker>
        <div
          role="tablist"
          aria-labelledby="consensus-desk-tabs"
          aria-busy={!ready}
          className={pillsClass}
          onKeyDown={onKeyDown}
        >
          {DESK_TABS.map((tab) => (
            <button
              key={tab}
              ref={tabRef(tab)}
              type="button"
              role="tab"
              id={deskTabId(tab)}
              aria-selected={active === tab}
              aria-controls={deskPanelId(tab)}
              tabIndex={active === tab ? 0 : -1}
              className={pillClass}
              onClick={() => select(tab)}
            >
              {tabs[tab].label}
              {tabs[tab].open === null ? null : (
                <span className={pillCountClass}>{tabs[tab].open}</span>
              )}
            </button>
          ))}
        </div>
      </Tile>

      <Tile area="wide" mark={3} className={styles.wide}>
        <div className={scopesClass}>
          {DESK_TABS.map((tab) => (
            <div
              key={tab}
              role="tabpanel"
              id={deskPanelId(tab)}
              aria-labelledby={deskTabId(tab)}
              className={scopeClass}
              data-active={active === tab ? '' : undefined}
              data-section={tab === 'national' ? homeSectionAttr('knesset-desk') : undefined}
              inert={active !== tab || undefined}
              /* A panel whose edition holds nothing to focus (the record
                 unread, nothing closed) is still reached from its tab. */
              tabIndex={0}
            >
              <DeskPanelActiveContext.Provider value={active === tab}>
                {wide[tab]}
              </DeskPanelActiveContext.Provider>
            </div>
          ))}
        </div>
      </Tile>

      <Tile area="note" kind="spot" mark={4}>
        {note[active]}
      </Tile>

      <Tile area="media" kind="media" mark={5}>
        {media[active]}
      </Tile>
    </Sheet>
  );
}
