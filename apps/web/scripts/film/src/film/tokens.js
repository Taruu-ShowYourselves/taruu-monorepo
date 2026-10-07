// @ts-check
/**
 * The film prints in the press language: the one token table the site and the
 * canvas read (packages/design-tokens/src/press.ts), and the faces the design
 * tokens package ships. Nothing here restates a colour or a face.
 */
import { cancelRender, continueRender, delayRender } from 'remotion';
import { press } from '../../../../../../packages/design-tokens/src/press.ts';

export const INK = press.colors.ink;
export const INK_SOFT = press.colors['ink-soft'];
export const INK_FAINT = press.colors['ink-faint'];
export const PAPER = press.colors.paper;
export const PAPER_2 = press.colors['paper-2'];
export const DESK = press.colors.desk;
export const RED = press.colors.red;
/** Red set as text on paper (6.7:1); `RED` is for fields and rules. */
export const RED_TEXT = press.colors['red-dark'];
export const RULE = press.rules;
export const RADIUS = press.radii.card;

/** The warm black under the ink, as an rgba() of a given alpha. */
export const shade = (/** @type {number} */ alpha) => {
  const hex = press.colors.shade.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
};

/** A token colour at an alpha, mixed in sRGB. */
export const tint = (/** @type {string} */ color, /** @type {number} */ alpha) =>
  `color-mix(in srgb, ${color} ${Math.round(Math.max(0, Math.min(1, alpha)) * 1000) / 10}%, transparent)`;

/** The house curve (press.motion.ease) as a cubic-bezier tuple. */
export const HOUSE_EASE = /** @type {[number, number, number, number]} */ ([...press.motion.ease]);

const FACE_FILES = {
  [press.fonts.display]: new URL('../../../../../../packages/design-tokens/fonts/Heebo[wght].ttf', import.meta.url),
  [press.fonts.body]: new URL('../../../../../../packages/design-tokens/fonts/Assistant[wght].ttf', import.meta.url),
};
const META_FILES = [
  { weight: '400', url: new URL('../../../../../../packages/design-tokens/fonts/IBMPlexSansHebrew-Regular.ttf', import.meta.url) },
  { weight: '700', url: new URL('../../../../../../packages/design-tokens/fonts/IBMPlexSansHebrew-Bold.ttf', import.meta.url) },
];

export const DISPLAY = `"${press.fonts.display}", sans-serif`;
export const BODY = `"${press.fonts.body}", sans-serif`;
export const META = `"${press.fonts.meta}", sans-serif`;

/** Register the three faces once; the render waits until they are ready. */
const loadFaces = () => {
  if (typeof document === 'undefined') return;
  const handle = delayRender('press faces');
  const faces = [
    ...Object.entries(FACE_FILES).map(([family, url]) => new FontFace(family, `url(${url.href})`, { weight: '100 900' })),
    ...META_FILES.map(({ weight, url }) => new FontFace(press.fonts.meta, `url(${url.href})`, { weight })),
  ];
  Promise.all(faces.map((f) => f.load()))
    .then((loaded) => {
      loaded.forEach((f) => document.fonts.add(f));
      continueRender(handle);
    })
    // A film set in a fallback face is a wrong film: fail the render instead.
    .catch((err) => cancelRender(err));
};

loadFaces();
