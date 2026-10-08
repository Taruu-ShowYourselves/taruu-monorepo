import Link from 'next/link';
import type { CSSProperties } from 'react';
import { press } from '@sync/design-tokens/press';
import { DESK_FRAME, ISRAEL_MAP_PATH } from '@sync/civic/press/israel-map';
import { heardScaleOf, MARK_STATES, type MapMark, type MarkState } from '@sync/civic/press/map-marks';
import { pinRadius } from '@sync/civic/press/map-pins';
import { isMunicipality, municipalityHref } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import { RisoField } from './RisoField';
import { TownCards } from './TownCards';
import styles from './Bento.module.css';

const { minX, minY, width, height } = DESK_FRAME;

/**
 * The country as a riso source: the outline's land shaded north to south,
 * each town with open votes a spot-red pin with a halo the size of its
 * docket. The field rasterises it through the one separation, so the map
 * prints in the same two drums as every plate; the finer marks (a heard
 * ring, a closed dot) sit over the print, where a screen cell cannot lose
 * them.
 */
function mapSvgOf(marks: readonly MapMark[]): string {
  // The land runs ink-soft to ink-faint, north to south: every part of the
  // country prints, and the dots thin toward the Negev as the towns do.
  const { ink, 'ink-soft': soft, 'ink-faint': faint, red } = press.colors;
  const spots = marks
    .filter((mark) => mark.open > 0)
    .map((mark) => {
      const r = pinRadius(mark.open);
      return `<circle cx="${mark.x}" cy="${mark.y}" r="${r * 2.6}" fill="${red}" fill-opacity="0.28"/><circle cx="${mark.x}" cy="${mark.y}" r="${r}" fill="${red}"/>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width * 4}" height="${height * 4}">` +
    `<defs><linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${soft}"/><stop offset="1" stop-color="${faint}"/></linearGradient></defs>` +
    `<path d="${ISRAEL_MAP_PATH}" fill="url(#land)" stroke="${ink}" stroke-width="1.4"/>` +
    `${spots}</svg>`
  );
}

const dataUrlOf = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A mark's place on the frame, in percent: geography, so physical axes in either direction. */
const placeOf = (mark: MapMark, heardScale: number): CSSProperties =>
  ({
    left: `${((mark.x - minX) / width) * 100}%`,
    top: `${((mark.y - minY) / height) * 100}%`,
    '--mark-heard': heardScale,
  }) as CSSProperties;

/** The states a town shows, in the legend's order. */
const statesOf = (mark: MapMark): readonly MarkState[] => MARK_STATES.filter((state) => mark[state] > 0);

/**
 * A mark's glyph, for the map and its legend alike: a ring for topics heard,
 * a dot for votes closed, a red-framed pin for a vote open now (over the
 * print's red spot). One box every part centres on.
 */
export function MapGlyph({ states }: { readonly states: readonly MarkState[] }) {
  return (
    <span className={styles.mapGlyph} aria-hidden data-states={states.join(' ')}>
      {states.includes('heard') ? <span className={styles.mapRing} /> : null}
      {states.includes('open') ? (
        <span className={styles.mapPinDot} />
      ) : states.includes('closed') ? (
        <span className={styles.mapDot} />
      ) : null}
    </span>
  );
}

interface MapFieldProps {
  readonly locale: Locale;
  /** The towns to mark; null when the ledger could not be read. */
  readonly marks: readonly MapMark[] | null;
  readonly alt: string;
  /** What a town's mark says to a screen reader: its name and its counts. */
  readonly labelOf: (mark: MapMark) => string;
  readonly emptyLabel: string;
  /** Printed when the ledger could not be read. */
  readonly unreadableLabel: string;
  /** How many of the leading towns carry a printed name plate. */
  readonly named?: number;
}

/**
 * The live map (docs/SITE_BENTO_LIVE.md §4): the country printed in riso,
 * every town the ledger names marked with what it holds - a ring for the
 * topics heard there, sized by how many; a dot for its closed votes; a red
 * pin for a vote open now. The marks are real links over the print, placed
 * by the same projection that drew it; selecting one opens the town's card
 * (`TownCards`), and before the page hydrates it goes to the town's table.
 */
export function MapField({
  locale,
  marks,
  alt,
  labelOf,
  emptyLabel,
  unreadableLabel,
  named = 3,
}: MapFieldProps) {
  const heardScale = heardScaleOf(marks ?? []);
  return (
    <div className={styles.mapFrame} style={{ aspectRatio: `${width} / ${height}` }}>
      <RisoField src={dataUrlOf(mapSvgOf(marks ?? []))} alt={alt} fit="contain" />
      {marks === null || marks.length === 0 ? (
        <p className={styles.mapEmpty}>{marks === null ? unreadableLabel : emptyLabel}</p>
      ) : (
        <TownCards locale={locale}>
          <ul className={styles.mapPins}>
            {marks.map((mark, index) => {
              const label = labelOf(mark);
              const body = (
                <>
                  <MapGlyph states={statesOf(mark)} />
                  {index < named ? <span className={styles.mapPinName}>{mark.name}</span> : null}
                </>
              );
              return (
                <li
                  key={mark.name}
                  className={styles.mapPin}
                  style={placeOf(mark, heardScale(mark))}
                  data-named={index < named}
                  data-mark=""
                  data-heard={mark.heard > 0 || undefined}
                  data-closed={mark.closed > 0 || undefined}
                  data-open={mark.open > 0 || undefined}
                >
                  {isMunicipality(mark.name) ? (
                    <Link
                      href={municipalityHref(mark.name, locale)}
                      aria-label={label}
                      title={label}
                      aria-haspopup="dialog"
                      data-town={mark.name}
                    >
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
        </TownCards>
      )}
    </div>
  );
}
