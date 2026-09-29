'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { NewsButton } from '@/components/press/NewsButton';
import { Reveal } from './Reveal';
import { useParallaxBackdrop } from '@/hooks';
import { localePrefix, type Locale } from '@/lib/i18n';
import styles from './HowToJoin.module.css';
import { HOW_TO_JOIN_COPY } from './HowToJoin.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';

/** One live topic, reduced to what a blurred backdrop tile can carry. */
interface JoinTile {
  id: string;
  title: string;
  municipality: string;
  participantCount: number;
}

/**
 * The live desk, as this section's backdrop.
 *
 * The section itself is copy with no data behind it, so rather than draw
 * invented cards it asks the same endpoint the desks read and shows real
 * topics - blurred back far enough to be texture, but true. A failed read
 * simply leaves the paper bare, which is what it looks like today.
 */
function useJoinTiles(): JoinTile[] {
  const [tiles, setTiles] = useState<JoinTile[]>([]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch('/api/votes?status=active');
        if (!res.ok) return;
        const data = (await res.json()) as { votes?: JoinTile[] };
        if (live && Array.isArray(data.votes)) setTiles(data.votes.slice(0, 4));
      } catch {
        /* Backdrop only - nothing here is worth an error state. */
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  return tiles;
}

interface HowToJoinProps {
  locale?: Locale;
}

export function HowToJoin({ locale = 'he' }: HowToJoinProps) {
  const t = HOW_TO_JOIN_COPY[locale];
  // Matches CivicReminder's drift: the two sit back to back at the foot of the
  // page and a heavier parallax here would read as the pair sliding apart.
  const sectionRef = useParallaxBackdrop<HTMLElement>({ back: -0.04, fore: 0.1 });
  const tiles = useJoinTiles();
  // The glyph points the way the language reads.
  const arrow = locale === 'he' ? '←' : '→';

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      data-section={homeSectionAttr('join')}
      aria-labelledby="how-to-join-headline"
    >
      <Reveal />
      {/* The bare half of this spread is the backdrop's, not the copy's: the
          two routes sit on the reading side and everything below them was
          empty paper. */}
      {tiles.length > 0 && (
        <div className={styles.joinTiles} aria-hidden>
          {tiles.map((tile, index) => (
            <article className={styles.joinTile} data-slot={index} key={tile.id}>
              <span className={styles.joinTileMuni}>{tile.municipality}</span>
              <h3 className={styles.joinTileTitle}>{tile.title}</h3>
            </article>
          ))}
        </div>
      )}

      <div className={styles.inner}>
        <header className={styles.lead}>
          <span className={styles.kicker}>{t.kicker}</span>
          <h2 id="how-to-join-headline" className={styles.headline}>
            {t.headline}
          </h2>
          <p className={styles.standfirst}>{t.standfirst}</p>

          <div className={styles.leadActions}>
            <NewsButton
              href={`${localePrefix(locale)}/sign-up`}
              variant="red"
              size="md"
              trailing={<span aria-hidden>{arrow}</span>}
            >
              {t.primaryCta}
            </NewsButton>
            <Link href={`${localePrefix(locale)}/what-is-taruu`} className={styles.leadQuiet}>
              {t.secondaryCta}
            </Link>
          </div>
        </header>

        {/* Each route ends in the door it describes - the section used to
            explain three ways in and offer none of them. */}
        <ol className={styles.routes}>
          {t.routes.map((route) => (
            <li className={styles.route} key={route.index}>
              {/* The route's plate - the scene the copy describes, cropped to a
                  press strip. Plain <img> on purpose: next/image optimization
                  is unverified on the Workers runtime. */}
              <img
                src={`/press/routes/${route.art}`}
                alt=""
                className={styles.routePlate}
                data-plate={route.href}
                loading="lazy"
                decoding="async"
              />
              <span className={styles.routeIndex} aria-hidden>
                {route.index}
              </span>
              <h3 className={styles.routeLabel}>{route.label}</h3>
              <p className={styles.routeBody}>{route.body}</p>
              <Link href={`${localePrefix(locale)}/${route.href}`} className={styles.routeCta}>
                {route.cta}
                <span aria-hidden>{arrow}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
