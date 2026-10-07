// @ts-check
/**
 * The Knesset roster. The members drop from the air into their slots in
 * reading order, each departure sooner than the last, while the camera
 * straightens and pulls back down the roster to show its scale; the full
 * board then rests. After video-shotcraft's row-embed (SceneDetail.tsx,
 * Apache-2.0): flight, tilt and press-bounce kept, the per-row seam dropped
 * (a light per member would be the mass glint its rule Q4 forbids).
 */
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { captured, readingOrder, ROSTER, union } from '../captures';
import { Crop } from '../parts/Crop';
import { PageCam } from '../parts/PageCam';
import { PAPER, shade } from '../tokens';

const PAGE_H = ROSTER.h;
const members = ROSTER.boxes.members;
const order = readingOrder(members);
const N = order.length;

/** Departures accelerate: the gap shrinks linearly from FIRST_GAP to LAST_GAP frames. */
const START = 8;
const FIRST_GAP = 2.6;
const LAST_GAP = 0.4;
const FLIGHT = 12;
const gap = (/** @type {number} */ k) => FIRST_GAP - (FIRST_GAP - LAST_GAP) * (k / Math.max(1, N - 1));
const CUE = order.reduce(
  (acc, memberIndex, k) => {
    acc.cues[memberIndex] = acc.at;
    acc.at += gap(k);
    return acc;
  },
  { at: START, cues: /** @type {number[]} */ (Array(N).fill(0)) },
).cues;
const FLY_EASE = Easing.bezier(0.3, 0, 0.25, 1);

const board = union(members);
const head = ROSTER.boxes.heading;

/** The pull-back ends low on the board, its last rows on screen at a scale that shows how many there are. */
const END_ZOOM = 0.72;
const endCy = board.y + board.h - 540 / END_ZOOM + 60;

/** @type {import('../parts/PageCam').CamKey[]} */
const KEYS = [
  { frame: 0, cx: 960, cy: head.y + 330, zoom: 1.1, rotX: 12, rotY: 0, rotZ: 0, persp: 1600 },
  { frame: 40, cx: 960, cy: head.y + 600, zoom: 0.86, rotX: 4, rotY: 0, rotZ: 0, persp: 1600 },
  { frame: 90, cx: 960, cy: endCy, zoom: END_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1600 },
  { frame: 115, cx: 960, cy: endCy, zoom: END_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1600 },
];

const clamp = /** @type {const} */ ({ extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

/** @param {{ duration: number }} props */
export const SceneRoster = ({ duration }) => {
  const frame = useCurrentFrame();
  const out = interpolate(frame, [duration - 5, duration], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, opacity: 1 - out }}>
      <PageCam src={captured(ROSTER.plate)} pageH={PAGE_H} keys={KEYS}>
        {members.map((box, i) => {
          const cue = CUE[i];
          if (frame < cue) return null;
          const land = cue + FLIGHT;
          const p = interpolate(frame, [cue, land], [0, 1], { ...clamp, easing: FLY_EASE });
          const appear = interpolate(frame, [cue, cue + 3], [0, 1], clamp);
          const scale = frame < land ? 1.06 - 0.065 * p : interpolate(frame, [land, land + 4], [0.995, 1], { ...clamp, easing: Easing.out(Easing.quad) });
          const air = 1 - p;
          return (
            <Crop
              key={i}
              src={captured(ROSTER.file)}
              pageH={PAGE_H}
              box={box}
              style={{
                opacity: appear,
                transform: `perspective(900px) translateY(${-120 * air}px) rotateX(${16 * air}deg) scale(${scale})`,
                boxShadow: air > 0.01 ? `0 ${30 * air}px ${60 * air}px ${shade(0.22 * air)}, 0 ${8 * air}px ${16 * air}px ${shade(0.12 * air)}` : 'none',
              }}
            />
          );
        })}
      </PageCam>
    </AbsoluteFill>
  );
};
