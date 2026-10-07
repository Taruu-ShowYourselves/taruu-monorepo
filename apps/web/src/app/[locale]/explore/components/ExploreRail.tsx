'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { Locale } from '@/lib/i18n';
import styles from './ExploreRail.module.css';

export interface RailItem {
  /** DOM id of the target section (no leading #). */
  id: string;
  label: string;
}

interface ExploreRailCopy {
  navAriaLabel: string;
}

const COPY: Record<Locale, ExploreRailCopy> = {
  he: {
    navAriaLabel: 'מפתח מדורי העמוד',
  },
  en: {
    navAriaLabel: 'Index of the page sections',
  },
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * S1 rail - the page's standing index, printed as pill chips in the
 * opening's index tile. Scrollspy marks the chip of the section in view;
 * the pin sentinel still reports when the index has scrolled away
 * (`pinned`), for any chrome that wants to answer it.
 */
export function ExploreRail({
  items,
  locale = 'he',
}: {
  items: RailItem[];
  locale?: Locale;
}) {
  const t = COPY[locale];
  const [active, setActive] = useState<string>(items[0]?.id ?? '');
  const [pinned, setPinned] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Pin detection - a zero-height sentinel right above the sticky rail:
  // when it leaves the viewport upward, the rail is pinned.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const io = new IntersectionObserver(
      ([entry]) => setPinned(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, []);

  // Scrollspy - the section crossing the upper-third band wins.
  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-25% 0px -65% 0px' }
    );
    sections.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  const scrollTo = (id: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById(id);
    if (!el) return;
    event.preventDefault();
    el.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
    history.replaceState(null, '', `#${id}`);
  };

  return (
    <>
      <div ref={sentinelRef} aria-hidden />
      <nav
        className={clsx(styles.rail, pinned && styles.pinned)}
        aria-label={t.navAriaLabel}
      >
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.item}>
              <a
                href={`#${item.id}`}
                onClick={scrollTo(item.id)}
                className={clsx(styles.chip, active === item.id && styles.chipActive)}
                aria-current={active === item.id ? 'true' : undefined}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
