// @ts-check
/**
 * An odometer roll that lands on a figure. Adapted from video-shotcraft's Ink
 * Press template (DigitRoll.tsx, Apache-2.0).
 */
import { Easing, interpolate, useCurrentFrame } from 'remotion';

const DIGITS = '0123456789';

/** @param {{ value: string, delay?: number, fontSize: number, color: string, fontFamily: string }} props */
export const DigitRoll = ({ value, delay = 0, fontSize, color, fontFamily }) => {
  const frame = useCurrentFrame();
  const lineH = fontSize * 1.15;
  return (
    <span style={{ fontFamily, display: 'inline-flex', overflow: 'hidden', height: lineH, direction: 'ltr' }}>
      {value.split('').map((ch, i) => {
        const target = DIGITS.indexOf(ch);
        if (target < 0) return <span key={i} style={{ fontSize, lineHeight: `${lineH}px`, color }}>{ch}</span>;
        const t = interpolate(frame, [delay + i * 4, delay + i * 4 + 22], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.bezier(0.25, 0.8, 0.25, 1),
        });
        const offset = (10 + target) * t * lineH;
        return (
          <span key={i} style={{ display: 'inline-block', height: lineH }}>
            <span style={{ display: 'block', transform: `translateY(${-offset}px)` }}>
              {(DIGITS + DIGITS).split('').map((d, j) => (
                <span key={j} style={{ display: 'block', fontSize, lineHeight: `${lineH}px`, color, fontVariantNumeric: 'tabular-nums' }}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
};
