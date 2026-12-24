'use client';

import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { pulseDotClass } from '@/components/press/bento/parts';
import { useTurning } from '@/hooks/useTurning';
import type { Locale } from '@/lib/i18n';
import { CYCLE_MS } from '../listen/example-cycle';
import type { Family } from '@sync/design-tokens/uxy/policy';
import { familyVars } from '../family-ink';
import { stripStepOf, type HeardStrip } from './heard-strip';
import styles from './OpeningHero.module.css';

/** A category's family, as the custom properties its marks and words read (`familyVars`). */
const familyStyle = (family: Family, count?: number): CSSProperties => ({
  ...(familyVars(family) as CSSProperties),
  ...(count === undefined ? {} : { flexGrow: count }),
});

/**
 * The strip of what is heard across the hero's foot (docs/HOME_CANVAS_BUILD.md §4.1; the canvas
 * hero's "על מה מדברים ברשויות"): every topic heard; one heard topic quoted with its town; its
 * category's name, count and share beside the bar of every family's share, its own segment
 * raised. The categories with topics take the quote in turn, one every `CYCLE_MS` (the listening
 * section's pace), a timer and never the scroll, each round moving on to the next topic; it holds
 * while the reader pauses it or everything live, and under reduced motion it holds still on the
 * first, its control hidden. The bar is a picture: the words beside it name what it shows.
 */
export function HeardStripView({
  locale,
  strip,
}: {
  readonly locale: Locale;
  readonly strip: HeardStrip;
}) {
  const t = OPENING_HERO_COPY[locale].heard;
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const next = useCallback(() => setStep((current) => current + 1), []);
  const { playing, held, setPlaying } = useTurning(root, next, CYCLE_MS);

  const at = stripStepOf(strip, step);
  if (at === null) return null;
  const { theme, topic } = at;

  return (
    <div ref={root} className={styles.heard} role="group" aria-label={t.title}>
      <p className={styles.heardHead}>
        <span className={styles.heardTitle}>
          <i className={pulseDotClass} />
          {t.title}
        </span>
        <span className={styles.heardTotal}>{t.total(countOf(strip.total, locale))}</span>
      </p>
      <p
        key={step}
        className={styles.heardQuote}
        style={familyStyle(theme.family)}
        data-turned={step > 0 || undefined}
      >
        <span className={styles.heardTown}>{topic.town}</span>
        <span className={styles.heardWords}>{t.quote(topic.title)}</span>
      </p>
      <div className={styles.heardShare}>
        <p className={styles.heardTheme} style={familyStyle(theme.family)}>
          <span className={styles.heardLabel}>{theme.label}</span>
          <span className={styles.heardCount}>
            <span>{t.topics(countOf(theme.count, locale))}</span>
            <span>{t.share(countOf(theme.percent, locale))}</span>
          </span>
        </p>
        <span className={styles.heardBar} aria-hidden="true">
          {strip.themes.map((item) => (
            <span
              key={item.key}
              className={styles.heardSegment}
              data-on={item.key === theme.key || undefined}
              style={familyStyle(item.family, item.count)}
            />
          ))}
        </span>
      </div>
      {/* Under reduced motion the stylesheet hides it, its room kept: nothing turns. */}
      <button
        type="button"
        className={styles.heardToggle}
        aria-label={playing ? t.pause : t.play}
        disabled={held}
        onClick={() => setPlaying((current) => !current)}
      >
        <svg viewBox="0 0 14 14" aria-hidden="true" focusable="false">
          <path d={playing ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M3 1l9 6-9 6z'} />
        </svg>
      </button>
    </div>
  );
}

/**
 * The strip's place while its reads are out: the same rows, empty, so the strip's arrival
 * moves nothing on the panel. Its head names it; the rest holds the lines it will print.
 */
export function HeardStripShell({ locale }: { readonly locale: Locale }) {
  const t = OPENING_HERO_COPY[locale].heard;
  return (
    <div className={styles.heard} aria-busy="true">
      <p className={styles.heardHead}>
        <span className={styles.heardTitle}>
          <i className={pulseDotClass} />
          {t.title}
        </span>
        <span className={styles.heardTotal}>{'\u00a0'}</span>
      </p>
      <p className={styles.heardQuote} aria-hidden="true">
        <span className={styles.heardTown}>{'\u00a0'}</span>
        <span className={styles.heardWords}>{'\u00a0'}</span>
      </p>
      <div className={styles.heardShare} aria-hidden="true">
        <p className={styles.heardTheme}>{'\u00a0'}</p>
        <span className={styles.heardBar} />
      </div>
      <span className={`${styles.heardToggle} ${styles.heardHeld}`} aria-hidden="true" />
    </div>
  );
}
