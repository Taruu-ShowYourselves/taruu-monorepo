'use client';

import { useState } from 'react';
import styles from './ProductImage.module.css';

/**
 * How the photo sits:
 *   card  a square frame in a catalogue card (the plates are square)
 *   fill  the whole of a media tile, contained so the product is seen whole
 */
export type ProductImageSize = 'card' | 'fill';

interface ProductImageProps {
  src: string;
  alt: string;
  name: string;
  size?: ProductImageSize;
  priority?: boolean;
}

/**
 * A product's real photo; an empty `alt` marks it decorative, beside its
 * name. On a missing or broken source it falls back to an
 * ink and halftone placeholder stamped with the product name, never a
 * broken-image glyph. Plain <img> (not next/image) so onError works for
 * arbitrary, possibly-absent print art.
 */
export function ProductImage({ src, alt, name, size = 'card', priority }: ProductImageProps) {
  const [failed, setFailed] = useState(!src);

  if (failed) {
    return (
      <div
        className={`${styles.placeholder} ${styles[size]}`}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <span aria-hidden className={styles.halftone} />
        <span className={styles.phName}>{name}</span>
        <span aria-hidden className={styles.phMark} />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={`${styles.img} ${styles[size]}`}
      loading={priority ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
    />
  );
}
