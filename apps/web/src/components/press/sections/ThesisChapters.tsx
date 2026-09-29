import type { ReactNode } from 'react';
import { emphasisParts, THESIS_BEATS } from '@/components/press/CinematicIntro/thesisBeats';
import { ChapterCta } from './ChapterCta';
import { CHAPTER_DOORS } from './ChapterCta.copy';
import { Reveal } from './Reveal';
import type { Locale } from '@/lib/i18n';
import styles from './ThesisChapters.module.css';
import { navRevealAttr } from '@sync/civic/press/nav-reveal';
import { homeSectionAttr, type HomeSection } from '@sync/civic/press/home-sections';

/**
 * The four claims of the thesis as four standing sections.
 *
 * They used to be beats on a scrub - one claim swapping into the next inside
 * a pinned viewport. Here each claim owns a real section instead: the reader
 * scrolls the argument at their own pace, and the browser's scrollbar tells
 * the truth about how much of it is left. Same copy as the pitch deck's
 * scrubbed intro (thesisBeats.ts is the single source), different delivery.
 *
 * A chapter can carry a backdrop - the part of the product that makes its
 * claim true (the live desk, the scores, the mandate sheet) - hung behind
 * the copy as a full-field layer. Backdrops are evidence, not controls:
 * the wrapper is inert so a decorative desk's buttons never enter the tab
 * order.
 */

interface ChapterCopy {
  sectionAria: string;
  chapterUnit: string;
}

const COPY: Record<Locale, ChapterCopy> = {
  he: {
    sectionAria: 'איך תראו הופכת רעש ציבורי למנדט',
    chapterUnit: 'פרק',
  },
  en: {
    sectionAria: 'How Taruu turns public noise into a mandate',
    chapterUnit: 'Chapter',
  },
};

/** `*text*` marks emphasis in the shared copy; set it in the house stress. */
function withEmphasis(text: string): ReactNode[] {
  return emphasisParts(text).map(({ text: part, stressed }, index) =>
    stressed ? (
      <b key={index} className={styles.stress}>
        {part}
      </b>
    ) : (
      part
    )
  );
}

/**
 * A chapter's evidence layer. A purpose-built stage (BeatStages) hangs as-is;
 * a real component pressed into service as scenery - the live desk - asks for
 * `washed`, which blurs and fades it until it reads as the room the claim is
 * standing in rather than a page fighting for the reader.
 *
 * `stacked` says the layer is a surveyed field rather than scenery: it needs
 * side gutters to scatter into, so below the desktop breakpoint it leaves the
 * backdrop and sets as the row under the claim instead of docking to the foot
 * of the section behind it. Scenery never asks for this - a room is a room at
 * every width.
 */
export type ChapterBackdrop =
  | ReactNode
  | { node: ReactNode; washed?: boolean; stacked?: boolean }
  | null;

function resolveBackdrop(entry: ChapterBackdrop) {
  if (entry && typeof entry === 'object' && 'node' in entry) {
    return { washed: false, stacked: false, ...entry };
  }
  return { node: entry as ReactNode, washed: false, stacked: false };
}

export function ThesisChapters({
  locale = 'he',
  backdrops = [],
  chapters,
  section,
}: {
  locale?: Locale;
  /** Per-chapter evidence layer, index-aligned with the *rendered* chapters; null = plain paper. */
  backdrops?: ChapterBackdrop[];
  /**
   * Which beats this page prints, as indices into the shared thesis. The
   * homepage keeps only the score claim and sends the rest to /how-it-works,
   * which prints the whole argument; each chapter keeps the door (CTA) of the
   * beat it argues, not of its position on the page.
   */
  chapters?: readonly number[];
  /** The homepage's name for the one chapter it prints (the score claim), for the section census. */
  section?: HomeSection;
}) {
  const t = COPY[locale];
  const beats = THESIS_BEATS[locale];
  const printed = chapters ?? beats.map((_, index) => index);

  return (
    <>
      {printed.map((beatIndex, index) => {
        const beat = beats[beatIndex];
        const { node, washed, stacked } = resolveBackdrop(backdrops[index] ?? null);
        return (
          <section
            key={beat.head}
            className={`${styles.chapter}${stacked ? ` ${styles.chapterStacked}` : ''}`}
            /* "hold": the pinned dock stands over the chapters while they are
             on screen and tucks away elsewhere - see Masthead. */
            data-nav-reveal={navRevealAttr('claim')}
            data-section={
              section !== undefined && printed.length === 1 ? homeSectionAttr(section) : undefined
            }
            aria-label={`${t.sectionAria} - ${t.chapterUnit} ${index + 1}`}
          >
            <Reveal />
            {node ? (
              <div
                className={`${styles.backdrop} ${washed ? styles.washed : ''}`}
                aria-hidden
                inert
              >
                {washed ? <div className={styles.washInner}>{node}</div> : node}
              </div>
            ) : null}
            <div className={styles.copy}>
              <h2 className={styles.head}>{withEmphasis(beat.head)}</h2>
              {beat.note ? <p className={styles.note}>{withEmphasis(beat.note)}</p> : null}
              <ChapterCta kind={CHAPTER_DOORS[beatIndex]} locale={locale} />
            </div>
          </section>
        );
      })}
    </>
  );
}
