// @ts-check
/**
 * The town's desk. It opens on the profile, pans down to the topics on its
 * table, and a light roves the first row in reading order before it locks on
 * the first topic. The camera pushes in and swings to a side view; the topic
 * lifts off its slot, hovers while a red beam runs its edge twice, the first
 * step of the mechanism floats beside it in the same 3D space, and it settles
 * back flush. After video-shotcraft's spotlight hero card (SceneOpen.tsx,
 * Apache-2.0), with its timing table kept: lock to touchdown ≈ 3.3 s.
 */
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { captured, center, DESK } from '../captures';
import { COPY } from '../copy';
import { Crop } from '../parts/Crop';
import { CAM_EASE, PageCam, poseAt } from '../parts/PageCam';
import { DISPLAY, INK, PAPER, RED, RULE, shade, tint } from '../tokens';

const PAGE_H = DESK.h;
const tiles = DESK.boxes.tiles;
const HERO = tiles[0];
const HC = center(HERO);
/** The first row of the table, in reading order (right to left). */
const ROW = tiles.filter((t) => Math.abs(t.y - HERO.y) < 4).sort((a, b) => b.x - a.x);

/** The hero fills three quarters of the frame's height once the camera is in. */
const HERO_ZOOM = (0.74 * 1080) / HERO.h;
const TABLE_ZOOM = 0.92;
const tableCy = HC.y - 60;

/** @type {import('../parts/PageCam').CamKey[]} */
const KEYS = [
  { frame: 0, cx: 960, cy: 540, zoom: 1.04, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 34, cx: 960, cy: 600, zoom: 1.0, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 60, cx: 960, cy: tableCy, zoom: TABLE_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 96, cx: 960, cy: tableCy, zoom: TABLE_ZOOM, rotX: 0, rotY: 0, rotZ: 0, persp: 1200 },
  { frame: 112, cx: HC.x - 30, cy: HC.y, zoom: HERO_ZOOM, rotX: 8, rotY: 30, rotZ: 2, persp: 1200 },
  { frame: 200, cx: HC.x - 30, cy: HC.y, zoom: HERO_ZOOM * 0.99, rotX: 8, rotY: 30, rotZ: 2, persp: 1200 },
];
const PUSH_EASE = Easing.bezier(0.35, 0, 0.2, 1);
const POP_EASE = Easing.bezier(0.2, 1.25, 0.3, 1);
const RESEAT_EASE = Easing.bezier(0.4, 0, 0.3, 1.05);

/** Where a page point sits on screen while the camera is flat over the table. */
const tablePose = poseAt(KEYS, 96, CAM_EASE);
const onScreen = (/** @type {{ x: number, y: number }} */ p) => ({
  x: ((960 + (p.x - tablePose.cx) * tablePose.zoom) / 1920) * 100,
  y: ((540 + (p.y - tablePose.cy) * tablePose.zoom) / 1080) * 100,
});
/** The light's path: from the far end of the row back to the first topic, then to frame centre with the push. */
const ROVE = [...ROW].reverse().map((t) => onScreen(center(t)));
const ROVE_FRAMES = [64, 70, 78, 84, 90, 96, 112];
const roveAt = (/** @type {'x' | 'y'} */ axis) => {
  const stops = [ROVE[0], ...ROVE, ...Array(Math.max(0, 5 - ROVE.length)).fill(ROVE[ROVE.length - 1])].slice(0, 6);
  return [...stops.map((s) => s[axis]), 50];
};

const clamp = /** @type {const} */ ({ extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

/** @param {{ duration: number }} props */
export const SceneDesk = ({ duration }) => {
  const frame = useCurrentFrame();
  const spotEase = Easing.bezier(0.4, 0, 0.3, 1);
  const spotX = interpolate(frame, ROVE_FRAMES, roveAt('x'), { ...clamp, easing: spotEase });
  const spotY = interpolate(frame, ROVE_FRAMES, roveAt('y'), { ...clamp, easing: spotEase });
  const spotOn = interpolate(frame, [60, 68], [0, 1], clamp);
  const poolBase = interpolate(frame, [82, 92, 112], [620, 420, 360], { ...clamp, easing: Easing.bezier(0.4, 0, 0.3, 1) });
  const poolPulse = interpolate(frame, [92, 96, 101], [0, 0.06, 0], clamp);
  const vignette = interpolate(frame, [82, 92, 112], [0.05, 0.12, 0.16], clamp);
  const dofStrength = interpolate(frame, [92, 112, 122, 132], [0, 8, 8, 0], clamp);

  const rise = interpolate(frame, [112, 122], [0, 1], { ...clamp, easing: POP_EASE });
  const reseat = interpolate(frame, [176, 194], [0, 1], { ...clamp, easing: RESEAT_EASE });
  const lift = rise * (1 - reseat);
  const bob = Math.sin(((frame - 122) / 40) * Math.PI * 2) * 4 * lift;
  const z = 110 * lift + bob;
  const landed = frame >= 194;
  const press = interpolate(frame, [190, 193, 194], [1, 0.997, 1], clamp);
  const shadow = `0 ${8 * lift}px ${10 + 12 * lift}px ${shade(0.18 * lift)}, 0 ${46 * lift}px ${90 * lift}px ${shade(0.22 * lift)}`;
  const slotVis = Math.min(1, rise * 2) * (1 - reseat);
  const landPulse = interpolate(frame, [190, 194, 198], [0, 1, 0], clamp);
  const slotEdge = Math.min(1, 0.45 * (1 - reseat)) + landPulse * 0.55;

  const beam1 = interpolate(frame, [124, 138], [0, 1], clamp);
  const beam1On = frame >= 123 && frame <= 139;
  const beam2 = interpolate(frame, [144, 164], [0, 1], { ...clamp, easing: Easing.bezier(0.4, 0, 0.4, 1) });
  const beam2On = frame >= 143 && frame <= 165;
  const trail = interpolate(frame, [164, 176], [0.35, 0], clamp);
  const hiresIn = interpolate(frame, [96, 102], [0, 1], clamp);
  const out = interpolate(frame, [duration - 5, duration], [0, 1], clamp);

  const noteIn = interpolate(frame, [124, 134], [0, 1], { ...clamp, easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
  const noteVis = noteIn * interpolate(frame, [180, 190], [1, 0], clamp);
  const noteZ = 92 + Math.sin(((frame - 124) / 44) * Math.PI * 2) * 3;
  const marker = interpolate(frame, [138, 150], [0, 1], { ...clamp, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const noteWords = COPY.note.line.split(/\s+/);
  const noteLead = noteWords.slice(0, -1).join(' ');
  const noteSize = 46;
  const noteW = 280;
  const NOTE = { x: HERO.x - 24 - noteW, y: HERO.y + HERO.h * 0.3 };

  const bw = HERO.w + 6;
  const bh = HERO.h + 6;
  const beamOn = (beam1On || beam2On) && lift > 0.4;
  const beamAt = beam1On ? beam1 : beam2;

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, opacity: 1 - out }}>
      <PageCam src={captured(DESK.file)} pageH={PAGE_H} keys={KEYS} ease={PUSH_EASE} dof={{ focusY: 240, strength: dofStrength }}>
        <div style={{ transformStyle: 'preserve-3d' }}>
          {slotVis > 0.02 ? (
            <Crop src={captured(DESK.plate)} pageH={PAGE_H} box={HERO} style={{ opacity: slotVis }}>
              <div style={{ position: 'absolute', inset: 0, border: `2px solid ${RED}`, opacity: slotEdge, boxShadow: `inset 0 0 26px ${tint(RED, 0.12 * slotEdge)}` }} />
            </Crop>
          ) : null}
          <div
            style={{
              position: 'absolute',
              left: HERO.x,
              top: HERO.y,
              width: HERO.w,
              height: HERO.h,
              transform: `translateZ(${z}px) scale(${press})`,
              transformStyle: 'preserve-3d',
            }}
          >
            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', boxShadow: landed ? 'none' : shadow }}>
              <Crop src={captured(DESK.file)} pageH={PAGE_H} box={HERO} at={{ x: 0, y: 0 }} />
              <Img src={captured(DESK.hero)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: hiresIn }} />
              <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(160deg, ${tint(PAPER, 0.5)}, transparent 40%)`, opacity: lift }} />
            </div>
            {beamOn ? (
              <svg width={bw} height={bh} viewBox={`0 0 ${bw} ${bh}`} style={{ position: 'absolute', left: -3, top: -3, overflow: 'visible', opacity: beam1On ? 1 : 0.62, filter: `drop-shadow(0 0 6px ${tint(RED, 0.8)})` }}>
                <rect x={2} y={2} width={bw - 4} height={bh - 4} fill="none" stroke={RED} strokeWidth={beam1On ? 5 : 3.5} strokeLinecap="round" pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-beamAt} />
                <rect x={2} y={2} width={bw - 4} height={bh - 4} fill="none" stroke={PAPER} strokeWidth={beam1On ? 2 : 1.4} strokeLinecap="round" pathLength={1} strokeDasharray="0.14 1" strokeDashoffset={-beamAt} />
              </svg>
            ) : null}
            {trail > 0.01 ? <div style={{ position: 'absolute', inset: -3, border: `2px solid ${RED}`, opacity: trail }} /> : null}
          </div>
        </div>

        {noteVis > 0.001 ? (
          <div style={{ transformStyle: 'preserve-3d', pointerEvents: 'none' }}>
            <div
              style={{
                position: 'absolute',
                left: NOTE.x + 40,
                top: NOTE.y + 70,
                width: noteW - 60,
                height: 80,
                transform: 'translateZ(2px)',
                background: `radial-gradient(ellipse at 50% 50%, ${shade(0.3)}, transparent 70%)`,
                filter: 'blur(12px)',
                opacity: 0.5 * noteVis,
              }}
            />
            <div
              dir="rtl"
              style={{
                position: 'absolute',
                left: NOTE.x,
                top: NOTE.y,
                width: noteW,
                textAlign: 'right',
                padding: '18px 24px 20px',
                background: PAPER,
                borderTop: `${RULE.heavy}px solid ${INK}`,
                boxShadow: `0 18px 40px ${shade(0.18)}`,
                transform: `translateZ(${noteZ}px) translateY(${(1 - noteIn) * 26}px)`,
                opacity: noteVis,
                filter: `blur(${(1 - noteIn) * 4}px)`,
                fontFamily: DISPLAY,
                fontWeight: 800,
                fontSize: noteSize,
                lineHeight: 1.16,
                letterSpacing: '-0.01em',
                color: INK,
              }}
            >
              <div>{noteLead}</div>
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <div style={{ position: 'absolute', right: -6, top: '14%', bottom: '2%', width: `calc(${marker} * (100% + 12px))`, background: tint(RED, 0.22) }} />
                <span style={{ position: 'relative' }}>{COPY.note.stress}</span>
              </div>
            </div>
          </div>
        ) : null}
      </PageCam>

      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          opacity: spotOn,
          background: `radial-gradient(${poolBase * (1 + poolPulse)}px ${poolBase * 0.8 * (1 + poolPulse)}px at ${spotX}% ${spotY}%, ${tint(PAPER, 0.16)}, ${tint(PAPER, 0.04)} 45%, ${shade(vignette)} 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};
