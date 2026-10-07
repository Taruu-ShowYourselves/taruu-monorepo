// @ts-check
/**
 * Brand open: the wordmark letterpressed right to left, the red point stamped
 * last, the masthead's tagline typed beneath with a red block cursor; the
 * finished lockup rests a full second, then lifts away. After video-shotcraft's
 * Ink Press brand open (SceneOpen.tsx, Apache-2.0).
 */
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { COPY } from '../copy';
import { DotField } from '../parts/DotField';
import { Wordmark } from '../parts/Wordmark';
import { INK_FAINT, META, PAPER, RED } from '../tokens';

const KICK_START = 30;
const PER_CHAR = 0.7;
const REST_END = 76;

/** @param {{ duration: number }} props */
export const SceneBrand = ({ duration }) => {
  const frame = useCurrentFrame();
  const chars = [...COPY.kicker];
  const typed = Math.min(chars.length, Math.floor(Math.max(0, frame - KICK_START) / PER_CHAR));
  const kickDone = KICK_START + chars.length * PER_CHAR;
  const cursorOn = frame >= KICK_START && frame <= REST_END - 2 && (frame < kickDone || Math.floor((frame - kickDone) / 4) % 2 === 0);
  const out = interpolate(frame, [REST_END, duration - 1], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.4, 0, 0.5, 1) });
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      <DotField />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: 1 - out }}>
        <div style={{ textAlign: 'center', transform: `translateY(${-out * 40}px) scale(${1 - out * 0.12})` }}>
          <Wordmark word={COPY.wordmark} size={232} start={8} stagger={4} />
          <div
            dir="rtl"
            style={{
              marginTop: 26,
              height: 48,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              fontFamily: META,
              fontWeight: 700,
              fontSize: 40,
              letterSpacing: '0.06em',
              color: INK_FAINT,
            }}
          >
            <span style={{ whiteSpace: 'pre' }}>{chars.slice(0, typed).join('')}</span>
            <span style={{ width: 16, height: 36, background: RED, opacity: cursorOn ? 0.9 : 0 }} />
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
