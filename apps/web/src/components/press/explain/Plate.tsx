import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField, type FieldFit } from '@/components/press/bento/RisoField';
import kit from '@/components/press/bento/Bento.module.css';

/**
 * One plate printed as the riso field of a media tile (docs/SITE_BENTO.md
 * §4.2): the kit's field, at the kit's sampling width. `contain` keeps a
 * round seal whole instead of cropping it to the tile.
 */
export function Plate({ plate, fit = 'cover' }: { readonly plate: BentoPlate; readonly fit?: FieldFit }) {
  return <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} fit={fit} className={kit.field} />;
}
