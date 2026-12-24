'use client';

/**
 * The briefing between its two seams (the canvas board Desk-A's data
 * section, docs/HOME_CANVAS_BUILD.md §4.9). Above it, the entry: an ink
 * band with the briefing's name on it, drawn alone so the panels on either
 * side are the page itself; the briefing stands a band's height below until
 * the merge closes the gap. Under it, the exit: the same band, joined while
 * the briefing's foot is low in the view, pinching off under the briefing's
 * column and opening to its rest as the reader scrolls on to the page's next
 * piece. At rest, and before the page is measured, each prints the board's
 * rest.
 */
import type { ReactNode } from 'react';
import { DESK_BRIEFING_COPY } from '@sync/civic/press/DeskBriefing.copy';
import type { Locale } from '@/lib/i18n';
import { Glyph } from './icons';
import { REST_INK, REST_VIEW_BOX, type SeamDirection } from './liquid';
import { MERGE_PART, type LiquidMerge as Merge } from './useLiquidMerge';
import { useLiquidSeam, type LiquidSeam } from './useLiquidSeam';
import styles from './Liquid.module.css';

/** A seam's band: its ink, and what is printed on it. */
function SeamStrip({
  seam,
  direction,
  children,
}: {
  readonly seam: LiquidSeam;
  readonly direction: SeamDirection;
  readonly children?: ReactNode;
}) {
  return (
    <div ref={seam.strip} className={styles.strip} data-seam={direction} aria-hidden="true">
      <svg
        className={styles.ink}
        viewBox={REST_VIEW_BOX}
        preserveAspectRatio="none"
        focusable="false"
      >
        <path ref={seam.ink} className={styles.inkPath} d={REST_INK} />
      </svg>
      {children}
    </div>
  );
}

/** What the entry band says: the ballot under it, and where, how many and until when. */
export interface SeamTeaser {
  readonly title: string;
  readonly place: string;
  readonly voters: string;
  readonly closes: string | null;
}

export function LiquidMerge({
  merge,
  locale,
  teaser,
  children,
}: {
  readonly merge: Merge;
  readonly locale: Locale;
  readonly teaser: SeamTeaser;
  readonly children: ReactNode;
}) {
  // The exit's drop is the briefing's column: the join pinches off under its middle.
  const exit = useLiquidSeam({
    direction: 'part',
    dripFrom: () => merge.sheet.current?.querySelector(`[${MERGE_PART}="folder"]`) ?? null,
  });
  return (
    <div className={styles.merge}>
      {/* The band says which ballot's data is under it, as the board does; the briefing's own
          heading names it for a reader (the band is decorative to assistive technology). */}
      <SeamStrip seam={merge.seam} direction="merge">
        <div ref={merge.teaser} className={styles.teaser}>
          <span className={styles.teaserTitle}>
            {DESK_BRIEFING_COPY[locale].dataOf(teaser.title)}
          </span>
          <ul className={styles.teaserFacts}>
            <li>
              <Glyph name="place" className={styles.teaserGlyph} />
              {teaser.place}
            </li>
            <li>
              <Glyph name="voters" className={styles.teaserGlyph} />
              {teaser.voters}
            </li>
            {teaser.closes ? (
              <li>
                <Glyph name="calendar" className={styles.teaserGlyph} />
                {teaser.closes}
              </li>
            ) : null}
          </ul>
        </div>
      </SeamStrip>
      <div ref={merge.sheet} className={styles.sheet}>
        {children}
      </div>
      <div className={styles.exit}>
        <SeamStrip seam={exit} direction="part" />
      </div>
    </div>
  );
}
