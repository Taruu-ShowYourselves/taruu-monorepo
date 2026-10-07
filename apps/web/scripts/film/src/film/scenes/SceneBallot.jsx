// @ts-check
/**
 * The bill's ballot. The camera reads the bill's title, then moves to its
 * results panel, where the options stack into their slots one by one; each
 * landing presses the settled stack and it springs back, and a counter rolls
 * to the number of options landed. After video-shotcraft's list-stack-press
 * (ScenePapers.tsx, Apache-2.0), with its cue table and overshoot kept.
 */
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { BALLOT, captured, center } from '../captures';
import { COPY } from '../copy';
import { Crop } from '../parts/Crop';
import { DigitRoll } from '../parts/DigitRoll';
import { PageCam } from '../parts/PageCam';
import { INK_FAINT, META, PAPER, RED_TEXT, shade, tint } from '../tokens';

const PAGE_H = BALLOT.h;
const options = BALLOT.boxes.options;
const title = center(BALLOT.boxes.title);
const panel = BALLOT.boxes.results;

const CUES = options.map((_, i) => 44 + i * 12);
const DUR = 22;
const FLY_EASE = Easing.bezier(0.45, 0.05, 0.25, 1.12);
const TILT = 2;

/** The panel fills most of the frame's height; the story column shows beside it. */
const PANEL_ZOOM = Math.min(1.9, (0.82 * 1080) / panel.h);

/** @type {import('../parts/PageCam').CamKey[]} */
const KEYS = [
  { frame: 0, cx: title.x, cy: title.y + 60, zoom: 1.32 },
  { frame: 26, cx: title.x, cy: title.y + 80, zoom: 1.28 },
  { frame: 42, cx: center(panel).x + 180, cy: center(panel).y, zoom: PANEL_ZOOM },
  { frame: 84, cx: center(panel).x + 180, cy: center(panel).y + 10, zoom: PANEL_ZOOM },
  { frame: 108, cx: center(panel).x + 300, cy: center(panel).y - 40, zoom: PANEL_ZOOM * 0.84 },
];

const clamp = /** @type {const} */ ({ extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

/** @param {{ duration: number }} props */
export const SceneBallot = ({ duration }) => {
  const frame = useCurrentFrame();
  const landed = CUES.filter((c) => frame >= c + DUR).length;
  /** A later landing presses the settled stack 6 px, then it springs back. */
  const pressOf = (/** @type {number} */ i) =>
    Math.max(0, ...CUES.slice(i + 1).map((c) => interpolate(frame, [c, c + 4, c + 8], [0, 6, 0], clamp)));
  const counterIn = interpolate(frame, [40, 48], [0, 1], clamp);
  const out = interpolate(frame, [duration - 5, duration], [0, 1], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, opacity: 1 - out }}>
      <PageCam src={captured(BALLOT.plate)} pageH={PAGE_H} keys={KEYS}>
        {options.map((box, i) => {
          const t = interpolate(frame, [CUES[i], CUES[i] + DUR], [0, 1], { ...clamp, easing: FLY_EASE });
          if (t <= 0) return null;
          const settled = t >= 0.999;
          const dy = 600 * (1 - t) + (settled ? pressOf(i) : 0);
          const rot = (i % 2 ? -TILT : TILT) * (1 - t);
          return (
            <Crop
              key={i}
              src={captured(BALLOT.file)}
              pageH={PAGE_H}
              box={box}
              style={{
                transform: `translateY(${dy}px) rotate(${rot}deg) scale(${1.06 - 0.06 * t})`,
                boxShadow: settled ? 'none' : `0 32px 64px ${shade(0.22 * (1 - t) + 0.06)}`,
              }}
            />
          );
        })}
      </PageCam>

      <div
        dir="rtl"
        style={{
          position: 'absolute',
          top: 64,
          right: 88,
          padding: '18px 30px 20px',
          background: tint(PAPER, 0.92),
          boxShadow: `0 10px 30px ${shade(0.1)}`,
          textAlign: 'right',
          opacity: counterIn,
        }}
      >
        <DigitRoll key={landed} value={String(landed)} fontSize={120} color={RED_TEXT} fontFamily={META} />
        <div style={{ fontFamily: META, fontWeight: 700, fontSize: 40, color: INK_FAINT, marginTop: 2 }}>{COPY.options}</div>
      </div>
    </AbsoluteFill>
  );
};
