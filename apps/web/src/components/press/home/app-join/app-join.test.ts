import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { absoluteHref, BADGE_CLEAR_SPACE, fitOf, STORE_BADGES, type BadgeArt } from './app-join';

/** A badge file's bytes, from the site's public folder. */
const fileOf = (src: string): Buffer =>
  readFileSync(new URL(`../../../../../public${src}`, import.meta.url));

/** A file's own size: an SVG's viewBox, a PNG's header (IHDR width and height). */
const sizeOf = (src: string): { readonly width: number; readonly height: number } => {
  const bytes = fileOf(src);
  if (src.endsWith('.png'))
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(bytes.toString('utf8'));
  if (box === null) throw new Error(`${src}: no viewBox`);
  return { width: Number(box[1]), height: Number(box[2]) };
};

const everyBadge = i18n.locales.flatMap((locale) =>
  STORE_BADGES[locale].map((badge) => ({ locale, ...badge }))
);

describe("the app tile's store badges", () => {
  it('prints both stores in each edition, the App Store first', () => {
    for (const locale of i18n.locales) {
      expect(STORE_BADGES[locale].map((badge) => badge.store)).toEqual(['appStore', 'googlePlay']);
    }
  });

  it("measures each file as it ships, the edition's own artwork", () => {
    for (const { locale, src, width, height } of everyBadge) {
      expect(src).toContain(`-${locale}.`);
      expect(sizeOf(src)).toEqual({ width, height });
    }
  });

  it('sets every visible badge at one height', () => {
    for (const badge of everyBadge) {
      const { scale } = fitOf(badge);
      expect(((badge.height - 2 * badge.inset) / badge.height) * scale).toBeCloseTo(1, 10);
    }
  });

  it('keeps a quarter of the badge clear round each, adding only what the file lacks', () => {
    for (const badge of everyBadge) {
      const { pad } = fitOf(badge);
      const carried = badge.inset / (badge.height - 2 * badge.inset);
      expect(carried + pad).toBeGreaterThanOrEqual(BADGE_CLEAR_SPACE);
      expect(pad).toBeGreaterThanOrEqual(0);
    }
    const bare: BadgeArt = { src: '/x.svg', width: 3, height: 1, inset: 0 };
    expect(fitOf(bare)).toEqual({ scale: 1, pad: BADGE_CLEAR_SPACE });
    const padded: BadgeArt = { src: '/x.png', width: 3, height: 3, inset: 1 };
    expect(fitOf(padded)).toEqual({ scale: 3, pad: 0 });
  });
});

describe("the code's target", () => {
  it("is the edition's download page on the real site", () => {
    expect(absoluteHref('he', 'download')).toBe(`${SITE_URL}/download`);
    expect(absoluteHref('en', 'download')).toBe(`${SITE_URL}/en/download`);
    for (const locale of i18n.locales) {
      expect(new URL(absoluteHref(locale, 'download')).origin).toBe(SITE_URL);
    }
  });
});
