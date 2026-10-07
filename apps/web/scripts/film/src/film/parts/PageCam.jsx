// @ts-check
/**
 * 2.5D camera over a page texture. Adapted from video-shotcraft's Ink Press
 * template (template/src/aifl/live/PageCam.tsx, Apache-2.0): the theme layer
 * is removed and the ground is the press paper token.
 *
 * (cx, cy) is the page-space CSS point centred in the 1920 × 1080 frame and
 * zoom is the scale (1 = one CSS px per output px). Textures are 2x and laid
 * out at CSS size. In 3D the magnification is the CSS `zoom` property, not a
 * transform scale, so Chromium rasterises the page at its enlarged size and
 * text stays sharp under perspective (the template's aesthetic rule Q2).
 * Every box is anchored left/top: the film's text is right to left, and a
 * zoomed box left to its static position would align to the right edge.
 */
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { PAPER } from '../tokens';

/**
 * @typedef {{ frame: number, cx: number, cy: number, zoom: number, rotX?: number, rotY?: number, rotZ?: number, persp?: number }} CamKey
 */

const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;

export const CAM_EASE = Easing.bezier(0.33, 0, 0.15, 1);

/**
 * The camera's pose at a frame: the segment around it, eased.
 * @param {CamKey[]} keys
 * @param {number} frame
 * @param {(t: number) => number} ease
 */
export const poseAt = (keys, frame, ease) => {
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (frame >= keys[i].frame && frame <= keys[i + 1].frame) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  const t = a.frame === b.frame ? 1 : interpolate(frame, [a.frame, b.frame], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  return {
    cx: lerp(a.cx, b.cx, t),
    cy: lerp(a.cy, b.cy, t),
    zoom: lerp(a.zoom, b.zoom, t),
    rotX: lerp(a.rotX ?? 0, b.rotX ?? 0, t),
    rotY: lerp(a.rotY ?? 0, b.rotY ?? 0, t),
    rotZ: lerp(a.rotZ ?? 0, b.rotZ ?? 0, t),
    persp: lerp(a.persp ?? 1400, b.persp ?? 1400, t),
  };
};

/**
 * @param {{
 *   src: string,
 *   pageH: number,
 *   keys: CamKey[],
 *   children?: import('react').ReactNode,
 *   blur?: number,
 *   saturate?: number,
 *   ease?: (t: number) => number,
 *   dof?: { focusY: number, strength: number },
 * }} props
 */
export const PageCam = ({ src, pageH, keys, children, blur = 0, saturate = 1, ease = CAM_EASE, dof }) => {
  const frame = useCurrentFrame();
  const { cx, cy, zoom, rotX, rotY, rotZ, persp } = poseAt(keys, frame, ease);
  const filters = [blur > 0 ? `blur(${blur}px)` : '', saturate !== 1 ? `saturate(${saturate})` : ''].filter(Boolean).join(' ');
  const has3D = keys.some((k) => k.rotX !== undefined || k.rotY !== undefined || k.rotZ !== undefined || k.persp !== undefined);

  if (!has3D) {
    return (
      <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: PAPER }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 1920,
            height: pageH,
            transform: `translate(${960 - cx * zoom}px, ${540 - cy * zoom}px) scale(${zoom})`,
            transformOrigin: '0 0',
            filter: filters || undefined,
          }}
        >
          <Img src={src} style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: pageH }} />
          {children}
        </div>
      </AbsoluteFill>
    );
  }

  // Layout-scale zoom: a page point (cx, cy) lands at the frame centre when the
  // box is translated by (960 / zoom − cx, 540 / zoom − cy) under `zoom`;
  // rotations pivot about that point, so it stays put.
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: PAPER }}>
      <div style={{ position: 'absolute', inset: 0, perspective: `${persp * zoom}px`, perspectiveOrigin: '960px 540px' }}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 1920,
            height: pageH,
            zoom,
            transform: `translate(${960 / zoom - cx}px, ${540 / zoom - cy}px) rotateY(${rotY}deg) rotateX(${rotX}deg) rotateZ(${rotZ}deg)`,
            transformOrigin: `${cx}px ${cy}px`,
            transformStyle: 'preserve-3d',
            filter: filters || undefined,
          }}
        >
          <Img src={src} style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: pageH }} />
          {children}
        </div>
      </div>
      {dof && dof.strength > 0.05 ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: Math.max(0, dof.focusY),
            backdropFilter: `blur(${dof.strength}px)`,
            WebkitBackdropFilter: `blur(${dof.strength}px)`,
            maskImage: 'linear-gradient(to bottom, #000 0%, #000 45%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 45%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
