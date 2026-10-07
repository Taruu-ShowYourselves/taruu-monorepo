// @ts-check
/**
 * The narration strip over a live shot: a paper chip led by a red square, in
 * the meta face, large enough to read in a half-width embed (the template's
 * rule Q11: narration at least 56 px). Adapted from video-shotcraft's Ink
 * Press template (Caption.tsx, Apache-2.0).
 */
import { interpolate, useCurrentFrame } from 'remotion';
import { INK, META, PAPER, RED, shade, tint } from '../tokens';

export const CAPTION_SIZE = 56;

/** @param {{ text: string, duration: number }} props */
export const Caption = ({ text, duration }) => {
  const frame = useCurrentFrame();
  const inT = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const outT = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 64,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: inT * outT,
        transform: `translateY(${(1 - inT) * 10}px)`,
      }}
    >
      <div
        dir="rtl"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 22,
          padding: '14px 34px 16px',
          background: tint(PAPER, 0.94),
          border: `2px solid ${INK}`,
          boxShadow: `0 10px 30px ${shade(0.12)}`,
          fontFamily: META,
          fontWeight: 700,
          fontSize: CAPTION_SIZE,
          lineHeight: 1.15,
          color: INK,
        }}
      >
        <span style={{ width: 14, height: 14, background: RED, flex: 'none' }} />
        <span>{text}</span>
      </div>
    </div>
  );
};
