'use client';

/**
 * The desk's entry seam (the canvas board Desk-A's `paint` and `feel`,
 * docs/HOME_CANVAS_BUILD.md §4.9): a merging `useLiquidSeam` whose drop
 * leaves from the card in the middle, and the parts that move with it. As
 * the briefing merges in, the card rises, the cards beside it part, sink
 * and fade, the steps under them go, the cue's ring fills and the cue goes,
 * the band's words blur away, the briefing rises into the band's place and
 * its header, folder and pinned tabs come in. Each part reads its share
 * (`--merge-*`, registered in Liquid.module.css) on the one element that
 * draws with it.
 */
import { useCallback, useRef, type RefObject } from 'react';
import { useLenis } from '@/providers/LenisProvider';
import { CORNER, lookAt, pinAt, scrollToSeam, spreadOf } from './liquid';
import { useLiquidSeam, type LiquidSeam } from './useLiquidSeam';

/** The attribute that names a part the merge moves, beyond the band and the sheet. */
export const MERGE_PART = 'data-merge';
/** The parts: the card's cue, the briefing's header and folder, each pinned tab. */
export type MergePartName = 'cue' | 'head' | 'folder' | 'pin';
/** The attribute's value on a part, for a JSX spread. */
export const mergePart = (name: MergePartName): Readonly<Record<string, string>> => ({
  [MERGE_PART]: name,
});

export interface LiquidMerge {
  readonly seam: LiquidSeam;
  readonly teaser: RefObject<HTMLDivElement | null>;
  readonly sheet: RefObject<HTMLDivElement | null>;
  readonly nav: RefObject<HTMLDivElement | null>;
  /** Scrolls until the panels have merged and the briefing fills the view. */
  readonly bring: () => void;
}

/** Writes a custom property only when it changes. */
const write = (node: HTMLElement, name: string, value: string) => {
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
};

const share = (value: number) => value.toFixed(3);

const CURRENT = '[data-current="true"]';

/**
 * The merge under the spotlight `row` (its card in the middle carries
 * `data-current="true"`, every card `data-spot`). `moment` is what changes
 * the card in the middle or the briefing under it (the ballot, the view).
 */
export function useLiquidMerge(row: RefObject<HTMLElement | null>, moment: string): LiquidMerge {
  const teaser = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLDivElement>(null);
  const lenis = useLenis();

  const seam = useLiquidSeam({
    direction: 'merge',
    clip: teaser,
    watch: row,
    moment,
    dripFrom: () => row.current?.querySelector(CURRENT) ?? null,
    parts: ({ p, still, source, sourceBox }) => {
      const lower = sheet.current;
      if (!lower) return undefined;
      // Read.
      const card = source instanceof HTMLElement ? source : null;
      const look = lookAt(p, card !== null, still);
      const others = row.current
        ? [...row.current.querySelectorAll<HTMLElement>('[data-spot]')].filter(
            (spot) => spot !== card
          )
        : [];
      const parts = [...lower.querySelectorAll<HTMLElement>(`[${MERGE_PART}]`)];
      const cue = card?.querySelector<HTMLElement>(`[${MERGE_PART}="cue"]`) ?? null;
      const spread = share(spreadOf(look.part, sourceBox?.width ?? 0));
      // Write.
      return () => {
        write(lower, '--merge-gap', `${look.gap.toFixed(1)}px`);
        if (teaser.current) {
          write(teaser.current, '--merge-teaser', share(look.teaser));
          write(teaser.current, '--merge-haze', share(look.haze));
        }
        if (card) write(card, '--merge-rise', share(look.rise));
        others.forEach((spot) => {
          write(spot, '--merge-part', share(look.part));
          write(spot, '--merge-spread', spread);
        });
        if (nav.current) {
          write(nav.current, '--merge-nav', share(look.nav));
          write(nav.current, '--merge-part', share(look.part));
          // Faded out, the steps are gone: neither seen nor reached.
          nav.current.toggleAttribute('data-gone', look.navGone);
        }
        if (cue) {
          write(cue, '--merge-cue', share(look.cue));
          write(cue, '--merge-ring', share(look.ring));
          cue.toggleAttribute('data-gone', look.cueGone);
        }
        let pin = 0;
        parts.forEach((part) => {
          if (part.getAttribute(MERGE_PART) === 'pin') {
            write(part, '--merge-pin', share(pinAt(p, pin, still)));
            pin += 1;
          } else write(part, '--merge-come', share(look.come));
        });
      };
    },
  });

  const bring = useCallback(() => {
    const node = seam.stripNode.current;
    if (!node) return;
    const by = scrollToSeam(node.getBoundingClientRect().top + CORNER);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The page's smooth scroll owns the window where it runs; a scroll of our own would fight it.
    if (lenis) lenis.scrollTo(window.scrollY + by, { immediate: still });
    else window.scrollBy({ top: by, behavior: still ? 'auto' : 'smooth' });
  }, [lenis, seam.stripNode]);

  return { seam, teaser, sheet, nav, bring };
}
