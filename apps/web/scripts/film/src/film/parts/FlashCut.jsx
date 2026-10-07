// @ts-check
/**
 * A paper flash over a hard cut, ten frames across the seam. Adapted from
 * video-shotcraft's Ink Press template (FlashCut.tsx, Apache-2.0): the warm
 * bloom is the press paper.
 */
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { PAPER, tint } from '../tokens';

export const FlashCut = ({ duration = 10 }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, duration * 0.4, duration], [0, 0.85, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        opacity: o,
        background: `radial-gradient(ellipse at 50% 45%, ${PAPER}, ${tint(PAPER, 0.6)} 55%, transparent 80%)`,
      }}
    />
  );
};
