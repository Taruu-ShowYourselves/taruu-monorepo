import { cubicBezier } from 'animejs';

/** anime.js takes a cubic bezier as its own easing function; the points are the design tokens'. */
export const animeEase = ([x1, y1, x2, y2]: readonly [number, number, number, number]) =>
  cubicBezier(x1, y1, x2, y2);
