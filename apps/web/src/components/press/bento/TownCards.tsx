'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { HEARD_COPY } from '@sync/civic/press/Heard.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { TOWN_CARD_COPY } from '@sync/civic/press/TownCard.copy';
import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import { isTownCard, type TownCard } from '@sync/civic/living-consensus/town-card';
import { localePrefix, type Locale } from '@/lib/i18n';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/uikit/popover';
import { isPlainClick } from './clicks';
import { Cta } from './type';
import styles from './Bento.module.css';

type Reading = { readonly state: 'reading' } | { readonly state: 'failed' } | { readonly state: 'read'; readonly card: TownCard };

/** One town's record, read when its card opens; a body that is not a card is a failed read. */
function useTownCard(town: string): Reading {
  const [reading, setReading] = useState<Reading>({ state: 'reading' });
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/ledger/town?${new URLSearchParams({ name: town })}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => setReading(isTownCard(body) ? { state: 'read', card: body } : { state: 'failed' }))
      .catch(() => {
        if (!controller.signal.aborted) setReading({ state: 'failed' });
      });
    return () => controller.abort();
  }, [town]);
  return reading;
}

/** What a town's card prints once its record is read. */
function TownCardBody({ town, locale }: { readonly town: string; readonly locale: Locale }) {
  const reading = useTownCard(town);
  const t = TOWN_CARD_COPY[locale];
  const heard = HEARD_COPY[locale];
  const record = RECORD_COPY[locale];
  return (
    <article className={styles.townCard} aria-busy={reading.state === 'reading'}>
      <h3 className={styles.townCardName}>{town}</h3>
      {reading.state === 'reading' ? (
        <p className={styles.townCardNote}>{t.reading}</p>
      ) : reading.state === 'failed' ? (
        <p className={styles.townCardNote} role="alert">
          {BENTO_COPY[locale].unreadable}
        </p>
      ) : (
        <>
          <section className={styles.townCardPart}>
            <p className={styles.townCardKicker}>{t.heardLatest}</p>
            {reading.card.heard ? (
              <>
                <p className={styles.townCardTitle}>{reading.card.heard.title}</p>
                <p className={styles.townCardNote}>
                  {formatCivicDay(reading.card.heard.heardAt, locale)} ·{' '}
                  {heard.deskCount(countOf(reading.card.heardTotal, locale), null)}
                </p>
              </>
            ) : (
              <p className={styles.townCardNote}>{heard.deskEmpty(town)}</p>
            )}
          </section>
          <section className={styles.townCardPart}>
            <p className={styles.townCardKicker}>{t.closedLatest}</p>
            {reading.card.closure ? (
              <>
                <p className={styles.townCardTitle}>
                  <span className={styles.recordStamp} data-state={reading.card.closure.state}>
                    {record.states[reading.card.closure.state]}
                  </span>{' '}
                  <Link href={`${localePrefix(locale)}/votes/${reading.card.closure.id}`}>
                    {reading.card.closure.title}
                  </Link>
                </p>
                <p className={styles.townCardNote}>
                  {reading.card.closure.closedAt ? `${formatCivicDay(reading.card.closure.closedAt, locale)} · ` : null}
                  {LEDGER_COPY[locale].closed(countOf(reading.card.closedTotal, locale))}
                </p>
              </>
            ) : (
              <p className={styles.townCardNote}>{record.deskEmpty}</p>
            )}
          </section>
        </>
      )}
      <Cta href={municipalityHref(town, locale)} onward>
        {t.table(town)}
      </Cta>
    </article>
  );
}

interface Selected {
  readonly town: string;
  readonly anchor: HTMLElement;
}

/**
 * Town cards over a map (docs/SITE_BENTO_LIVE.md §4): a plain click, tap or
 * Enter on a town's mark (an `a[data-town]` inside) opens its card beside
 * the mark instead of leaving the page; the card reads the town's record and
 * leads on to its table. Any other click keeps the link's own way, and
 * before the page hydrates every mark is still a link to its table. Closing
 * returns the focus to the mark.
 */
export function TownCards({ locale, children }: { readonly locale: Locale; readonly children: ReactNode }) {
  const [selected, setSelected] = useState<Selected | null>(null);
  const hold = useRef<HTMLDivElement | null>(null);
  const last = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = hold.current;
    if (!root) return undefined;
    const onClick = (event: MouseEvent) => {
      if (!isPlainClick(event) || !(event.target instanceof Element)) return;
      const mark = event.target.closest<HTMLAnchorElement>('a[data-town]');
      const town = mark?.dataset.town;
      if (!mark || !town) return;
      event.preventDefault();
      last.current = mark;
      setSelected({ town, anchor: mark });
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, []);

  return (
    <Popover open={selected !== null} onOpenChange={(open) => (open ? undefined : setSelected(null))}>
      {selected ? <PopoverAnchor virtualRef={{ current: selected.anchor }} /> : null}
      <div ref={hold} className={styles.townCards}>
        {children}
      </div>
      {selected ? (
        <PopoverContent
          aria-label={selected.town}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            last.current?.focus();
          }}
        >
          <TownCardBody key={selected.town} town={selected.town} locale={locale} />
        </PopoverContent>
      ) : null}
    </Popover>
  );
}
