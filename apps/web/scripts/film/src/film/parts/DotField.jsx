// @ts-check
/**
 * The identity motif as a ground: an ink dot screen that thickens toward the
 * sheet's edges and clears where the words sit, the way the site's fields
 * print on paper.
 */
import { AbsoluteFill } from 'remotion';
import { INK, tint } from '../tokens';

/** @param {{ pitch?: number, strength?: number }} props */
export const DotField = ({ pitch = 16, strength = 0.16 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      backgroundImage: `radial-gradient(circle, ${tint(INK, strength)} 0 ${pitch * 0.13}px, transparent ${pitch * 0.15}px)`,
      backgroundSize: `${pitch}px ${pitch}px`,
      maskImage: 'radial-gradient(ellipse 62% 58% at 50% 50%, transparent 55%, #000 100%)',
      WebkitMaskImage: 'radial-gradient(ellipse 62% 58% at 50% 50%, transparent 55%, #000 100%)',
    }}
  />
);
