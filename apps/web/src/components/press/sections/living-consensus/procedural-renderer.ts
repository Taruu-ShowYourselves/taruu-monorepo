/**
 * Procedural Canvas 2D renderer for the civic field.
 *
 * Draws only shape: each group's region as a stable irregular outline, a
 * hairline to the field's centre, and a slow breathing of the outline. The
 * grid is CSS; every word and number is DOM. Colours are read from the page's
 * design tokens at mount, so the canvas follows the theme instead of carrying
 * literals of its own.
 */

import { MOTION, RENDER } from '@/lib/living-consensus/params';
import { ease, interpolateLayout, shouldAnimate } from '@/lib/living-consensus/motion';
import { hash32, unitHash } from '@/lib/living-consensus/seed';
import { drawGuide, regionData, type GuideState } from '@/lib/living-consensus/guide';
import { outlineOf, outlineSeed, TAU } from '@/lib/living-consensus/outline';
import type {
  CivicSceneState,
  SceneLayout,
  SceneVote,
  Viewport,
} from '@/lib/living-consensus/domain';
import type { CivicRenderer, RenderMetrics, RenderOptions } from '@/lib/living-consensus/renderer';

interface Palette {
  ink: string;
  inkSoft: string;
  inkFaint: string;
  red: string;
}

interface Frame {
  scene: CivicSceneState;
  layout: SceneLayout;
  options: RenderOptions;
}

/** A move between two layouts of the same view, started at `start` (ms). */
interface Tween {
  from: SceneLayout;
  to: SceneLayout;
  start: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function readPalette(element: HTMLElement): Palette {
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    ink: token('--np-ink'),
    inkSoft: token('--np-ink-soft') || token('--np-ink'),
    inkFaint: token('--np-ink-faint') || token('--np-ink'),
    red: token('--np-red') || token('--np-ink'),
  };
}

/** A region's ambient breathing this instant: a sub-pixel radial offset. */
function breathAt(scopeId: string, key: string, seconds: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const seed = hash32(`${scopeId}:${key}:breath`);
  const period =
    MOTION.ambientPeriodMin +
    ((seed % 1000) / 1000) * (MOTION.ambientPeriodMax - MOTION.ambientPeriodMin);
  return Math.sin((seconds / period) * TAU) * MOTION.ambientAmplitudePx;
}

export class ProceduralRenderer implements CivicRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private palette: Palette | null = null;
  private viewport: Viewport = { width: 0, height: 0 };
  private frame: Frame | null = null;
  private outlines = new Map<string, number[]>();
  private active = true;
  private raf = 0;
  private tween: Tween | null = null;
  /** What was last drawn - mid-move included - so a new move starts from it. */
  private shown: SceneLayout | null = null;
  private stats: RenderMetrics = { frames: 0, drawMsAvg: 0, drawMsMax: 0 };

  mount(target: HTMLCanvasElement): void {
    const context = target.getContext('2d');
    if (!context) throw new Error('canvas 2d unavailable');
    this.canvas = target;
    this.context = context;
    this.palette = readPalette(target);
  }

  resize(viewport: Viewport): void {
    if (!this.canvas || !this.context) return;
    this.viewport = viewport;
    const area = Math.max(1, viewport.width * viewport.height);
    const dpr = Math.min(
      RENDER.maxDpr,
      window.devicePixelRatio || 1,
      Math.sqrt(RENDER.maxBackingPixels / area)
    );
    this.canvas.width = Math.round(viewport.width * dpr);
    this.canvas.height = Math.round(viewport.height * dpr);
    this.canvas.style.width = `${viewport.width}px`;
    this.canvas.style.height = `${viewport.height}px`;
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw(performance.now());
  }

  render(scene: CivicSceneState, layout: SceneLayout, options: RenderOptions): void {
    const previous = this.frame;
    const now = performance.now();
    // Hover, selection and activity re-render the same layout: a move in
    // progress carries on. A new layout moves only inside the same view.
    if (previous?.layout !== layout) {
      const moves =
        this.active &&
        shouldAnimate(
          previous ? { scopeId: previous.scene.scope.id, layout: previous.layout } : undefined,
          { scopeId: scene.scope.id, layout },
          options.reducedMotion
        );
      this.tween = moves ? { from: this.shown ?? previous!.layout, to: layout, start: now } : null;
    }
    this.frame = { scene, layout, options };
    this.draw(now);
    this.schedule();
  }

  setActive(active: boolean): void {
    this.active = active;
    if (active) this.schedule();
    else this.cancel();
  }

  destroy(): void {
    this.cancel();
    this.frame = null;
    this.outlines.clear();
    this.context = null;
    this.canvas = null;
  }

  private schedule(): void {
    if (this.raf || !this.active || !this.frame || this.frame.options.reducedMotion) return;
    const tick = (time: number) => {
      this.raf = 0;
      this.draw(time);
      this.schedule();
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** The layout to draw at `time`: part-way through a move, or the frame's own. */
  private resolveLayout(target: SceneLayout, time: number): SceneLayout {
    const tween = this.tween;
    if (!tween || tween.to !== target) {
      this.shown = target;
      return target;
    }
    const progress = Math.min(1, Math.max(0, (time - tween.start) / MOTION.transitionMs));
    if (progress >= 1) this.tween = null;
    this.shown = interpolateLayout(tween.from, tween.to, ease(progress));
    return this.shown;
  }

  private cancel(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private outline(scopeId: string, key: string): number[] {
    const id = `${scopeId}:${key}`;
    let outline = this.outlines.get(id);
    if (!outline) {
      outline = outlineOf(outlineSeed(scopeId, key));
      this.outlines.set(id, outline);
    }
    return outline;
  }

  /** Every topic of a region, in desk order. */
  private votesOf(scene: CivicSceneState, key: string): readonly SceneVote[] {
    return key === 'overflow'
      ? scene.overflow.flatMap((cluster) => cluster.votes)
      : (scene.clusters.find((cluster) => cluster.key === key)?.votes ?? []);
  }

  /** A region's topics in desk order, capped for the dot budget. */
  private topicsOf(scene: CivicSceneState, key: string): readonly SceneVote[] {
    return this.votesOf(scene, key).slice(0, RENDER.topicDotsMax);
  }

  /**
   * The diffusion guide for what is on screen now - mid-move and breathing
   * included - so a generated frame follows the shapes the reader sees.
   */
  guide(
    context: OffscreenCanvasRenderingContext2D,
    size: Viewport,
    surround: Pick<GuideState, 'surface' | 'origin' | 'chrome'>
  ): boolean {
    const frame = this.frame;
    if (!frame) return false;
    const seconds = performance.now() / 1000;
    const { scene } = frame;
    const scopeId = scene.scope.id;
    drawGuide(context, size, {
      ...surround,
      layout: this.shown ?? frame.layout,
      outlineOf: (key) => this.outline(scopeId, key),
      breathOf: (key) => breathAt(scopeId, key, seconds, frame.options.reducedMotion),
      dataOf: (key) => regionData(this.votesOf(scene, key)),
      turnOf: (key) => unitHash(`${scopeId}:${key}:marks`),
      selectedKey: frame.options.selectedKey,
      activity: frame.options.activity,
    });
    return true;
  }

  metrics(): RenderMetrics {
    return this.stats;
  }

  /** Draw one frame, and account for what it cost. */
  private draw(time: number): void {
    const started = performance.now();
    this.paint(time);
    const cost = performance.now() - started;
    const { frames, drawMsAvg, drawMsMax } = this.stats;
    this.stats = {
      frames: frames + 1,
      drawMsAvg: frames === 0 ? cost : drawMsAvg + (cost - drawMsAvg) * RENDER.metricsSmoothing,
      drawMsMax: Math.max(drawMsMax, cost),
    };
  }

  private paint(time: number): void {
    const context = this.context;
    const palette = this.palette;
    const frame = this.frame;
    if (!context || !palette) return;
    const { width, height } = this.viewport;
    context.clearRect(0, 0, width, height);
    if (!frame) return;

    const { scene, options } = frame;
    const layout = this.resolveLayout(frame.layout, time);
    const cx = width / 2;
    const cy = height / 2;
    const seconds = time / 1000;

    // Hairlines from the scope's centre: the groups belong to one place.
    context.save();
    context.strokeStyle = palette.inkFaint;
    context.globalAlpha = RENDER.spokeAlpha;
    context.lineWidth = 1;
    context.setLineDash([...RENDER.spokeDash]);
    for (const region of layout.clusters) {
      context.beginPath();
      context.moveTo(cx, cy);
      context.lineTo(region.x, region.y);
      context.stroke();
    }
    context.restore();

    for (const region of layout.clusters) {
      const outline = this.outline(scene.scope.id, region.key);
      const seed = hash32(`${scene.scope.id}:${region.key}:breath`);
      const breath = breathAt(scene.scope.id, region.key, seconds, options.reducedMotion);

      const selected = options.selectedKey === region.key;
      const hovered = options.hoveredKey === region.key;
      const dimmed = options.selectedKey !== null && !selected;

      context.save();
      context.globalAlpha = dimmed ? RENDER.dimmedAlpha : 1;
      context.beginPath();
      outline.forEach((offset, i) => {
        const angle = (i / outline.length) * TAU;
        const r = region.radius * (1 + offset) + breath;
        const x = region.x + Math.cos(angle) * r;
        const y = region.y + Math.sin(angle) * r;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();

      context.fillStyle = selected ? palette.red : palette.ink;
      const fill = selected
        ? RENDER.fillAlpha.selected
        : hovered
          ? RENDER.fillAlpha.hover
          : RENDER.fillAlpha.rest;
      context.globalAlpha = (dimmed ? RENDER.dimmedAlpha : 1) * fill;
      context.fill();

      context.globalAlpha = dimmed ? RENDER.dimmedAlpha : 1;
      context.strokeStyle = selected ? palette.red : hovered ? palette.ink : palette.inkSoft;
      context.lineWidth = selected
        ? RENDER.strokeWidth.selected
        : hovered
          ? RENDER.strokeWidth.hover
          : RENDER.strokeWidth.rest;
      if (region.key === 'overflow') context.setLineDash([...RENDER.overflowDash]);
      context.stroke();

      // Live activity: a ring that travels out as it fades. Someone took part
      // here just now - nothing about how.
      const activity = options.activity.get(region.key) ?? 0;
      if (activity > 0) {
        const travel = options.reducedMotion ? RENDER.pulseStillAt : 1 - activity;
        context.save();
        context.setLineDash([]);
        context.strokeStyle = palette.red;
        context.lineWidth = RENDER.pulseWidth;
        context.globalAlpha = (dimmed ? RENDER.dimmedAlpha : 1) * RENDER.pulseAlpha * activity;
        context.beginPath();
        outline.forEach((offset, i) => {
          const angle = (i / outline.length) * TAU;
          const r = region.radius * (1 + offset) + breath + RENDER.pulseSpreadPx * travel;
          const x = region.x + Math.cos(angle) * r;
          const y = region.y + Math.sin(angle) * r;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        });
        context.closePath();
        context.stroke();
        context.restore();
      }

      // One dot per open topic, hottest at the centre, on a golden-angle
      // spiral: the region reads as a territory of issues, not a bubble.
      const topics = this.topicsOf(scene, region.key);
      const spin = (seed % 360) * (Math.PI / 180);
      context.fillStyle = selected ? palette.red : palette.ink;
      context.globalAlpha = (dimmed ? RENDER.dimmedAlpha : 1) * RENDER.topicDotAlpha;
      topics.forEach((topic, i) => {
        const distance =
          region.radius * RENDER.topicDotSpread * Math.sqrt((i + 0.5) / topics.length);
        const angle = spin + i * GOLDEN_ANGLE;
        const size =
          RENDER.topicDotMin + ((RENDER.topicDotMax - RENDER.topicDotMin) * topic.heat) / 100;
        context.beginPath();
        context.arc(
          region.x + Math.cos(angle) * distance,
          region.y + Math.sin(angle) * distance,
          size,
          0,
          TAU
        );
        context.fill();
      });
      context.restore();
    }
  }
}
