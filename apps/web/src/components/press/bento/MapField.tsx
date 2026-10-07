import Link from 'next/link';
import type { CSSProperties } from 'react';
import { press } from '@sync/design-tokens/press';
import { DESK_FRAME, ISRAEL_MAP_PATH } from '@sync/civic/press/israel-map';
import { pinRadius, type MapPin } from '@sync/civic/press/map-pins';
import { isMunicipality, municipalityHref } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import { RisoField } from './RisoField';
import styles from './Bento.module.css';

const { minX, minY, width, height } = DESK_FRAME;

/**
 * The country as a riso source: the outline's land shaded north to south,
 * each open topic's town a spot-red pin with a halo the size of its docket.
 * The field rasterises it through the one separation, so the map prints in
 * the same two drums as every plate.
 */
function mapSvgOf(pins: readonly MapPin[]): string {
  // The land runs ink-soft to ink-faint, north to south: every part of the
  // country prints, and the dots thin toward the Negev as the towns do.
  const { ink, 'ink-soft': soft, 'ink-faint': faint, red } = press.colors;
  const marks = pins
    .map((pin) => {
      const r = pinRadius(pin.count);
      return `<circle cx="${pin.x}" cy="${pin.y}" r="${r * 2.6}" fill="${red}" fill-opacity="0.28"/><circle cx="${pin.x}" cy="${pin.y}" r="${r}" fill="${red}"/>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width * 4}" height="${height * 4}">` +
    `<defs><linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${soft}"/><stop offset="1" stop-color="${faint}"/></linearGradient></defs>` +
    `<path d="${ISRAEL_MAP_PATH}" fill="url(#land)" stroke="${ink}" stroke-width="1.4"/>` +
    `${marks}</svg>`
  );
}

const dataUrlOf = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A pin's place on the frame, in percent: geography, so physical axes in either direction. */
const placeOf = (pin: MapPin): CSSProperties => ({
  left: `${((pin.x - minX) / width) * 100}%`,
  top: `${((pin.y - minY) / height) * 100}%`,
});

interface MapFieldProps {
  readonly locale: Locale;
  /** The towns to pin; null when the ledger could not be read. */
  readonly pins: readonly MapPin[] | null;
  readonly alt: string;
  /** "{n} open topics" for a town, given its count. */
  readonly topicsLabel: (count: number) => string;
  readonly emptyLabel: string;
  /** Printed when the ledger could not be read. */
  readonly unreadableLabel: string;
  /** How many of the hottest towns carry a printed name plate. */
  readonly named?: number;
}

/**
 * The live map as the hero (docs/SITE_BENTO.md §4.1): the country printed in
 * riso, every open municipal topic's town a pin you can open. The pins are
 * real links over the print, placed by the same projection that drew it.
 */
export function MapField({
  locale,
  pins,
  alt,
  topicsLabel,
  emptyLabel,
  unreadableLabel,
  named = 3,
}: MapFieldProps) {
  return (
    <div className={styles.mapFrame} style={{ aspectRatio: `${width} / ${height}` }}>
      <RisoField src={dataUrlOf(mapSvgOf(pins ?? []))} alt={alt} fit="contain" />
      {pins === null || pins.length === 0 ? (
        <p className={styles.mapEmpty}>{pins === null ? unreadableLabel : emptyLabel}</p>
      ) : (
        <ul className={styles.mapPins}>
          {pins.map((pin, index) => {
            const label = `${pin.name}: ${topicsLabel(pin.count)}`;
            const body = (
              <>
                <span className={styles.mapPinDot} aria-hidden />
                {index < named ? <span className={styles.mapPinName}>{pin.name}</span> : null}
              </>
            );
            return (
              <li key={pin.name} className={styles.mapPin} style={placeOf(pin)} data-named={index < named}>
                {isMunicipality(pin.name) ? (
                  <Link href={municipalityHref(pin.name, locale)} aria-label={label} title={label}>
                    {body}
                  </Link>
                ) : (
                  <span aria-label={label} title={label}>
                    {body}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
