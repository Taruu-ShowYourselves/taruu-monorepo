/**
 * The semantic guide sketch (spec §15.2): everything the reader sees, drawn as
 * black strokes on white at the diffusion model's scale, so the generated
 * frame paints the desk the reader is looking at - not a generic texture.
 *
 * Three layers, all in desk coordinates:
 *   structure - region outlines, the paths to the scope's hub, the selected
 *               region heavier, live activity as an outer ring;
 *   data      - one mark per open topic inside its region, sized by the
 *               topic's heat, and contour rings whose count is the region's
 *               mean heat (a relief map of attention);
 *   chrome    - every DOM element marked `data-guide-chrome`: the hub, the
 *               open panel and its rows, the region labels, the dock.
 *
 * Only structural facts enter: open-topic counts and heat. Participation and
 * anything a ballot carries never do (see the neutrality test). Never text,
 * never numbers - the words stay DOM.
 */

import { DIFFUSION } from './params';
import { TAU, traceOutline } from './outline';
import type { Box, SceneVote, SceneLayout, Viewport } from './domain';
import type { RegionKey } from './layout';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The guide's pixel size for a surface: fixed width, its aspect, 8-px grid. */
export function guideSize(surface: Viewport): Viewport {
  const width = DIFFUSION.guideWidth;
  const raw =
    surface.width > 0 ? (width * surface.height) / surface.width : DIFFUSION.guideMinHeight;
  const clamped = Math.min(DIFFUSION.guideMaxHeight, Math.max(DIFFUSION.guideMinHeight, raw));
  return { width, height: Math.round(clamped / 8) * 8 };
}

/** What a region's data looks like to the sketch: heat only, 0-1. */
export interface RegionData {
  /** Mean heat of the region's open topics. */
  readonly heat: number;
  /** One entry per drawn topic mark, its heat, in desk order. */
  readonly marks: readonly number[];
}

export const EMPTY_REGION: RegionData = { heat: 0, marks: [] };

/** A region's sketch data from its topics. Heat is the only input. */
export function regionData(votes: readonly Pick<SceneVote, 'heat'>[]): RegionData {
  if (votes.length === 0) return EMPTY_REGION;
  const unit = (heat: number) => Math.min(1, Math.max(0, heat / 100));
  const heat = votes.reduce((sum, vote) => sum + unit(vote.heat), 0) / votes.length;
  return {
    heat,
    marks: votes.slice(0, DIFFUSION.marksMax).map((vote) => unit(vote.heat)),
  };
}

/** Contour rings a region carries for its mean heat. */
export function contourCount(heat: number): number {
  return Math.round(Math.min(1, Math.max(0, heat)) * DIFFUSION.contoursMax);
}

/**
 * Where topic mark `index` of `count` sits, as an offset from the region's
 * centre: a sunflower (golden-angle) spiral, so any count fills the disc
 * evenly and a new topic never reshuffles the ones before it.
 */
export function markOffset(
  index: number,
  count: number,
  radius: number,
  turn: number
): { x: number; y: number } {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const r = radius * DIFFUSION.markSpread * Math.sqrt((index + 0.5) / Math.max(1, count));
  const angle = index * golden + turn * TAU;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

export type ChromeKind = 'frame' | 'rule';

/**
 * A piece of interface the sketch outlines (a frame) or underlines (a rule).
 * A frame with `pressure` is also shaded: diagonal hatching, denser the more
 * pressing the story it holds - an engraver's tone, read by the model.
 */
export interface GuideChrome {
  readonly kind: ChromeKind;
  readonly box: Box;
  /** 0-1; absent for interface that holds no story. */
  readonly pressure?: number;
}

/** Hatch lines a frame carries for its pressure. */
export function hatchCount(pressure: number | undefined): number {
  if (pressure === undefined || !Number.isFinite(pressure)) return 0;
  return Math.round(Math.min(1, Math.max(0, pressure)) * DIFFUSION.hatchMax);
}

export const isChromeKind = (value: string | undefined): value is ChromeKind =>
  value === 'frame' || value === 'rule';

export interface GuideState {
  /** The whole desk the guide covers, CSS px. */
  readonly surface: Viewport;
  /** Where the field's top-left sits inside the desk, CSS px. */
  readonly origin: { readonly x: number; readonly y: number };
  readonly layout: SceneLayout;
  readonly outlineOf: (key: RegionKey) => readonly number[];
  /** Per-region radial offset this instant (ambient breathing), field px. */
  readonly breathOf: (key: RegionKey) => number;
  readonly dataOf: (key: RegionKey) => RegionData;
  /** A stable turn (0-1) per region, so its marks keep their places. */
  readonly turnOf: (key: RegionKey) => number;
  readonly selectedKey: RegionKey | null;
  readonly activity: ReadonlyMap<RegionKey, number>;
  readonly chrome: readonly GuideChrome[];
}

/** Draw the guide for `state` onto a context already sized to `size`. */
export function drawGuide(context: Context, size: Viewport, state: GuideState): void {
  const { layout, surface } = state;
  const sx = size.width / Math.max(1, surface.width);
  const sy = size.height / Math.max(1, surface.height);
  // Strokes are specified in guide pixels; the transform is in desk pixels.
  const px = (guidePx: number) => guidePx / sx;

  context.save();
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size.width, size.height);
  context.scale(sx, sy);
  context.strokeStyle = '#000';
  context.fillStyle = '#000';
  context.lineJoin = 'round';
  context.lineCap = 'round';

  context.save();
  context.translate(state.origin.x, state.origin.y);
  const cx = layout.viewport.width / 2;
  const cy = layout.viewport.height / 2;
  context.lineWidth = px(DIFFUSION.strokePath);
  for (const region of layout.clusters) {
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(region.x, region.y);
    context.stroke();
  }

  for (const region of layout.clusters) {
    const outline = state.outlineOf(region.key);
    const breath = state.breathOf(region.key);
    const data = state.dataOf(region.key);
    const selected = state.selectedKey === region.key;

    context.lineWidth = px(selected ? DIFFUSION.strokeSelected : DIFFUSION.strokeRegion);
    traceOutline(context, outline, region.x, region.y, region.radius, breath);
    context.stroke();

    // Relief: rings inside the outline, one per step of mean heat.
    context.lineWidth = px(DIFFUSION.strokeContour);
    const rings = contourCount(data.heat);
    for (let ring = 1; ring <= rings; ring += 1) {
      const inset = 1 - ring * DIFFUSION.contourStep;
      traceOutline(context, outline, region.x, region.y, region.radius * inset, breath * inset);
      context.stroke();
    }

    // One mark per open topic, hotter topics larger.
    const turn = state.turnOf(region.key);
    data.marks.forEach((heat, index) => {
      const at = markOffset(index, data.marks.length, region.radius, turn);
      const r = px(DIFFUSION.markMinPx + heat * (DIFFUSION.markMaxPx - DIFFUSION.markMinPx));
      context.beginPath();
      context.arc(region.x + at.x, region.y + at.y, r, 0, TAU);
      context.fill();
    });

    const activity = state.activity.get(region.key) ?? 0;
    if (activity > 0) {
      context.lineWidth = px(DIFFUSION.strokeRegion * activity);
      traceOutline(
        context,
        outline,
        region.x,
        region.y,
        region.radius,
        breath + DIFFUSION.activityRingPx * (1 - activity)
      );
      context.stroke();
    }
  }
  context.restore();

  drawChrome(context, state.chrome, px);
  context.restore();
}

/** Frames, rules and pressure hatching, in surface coordinates. */
function drawChrome(
  context: Context,
  chrome: readonly GuideChrome[],
  px: (guidePx: number) => number
): void {
  for (const { kind, box, pressure } of chrome) {
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    if (kind === 'rule') {
      context.lineWidth = px(DIFFUSION.strokeRule);
      context.beginPath();
      context.moveTo(box.left, box.bottom);
      context.lineTo(box.right, box.bottom);
      context.stroke();
      continue;
    }
    context.lineWidth = px(DIFFUSION.strokeChrome);
    context.strokeRect(box.left, box.top, width, height);
    const lines = hatchCount(pressure);
    if (lines === 0) continue;
    context.save();
    context.beginPath();
    context.rect(box.left, box.top, width, height);
    context.clip();
    context.lineWidth = px(DIFFUSION.strokeHatch);
    const span = width + height;
    for (let i = 1; i <= lines; i += 1) {
      const offset = (span * i) / (lines + 1);
      context.beginPath();
      context.moveTo(box.left + offset, box.top);
      context.lineTo(box.left + offset - height, box.bottom);
      context.stroke();
    }
    context.restore();
  }
}

/** A surface with no field on it - a page of interface only. */
export function drawSurfaceGuide(
  context: Context,
  size: Viewport,
  state: Pick<GuideState, 'surface' | 'chrome'>
): void {
  const sx = size.width / Math.max(1, state.surface.width);
  const sy = size.height / Math.max(1, state.surface.height);
  context.save();
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size.width, size.height);
  context.scale(sx, sy);
  context.strokeStyle = '#000';
  context.lineCap = 'round';
  drawChrome(context, state.chrome, (guidePx) => guidePx / sx);
  context.restore();
}
