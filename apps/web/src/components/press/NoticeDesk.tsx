'use client';

import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { BentoMain } from '@/components/press/bento/BentoMain';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { DotDisc } from '@/components/press/bento/parts';
import { Action, BigFigure, Cta, Display, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import kit from '@/components/press/bento/Bento.module.css';
import styles from './NoticeDesk.module.css';

/** What a notice says, in one edition. */
export interface Notice {
  readonly kicker: string;
  readonly headline: string;
  readonly lede: string;
  /** Names the action that tries the page again; a notice with a retry prints it first. */
  readonly retry?: string;
}

interface NoticeDeskProps {
  /** Names the page for tests and wireframe captures. */
  readonly page: string;
  readonly notice: Readonly<Record<Locale, Notice>>;
  /** The figure the notice prints, when it has one (a 404's code). */
  readonly code?: string;
  /** Tries the page again (the error boundary's `reset`); printed only with a notice's `retry`. */
  readonly onRetry?: () => void;
}

const EDITIONS = [
  { locale: 'he', dir: 'rtl' },
  { locale: 'en', dir: 'ltr' },
] as const satisfies readonly { locale: Locale; dir: 'rtl' | 'ltr' }[];

/**
 * A notice printed in place of a page, as a press correction in the bento
 * print (docs/SITE_BENTO.md §5): one `split` opening. It prints where no
 * page could, so it reads no params and carries both editions, Hebrew
 * first, with every way back in both: the 404, and a page whose record
 * could not be read (docs/SITE_BENTO_LIVE.md §2).
 */
export function NoticeDesk({ page, notice, code, onRetry }: NoticeDeskProps) {
  const [first, second] = EDITIONS;
  const plate = BENTO_COPY.he.rail;

  return (
    <BentoMain page={page}>
      <Sheet composition="split" height="opening" label={notice.he.headline}>
        <Tile area="text" kind="paper" mark={1} className={styles.text}>
          <div lang={first.locale} dir={first.dir} className={styles.block}>
            <Display as="h1" className={styles.display}>
              {notice[first.locale].headline}
            </Display>
            <Lede>{notice[first.locale].lede}</Lede>
          </div>
          <div lang={second.locale} dir={second.dir} className={`${styles.block} ${styles.second}`}>
            <TitleSm as="p">{notice[second.locale].headline}</TitleSm>
            <Lede>{notice[second.locale].lede}</Lede>
          </div>
        </Tile>

        <Tile area="b" kind="paper" mark={2} className={styles.ways}>
          {EDITIONS.map(({ locale, dir }) => {
            const retry = onRetry ? notice[locale].retry : undefined;
            // One primary action per edition block, and only the first edition leads.
            const lead = locale === first.locale ? 'primary' : 'secondary';
            return (
              <div key={locale} lang={locale} dir={dir} className={styles.actions}>
                {retry ? (
                  <Action tone={lead} onClick={onRetry}>
                    {retry}
                  </Action>
                ) : null}
                <Cta href={localePath(locale)} tone={retry ? 'secondary' : lead} onward>
                  {MONEY_COPY[locale].notFound.homeCta}
                </Cta>
                <Cta href={navHref(locale, BENTO_COPY[locale].searchHref)} tone="secondary">
                  {BENTO_COPY[locale].search}
                </Cta>
              </div>
            );
          })}
        </Tile>

        <Tile area="slab" kind="media" mark={3}>
          <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>{notice.he.kicker}</Tag>
          </Notch>
        </Tile>

        <Tile area="a" kind="spot" mark={5} className={styles.code}>
          {code ? (
            <BigFigure as="p" className={styles.figure}>
              {code}
            </BigFigure>
          ) : null}
          <span className={kit.spotDots} aria-hidden>
            <DotDisc rings={3} />
            <DotDisc rings={3} />
            <DotDisc rings={3} />
          </span>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
