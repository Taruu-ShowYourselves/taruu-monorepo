// @ts-check
/**
 * A breathing card between live shots: a step of the mechanism letterpressed
 * word by word on paper, the stressed word in press red, a heavy rule drawn
 * beneath. Adapted from video-shotcraft's Ink Press template
 * (PaperTitleCard.tsx, Apache-2.0): Heebo for the serif, red for the amber.
 */
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { DISPLAY, INK, PAPER, RED, RED_TEXT, RULE } from '../tokens';
import { DotField } from './DotField';

export const TITLE_SIZE = 132;

/** @param {{ duration: number, words: { text: string, stress: boolean }[] }} props */
export const TitleCard = ({ duration, words }) => {
  const frame = useCurrentFrame();
  const fadeOut = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const rule = interpolate(frame, [16, 34], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1) });
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, justifyContent: 'center', alignItems: 'center', opacity: fadeOut }}>
      <DotField />
      <div dir="rtl" style={{ textAlign: 'center', maxWidth: 1560 }}>
        <div
          style={{
            fontFamily: DISPLAY,
            fontWeight: 800,
            fontSize: TITLE_SIZE,
            lineHeight: 1.12,
            letterSpacing: '-0.02em',
            color: INK,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: '0.24em',
          }}
        >
          {words.map((w, i) => {
            const delay = 4 + i * 4;
            const t = interpolate(frame, [delay, delay + 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
            return (
              <span
                key={i}
                style={{
                  display: 'inline-block',
                  opacity: t,
                  transform: `scale(${1.28 - 0.28 * t})`,
                  filter: `blur(${(1 - t) * 7}px)`,
                  color: w.stress ? RED_TEXT : undefined,
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
        <div style={{ height: RULE.masthead, width: 240, margin: '40px auto 0', background: RED, transform: `scaleX(${rule})` }} />
      </div>
    </AbsoluteFill>
  );
};
