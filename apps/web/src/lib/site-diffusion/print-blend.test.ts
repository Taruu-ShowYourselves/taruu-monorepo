import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf, float32Of } from './__fixtures__/decode';
import type { MarkBox } from './ink-map';
import { rasteriseMarks } from './ink-raster';
import { warpOf } from './model-warp';
import {
  blendCpu,
  blendLayersCpu,
  BUCKET_BITS,
  caseMovesOf,
  COARSE,
  CONTRAST_PARTNERS,
  EDGES,
  encodeGrid,
  GRID_BITS,
  GRID_ONE,
  groundMoveOf,
  GROUND_ROOT,
  KEEP_STEPS,
  keepTableOf,
  LIN,
  lumaOf,
  moveMapOf,
  movedByte,
  paperPrintOf,
  reachOf,
  type GroundTones,
  type PlacedLayer,
  type Rgb,
} from './print-blend';
import {
  ENCODE_EDGES,
  encodeLinear,
  labOf,
  RGB_TO_XYZ,
  SRGB_LINEAR,
  TO_WHITE,
  WHITE,
  XYZ_TO_RGB,
} from './print-lab';

const differing = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from(a).filter((value, index) => value !== b[index]).length;

type Blend = (typeof goldens.blends)[number];

const domOf = (golden: Blend) =>
  'domMarks' in golden
    ? rasteriseMarks(golden.domMarks as MarkBox[], golden.width, golden.height)
    : null;

interface Move {
  readonly page: number[];
  readonly material: number[];
  readonly printed: number[];
  readonly keep: number[];
}

/** Each ground's move the service printed with (phases F and G); none without a paper. */
const movesOf = (golden: Blend): [number, Move][] =>
  'moves' in golden
    ? Object.entries(golden.moves as Record<string, Move>).map(([ground, move]) => [
        Number(ground),
        move,
      ])
    : [];

/** Each ground's tones, as the service measured them. */
const tonesOf = (golden: Blend): Map<number, GroundTones> =>
  new Map(
    movesOf(golden).map(([ground, move]) => [
      ground,
      { page: move.page as unknown as Rgb, material: move.material as unknown as Rgb },
    ])
  );

/** The golden's ground plane and tones; null without a paper. */
const groundsOf = (golden: Blend) =>
  'ground' in golden ? { plane: bytesOf(golden.ground as string), tones: tonesOf(golden) } : null;

/** The root ground's tones: every case's frame has one. */
const rootOf = (golden: Blend) => tonesOf(golden).get(GROUND_ROOT) as GroundTones;

const printOf = (golden: Blend) =>
  blendCpu({
    page: bytesOf(golden.page),
    width: golden.width,
    height: golden.height,
    model: bytesOf(golden.model),
    modelWidth: golden.modelWidth,
    modelHeight: golden.modelHeight,
    paper: golden.paper ? (golden.paper as unknown as Rgb) : null,
    keepLuma: golden.keepLuma,
    keepChroma: golden.keepChroma,
    chromaHeadroom: golden.chromaHeadroom,
    domMarks: domOf(golden),
    grounds: groundsOf(golden),
  });

/** A golden's page and model as the device prints them: the frame covers `visible`. */
const layeredOf = (
  golden: Blend,
  visible: { x: number; y: number; width: number; height: number },
  place: (layer: 'current' | 'previous') => { scrollY: number } | null,
  mix = 1
) => {
  const size = { width: golden.modelWidth, height: golden.modelHeight };
  const grounds = groundsOf(golden);
  const materials = new Map(
    Array.from(grounds?.tones ?? [], ([ground, tones]) => [ground, tones.material] as const)
  );
  const layer = (which: 'current' | 'previous'): PlacedLayer | null => {
    const placed = place(which);
    if (!placed) return null;
    const warp = warpOf(
      { visible, scroll: { x: 0, y: 0 }, anchors: [] },
      { scroll: { x: 0, y: placed.scrollY }, anchors: [] },
      size
    );
    return warp ? { model: { rgb: bytesOf(golden.model), size }, warp, materials } : null;
  };
  return blendLayersCpu({
    page: bytesOf(golden.page),
    width: golden.width,
    height: golden.height,
    paper: golden.paper ? (golden.paper as unknown as Rgb) : null,
    keepLuma: golden.keepLuma,
    keepChroma: golden.keepChroma,
    chromaHeadroom: golden.chromaHeadroom,
    domMarks: domOf(golden),
    grounds: grounds && {
      plane: grounds.plane,
      page: new Map(Array.from(grounds.tones, ([ground, tones]) => [ground, tones.page] as const)),
    },
    visible,
    current: layer('current'),
    previous: layer('previous'),
    mix,
  });
};

describe('the blend contract (print contracts 3-5)', () => {
  it('holds the service’s Lab constants, encode edges and contrast partners', () => {
    expect(differing(RGB_TO_XYZ.flat(), float32Of(goldens.lab.rgbToXyz))).toBe(0);
    expect(differing(XYZ_TO_RGB.flat(), float32Of(goldens.lab.xyzToRgb))).toBe(0);
    expect(differing(WHITE, float32Of(goldens.lab.white))).toBe(0);
    expect(differing(TO_WHITE, float32Of(goldens.lab.toWhite))).toBe(0);
    expect(differing(ENCODE_EDGES, float32Of(goldens.encodeEdges))).toBe(0);
    expect(Array.from(CONTRAST_PARTNERS)).toEqual(goldens.contrastPartners);
  });

  it('encodes every byte of the linear table back to itself', () => {
    expect(Array.from(SRGB_LINEAR, encodeLinear)).toEqual(Array.from({ length: 256 }, (_, b) => b));
  });

  it('reaches half a model pixel for the core and one whole one for the feather', () => {
    expect(reachOf({ width: 1600, height: 900 }, { width: 256, height: 144 })).toEqual({
      rx: 4,
      ry: 4,
      fx: 7,
      fy: 7,
    });
  });
});

describe('blendCpu against the service', () => {
  it.each(goldens.blends.map((golden) => [golden.name, golden] as const))(
    '%s: masks and weights exact, RGB within one byte',
    (_, golden) => {
      const planes = printOf(golden);
      expect(differing(planes.generated, bytesOf(golden.generated))).toBe(0);
      expect(differing(planes.marks, bytesOf(golden.marks))).toBe(0);
      expect(differing(planes.core, bytesOf(golden.core))).toBe(0);
      expect(differing(planes.weight, float32Of(golden.weight))).toBe(0);
      const expected = bytesOf(golden.rgb);
      const worst = Math.max(
        ...Array.from(planes.rgb, (value, index) => Math.abs(value - expected[index]))
      );
      expect(worst).toBeLessThanOrEqual(1);
      // The page as kept is the service's, byte for byte, and the core prints it.
      expect(differing(planes.kept, bytesOf(golden.kept))).toBe(0);
      planes.core.forEach((inCore, i) => {
        if (inCore)
          expect(planes.rgb.subarray(i * 3, i * 3 + 3)).toEqual(
            planes.kept.subarray(i * 3, i * 3 + 3)
          );
      });
    }
  );

  it.each(
    goldens.blends
      .filter((golden) => 'moves' in golden)
      .map((golden) => [golden.name, golden] as const)
  )('%s: each ground’s held print and every luma’s share are the service’s', (_, golden) => {
    const plane = bytesOf(golden.ground as string);
    const page = bytesOf(golden.page);
    const planes = printOf(golden);
    for (const [ground, expected] of movesOf(golden)) {
      const tone = expected.page as unknown as Rgb;
      const printed = paperPrintOf(
        labOf(...(expected.material as unknown as Rgb)),
        tone,
        golden,
        1
      );
      const move = groundMoveOf(tone, printed);
      expect(move.printed).toEqual(expected.printed);
      expect(Array.from(move.keep)).toEqual(expected.keep);
      // Ink of the ground that takes no share keeps every byte.
      plane.forEach((own, i) => {
        const at = i * 3;
        if (own === ground && move.keep[lumaOf(page[at], page[at + 1], page[at + 2])] === 0)
          expect(planes.kept.subarray(at, at + 3)).toEqual(page.subarray(at, at + 3));
      });
    }
  });

  it('matches the service’s RGB exactly on every case', () => {
    const off = goldens.blends.map((golden) => differing(printOf(golden).rgb, bytesOf(golden.rgb)));
    expect(off).toEqual(goldens.blends.map(() => 0));
  });
});

/** Every share's bytes of one move, channel-major (3, 257, 256): the service's digest's order. */
const moveTableOf = (map: Int32Array): Uint8Array => {
  const table = new Uint8Array(3 * (KEEP_STEPS + 1) * 256);
  for (let channel = 0; channel < 3; channel += 1)
    for (let share = 0; share <= KEEP_STEPS; share += 1)
      for (let byte = 0; byte < 256; byte += 1)
        table[(channel * (KEEP_STEPS + 1) + share) * 256 + byte] = movedByte(
          byte,
          channel,
          share,
          map
        );
  return table;
};

const int32Of = (b64: string): Int32Array => {
  const bytes = bytesOf(b64);
  return new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
};

describe('the move on the grid (phase G)', () => {
  it('holds the service’s grid, and counts every grid value’s edges in two lookups', () => {
    expect(GRID_BITS).toBe(goldens.grid.bits);
    expect(BUCKET_BITS).toBe(goldens.grid.bucketBits);
    expect(differing(LIN, int32Of(goldens.grid.lin))).toBe(0);
    expect(differing(EDGES, int32Of(goldens.grid.edges))).toBe(0);
    expect(differing(COARSE, int32Of(goldens.grid.coarse))).toBe(0);
    expect(Array.from(LIN, encodeGrid)).toEqual(Array.from({ length: 256 }, (_, b) => b));
    let edges = 0;
    for (let value = 0; value <= GRID_ONE; value += 1) {
      while (edges < EDGES.length && EDGES[edges] < value) edges += 1;
      if (encodeGrid(value) !== edges) throw new Error(`grid value ${value}`);
    }
  });

  it.each(goldens.moves.map((golden) => [golden.paper.join(','), golden] as const))(
    'paper %s: shares, map and every share’s bytes are the service’s',
    (_, golden) => {
      const paper = golden.paper as unknown as Rgb;
      const printed = golden.printed as unknown as Rgb;
      expect(Array.from(keepTableOf(paper, printed))).toEqual(golden.keep);
      const map = moveMapOf(paper, printed);
      expect(differing(map, int32Of(golden.map))).toBe(0);
      const table = moveTableOf(map);
      for (const [share, row] of Object.entries(golden.rows)) {
        const expected = bytesOf(row);
        for (let channel = 0; channel < 3; channel += 1) {
          const at = (channel * (KEEP_STEPS + 1) + Number(share)) * 256;
          const want = expected.subarray(channel * 256, channel * 256 + 256);
          expect(differing(table.subarray(at, at + 256), want)).toBe(0);
        }
      }
      expect(createHash('sha256').update(table).digest('hex')).toBe(golden.sha256);
    }
  );

  it('keeps the page at no share and lands the paper on its print at the whole one', () => {
    const paper: Rgb = [247, 246, 242];
    const printed: Rgb = [144, 164, 131];
    const map = moveMapOf(paper, printed);
    for (let channel = 0; channel < 3; channel += 1)
      for (let byte = 0; byte < 256; byte += 1) expect(movedByte(byte, channel, 0, map)).toBe(byte);
    expect([0, 1, 2].map((channel) => movedByte(paper[channel], channel, KEEP_STEPS, map))).toEqual(
      printed
    );
  });
});

describe('blendLayersCpu (phase D)', () => {
  const still = () => ({ scrollY: 0 });

  it.each(goldens.blends.map((golden) => [golden.name, golden] as const))(
    '%s: an identity warp prints phase C exactly - keep is the core',
    (_, golden) => {
      const visible = {
        x: 0,
        y: 0,
        width: golden.width,
        height: golden.height,
      };
      const layered = layeredOf(golden, visible, (which) => (which === 'current' ? still() : null));
      expect(differing(layered.rgb, bytesOf(golden.rgb))).toBe(0);
      expect(differing(layered.kept, bytesOf(golden.kept))).toBe(0);
      expect(differing(layered.keep[0], bytesOf(golden.core))).toBe(0);
    }
  );

  const golden = goldens.blends.find((entry) => entry.name === 'blend-press') as Blend;
  const visible = { x: 0, y: 0, width: golden.width, height: golden.height };
  const reach = reachOf(golden, {
    width: golden.modelWidth,
    height: golden.modelHeight,
  });
  const page = bytesOf(golden.page);
  const row = golden.width >> 1;
  // Scrolled down 12 px since the texture's frame: its last 12 rows show nothing.
  const scrolled = layeredOf(golden, visible, (which) =>
    which === 'current' ? { scrollY: 12 } : null
  );
  const edge = golden.height - 12;

  it('prints the page where no layer maps, and keeps the feather beside it', () => {
    for (let y = edge; y < golden.height; y += 1) {
      const i = y * golden.width + row;
      expect(scrolled.unmapped[0][i]).toBe(1);
      expect(Array.from(scrolled.rgb.subarray(i * 3, i * 3 + 3))).toEqual(
        Array.from(page.subarray(i * 3, i * 3 + 3))
      );
    }
    for (let y = edge - reach.fy; y < edge; y += 1)
      expect(scrolled.keep[0][y * golden.width + row]).toBe(1);
  });

  it('switches a layer on and off with the crossfade, never jumping at its ends', () => {
    const current = (which: 'current' | 'previous') =>
      which === 'current' ? { scrollY: 12 } : still();
    const alone = layeredOf(golden, visible, (which) =>
      which === 'current' ? { scrollY: 12 } : null
    );
    const previousAlone = layeredOf(golden, visible, (which) =>
      which === 'current' ? still() : null
    );
    expect(differing(layeredOf(golden, visible, current, 1).rgb, alone.rgb)).toBe(0);
    expect(differing(layeredOf(golden, visible, current, 0).rgb, previousAlone.rgb)).toBe(0);
  });

  it('fades a kept paper to the page’s own toward a hole, as the material fades (phase F)', () => {
    const paper = golden.paper as unknown as Rgb;
    const blank = Array.from({ length: golden.width * golden.height }, (_, i) => i).filter((i) =>
      page.subarray(i * 3, i * 3 + 3).every((value, channel) => value === paper[channel])
    );
    const root = rootOf(golden);
    const printed = caseMovesOf([root.material, null], 1, root.page, golden)[0]?.printed as Rgb;
    const at = (i: number) => Array.from(scrolled.kept.subarray(i * 3, i * 3 + 3));
    // Far from the hole blank paper is kept as its print; in the hole, as the page.
    const far = blank.filter(
      (i) => scrolled.near[0][i] === 0 && Math.floor(i / golden.width) < edge - 2 * reach.fy
    );
    const hole = blank.filter((i) => scrolled.unmapped[0][i] === 1);
    expect(far.length).toBeGreaterThan(0);
    expect(hole.length).toBeGreaterThan(0);
    far.forEach((i) => expect(at(i)).toEqual(printed));
    hole.forEach((i) => expect(at(i)).toEqual(Array.from(paper)));
    // Between, down one column of blank paper, it moves toward the page in order.
    const column = blank
      .filter((i) => i % golden.width === row && Math.floor(i / golden.width) < edge)
      .map((i) => lumaOf(...(at(i) as unknown as Rgb)));
    column.slice(1).forEach((luma, k) => expect(luma).toBeGreaterThanOrEqual(column[k]));
  });

  it('keeps the paper at the crossfade’s mix of the two tones (phase F)', () => {
    const paper = golden.paper as unknown as Rgb;
    const other: Rgb = [70, 40, 120];
    const root = rootOf(golden);
    const plane = bytesOf(golden.ground as string);
    const placed = (tone: Rgb) => ({
      model: {
        rgb: bytesOf(golden.model),
        size: { width: golden.modelWidth, height: golden.modelHeight },
      },
      warp: warpOf(
        { visible, scroll: { x: 0, y: 0 }, anchors: [] },
        { scroll: { x: 0, y: 0 }, anchors: [] },
        { width: golden.modelWidth, height: golden.modelHeight }
      ) as NonNullable<ReturnType<typeof warpOf>>,
      materials: new Map([[GROUND_ROOT, tone]]),
    });
    const tone = root.material;
    const halfway = blendLayersCpu({
      page,
      width: golden.width,
      height: golden.height,
      paper,
      keepLuma: golden.keepLuma,
      keepChroma: golden.keepChroma,
      chromaHeadroom: golden.chromaHeadroom,
      grounds: { plane, page: new Map([[GROUND_ROOT, root.page]]) },
      visible,
      current: placed(tone),
      previous: placed(other),
      mix: 0.5,
    });
    const both = caseMovesOf([tone, other], 0.5, root.page, golden)[2]?.printed as Rgb;
    const blank = Array.from({ length: golden.width * golden.height }, (_, i) => i).find(
      (i) =>
        halfway.core[i] === 1 &&
        page.subarray(i * 3, i * 3 + 3).every((value, channel) => value === paper[channel])
    ) as number;
    expect(Array.from(halfway.rgb.subarray(blank * 3, blank * 3 + 3))).toEqual(both);
    expect(both).not.toEqual(caseMovesOf([tone, other], 1, root.page, golden)[0]?.printed);
  });
});
