import { describe, expect, it } from 'vitest';
import { CIVIC_CATEGORIES, CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { buildScene } from './build-scene';
import { layoutScene, regionKeys, type RegionKey } from './layout';
import { LAYOUT } from './params';
import { seededRandom } from './seed';
import type { SceneVote, Viewport } from './domain';

const labelOf = (key: RegionKey) =>
  key === 'overflow'
    ? 'נושאים נוספים'
    : key === 'uncategorised'
      ? 'ללא סיווג'
      : CIVIC_CATEGORY_LABELS[key].he;

function sceneVotes(seed: number, count: number, municipality = 'בת ים'): SceneVote[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => ({
    id: `${seed}-${i}`,
    title: `topic ${i}`,
    municipality,
    category:
      random() < 0.05 ? null : CIVIC_CATEGORIES[Math.floor(random() * CIVIC_CATEGORIES.length)],
    heat: Math.floor(random() * 100),
    participants: Math.floor(random() * 50),
    endDate: new Date(Date.UTC(2026, 9, 1 + Math.floor(random() * 30))).toISOString(),
  }));
}

const VIEWPORTS: Viewport[] = [
  { width: 320, height: 560 },
  { width: 390, height: 700 },
  { width: 768, height: 640 },
  { width: 1280, height: 720 },
  { width: 2560, height: 900 },
];

describe('layoutScene', () => {
  it('gives the same layout for the same scene, viewport and labels', () => {
    const scene = buildScene('בת ים', sceneVotes(1, 97));
    for (const viewport of VIEWPORTS) {
      const a = layoutScene(scene, viewport, { direction: 'rtl', labelOf });
      const b = layoutScene(scene, viewport, { direction: 'rtl', labelOf });
      expect(b).toEqual(a);
    }
  });

  it('keeps every region inside the padded field, finite, within radius bounds', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const scene = buildScene('בת ים', sceneVotes(seed, 5 + seed * 7));
      for (const viewport of VIEWPORTS) {
        const layout = layoutScene(scene, viewport, {
          direction: 'rtl',
          labelOf,
        });
        const shorter = Math.min(viewport.width, viewport.height) - LAYOUT.padding * 2;
        expect(layout.clusters).toHaveLength(regionKeys(scene).length);
        for (const region of layout.clusters) {
          expect(Number.isFinite(region.x) && Number.isFinite(region.y)).toBe(true);
          expect(region.x).toBeGreaterThanOrEqual(0);
          expect(region.x).toBeLessThanOrEqual(viewport.width);
          expect(region.y).toBeGreaterThanOrEqual(0);
          expect(region.y).toBeLessThanOrEqual(viewport.height);
          if (!layout.fallback) {
            expect(region.radius).toBeGreaterThanOrEqual(shorter * LAYOUT.radiusMin - 1e-9);
            expect(region.radius).toBeLessThanOrEqual(shorter * LAYOUT.radiusMax + 1e-9);
          }
        }
      }
    }
  });

  it('separates regions and labels on a desktop field', () => {
    const scene = buildScene('בת ים', sceneVotes(7, 120));
    const layout = layoutScene(scene, { width: 1280, height: 720 }, { direction: 'rtl', labelOf });
    const boxes = layout.clusters.map((c) => c.bounds);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const overlapX =
          Math.min(boxes[i].right, boxes[j].right) - Math.max(boxes[i].left, boxes[j].left);
        const overlapY =
          Math.min(boxes[i].bottom, boxes[j].bottom) - Math.max(boxes[i].top, boxes[j].top);
        expect(overlapX <= 0.5 || overlapY <= 0.5).toBe(true);
      }
    }
  });

  it('mirrors the field between RTL and LTR', () => {
    const scene = buildScene('בת ים', sceneVotes(3, 60));
    const viewport = { width: 1280, height: 720 };
    const rtl = layoutScene(scene, viewport, { direction: 'rtl', labelOf });
    const ltr = layoutScene(scene, viewport, { direction: 'ltr', labelOf });
    rtl.clusters.forEach((region, i) => {
      expect(region.x).toBeCloseTo(viewport.width - ltr.clusters[i].x, 6);
      expect(region.y).toBeCloseTo(ltr.clusters[i].y, 6);
    });
  });

  it('keeps a group anchored to the same angle when other groups come and go', () => {
    const votes = sceneVotes(11, 80);
    const scene = buildScene('בת ים', votes);
    const layout = layoutScene(scene, { width: 1280, height: 720 }, { direction: 'rtl', labelOf });
    const lead = scene.clusters[0].key;
    const trimmed = buildScene(
      'בת ים',
      votes.filter((v) => (v.category ?? 'uncategorised') !== scene.clusters[1].key)
    );
    const after = layoutScene(trimmed, { width: 1280, height: 720 }, { direction: 'rtl', labelOf });
    const angleOf = (l: typeof layout, key: RegionKey) =>
      Math.atan2(
        l.clusters.find((c) => c.key === key)!.y - 360,
        l.clusters.find((c) => c.key === key)!.x - 640
      );
    // Same hemisphere of the field: the group did not jump to the other side.
    expect(Math.cos(angleOf(layout, lead) - angleOf(after, lead))).toBeGreaterThan(0);
  });

  it('moves a surviving region at most maxShift when membership changes', () => {
    const viewport = { width: 1280, height: 720 };
    const votes = sceneVotes(21, 90);
    const before = layoutScene(buildScene('בת ים', votes), viewport, {
      direction: 'rtl',
      labelOf,
    });
    const grown = [...votes, ...sceneVotes(22, 40)];
    const after = layoutScene(buildScene('בת ים', grown), viewport, {
      direction: 'rtl',
      labelOf,
      previous: before,
    });
    for (const region of after.clusters) {
      const prior = before.clusters.find((c) => c.key === region.key);
      if (!prior) continue;
      expect(Math.hypot(region.x - prior.x, region.y - prior.y)).toBeLessThanOrEqual(
        LAYOUT.maxShift + 1e-6
      );
    }
  });

  it('falls back to the stable grid on a field too narrow for the ring', () => {
    const scene = buildScene('בת ים', sceneVotes(5, 40));
    const layout = layoutScene(scene, { width: 240, height: 600 }, { direction: 'rtl', labelOf });
    expect(layout.fallback).toBe(true);
    expect(layout.clusters).toHaveLength(regionKeys(scene).length);
  });

  it('lays out an empty scene as nothing', () => {
    const scene = buildScene('חיפה', []);
    const layout = layoutScene(scene, { width: 1280, height: 720 }, { direction: 'rtl', labelOf });
    expect(layout.clusters).toEqual([]);
  });
});

describe('layoutScene with a hub', () => {
  it('keeps every region and label off the scope hub', () => {
    const hub = { name: 'רעננה', count: '208 נושאים פתוחים' };
    for (let seed = 1; seed <= 20; seed += 1) {
      const scene = buildScene('רעננה', sceneVotes(seed, 60 + seed * 5, 'רעננה'));
      const viewport = { width: 1440, height: 600 };
      const layout = layoutScene(scene, viewport, {
        direction: 'rtl',
        labelOf,
        hub,
      });
      if (layout.fallback) continue;
      const cx = viewport.width / 2;
      const cy = viewport.height / 2;
      for (const region of layout.clusters) {
        const b = region.bounds;
        const coversCentre = b.left < cx && b.right > cx && b.top < cy && b.bottom > cy;
        expect(coversCentre).toBe(false);
      }
    }
  });
});
