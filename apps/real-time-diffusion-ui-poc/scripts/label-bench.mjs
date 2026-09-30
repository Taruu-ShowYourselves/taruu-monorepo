/**
 * The labels bench (docs/RTD_ANIMATION.md §4): does the model paint each
 * shimmering stroke's ink nearer its own group's strokes than any other's,
 * so a label - the group of the nearest stroke - times the ink the stroke
 * put there? The shader reads a label only where the pixel stands off its
 * paper, so a pixel counts by the fade gate's weight there.
 *
 * The population is the opening's: the page's own labelled glyphs, as the
 * fades draw them (`__rtd.fades.labels`), and the dots, the hatch and the
 * tally laid in each of their boxes at a sweep of readings. Each glyph is
 * painted where the page lays it - its guide drawn as the guide draws it,
 * with the page's own request's style, palette and control, at its document
 * offset with a margin of paper around it - and each stroke painted there
 * alone: what the gate gives that painting inside the glyph's box is the
 * stroke's ink. Holds when every stroke puts at least SHARE of its ink
 * nearer its own group, its ink where it crosses another group's stroke
 * aside (there the nearest one's phase stands for both). In context -
 * the whole glyph against it without the stroke - the model repaints the
 * rest about as much one way as the other, so that measure is reported
 * beside it and judges nothing.
 *
 *   ZERO_DOM_DIFFUSION_URL=ws://127.0.0.1:8790/ws node scripts/label-bench.mjs
 *
 * VALUES: the readings each kind is laid at, `,`-separated - an instrument
 *   fills by a reading over its decade, so the default sweeps the mantissa.
 * CONTEXT=1: also measure each stroke in context.
 * MARGIN: the paper painted around a glyph, model px.
 */

import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { capture, service } from './service.mjs';

const VALUES = (process.env.VALUES ?? '6,15,25,35,45,55,65,75,85,95').split(',').map(Number);
const MARGIN = Number(process.env.MARGIN ?? 64);
const SHARE = 0.95;
const KINDS = ['dots', 'hatch', 'tally'];

// The arm's own geometry, limits and inks, bundled from its source.
const out = join(await mkdtemp(join(tmpdir(), 'label-bench-')), 'arm.mjs');
await build({
  stdin: {
    contents: `
      export { labelGlyph } from './src/runtime/labels';
      export { RUNTIME } from './src/runtime/limits';
      export { MODEL } from './src/tokens/model';
      export { GLYPH_INK, PAPER } from './src/paint/contract';
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: out,
  logLevel: 'error',
});
const { labelGlyph, MODEL, RUNTIME, GLYPH_INK, PAPER } = await import(pathToFileURL(out));
const { from: GATE_FROM, to: GATE_TO } = RUNTIME.present.fadeGate;

const { browser, page, workbench, captured, stop } = await capture();
await page.waitForFunction(
  () =>
    (globalThis.__rtd?.fades?.labels?.length ?? 0) > 0 && (globalThis.__rtd?.keyframes ?? 0) > 0,
  null,
  {
    timeout: 180_000,
  }
);
const live = await page.evaluate(() => globalThis.__rtd.fades.labels.map(({ glyph }) => glyph));
const request = captured.find(({ header }) => !header.scene.startsWith('overlay:'));
await stop();
if (!request) throw new Error('the page asked for no surface frame');
const { header } = request;
const paper = [1, 3, 5].map((at) => parseInt(header.palette.paper.slice(at, at + 2), 16));

// The glyphs: the page's own, then each kind at each reading in each of their boxes.
const pad = MODEL.grid;
const glyphs = [
  ...live.map((glyph, index) => ({ name: `page#${index}`, glyph })),
  ...live.flatMap(({ box }) => {
    const rect = {
      x: box.x + pad,
      y: box.y + pad,
      width: box.width - 2 * pad,
      height: box.height - 2 * pad,
    };
    const seen = new Set();
    return KINDS.flatMap((kind) =>
      VALUES.flatMap((value) => {
        const glyph = labelGlyph(kind, value, rect, box);
        const key = `${kind}@${box.x},${box.y}:${JSON.stringify(glyph.strokes)}`;
        if (seen.has(key) || glyph.strokes.length < 2) return [];
        seen.add(key);
        return [{ name: `${kind} ${value} @${Math.round(box.x)},${Math.round(box.y)}`, glyph }];
      })
    );
  }),
];

/** A stroke's distance to a point, as the label map's raster measures it. */
const distance = (stroke, x, y) => {
  if (stroke.shape === 'circle') {
    const out = Math.hypot(x - stroke.cx, y - stroke.cy) - stroke.r;
    return Math.max(0, (stroke.filled ? out : Math.abs(out)) - stroke.half);
  }
  const [ax, ay, bx, by] = [stroke.x1, stroke.y1, stroke.x2, stroke.y2];
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.min(
    1,
    Math.max(0, ((x - ax) * dx + (y - ay) * dy) / Math.max(dx * dx + dy * dy, 1e-6))
  );
  return Math.max(0, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) - stroke.half);
};
const nearest = (strokes, x, y) =>
  strokes.reduce(
    (best, stroke, index) => {
      const d = distance(stroke, x, y);
      return d < best.d ? { d, index } : best;
    },
    { d: Infinity, index: -1 }
  ).index;

/** The guide of `strokes` over `frame`, as the guide draws a shimmering instrument: a PNG. */
const guideOf = (strokes, frame) =>
  workbench.evaluate(
    async ({ strokes, frame, paper, ink }) => {
      const canvas = new OffscreenCanvas(frame.width, frame.height);
      const context = canvas.getContext('2d');
      context.fillStyle = paper;
      context.fillRect(0, 0, frame.width, frame.height);
      context.globalCompositeOperation = 'multiply';
      context.translate(-frame.x, -frame.y);
      context.lineJoin = 'miter';
      context.fillStyle = ink;
      context.strokeStyle = ink;
      for (const stroke of strokes) {
        context.beginPath();
        if (stroke.shape === 'circle') {
          context.arc(stroke.cx, stroke.cy, stroke.r, 0, Math.PI * 2);
          if (stroke.filled) {
            context.fill();
            continue;
          }
        } else {
          context.moveTo(stroke.x1, stroke.y1);
          context.lineTo(stroke.x2, stroke.y2);
        }
        context.lineWidth = stroke.half * 2;
        context.stroke();
      }
      const bytes = new Uint8Array(
        await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()
      );
      let text = '';
      for (const byte of bytes) text += String.fromCharCode(byte);
      return btoa(text);
    },
    { strokes, frame, paper: PAPER, ink: GLYPH_INK }
  );

/** The gate's weight at each pixel of a painted frame: how far the fade acts there. */
const gateOf = (jpeg, frame) =>
  workbench.evaluate(
    async ({ data, frame, paper, from, to }) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/jpeg;base64,${data}`)).blob()
      );
      const canvas = new OffscreenCanvas(frame.width, frame.height);
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const { data: rgba } = context.getImageData(0, 0, frame.width, frame.height);
      const gate = new Array(frame.width * frame.height);
      for (let i = 0; i < gate.length; i += 1) {
        const off = Math.max(...[0, 1, 2].map((c) => Math.abs(rgba[i * 4 + c] - paper[c])));
        const t = Math.min(1, Math.max(0, (off - from) / (to - from)));
        gate[i] = t * t * (3 - 2 * t);
      }
      return gate;
    },
    { data: jpeg.toString('base64'), frame, paper, from: GATE_FROM, to: GATE_TO }
  );

const { ask, close } = await service();
const snap = (v) => Math.floor(v / pad) * pad;
/** Stray ink - ink nearer another group's stroke - by its distance from its own stroke, px. */
const BINS = [0, 1, 2, 4, Infinity];
const tallyOf = () => ({
  own: 0,
  all: 0,
  worst: 1,
  failing: [],
  stray: BINS.slice(1).map(() => 0),
  away: 0,
  crossing: 0,
});
/** A pixel this near a stroke of another group that its stroke crosses lies at the crossing, px. */
const CROSSING = 1;
// In context, a stroke's ink is what the whole painting has beyond the one
// without it; alone, what a painting of it alone has. `away` is the context's
// ink the other way - the whole painting's less than without the stroke -
// the model's repainting of the rest when one stroke goes.
const CONTEXT = process.env.CONTEXT === '1';
const ways = CONTEXT ? { context: tallyOf(), alone: tallyOf() } : { alone: tallyOf() };
const count = (way, name, index, stroke, strokes, pixels, meet, inkAt) => {
  let own = 0;
  let all = 0;
  for (const { i, label, x, y, d } of pixels) {
    const ink = inkAt(i);
    if (ink <= 0) continue;
    // Where it crosses a stroke of another group, the nearest one's phase
    // stands for both, as the spec has it: those pixels judge no placement.
    if (
      strokes.some((other, k) => meet[index][k] && other.group !== stroke.group && d[k] < CROSSING)
    ) {
      way.crossing += ink;
      continue;
    }
    all += ink;
    if (label === stroke.group) own += ink;
    else {
      const d = distance(stroke, x, y);
      way.stray[BINS.findIndex((from, k) => d >= from && d < BINS[k + 1])] += ink;
    }
  }
  way.own += own;
  way.all += all;
  if (all <= 0) return null;
  const share = own / all;
  way.worst = Math.min(way.worst, share);
  if (share < SHARE)
    way.failing.push(
      `${name} stroke ${index} (group ${stroke.group}): ${share.toFixed(3)} of ${all.toFixed(1)}`
    );
  return share;
};
for (const { name, glyph } of glyphs) {
  const { box, strokes } = glyph;
  const x = Math.max(0, snap(box.x - MARGIN));
  const y = Math.max(0, snap(box.y - MARGIN));
  const frame = {
    x,
    y,
    width: Math.ceil((box.x + box.width + MARGIN - x) / pad) * pad,
    height: Math.ceil((box.y + box.height + MARGIN - y) / pad) * pad,
  };
  const paint = async (kept) => {
    const png = Buffer.from(await guideOf(kept, frame), 'base64');
    const { jpeg } = await ask(
      {
        ...header,
        size: [frame.width, frame.height],
        offset: [frame.x, frame.y],
        scene: `label-bench:${name}`,
      },
      png
    );
    return gateOf(jpeg, frame);
  };
  const whole = CONTEXT ? await paint(strokes) : null;
  // Each pixel of the glyph's box: its centre in the document, its label.
  const pixels = [];
  for (let row = Math.ceil(box.y); row < box.y + box.height; row += 1)
    for (let column = Math.ceil(box.x); column < box.x + box.width; column += 1) {
      const i = (row - frame.y) * frame.width + (column - frame.x);
      const [cx, cy] = [column + 0.5, row + 0.5];
      const d = strokes.map((stroke) => distance(stroke, cx, cy));
      pixels.push({ i, x: cx, y: cy, d, label: strokes[nearest(strokes, cx, cy)].group });
    }
  // Strokes that cross or touch: some pixel lies on both.
  const meet = strokes.map((_, a) =>
    strokes.map((__, b) => a !== b && pixels.some(({ d }) => d[a] === 0 && d[b] === 0))
  );
  const least = { context: 1, alone: 1 };
  for (const [index, stroke] of strokes.entries()) {
    if (whole && ways.context) {
      const without = await paint(strokes.filter((_, k) => k !== index));
      for (const { i } of pixels) ways.context.away += Math.max(0, without[i] - whole[i]);
      const inContext = count(ways.context, name, index, stroke, strokes, pixels, meet, (i) =>
        Math.max(0, whole[i] - without[i])
      );
      if (inContext !== null) least.context = Math.min(least.context, inContext);
    }
    const alone = await paint([stroke]);
    const byItself = count(ways.alone, name, index, stroke, strokes, pixels, meet, (i) => alone[i]);
    if (byItself !== null) least.alone = Math.min(least.alone, byItself);
  }
  console.log(
    `${name}: ${strokes.length} strokes; least own share alone ${least.alone.toFixed(3)}` +
      (CONTEXT ? `, in context ${least.context.toFixed(3)}` : '')
  );
}
close();
await browser.close();
for (const [way, tally] of Object.entries(ways)) {
  const stray = tally.all - tally.own;
  const bins = tally.stray
    .map(
      (ink, k) =>
        `[${BINS[k]}, ${BINS[k + 1]}) ${((100 * ink) / Math.max(stray, 1e-9)).toFixed(0)}%`
    )
    .join('  ');
  console.log(
    `\n${way}: pooled own share ${(tally.own / tally.all).toFixed(4)}; least stroke ${tally.worst.toFixed(3)}; stray ink by distance from its stroke ${bins}; at crossings ${(tally.crossing / (tally.all + tally.crossing)).toFixed(3)} of the ink` +
      (way === 'context'
        ? `; ink the other way ${(tally.away / tally.all).toFixed(3)} of the added`
        : '')
  );
  console.log(
    tally.failing.length
      ? `${tally.failing.length} strokes under ${SHARE}:\n  ${tally.failing.join('\n  ')}`
      : `every stroke at or above ${SHARE}`
  );
}
// Alone, a stroke's ink is its own; in context the rest repaints about as
// much one way as the other, so only the stroke alone judges its placement.
process.exitCode = ways.alone.failing.length ? 1 : 0;
