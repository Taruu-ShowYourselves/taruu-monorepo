// @ts-check
/**
 * A rectangle of a page texture, shown as its own element: the source of every
 * flying, stacking or embedding piece. The crop is the page's own pixels, so a
 * piece that lands in its slot is indistinguishable from the page.
 */
import { Img } from 'remotion';

/**
 * @param {{
 *   src: string,
 *   pageH: number,
 *   box: { x: number, y: number, w: number, h: number },
 *   at?: { x: number, y: number },
 *   radius?: number,
 *   style?: import('react').CSSProperties,
 *   children?: import('react').ReactNode,
 * }} props
 */
export const Crop = ({ src, pageH, box, at = box, radius = 0, style, children }) => (
  <div
    style={{
      position: 'absolute',
      left: at.x,
      top: at.y,
      width: box.w,
      height: box.h,
      overflow: 'hidden',
      borderRadius: radius,
      ...style,
    }}
  >
    <Img src={src} style={{ position: 'absolute', left: -box.x, top: -box.y, width: 1920, height: pageH, maxWidth: 'none' }} />
    {children}
  </div>
);
