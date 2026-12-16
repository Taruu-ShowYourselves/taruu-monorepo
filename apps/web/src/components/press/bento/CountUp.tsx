'use client';

import { useLayoutEffect, useRef } from 'react';
import { animate, utils } from 'animejs';
import { easings } from '@sync/design-tokens/animations';
import { animeEase } from '@/lib/anime-ease';
import { useMotionAllowed } from './motion';

const EASE = animeEase(easings.press);
/** One count's length: long enough to read as counting, short enough to read as a figure. */
const COUNT_MS = 900;

interface CountUpProps {
  /** null = not measured: prints `withheld` and never counts. */
  readonly value: number | null;
  readonly locale: string;
  /** Printed instead of a number when the figure is not measured. */
  readonly withheld: string;
  /** Glued to the counted number, e.g. '%'. */
  readonly suffix?: string;
  /** A leading '+' on a positive signed score. */
  readonly signed?: boolean;
  readonly className?: string;
}

const formatOf =
  ({ locale, suffix, signed }: Pick<CountUpProps, 'locale' | 'suffix' | 'signed'>) =>
  (n: number): string =>
    `${signed && n > 0 ? '+' : ''}${n.toLocaleString(locale)}${suffix ?? ''}`;

/**
 * A figure that counts to itself (docs/SITE_BENTO_LIVE.md §6). The server
 * prints the final number, so the page is right before any script runs and
 * right for a reader who asked for less motion; the count is an enhancement
 * on a finished figure, never what produces it. It counts up from zero once,
 * the first time it is on screen, and on from the figure on screen whenever a
 * new reading changes it, mid-count too, so a live figure never jumps back
 * or ahead. When the motion gate closes, a running count stops and the
 * figure is set final in place.
 */
export function CountUp({ value, locale, withheld, suffix, signed, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  /** The figure on screen, as counted or settled; null until a count has begun. */
  const seen = useRef<number | null>(null);
  const allowed = useMotionAllowed();

  // Before paint: a new reading never shows its final figure for a frame
  // before the count rewinds it to the one on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || value === null) return undefined;
    const format = formatOf({ locale, suffix, signed });
    const final = () => {
      el.textContent = format(value);
    };
    // A closed gate prints the figure; it only marks it seen once it has been.
    if (!allowed || seen.current === value) {
      final();
      if (seen.current !== null) seen.current = value;
      return undefined;
    }
    let animation: ReturnType<typeof animate> | null = null;
    const count = (from: number) => {
      seen.current = from;
      const state = { n: from };
      animation = animate(state, {
        n: value,
        duration: COUNT_MS,
        ease: EASE,
        modifier: utils.round(0),
        onUpdate: () => {
          seen.current = state.n;
          el.textContent = format(state.n);
        },
        onComplete: () => {
          seen.current = value;
          final();
        },
      });
    };
    // Cut short by a new reading, the count leaves its figure on screen for the
    // next to go on from; a closing gate sets it final in the next run.
    const stop = () => {
      animation?.cancel();
    };
    // A new reading counts on from what the reader sees; a first sight counts up from zero.
    if (seen.current !== null) {
      count(seen.current);
      return stop;
    }
    const sight = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        sight.disconnect();
        count(0);
      },
      { threshold: 0.4 }
    );
    sight.observe(el);
    return () => {
      sight.disconnect();
      stop();
    };
  }, [value, allowed, locale, suffix, signed]);

  return (
    <span ref={ref} className={className}>
      {value === null ? withheld : formatOf({ locale, suffix, signed })(value)}
    </span>
  );
}
