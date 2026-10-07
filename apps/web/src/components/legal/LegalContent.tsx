'use client';

import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Tile } from '@/components/press/bento/Tile';
import { Kicker, TitleSm } from '@/components/press/bento/type';
import { useReducedMotion } from '@/hooks';
import type { LegalSection } from './LegalPage';
import styles from './LegalPage.module.css';

interface LegalContentProps {
  sections: LegalSection[];
  updated?: string;
  tocLabel: string;
  tocAria: string;
  /** The rail's and the document's region numbers in the wireframe print. */
  railMark: number;
  documentMark: number;
}

/** Stable, locale-agnostic anchor id for a section. */
function sectionId(index: number): string {
  return `legal-section-${index + 1}`;
}

/**
 * A legal document's two live regions of its `column`: the tall rail (the
 * index, which follows the reader, and the document's date) and the strip
 * (the numbered sections). The index jumps without a hash change and moves
 * focus to the section it opens.
 */
export function LegalContent({ sections, updated, tocLabel, tocAria, railMark, documentMark }: LegalContentProps) {
  const reducedMotion = useReducedMotion();
  const ids = useMemo(() => sections.map((_, i) => sectionId(i)), [sections]);
  const [activeId, setActiveId] = useState<string>(ids[0] ?? '');

  // Track the section closest to the top of the viewport for index highlighting.
  useEffect(() => {
    if (typeof window === 'undefined' || ids.length === 0) return;

    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: 0 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  const handleJump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    setActiveId(id);
    el.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
    el.focus({ preventScroll: true });
  };

  return (
    <>
      <Tile area="tall" kind="paper" mark={railMark} className={styles.rail}>
        <div className={styles.railInner}>
          {updated ? <p className={styles.updated}>{updated}</p> : null}
          {sections.length > 1 ? (
            <nav className={styles.toc} aria-label={tocAria}>
              <Kicker as="h2">{tocLabel}</Kicker>
              <ol className={styles.tocList}>
                {sections.map((section, i) => {
                  const id = ids[i];
                  const isActive = id === activeId;
                  return (
                    <li key={id}>
                      <a
                        href={`#${id}`}
                        onClick={(e) => handleJump(e, id)}
                        className={styles.tocLink}
                        aria-current={isActive ? 'true' : undefined}
                      >
                        {section.heading}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </nav>
          ) : null}
        </div>
      </Tile>

      <Tile area="strip" kind="paper" mark={documentMark} as="article" className={styles.document}>
        {sections.map((section, i) => {
          const id = ids[i];
          return (
            <section key={id} id={id} tabIndex={-1} className={styles.section} aria-labelledby={`${id}-heading`}>
              <TitleSm as="h2" id={`${id}-heading`}>
                {section.heading}
              </TitleSm>

              {section.paragraphs?.map((p, j) => (
                <p key={j} className={styles.paragraph}>
                  {p}
                </p>
              ))}

              {section.bullets && (
                <ul className={styles.bullets}>
                  {section.bullets.map((b, k) => (
                    <li key={k}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </Tile>
    </>
  );
}
