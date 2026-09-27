import { describe, expect, it } from 'vitest';
import { fading, isWanted, landed, nextSlot, noLayers, shownLayers, staled } from './model-layers';
import { SITE_DIFFUSION } from './params';

const size = { width: 256, height: 144 };
const texture = (revision: number, pixelsAt: number, landedAt: number) => ({
  revision,
  pose: `pose ${revision}`,
  size,
  pixelsAt,
  landedAt,
});

describe('model layers', () => {
  it('prints nothing from the model before a texture lands', () => {
    expect(shownLayers(noLayers<string>(), 0)).toBeNull();
  });

  it('alternates slots, fading each texture in over the last', () => {
    const first = landed(noLayers<string>(), texture(1, 0, 50), true);
    expect(first.current?.slot).toBe(0);
    expect(first.previous).toBeNull();
    expect(nextSlot(first)).toBe(1);

    const second = landed(first, texture(2, 60, 110), true);
    expect(second.current?.slot).toBe(1);
    expect(second.previous?.revision).toBe(1);

    const halfway = shownLayers(second, 110 + SITE_DIFFUSION.crossfadeMs / 2);
    expect(halfway?.mix).toBeCloseTo(0.5);
    expect(halfway?.previous?.revision).toBe(1);

    const done = shownLayers(second, 110 + SITE_DIFFUSION.crossfadeMs);
    expect(done).toEqual({ current: second.current, previous: null, mix: 1 });
  });

  it('is fading only while an outgoing layer still shows', () => {
    const first = landed(noLayers<string>(), texture(1, 0, 50), true);
    expect(fading(first, 50)).toBe(false);
    const second = landed(first, texture(2, 60, 110), true);
    expect(fading(second, 110)).toBe(true);
    expect(fading(second, 110 + SITE_DIFFUSION.crossfadeMs)).toBe(false);
    expect(fading(landed(first, texture(2, 60, 110), false), 110)).toBe(false);
  });

  it('cuts without fading when asked, and shows the first texture at once', () => {
    const first = landed(noLayers<string>(), texture(1, 0, 50), true);
    expect(shownLayers(first, 50)?.mix).toBe(1);
    const cut = landed(first, texture(2, 60, 110), false);
    expect(cut.previous).toBeNull();
    expect(shownLayers(cut, 110)?.mix).toBe(1);
  });

  it('drops a texture older than the age limit', () => {
    const layers = landed(noLayers<string>(), texture(1, 0, 50), true);
    expect(shownLayers(layers, SITE_DIFFUSION.textureMaxAgeMs - 1)).not.toBeNull();
    expect(shownLayers(layers, SITE_DIFFUSION.textureMaxAgeMs)).toBeNull();
  });

  it('forgets every layer when the layout changes, and refuses textures of the old one', () => {
    const layers = staled<string>(100);
    expect(shownLayers(layers, 120)).toBeNull();
    expect(isWanted(layers, 5, 100)).toBe(false);
    expect(isWanted(layers, 5, 101)).toBe(true);
    const shown = landed(layers, texture(5, 101, 150), true);
    expect(isWanted(shown, 5, 160)).toBe(false);
    expect(isWanted(shown, 6, 160)).toBe(true);
  });
});
