import type { ReactNode } from 'react';
import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Lede } from '@/components/press/bento/type';
import { PressLoader } from '@/components/press/PressMachine';
import styles from './Act.module.css';

/**
 * The Act group's shared tiles (docs/SITE_BENTO.md §5): the client flows'
 * plate and loading sheet, composed from the kit and nothing else.
 */

export type ActPlate = Pick<BentoPlate, 'src' | 'alt'>;

interface PlateTileProps {
  readonly area: string;
  readonly plate: ActPlate;
  readonly mark?: number;
  /** A tall column beside a long form, rather than a block in a rail. */
  readonly tall?: boolean;
  /** A notch or caption set into the plate. */
  readonly children?: ReactNode;
}

/** A media tile printing one existing plate as a riso field. */
export function PlateTile({ area, plate, mark, tall = false, children }: PlateTileProps) {
  return (
    <Tile area={area} kind="media" mark={mark} className={tall ? styles.plateTall : styles.plate}>
      <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
      {children}
    </Tile>
  );
}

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
        <PlateTile area="a" plate={plate} mark={2} />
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
