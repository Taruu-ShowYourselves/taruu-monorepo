import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf } from './__fixtures__/decode';
import { upscaleBilinear } from './print-upscale';

const textured = goldens.cases.filter(
  (
    golden
  ): golden is (typeof goldens.cases)[number] & {
    model: string;
    modelWidth: number;
    modelHeight: number;
    generated: string;
  } => 'model' in golden
);

describe('upscaleBilinear against the service (print contract 2)', () => {
  it('has texture cases to check', () => {
    expect(textured.length).toBeGreaterThan(0);
  });

  it.each(textured.map((golden) => [golden.name, golden] as const))(
    '%s: every byte',
    (_, golden) => {
      const out = upscaleBilinear(bytesOf(golden.model), golden.modelWidth, golden.modelHeight, {
        width: golden.width,
        height: golden.height,
      });
      const expected = bytesOf(golden.generated);
      expect(out.length).toBe(expected.length);
      expect(Array.from(out).filter((value, index) => value !== expected[index])).toEqual([]);
    }
  );

  it('keeps an image at its own size', () => {
    const source = Uint8Array.from({ length: 5 * 3 * 3 }, (_, index) => (index * 37) % 256);
    expect(Array.from(upscaleBilinear(source, 5, 3, { width: 5, height: 3 }))).toEqual(
      Array.from(source)
    );
  });
});
