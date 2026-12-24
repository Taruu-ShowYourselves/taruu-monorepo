'use client';

import { useLayoutEffect, type RefObject } from 'react';
import { bubbleSpanOf } from './stage-fit';

/** A node's centre in the stage's own layout, which transforms do not move (offsets, not rects). */
const centreOf = (node: HTMLElement): readonly [number, number] => {
  let x = node.offsetWidth / 2;
  let y = node.offsetHeight / 2;
  for (
    let at: HTMLElement | null = node;
    at !== null && at.dataset.stage === undefined;
    at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null
  ) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return [x, y];
};

const px = (value: string): number => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Fits the town map to its stage and aims the morph (docs/HOME_CANVAS_BUILD.md §4.9): on every
 * resize, and once the fonts settle, it solves the bubbles' span for the field (`bubbleSpanOf`)
 * and writes it as `--bubble-span`, then writes each bubble's way to its phrase as `--dx`/`--dy`.
 * The field's frame is the stage's height, or its width × `--frame-ratio` where the stage sets one
 * (the phone's portrait frame), at most one screen. It writes custom properties on the nodes and never React state,
 * so the stage reflows only on a resize; before it runs, the stylesheet's own span holds.
 */
export function useStageFit(
  stage: RefObject<HTMLElement | null>,
  reaches: readonly number[],
  layout: string
): void {
  useLayoutEffect(() => {
    const root = stage.current;
    if (!root) return undefined;

    const fit = () => {
      const field = root.querySelector<HTMLElement>('[data-field]');
      const bubbles = [...root.querySelectorAll<HTMLElement>('[data-bubble]')];
      const first = bubbles[0];
      if (!field || !first) return;
      const ratio = px(getComputedStyle(root).getPropertyValue('--frame-ratio'));
      const width = field.clientWidth;
      // A portrait frame is the map's whole frame, its legend included (the board's 2:3, which
      // the phrases share): the field gets what the legend and the gap above it leave.
      const legend = root.querySelector<HTMLElement>('[data-legend]');
      const legendRoom =
        legend && field.parentElement
          ? legend.offsetHeight + px(getComputedStyle(field.parentElement).rowGap)
          : 0;
      const span = bubbleSpanOf({
        reaches,
        floor: px(getComputedStyle(first).minBlockSize),
        width,
        // A portrait frame is never taller than one screen (a tablet's column is wide).
        frame:
          ratio > 0 ? Math.min(width * ratio, window.innerHeight) - legendRoom : field.clientHeight,
        gap: px(getComputedStyle(field).columnGap),
      });
      root.style.setProperty('--bubble-span', `${span}px`);
      const homes = new Map(
        [...root.querySelectorAll<HTMLElement>('[data-word]')].map(
          (word) => [word.dataset.word, centreOf(word)] as const
        )
      );
      for (const bubble of bubbles) {
        const [x, y] = centreOf(bubble);
        const [hx, hy] = homes.get(bubble.dataset.bubble) ?? [x, y];
        bubble.style.setProperty('--dx', `${hx - x}px`);
        bubble.style.setProperty('--dy', `${hy - y}px`);
      }
    };

    fit();
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    resized?.observe(root);
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) fit();
    });
    return () => {
      live = false;
      resized?.disconnect();
    };
  }, [stage, reaches, layout]);
}
