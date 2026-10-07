'use client';

import { useState, type ReactNode } from 'react';
import { getImageProps } from 'next/image';
import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import { RisoField } from './RisoField';
import styles from './Bento.module.css';

/** The widths a plate is fetched at: the field samples it down to its cells, the thumbnail shows it small. */
const FIELD_WIDTH = 1200;
const THUMB_WIDTH = 160;

const optimised = (plate: BentoPlate, width: number): string =>
  getImageProps({ src: plate.src, alt: plate.alt, width, height: width }).props.src;

interface HeroFieldProps {
  readonly plates: readonly BentoPlate[];
  readonly galleryLabel: string;
  /** The region number on the gallery notch, shown in the wireframe print. */
  readonly galleryMark: ReactNode;
  readonly fieldClassName?: string;
}

/**
 * The hero's media: a riso field of the chosen plate, and the notch of
 * thumbnails that reprints it.
 */
export function HeroField({ plates, galleryLabel, galleryMark, fieldClassName }: HeroFieldProps) {
  const [chosen, setChosen] = useState(0);
  const plate = plates[chosen] ?? plates[0];
  if (!plate) return null;
  return (
    <>
      <RisoField
        src={optimised(plate, FIELD_WIDTH)}
        alt={plate.alt}
        className={fieldClassName ?? styles.field}
      />
      <div className={styles.galleryNotch} role="group" aria-label={galleryLabel}>
        {galleryMark}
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
            <img src={optimised(option, THUMB_WIDTH)} alt="" loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
    </>
  );
}
