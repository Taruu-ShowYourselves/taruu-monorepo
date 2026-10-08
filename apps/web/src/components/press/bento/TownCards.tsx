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
import { RecordStamp } from './RecordCard';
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

/**
 * A town's record at a glance (docs/SITE_BENTO_LIVE.md §4): the newest topic
 * heard there with how many have been, and the newest vote to close there,
 * stamped with its state, with how many have. It reads the record as it
 * mounts; a failed read says so, never "nothing here". The town card over a
 * map prints it, and so does any surface that names a reader's own town.
 */
export function TownRecord({ town, locale }: { readonly town: string; readonly locale: Locale }) {
  const reading = useTownCard(town);
  const t = TOWN_CARD_COPY[locale];
  const heard = HEARD_COPY[locale];
  const record = RECORD_COPY[locale];
  if (reading.state === 'reading') {
    return (
      <p className={styles.townCardNote} aria-busy>
        {t.reading}
      </p>
    );
  }
  if (reading.state === 'failed') {
    return (
      <p className={styles.townCardNote} role="alert">
        {BENTO_COPY[locale].unreadable}
      </p>
    );
  }
  const { card } = reading;
  return (
    <>
      <section className={styles.townCardPart}>
        <p className={styles.townCardKicker}>{t.heardLatest}</p>
        {card.heard ? (
          <>
            <p className={styles.townCardTitle}>{card.heard.title}</p>
            <p className={styles.townCardNote}>
              {formatCivicDay(card.heard.heardAt, locale)} ·{' '}
              {heard.deskCount(countOf(card.heardTotal, locale), null)}
            </p>
          </>
        ) : (
          <p className={styles.townCardNote}>{heard.deskEmpty(town)}</p>
        )}
      </section>
      <section className={styles.townCardPart}>
        <p className={styles.townCardKicker}>{t.closedLatest}</p>
        {card.closure ? (
          <>
            <p className={styles.townCardTitle}>
              <RecordStamp state={card.closure.state} locale={locale} />{' '}
              <Link href={`${localePrefix(locale)}/votes/${card.closure.id}`}>{card.closure.title}</Link>
            </p>
            <p className={styles.townCardNote}>
              {card.closure.closedAt ? `${formatCivicDay(card.closure.closedAt, locale)} · ` : null}
              {LEDGER_COPY[locale].closed(countOf(card.closedTotal, locale))}
            </p>
          </>
        ) : (
          <p className={styles.townCardNote}>{record.deskEmpty}</p>
        )}
      </section>
    </>
  );
}

/** What a town's card prints: its name, its record, and the way to its table. */
function TownCardBody({ town, locale }: { readonly town: string; readonly locale: Locale }) {
  return (
    <article className={styles.townCard}>
      <h3 className={styles.townCardName}>{town}</h3>
      <TownRecord town={town} locale={locale} />
      <Cta href={municipalityHref(town, locale)} onward>
        {TOWN_CARD_COPY[locale].table(town)}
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
