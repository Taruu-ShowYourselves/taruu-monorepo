/**
 * The boxes keyed by a face, read off the laid tree (docs/RTD_ANIMATION.md
 * §4): each box that declares a presence, its section, its poses scaled
 * from CSS px by the zoom, and the paper of the surface it sits on. Pure.
 */

import type { PressColor } from '@sync/design-tokens';
import { metaOf, presenceOf } from '../components';
import type { FaceBox } from '../engine/motion/presence';
import type { Laid } from '../layout';
import { PAPERS, type Surface } from '../tokens';

export interface Faces {
  readonly boxes: readonly FaceBox[];
  /** Each box's paper: what shows where nothing is printed under it. */
  readonly papers: ReadonlyMap<string, PressColor>;
}

export const NO_FACES: Faces = { boxes: [], papers: new Map() };

/** Every box keyed by a face under `laid`, in paint order. */
export function facesOf(laid: Laid, zoom: number): Faces {
  const boxes: FaceBox[] = [];
  const papers = new Map<string, PressColor>();
  const visit = (box: Laid, surface: Surface, section: string | undefined) => {
    const meta = metaOf(box.element);
    const isSection = meta?.role === 'section';
    const within = isSection ? meta.surface : surface;
    const inSection = isSection ? box.element.id : section;
    const presence = presenceOf(box.element);
    const { id } = box.element;
    if (presence && id !== undefined && inSection !== undefined) {
      boxes.push({
        id,
        section: inSection,
        face: presence.face,
        body: box.rect,
        exit: { opacity: presence.exit.opacity, y: presence.exit.yCss * zoom },
        enter: { opacity: presence.enter.opacity, y: presence.enter.yCss * zoom },
        ms: presence.ms,
      });
      papers.set(id, PAPERS[within]);
    }
    for (const child of box.children) visit(child, within, inSection);
  };
  visit(laid, 'paper', undefined);
  return { boxes, papers };
}

/** The face ids within a section: what its before frames leave unprinted beside an entrance's rows. */
export const faceIdsOf = (faces: Faces, section: string): readonly string[] =>
  faces.boxes.filter((box) => box.section === section).map(({ id }) => id);

/** A box moved down by `dy`, as its section moved in a recompose. */
export const shiftBody = (box: FaceBox, dy: number): FaceBox =>
  dy === 0 ? box : { ...box, body: { ...box.body, y: box.body.y + dy } };
