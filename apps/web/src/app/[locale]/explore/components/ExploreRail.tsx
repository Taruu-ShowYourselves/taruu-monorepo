'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { press } from '@sync/design-tokens/press';
import type { Locale } from '@/lib/i18n';
import { useMotionAllowed } from '@/components/press/bento/motion';
import { usePortalContainer } from '@/components/site-diffusion/SiteDiffusionContext';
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
 * opening's index tile. Scrollspy marks the chip of the section in view.
 * Once the tile has scrolled away (`pinned`, the sentinel above it has left
 * the top), the same chips follow the reader at the foot of the screen,
 * portalled into the stage, so every section stays one tap away and the
 * one in view stays marked. Their entrance is motion's, behind the kit's
 * gate.
 */
export function ExploreRail({
  items,
  locale = 'he',
}: {
  items: RailItem[];
  locale?: Locale;
}) {
  const t = COPY[locale];
  const host = usePortalContainer();
  const allowed = useMotionAllowed();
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
    window.history.replaceState(null, '', `#${id}`);
  };

  const chips = (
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
  );
  const enter = allowed
    ? { duration: press.motion.durationRevealMs / 1000, ease: press.motion.ease }
    : { duration: 0 };

  return (
    <>
      <div ref={sentinelRef} aria-hidden />
      <nav className={styles.rail} aria-label={t.navAriaLabel}>
        {chips}
      </nav>
      {host
        ? createPortal(
            <AnimatePresence>
              {pinned ? (
                <motion.nav
                  key="follow"
                  className={styles.follow}
                  aria-label={t.navAriaLabel}
                  initial={allowed ? { opacity: 0, y: '1rem' } : false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: allowed ? '1rem' : 0, transition: enter }}
                  transition={enter}
                >
                  {chips}
                </motion.nav>
              ) : null}
            </AnimatePresence>,
            host
          )
        : null}
    </>
  );
}
