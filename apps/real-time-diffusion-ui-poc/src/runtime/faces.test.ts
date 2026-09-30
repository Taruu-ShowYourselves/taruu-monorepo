import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { theme } from '../components';
import { layout } from '../layout';
import { NO_DESKS } from '../pages/desks';
import { homePage } from '../pages/home';
import { NO_FIELD } from '../pages/intro';
import { tableMeasurer } from '../text';
import { facesOf, faceIdsOf, shiftBody } from './faces';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});

describe('faces', () => {
  it("reads the locality desk's faces within its section, their poses in model px, on its paper", () => {
    const t = theme('he', 0.7);
    const { zoom } = t;
    const page = homePage(
      t,
      { width: 1536, height: 960 },
      { locale: 'he', desks: NO_DESKS, field: NO_FIELD, mandate: [], version: null }
    );
    const laid = layout(page.root, { width: 1536, direction: 'rtl' }, yoga, measurer);
    const faces = facesOf(laid, zoom);
    expect(faces.boxes.map(({ id }) => id)).toEqual(['locality:story', 'locality:face']);
    for (const box of faces.boxes) {
      expect(box.face).toBe('ask');
      expect(box.exit).toEqual({ opacity: 0, y: -6 * zoom });
      expect(box.enter).toEqual({ opacity: 0, y: 6 * zoom });
      expect(box.body.width).toBeGreaterThan(0);
      expect(faces.papers.get(box.id)).toBeDefined();
    }
    const [story] = faces.boxes;
    if (!story) throw new Error('no face');
    expect(faceIdsOf(faces, story.section)).toEqual(['locality:story', 'locality:face']);
    expect(faceIdsOf(faces, 'elsewhere')).toEqual([]);
    expect(shiftBody(story, 40).body.y).toBe(story.body.y + 40);
    expect(shiftBody(story, 0)).toBe(story);
  });
});
