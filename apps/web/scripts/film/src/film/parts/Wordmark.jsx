// @ts-check
/**
 * The wordmark letterpressed glyph by glyph, right to left, the press-red
 * point stamped last. Glyphs are grapheme clusters, so a letter keeps its
 * niqqud. The motion is video-shotcraft's Ink Press letterpress (SceneOpen /
 * SceneOutroLive, Apache-2.0); the type is the masthead's (Heebo 900, red point).
 */
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { DISPLAY, INK, RED } from '../tokens';

const graphemes = (/** @type {string} */ s) => [...new Intl.Segmenter('he', { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);

const PRESS = Easing.bezier(0.2, 0.7, 0.25, 1);

/**
 * @param {{
 *   word: string,
 *   size: number,
 *   start: number,
 *   stagger: number,
 *   lift?: number,
 *   glint?: boolean,
 * }} props
 */
export const Wordmark = ({ word, size, start, stagger, lift = 0, glint = true }) => {
  const frame = useCurrentFrame();
  const glyphs = [...graphemes(word), '.'];
  return (
    <div
      dir="rtl"
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.1,
        letterSpacing: '-0.03em',
        color: INK,
        whiteSpace: 'pre',
      }}
    >
      {glyphs.map((g, i) => {
        const point = i === glyphs.length - 1;
        const delay = start + i * stagger + (point ? stagger : 0);
        const t = interpolate(frame, [delay, delay + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: PRESS });
        const g0 = delay + 12;
        const shine = interpolate(frame, [g0 - 4, g0, g0 + 4], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const ring = interpolate(frame, [g0 - 2, g0 + 14], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
        return (
          <span
            key={i}
            style={{
              position: 'relative',
              display: 'inline-block',
              color: point ? RED : INK,
              opacity: t,
              transform: `translateY(${(1 - t) * lift}px) scale(${1.6 - 0.6 * t})`,
              transformOrigin: 'center bottom',
              filter: `blur(${(1 - t) * 6}px)`,
            }}
          >
            {g}
            {glint && !point ? (
              <span
                style={{
                  position: 'absolute',
                  left: '50%',
                  bottom: size * 0.02,
                  transform: 'translateX(-50%)',
                  width: `${shine * 100}%`,
                  height: 3,
                  background: RED,
                  opacity: shine,
                }}
              />
            ) : null}
            {point && ring > 0 && ring < 1 ? (
              <span
                style={{
                  position: 'absolute',
                  left: '50%',
                  bottom: size * 0.12,
                  width: size * 0.5,
                  height: size * 0.5,
                  borderRadius: '50%',
                  border: `3px solid ${RED}`,
                  transform: `translate(-50%, 50%) scale(${0.2 + ring * 1.4})`,
                  opacity: 1 - ring,
                }}
              />
            ) : null}
          </span>
        );
      })}
    </div>
  );
};
