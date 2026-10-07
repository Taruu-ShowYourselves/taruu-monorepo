// @ts-check
/**
 * The local desks. The camera settles from a tilted look at the authority
 * directory onto its search field; the town's name is typed one captured state
 * at a time (each state is the real page after that letter), the list narrows
 * to the town, and a click on the suggestion pushes in, carried through the
 * flash into the town's desk. After video-shotcraft's type-and-filter beat
 * (SceneFlyIn.tsx, Apache-2.0).
 */
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { captured, center, SEARCH } from '../captures';
import { PageCam } from '../parts/PageCam';
import { RED, tint } from '../tokens';

const TYPE_START = 52;
const PER_LETTER = 5;
const CLICK = 84;

const input = SEARCH.boxes.input;
const option = SEARCH.boxes.option;
const pick = center(option);

/** Frame the field and the list that opens under it, never past the page's edge. */
const FIELD_ZOOM = 1.7;
const fieldCx = Math.min(center(input).x - 120, 1920 - 960 / FIELD_ZOOM);
const fieldCy = input.y + 150;

/** @type {import('../parts/PageCam').CamKey[]} */
const KEYS = [
  { frame: 0, cx: 960, cy: 560, zoom: 0.86, rotX: 16, rotY: 0, rotZ: -1.2, persp: 1500 },
  { frame: 30, cx: 960, cy: 540, zoom: 1.0, rotX: 0, rotY: 0, rotZ: 0, persp: 1500 },
  { frame: 48, cx: fieldCx, cy: fieldCy, zoom: FIELD_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1500 },
  { frame: 90, cx: fieldCx, cy: fieldCy, zoom: FIELD_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1500 },
  { frame: 111, cx: pick.x, cy: pick.y, zoom: 2.9, rotX: 0, rotY: 0, rotZ: 0, persp: 1500 },
];

/** Which captured state is on screen: one more letter every PER_LETTER frames. */
const stateAt = (/** @type {number} */ frame) =>
  frame < TYPE_START ? 0 : Math.min(SEARCH.states.length - 1, 1 + Math.floor((frame - TYPE_START) / PER_LETTER));

export const SceneSearch = () => {
  const frame = useCurrentFrame();
  const state = SEARCH.states[stateAt(frame)];
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const picked = frame >= CLICK + 2;
  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <PageCam src={captured(state.file)} pageH={SEARCH.h} keys={KEYS}>
        {[0, 1].map((r) => {
          const start = CLICK + r * 3;
          if (frame < start || frame > start + 10) return null;
          const t = interpolate(frame, [start, start + 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
          const rad = interpolate(t, [0, 1], [8, r === 0 ? 34 : 50]);
          return (
            <div
              key={r}
              style={{
                position: 'absolute',
                left: pick.x - rad,
                top: pick.y - rad,
                width: rad * 2,
                height: rad * 2,
                borderRadius: '50%',
                border: `2px solid ${RED}`,
                opacity: 1 - t,
              }}
            />
          );
        })}
        {picked ? (
          <div
            style={{
              position: 'absolute',
              left: option.x - 3,
              top: option.y - 3,
              width: option.w + 6,
              height: option.h + 6,
              border: `2px solid ${RED}`,
              background: tint(RED, 0.06),
              opacity: interpolate(frame, [CLICK + 2, CLICK + 5], [0.4, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
            }}
          />
        ) : null}
      </PageCam>
    </AbsoluteFill>
  );
};
