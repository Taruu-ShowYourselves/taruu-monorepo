import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Lede } from '@/components/press/bento/type';
import { PressLoader } from '@/components/press/PressMachine';
import styles from './Act.module.css';

/**
 * The Act group's shared tiles (docs/SITE_BENTO.md §5): the client flows'
 * skeleton and loading sheet, composed from the kit and nothing else.
 */

export type ActPlate = Pick<BentoPlate, 'src' | 'alt'>;

/** Lines standing in for text that has not arrived. */
export function Skeleton({ lines = 3 }: { readonly lines?: number }) {
  return (
    <ul className={styles.skeleton} aria-hidden>
      {Array.from({ length: lines }, (_, index) => (
        <li key={index} />
      ))}
    </ul>
  );
}

interface FlowLoadingProps {
  /** The page's `data-page` name, as its loaded state carries it. */
  readonly page: string;
  /** What is loading, announced to screen readers and printed under the press. */
  readonly label: string;
  readonly plate: ActPlate;
}

/**
 * A client flow while its session or data loads: the page's own sheet in
 * `split`, the press running in the slab, the plate printing in the rail and
 * the text blocks held as rules until the reads land.
 */
export function FlowLoading({ page, label, plate }: FlowLoadingProps) {
  return (
    <BentoMain page={page}>
      <Sheet composition="split" label={label}>
        <Tile area="slab" kind="paper" mark={1} className={styles.loading}>
          <div className={styles.loadingBody} role="status" aria-live="polite">
            <PressLoader />
            <Lede>{label}</Lede>
          </div>
        </Tile>
        <PlateTile area="a" plate={plate} mark={2} className={styles.plate} />
        <Tile area="text" kind="paper" mark={3}>
          <Skeleton lines={3} />
        </Tile>
        <Tile area="b" kind="paper" mark={4}>
          <Skeleton lines={2} />
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
