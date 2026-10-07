import type { ReactNode } from 'react';
import { fieldSrcOf } from './field-src';
import { RisoField, type FieldFit } from './RisoField';
import { Tile } from './Tile';

/** Any plate the site prints: an existing image and what it shows. */
export interface PlateSource {
  readonly src: string;
  readonly alt: string;
}

interface PlateTileProps {
  readonly area: string;
  readonly plate: PlateSource;
  /** `contain` keeps a round seal whole instead of cropping it to the tile. */
  readonly fit?: FieldFit;
  readonly mark?: number;
  readonly className?: string;
  /** A notch, caption or card set into the plate. */
  readonly children?: ReactNode;
}

/**
 * One plate printed as the riso field of a media tile (docs/SITE_BENTO.md
 * §4.2): the kit's field at the kit's sampling width. Every page prints its
 * plates through this one tile, so a change to how plates print reaches
 * them all.
 */
export function PlateTile({ area, plate, fit, mark, className, children }: PlateTileProps) {
  return (
    <Tile area={area} kind="media" mark={mark} className={className}>
      <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} fit={fit} />
      {children}
    </Tile>
  );
}
