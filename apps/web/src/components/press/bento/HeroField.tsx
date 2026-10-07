'use client';

import { useState } from 'react';
import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from './field-src';
import { RisoField } from './RisoField';
import { Notch } from './Tile';
import styles from './Bento.module.css';

/** The thumbnail width: a plate shown at a few dozen pixels needs no more. */
const THUMB_WIDTH = 256;

interface PlateFieldProps {
  readonly plates: readonly BentoPlate[];
  readonly galleryLabel: string;
  /** The gallery notch's region number in the wireframe print. */
  readonly galleryMark?: number;
}

/**
 * A media tile's plate with a gallery cut into its head: a riso field of the
 * chosen plate, and the thumbnails that reprint it.
 */
export function PlateField({ plates, galleryLabel, galleryMark }: PlateFieldProps) {
  const [chosen, setChosen] = useState(0);
  const plate = plates[chosen] ?? plates[0];
  if (!plate) return null;
  return (
    <>
      <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={styles.field} />
      {plates.length > 1 ? (
        <Notch corner="top-center" mark={galleryMark} label={galleryLabel}>
          {plates.map((option, index) => (
            <button
              key={option.src}
              type="button"
              className={styles.thumb}
              aria-pressed={index === chosen}
              aria-label={option.name}
              onClick={() => setChosen(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the src is already next/image's */}
              <img src={fieldSrcOf(option.src, '', THUMB_WIDTH)} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </Notch>
      ) : null}
    </>
  );
}
