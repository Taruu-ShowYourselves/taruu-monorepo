// @ts-check
/**
 * Sign-off as a group photo: a piece of every page the film showed flies in
 * from off frame and settles around the centre, under a crane-in camera; the
 * wordmark is letterpressed, the pieces step back, a red rule draws and the
 * bento's display line sets beneath; the lockup rests well over a second.
 * After video-shotcraft's outro-group-photo-launch (SceneOutroLive.tsx,
 * Apache-2.0): pieces, cues, crane and stage light kept, gold dust printed as
 * the riso dot.
 */
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { BALLOT, captured, DESK, pad, ROSTER, SEARCH, union } from '../captures';
import { COPY } from '../copy';
import { Crop } from '../parts/Crop';
import { PageCam } from '../parts/PageCam';
import { Wordmark } from '../parts/Wordmark';
import { INK, INK_FAINT, META, PAPER, RED, RULE, shade, tint } from '../tokens';

const FLY_EASE = Easing.bezier(0.34, 1.4, 0.44, 1);
const CRANE_EASE = Easing.bezier(0.3, 0, 0.2, 1);
const clamp = /** @type {const} */ ({ extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

const finalSearch = SEARCH.states[SEARCH.states.length - 1].file;

/**
 * The pieces: which texture, which box of it, and where it settles (centre,
 * scale, roll) and flies in from (offset). Positions are frame space.
 * @type {{ key: string, src: string, pageH: number, box: { x: number, y: number, w: number, h: number }, hires?: string, cx: number, cy: number, scale: number, rot: number, dx: number, dy: number, cue: number }[]}
 */
const PIECES = [
  { key: 'field', src: captured(finalSearch), pageH: SEARCH.h, box: pad(union([SEARCH.boxes.input, SEARCH.boxes.option]), 14), cx: 700, cy: 150, scale: 0.92, rot: -1.5, dx: 0, dy: -260, cue: 4 },
  { key: 'topic', src: captured(DESK.file), pageH: DESK.h, box: DESK.boxes.tiles[0], hires: captured(DESK.hero), cx: 300, cy: 420, scale: 0.6, rot: -5, dx: -520, dy: 0, cue: 7 },
  { key: 'panel', src: captured(BALLOT.file), pageH: BALLOT.h, box: BALLOT.boxes.results, cx: 1630, cy: 420, scale: 0.56, rot: 4, dx: 520, dy: 0, cue: 10 },
  { key: 'bill', src: captured(BALLOT.file), pageH: BALLOT.h, box: pad(BALLOT.boxes.title, 12), cx: 1250, cy: 140, scale: 0.5, rot: 2, dx: 300, dy: -220, cue: 13 },
  { key: 'member-a', src: captured(ROSTER.file), pageH: ROSTER.h, box: ROSTER.boxes.members[0], cx: 1540, cy: 880, scale: 0.84, rot: -3, dx: 420, dy: 300, cue: 16 },
  { key: 'member-b', src: captured(ROSTER.file), pageH: ROSTER.h, box: ROSTER.boxes.members[1], cx: 400, cy: 870, scale: 0.8, rot: 3, dx: -420, dy: 300, cue: 19 },
  { key: 'topic-b', src: captured(DESK.file), pageH: DESK.h, box: DESK.boxes.tiles[1], cx: 960, cy: 935, scale: 0.4, rot: -2, dx: 0, dy: 340, cue: 22 },
];

/** Ink dots drifting up: the riso dot as atmosphere, every parameter index-derived. */
const DOTS = Array.from({ length: 20 }, (_, i) => ({
  x: (i * 439 + 137) % 1920,
  y0: (i * 613 + 271) % 1080,
  rise: 0.3 + (i % 5) * 0.11,
  sway: 9 + (i % 4) * 5,
  freq: 0.022 + (i % 3) * 0.008,
  phase: (i * 0.83) % (Math.PI * 2),
  size: 3 + (i % 3),
  alpha: 0.12 + ((i * 7) % 5) * 0.04,
  red: i % 6 === 0,
}));

/** @param {{ duration: number }} props */
export const SceneOutro = ({ duration }) => {
  const frame = useCurrentFrame();
  const blur = interpolate(frame, [0, 24], [0, 14], { ...clamp, easing: Easing.bezier(0.4, 0, 0.4, 1) });
  const recede = interpolate(frame, [42, 50], [0, 1], clamp);
  const craneT = interpolate(frame, [0, 40], [0, 1], { ...clamp, easing: CRANE_EASE });
  const pushT = interpolate(frame, [40, duration], [0, 1], clamp);
  const camScale = 1.06 - 0.06 * craneT + 0.035 * pushT;
  const camTilt = 4 * (1 - craneT);
  const stage = interpolate(frame, [42, 50, 58], [0, 0.5, 0.25], clamp);
  const vignette = interpolate(frame, [42, 54], [0, 0.1], clamp);
  const rule = interpolate(frame, [58, 70], [0, 1], { ...clamp, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const ruleExt = interpolate(frame, [58, 66], [0, 1], { ...clamp, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const ruleExtFade = interpolate(frame, [66, 72], [1, 0], clamp);
  const tag = interpolate(frame, [68, 80], [0, 1], clamp);
  const fadeOut = interpolate(frame, [duration - 12, duration], [1, 0], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      <AbsoluteFill style={{ opacity: fadeOut }}>
        <AbsoluteFill style={{ transform: `perspective(1400px) rotateX(${camTilt}deg) scale(${camScale})`, transformOrigin: '50% 45%' }}>
          <PageCam src={captured(DESK.file)} pageH={DESK.h} keys={[{ frame: 0, cx: 960, cy: DESK.boxes.tiles[0].y + 120, zoom: 0.75 }]} blur={blur} saturate={0.9} />
          <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 50% 48%, ${tint(PAPER, 0.84)}, ${tint(PAPER, 0.58)} 60%, ${tint(PAPER, 0.38)})` }} />
          {PIECES.map((p) => {
            if (frame < p.cue) return null;
            const t = interpolate(frame, [p.cue, p.cue + 12], [0, 1], { ...clamp, easing: FLY_EASE });
            const lin = interpolate(frame, [p.cue, p.cue + 12], [0, 1], clamp);
            const appear = interpolate(frame, [p.cue, p.cue + 3], [0, 1], clamp);
            const air = Math.max(0, 1 - t);
            const at = { x: p.cx - p.box.w / 2, y: p.cy - p.box.h / 2 };
            const pose = (/** @type {number} */ lag) =>
              `translate(${p.dx * (1 - t) + p.dx * lag}px, ${p.dy * (1 - t) + p.dy * lag}px) rotate(${p.rot * (2 - t)}deg) scale(${p.scale * (1.12 - 0.12 * t)})`;
            const glow = interpolate(frame, [p.cue + 12, p.cue + 18], [0.3, 0], clamp);
            const showGlow = frame >= p.cue + 12 && frame < p.cue + 18;
            const r = p.box.w * p.scale * 0.5;
            return (
              <div key={p.key}>
                {lin > 0.05 && lin < 0.95 ? (
                  <Crop src={p.src} pageH={p.pageH} box={p.box} at={at} style={{ transform: pose(0.08), opacity: 0.2 * (1 - lin), filter: 'blur(8px)' }} />
                ) : null}
                <Crop
                  src={p.src}
                  pageH={p.pageH}
                  box={p.box}
                  at={at}
                  style={{
                    transform: pose(0),
                    opacity: appear * (1 - 0.12 * recede),
                    filter: `saturate(${1 - 0.08 * recede})`,
                    boxShadow: `0 ${10 + 26 * air}px ${24 + 46 * air}px ${shade(0.16 + 0.1 * air)}, 0 2px 6px ${shade(0.08)}`,
                  }}
                >
                  {p.hires ? <Img src={p.hires} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} /> : null}
                </Crop>
                {showGlow ? (
                  <div
                    style={{
                      position: 'absolute',
                      left: p.cx - r,
                      top: p.cy - r,
                      width: r * 2,
                      height: r * 2,
                      borderRadius: '50%',
                      background: `radial-gradient(circle, ${tint(RED, 0.5)}, transparent 70%)`,
                      opacity: glow,
                      mixBlendMode: 'multiply',
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </AbsoluteFill>

        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          {DOTS.map((d, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: d.x + Math.sin(frame * d.freq + d.phase) * d.sway,
                top: (((d.y0 - frame * d.rise) % 1080) + 1080) % 1080,
                width: d.size,
                height: d.size,
                borderRadius: '50%',
                background: d.red ? RED : INK,
                opacity: d.alpha,
              }}
            />
          ))}
        </AbsoluteFill>

        {stage > 0 ? (
          <AbsoluteFill style={{ background: `radial-gradient(760px 380px at 960px 500px, ${tint(PAPER, 0.96)}, ${tint(PAPER, 0.4)} 55%, transparent 75%)`, opacity: stage }} />
        ) : null}
        {vignette > 0 ? (
          <AbsoluteFill style={{ background: `radial-gradient(1400px 900px at 50% 50%, transparent 55%, ${shade(0.7)} 100%)`, opacity: vignette }} />
        ) : null}

        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ textAlign: 'center', marginTop: -40 }}>
            <Wordmark word={COPY.wordmark} size={220} start={42} stagger={2} lift={28} glint={false} />
            <div style={{ position: 'relative', height: RULE.masthead, width: 280, margin: '30px auto 0' }}>
              <div style={{ position: 'absolute', inset: 0, background: RED, transform: `scaleX(${rule})` }} />
              {ruleExt > 0 && ruleExtFade > 0 ? (
                <>
                  <div style={{ position: 'absolute', top: 2.5, height: 1, right: '100%', width: 200 * ruleExt, background: RED, opacity: ruleExtFade }} />
                  <div style={{ position: 'absolute', top: 2.5, height: 1, left: '100%', width: 200 * ruleExt, background: RED, opacity: ruleExtFade }} />
                </>
              ) : null}
            </div>
            <div dir="rtl" style={{ fontFamily: META, fontWeight: 700, fontSize: 48, letterSpacing: '0.04em', color: INK_FAINT, marginTop: 28, opacity: tag }}>
              {COPY.tagline}
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
