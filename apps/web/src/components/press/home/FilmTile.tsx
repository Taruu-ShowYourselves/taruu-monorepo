'use client';

import { useEffect, useRef } from 'react';
import { useBentoPrint } from '@/components/press/bento/BentoStage';
import styles from './Home.module.css';

/** The product film's renders (apps/web/scripts/film, docs/SITE_BENTO.md §4.3). */
const FILM = {
  mp4: '/press/film/taruu-film.mp4',
  webm: '/press/film/taruu-film.webm',
  poster: '/press/film/taruu-film-poster.jpg',
} as const;

/**
 * The film in a media tile: muted, looping, inline. It plays only while in
 * view and never under reduced motion (the poster stands), and the wireframe
 * print stops it.
 */
export function FilmTile({ label }: { readonly label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const { print } = useBentoPrint();

  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const sync = () => {
      if (visible && !still.matches && print === 'design' && !document.hidden) {
        void video.play().catch(() => {
          // Autoplay refused: the poster stands and the controls-free tile stays still.
        });
      } else {
        video.pause();
      }
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    });
    seen.observe(video);
    still.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      seen.disconnect();
      still.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [print]);

  return (
    <video
      ref={ref}
      className={styles.film}
      poster={FILM.poster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={label}
    >
      <source src={FILM.webm} type="video/webm" />
      <source src={FILM.mp4} type="video/mp4" />
    </video>
  );
}
