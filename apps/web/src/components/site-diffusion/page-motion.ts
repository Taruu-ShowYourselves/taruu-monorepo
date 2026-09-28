/**
 * The page's motion over time, kept on the DOM side (docs/SITE_DIFFUSION.md
 * §3a, phase D): the ink map's walk, re-read when the page changes; a short
 * history of the window's scroll, of every element's scroll and of every
 * anchored surface's box. From them, any box measured now is placed where it
 * stood when a frame was captured - the ink map and the DOM's marks for the
 * frame being printed, and the pose of a texture's frame. One per print path.
 */

import {
  groundsOf,
  inkMapOf,
  visibleArea,
  type InkMapHeader,
  type PlacedGrounds,
  type Rect,
} from '@/lib/site-diffusion/ink-map';
import {
  placerOf,
  pruneSamples,
  rectAt,
  scrollAt,
  WINDOW_CARRIER,
  type FramePose,
  type MotionHistory,
  type PageNow,
  type Placer,
  type RectSample,
  type ScrollSample,
} from '@/lib/site-diffusion/motion';
import type { PrintPalette } from '@/lib/site-diffusion/palette';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';
import { ROOT_GROUND, type ScrollerCandidate } from '@/lib/site-diffusion/ink-scan';
import {
  domMarksOf,
  groundMarksOf,
  inkMarksOf,
  rectOf,
  scanDom,
  scrollportOf,
  type DomPageScan,
} from './ink-scan';

/** What re-reads the page: anything that may have changed a colour or a box's kind. */
const RESCAN_EVENTS = [
  'pointerover',
  'focusin',
  'focusout',
  'transitionend',
  'animationend',
] as const;

/** How long a frame or a texture may still ask where the page stood. */
const HORIZON_MS = Math.max(SITE_DIFFUSION.frameTimeoutMs, SITE_DIFFUSION.textureMaxAgeMs);

/** A frame's pose, and the elements to find again when it is placed later. */
export interface TrackedPose {
  readonly frame: FramePose;
  readonly pinned: readonly Element[];
  readonly scrollers: readonly ScrollerCandidate<Element>[];
  /** When the frame's pixels were captured. */
  readonly at: number;
}

/** What an ink map carries: a separation's drums and photographs, and the DOM's marks. */
export interface InkMapWants {
  readonly regions: boolean;
  readonly marks: boolean;
}

const same = (a: Rect | null, b: Rect | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

export class PageMotion {
  private scan: DomPageScan = {
    ink: [],
    anchors: [],
    marks: [],
    grounds: [],
    scrollers: [],
  };
  private dirty = true;
  private lastScan = -Infinity;
  private windowSamples: ScrollSample[];
  private readonly scrolls = new Map<Element, ScrollSample[]>();
  private readonly anchorSamples = new Map<Element, RectSample[]>();
  private readonly observer: MutationObserver;

  /** The motion as `motion.ts` reads it. */
  readonly history: MotionHistory<Element> = {
    windowScroll: (at) => scrollAt(this.windowSamples, at),
    scroll: (node, at) => {
      const samples = this.scrolls.get(node);
      return samples ? scrollAt(samples, at) : { x: node.scrollLeft, y: node.scrollTop };
    },
    anchor: (node, at) => {
      const samples = this.anchorSamples.get(node);
      return samples ? rectAt(samples, at) : node.isConnected ? rectOf(node) : null;
    },
  };

  private readonly markDirty = () => {
    this.dirty = true;
  };

  private readonly onScroll = (event: Event) => {
    const at = performance.now();
    const { target } = event;
    if (target === document || target === window) {
      this.windowSamples = pruneSamples(
        [...this.windowSamples, { at, x: window.scrollX, y: window.scrollY }],
        at,
        HORIZON_MS
      );
      return;
    }
    if (!(target instanceof Element)) return;
    const samples = this.scrolls.get(target) ?? [];
    this.scrolls.set(
      target,
      pruneSamples([...samples, { at, x: target.scrollLeft, y: target.scrollTop }], at, HORIZON_MS)
    );
  };

  constructor(
    private readonly root: HTMLElement,
    private readonly palette: PrintPalette | null
  ) {
    this.windowSamples = [{ at: performance.now(), x: window.scrollX, y: window.scrollY }];
    this.observer = new MutationObserver(this.markDirty);
    this.observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open', 'data-state'],
    });
    RESCAN_EVENTS.forEach((type) => root.addEventListener(type, this.markDirty, { passive: true }));
    // Every scroll - the window's and any element's, programmatic ones included.
    document.addEventListener('scroll', this.onScroll, {
      passive: true,
      capture: true,
    });
    window.addEventListener('resize', this.markDirty, { passive: true });
  }

  stop(): void {
    this.observer.disconnect();
    RESCAN_EVENTS.forEach((type) => this.root.removeEventListener(type, this.markDirty));
    document.removeEventListener('scroll', this.onScroll, { capture: true });
    window.removeEventListener('resize', this.markDirty);
  }

  /** The anchored surfaces found by the last walk. */
  get anchors(): readonly Element[] {
    return this.scan.anchors;
  }

  /**
   * Re-reads the page if it changed, at most every `minIntervalMs`, and
   * records where every anchored surface is now. Called once per print (or
   * snapshot), before any placing.
   */
  sample(now: number, minIntervalMs = 0): void {
    if (this.palette && this.dirty && now - this.lastScan >= minIntervalMs) {
      this.scan = scanDom(this.root, this.palette);
      this.dirty = false;
      this.lastScan = now;
      this.forgetGone();
      // A container's scroll before its first event: where it stands now.
      for (const { node } of this.scan.scrollers) {
        const scrollable =
          node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight;
        if (scrollable && !this.scrolls.has(node)) {
          this.scrolls.set(node, [{ at: now, x: node.scrollLeft, y: node.scrollTop }]);
        }
      }
    }
    this.track(now);
  }

  /** Records where every anchored surface is now: its box history. */
  track(now: number): void {
    for (const anchor of this.scan.anchors) {
      const rect = anchor.isConnected ? rectOf(anchor) : null;
      const samples = this.anchorSamples.get(anchor) ?? [];
      const last = samples[samples.length - 1];
      const kept = last && same(last.rect, rect) ? samples : [...samples, { at: now, rect }];
      this.anchorSamples.set(anchor, pruneSamples(kept, now, HORIZON_MS));
    }
  }

  /** Boxes measured now, placed as they stood at `at`. */
  placerAt(at: number, now = performance.now()): Placer<Element> {
    return placerOf(this.history, scrollportOf, at, now);
  }

  /** The captured area as it stood at `at`: the root's visible part. */
  visibleAt(placer: Placer<Element>): Rect {
    return visibleArea(placer.moved(WINDOW_CARRIER, rectOf(this.root)), {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    });
  }

  /** The ink map of a frame captured at `at`, `size` px, covering `visible`. */
  inkMap(
    placer: Placer<Element>,
    at: number,
    visible: Rect,
    size: { width: number; height: number },
    wants: InkMapWants,
    maxBoxes: number
  ): InkMapHeader {
    const marks = [
      ...(wants.regions ? inkMarksOf(this.scan.ink, placer) : []),
      ...(wants.marks ? domMarksOf(this.scan.marks, placer) : []),
    ];
    return inkMapOf(
      marks,
      { visible, frame: size, scroll: this.history.windowScroll(at) },
      maxBoxes
    );
  }

  /** The grounds of a frame captured at `at` (phase G), `size` px, covering `visible`. */
  grounds(
    placer: Placer<Element>,
    at: number,
    visible: Rect,
    size: { width: number; height: number },
    maxBoxes: number
  ): PlacedGrounds {
    return groundsOf(
      groundMarksOf(this.scan.grounds, placer),
      { visible, frame: size, scroll: this.history.windowScroll(at) },
      maxBoxes,
      ROOT_GROUND
    );
  }

  /** How the page stood at `at`: what a texture's frame keeps, to be warped later. */
  poseAt(placer: Placer<Element>, at: number, visible: Rect): TrackedPose {
    const pinned = this.scan.anchors.filter((element) => element.isConnected);
    const scrollers = this.scan.scrollers.filter(
      ({ node }) => node.isConnected && this.scrolls.has(node)
    );
    const anchorIndex = new Map(pinned.map((element, index) => [element, index]));
    return {
      frame: {
        visible,
        scroll: this.history.windowScroll(at),
        anchors: pinned.map((element) => this.history.anchor(element, at) ?? rectOf(element)),
        scrollers: scrollers.map((scroller) => {
          const state = this.scrollerAt(placer, scroller, at);
          const surface = scroller.anchor === null ? null : this.scan.anchors[scroller.anchor];
          return {
            ...state,
            anchor: surface ? (anchorIndex.get(surface) ?? null) : null,
          };
        }),
      },
      pinned,
      scrollers,
      at,
    };
  }

  /** The page as it stood at `at`, for placing a frame posed earlier. */
  nowFor(pose: TrackedPose, at: number): PageNow {
    const placer = this.placerAt(at);
    return {
      scroll: this.history.windowScroll(at),
      anchors: pose.pinned.map((element) =>
        element.isConnected ? this.history.anchor(element, at) : null
      ),
      scrollers: pose.scrollers.map((scroller, index) => {
        const then = pose.frame.scrollers?.[index];
        if (!scroller.node.isConnected || !then) return null;
        const scroll = this.history.scroll(scroller.node, at);
        // Measured only when it scrolled: a still container keeps its pose.
        if (scroll.x === then.scroll.x && scroll.y === then.scroll.y) return then;
        return this.scrollerAt(placer, scroller, at);
      }),
    };
  }

  private scrollerAt(placer: Placer<Element>, scroller: ScrollerCandidate<Element>, at: number) {
    const port = scrollportOf(scroller.node) ?? {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    };
    const clip = placer.clipOf(scroller.carrier);
    const box = placer.moved(scroller.outside, port);
    return {
      box,
      clip: clip ?? (clip === null ? { ...box, width: 0, height: 0 } : box),
      scroll: this.history.scroll(scroller.node, at),
    };
  }

  private forgetGone(): void {
    for (const element of this.scrolls.keys())
      if (!element.isConnected) this.scrolls.delete(element);
    for (const element of this.anchorSamples.keys()) {
      if (!element.isConnected) this.anchorSamples.delete(element);
    }
  }
}
