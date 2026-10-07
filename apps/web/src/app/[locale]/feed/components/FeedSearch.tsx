'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { KNESSET_SCOPE } from '@sync/shared';
import { isFiltering, NO_FILTER, type FeedFilter, type ScopeFacet } from '@/lib/feed/search';
import { srOnlyClass } from '@/components/press/bento/parts';
import styles from './Feed.module.css';
import type { Locale } from '@/lib/i18n';

interface FeedSearchProps {
  locale: Locale;
  filter: FeedFilter;
  onFilterChange: (next: FeedFilter) => void;
  /** Desks represented in the unfiltered edition, national first. */
  facets: readonly ScopeFacet[];
  /** How many topics survive the current filter. */
  resultCount: number;
  /** The device's stored locality, promoted to the first chip when present. */
  home: string | null;
}

interface FeedSearchCopy {
  openLabel: string;
  closeLabel: string;
  panelLabel: string;
  searchLabel: string;
  placeholder: string;
  deskLabel: string;
  everywhere: string;
  national: string;
  myDesk: string;
  results: (count: number) => string;
  noResults: string;
  clear: string;
}

const COPY: Record<Locale, FeedSearchCopy> = {
  he: {
    openLabel: 'חיפוש במהדורה',
    closeLabel: 'סגרו את החיפוש',
    panelLabel: 'חיפוש וסינון המהדורה',
    searchLabel: 'חיפוש נושא',
    placeholder: 'עיר, נושא או מילת מפתח…',
    deskLabel: 'דסק',
    everywhere: 'כל הארץ',
    national: 'כנסת',
    myDesk: 'הרשות שלי',
    results: (count) => (count === 1 ? 'נושא אחד' : `${count} נושאים`),
    noResults: 'אין נושא פתוח שעונה לחיפוש',
    clear: 'נקו',
  },
  en: {
    openLabel: 'Search the edition',
    closeLabel: 'Close the search',
    panelLabel: 'Search and filter the edition',
    searchLabel: 'Search topics',
    placeholder: 'City, issue or keyword…',
    deskLabel: 'Desk',
    everywhere: 'Nationwide',
    national: 'Knesset',
    myDesk: 'My municipality',
    results: (count) => (count === 1 ? '1 topic' : `${count} topics`),
    noResults: 'No open topic answers that search',
    clear: 'Clear',
  },
};

/** How many desks the chip row prints before it stops - the box does the rest. */
const MAX_FACETS = 8;

/**
 * The reader's way of asking the edition a question.
 *
 * Two controls, because that is what readers asked for: a box for the issue
 * and a row of desks for the city. Both narrow the same stream in place - no
 * separate results page - so a search keeps the feed's reading model intact.
 */
export function FeedSearch({
  locale,
  filter,
  onFilterChange,
  facets,
  resultCount,
  home,
}: FeedSearchProps) {
  const t = COPY[locale];
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  /* One search panel per page, so the id can be literal. useId here crossed
     the streaming boundary differently on server and client and logged a
     hydration mismatch on every /feed load (same failure the masthead's
     dropdown had). */
  const panelId = 'feed-search-panel';
  const active = isFiltering(filter);

  // The box is the point of opening the panel; land the caret in it.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes without clearing - a reader dismissing the panel still
  // wants the stream they narrowed.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const setScope = useCallback(
    (scope: string | null) => onFilterChange({ ...filter, scope }),
    [filter, onFilterChange]
  );

  const chips: { key: string; label: string; scope: string | null; count: number | null }[] = [
    { key: 'all', label: t.everywhere, scope: null, count: null },
    ...(home && facets.some((facet) => facet.scope === home)
      ? [
          {
            key: 'home',
            label: `${t.myDesk} · ${home}`,
            scope: home,
            count: facets.find((facet) => facet.scope === home)?.count ?? 0,
          },
        ]
      : []),
    ...facets
      .filter((facet) => facet.scope !== home)
      .slice(0, MAX_FACETS)
      .map((facet) => ({
        key: facet.scope,
        label: facet.isNational ? t.national : facet.scope,
        scope: facet.scope,
        count: facet.count,
      })),
  ];

  // A desk the query emptied still has to print, or the chip the reader is
  // standing on disappears from under them.
  if (filter.scope !== null && !chips.some((chip) => chip.scope === filter.scope)) {
    chips.push({
      key: filter.scope,
      label: filter.scope === KNESSET_SCOPE ? t.national : filter.scope,
      scope: filter.scope,
      count: 0,
    });
  }

  return (
    <>
      <button
        type="button"
        className={active ? styles.searchToggleActive : styles.searchToggle}
        aria-label={open ? t.closeLabel : t.openLabel}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((was) => !was)}
      >
        <span aria-hidden className={styles.searchGlyph}>
          {open ? '×' : '⌕'}
        </span>
      </button>

      {open ? (
        <div className={styles.searchPanel} id={panelId} role="search" aria-label={t.panelLabel}>
          <label className={styles.searchField}>
            <span className={srOnlyClass}>{t.searchLabel}</span>
            <input
              ref={inputRef}
              type="search"
              className={styles.searchInput}
              value={filter.query}
              placeholder={t.placeholder}
              autoComplete="off"
              onChange={(event) =>
                onFilterChange({ ...filter, query: event.target.value })
              }
            />
          </label>

          <div className={styles.searchDesks} role="group" aria-label={t.deskLabel}>
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={
                  filter.scope === chip.scope ? styles.deskChipActive : styles.deskChip
                }
                aria-pressed={filter.scope === chip.scope}
                onClick={() => setScope(chip.scope)}
              >
                {chip.label}
                {chip.count !== null ? (
                  <span className={styles.deskCount}>{chip.count}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div className={styles.searchFoot}>
            <span className={styles.searchCount}>
              {resultCount === 0 ? t.noResults : t.results(resultCount)}
            </span>
            {active ? (
              <button
                type="button"
                className={styles.searchClear}
                onClick={() => onFilterChange(NO_FILTER)}
              >
                {t.clear}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
