'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { DotDisc, Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { PillGroup } from '@/components/press/money/PillGroup';
import { Notice, Skeleton } from '@/components/press/money/Tally';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import { wordsAt, type LaunchWords } from '@/lib/launch';
import { WHATSAPP_LINK, formatCurrency, formatPercent } from './format';
import { Shekels } from './Shekels';
import money from '@/components/press/money/Money.module.css';
import styles from '../page.module.css';

interface TrendingCoin {
  voteId: string;
  voteTitle: string;
  municipality: string;
  priceChange24h: number | null;
  volume24h: number | null;
  totalRaised: number;
  tokenMint?: string;
  imageUrl?: string | null;
  createdAt?: string;
}

/** The market read: in flight, failed, or the coins it returned. */
type MarketRead =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly coins: readonly TrendingCoin[] };

interface CoinMarketProps {
  locale?: Locale;
}

interface CoinMarketCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  standfirst: string;
  loadError: string;
  loadingLabel: string;
  filterLabel: string;
  segmentAll: string;
  marketLabel: string;
  colToken: string;
  colMuni: string;
  colRaised: string;
  colChange: string;
  colVolume: string;
  emptyTitle: string;
  emptyText: string;
  foundersCta: string;
}

const COPY: Record<Locale, LaunchWords<CoinMarketCopy>> = {
  he: {
    kicker: 'מטבע ההצבעה · BAGS.FM',
    headline: 'להשקיע בהחלטה של',
    headlineRed: 'הרוב.',
    standfirst:
      'כל הצבעה מקבלת BAG משלה ב-bags.fm: מטבע ממים מבוסס בלוקצ׳יין, ממותג סביב הפלטפורמה, שמאפשר לאנשים מבחוץ להשקיע בתנועה הכלכלית של ההצבעה, בדיוק כמו במניה, ולתמוך בביצוע החלטת הרוב. ככל שה-BAG גדל, לנושא יש יותר משאבים אמיתיים מאחוריו. כל מספר מאומת, שקוף וחתום בבלוקצ׳יין.',
    loadError: 'לא הצלחנו לטעון את שוק ה-BAGS כרגע.',
    loadingLabel: 'טוען',
    filterLabel: 'סינון לפי רשות',
    segmentAll: 'הכול',
    marketLabel: 'שוק ה-BAGS',
    colToken: 'BAG / הצבעה',
    colMuni: 'רשות',
    colRaised: 'גויס · ₪',
    colChange: '24ש׳',
    colVolume: 'מחזור 24ש׳',
    emptyTitle: 'עוד לא נפתחו BAGS.',
    emptyText:
      'ה-BAG הראשון ייפתח ב-bags.fm עם ההצבעה הראשונה, ב-04.08.26. עדכון יישלח בקבוצת המייסדים.',
    foundersCta: 'קבוצת המייסדים',
    live: { emptyText: 'עוד לא נפתח BAG ב-bags.fm. עדכון יישלח בקבוצת המייסדים.' },
  },
  en: {
    kicker: 'The vote’s coin · BAGS.FM',
    headline: 'Invest in the decision of',
    headlineRed: 'the majority.',
    standfirst:
      'Every vote gets a BAG of its own on bags.fm: a blockchain-based meme coin, branded around the platform, that lets outsiders invest in the vote’s economic momentum, just like a share, and support the execution of the majority’s decision. As the BAG grows, the issue has more real resources behind it. Every number is verified, transparent and sealed on the blockchain.',
    loadError: 'We could not load the BAGS market right now.',
    loadingLabel: 'Loading',
    filterLabel: 'Filter by municipality',
    segmentAll: 'All',
    marketLabel: 'The BAGS market',
    colToken: 'BAG / vote',
    colMuni: 'Municipality',
    colRaised: 'Raised · ₪',
    colChange: '24h',
    colVolume: '24h volume',
    emptyTitle: 'No BAGS have opened yet.',
    emptyText:
      'The first BAG will open on bags.fm with the first vote, on 04.08.26. An update will go out in the founders’ group.',
    foundersCta: 'The founders’ group',
    live: { emptyText: 'No BAG has opened on bags.fm yet. An update will go out in the founders’ group.' },
  },
};

const ALL = 'all';
const MARKET_TITLE_ID = 'coin-market-title';

/** Build a token symbol/name pair for display (API trending has no symbol field). */
function deriveSymbol(coin: TrendingCoin): string {
  if (coin.tokenMint) return `${coin.tokenMint.slice(0, 4).toUpperCase()}`;
  return coin.voteId.slice(0, 4).toUpperCase();
}

/** The sum of one measured field over the coins; a field the read left out adds nothing. */
const sumOf = (coins: readonly TrendingCoin[], field: (coin: TrendingCoin) => number): number =>
  coins.reduce((sum, coin) => {
    const value = field(coin);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);

/** A coin's raise as a share of the leader's, for its meter. */
/** A column's total, or null when any row is unmeasured: a partial sum is not a total. */
const measuredSum = (values: readonly (number | null)[]): number | null =>
  values.reduce<number | null>((sum, value) => (sum === null || value === null ? null : sum + value), 0);

const shareOf = (raised: number, top: number): number =>
  top > 0 && Number.isFinite(raised) ? Math.max(0, Math.min(100, (raised / top) * 100)) : 0;

/**
 * The BAGS market in the bento print (docs/SITE_BENTO.md §5): a `split`
 * opening (the headline, the plate, the live count, the ways on) and a
 * `notch` band whose slab is the market itself, beside the filter and the
 * two sums over what the filter shows. Every figure is the read's or is
 * withheld; a failed read never prints as zero.
 */
export function CoinMarket({ locale = 'he' }: CoinMarketProps) {
  const t = wordsAt(COPY[locale], Date.now());
  const m = MONEY_COPY[locale].coin;
  const { withheld, slab: plate } = BENTO_COPY[locale];
  const [read, setRead] = useState<MarketRead>({ status: 'loading' });
  const [muni, setMuni] = useState<string>(ALL);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/bags/trending?limit=50');
        if (!res.ok) throw new Error('bad status');
        const data = await res.json();
        if (!Array.isArray(data.coins)) throw new Error('no coins in the read');
        if (!cancelled) setRead({ status: 'ready', coins: data.coins });
      } catch {
        if (!cancelled) setRead({ status: 'error' });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const coins = useMemo(() => (read.status === 'ready' ? read.coins : []), [read]);
  const settled = read.status === 'ready';

  const municipalities = useMemo(() => {
    const set = new Set<string>();
    coins.forEach((c) => c.municipality && set.add(c.municipality));
    return Array.from(set);
  }, [coins]);

  const filtered = useMemo(
    () => (muni === ALL ? coins : coins.filter((c) => c.municipality === muni)),
    [coins, muni]
  );

  const pills = useMemo(
    () => [
      { value: ALL, label: t.segmentAll },
      ...municipalities.map((name) => ({ value: name, label: name })),
    ],
    [municipalities, t.segmentAll]
  );

  return (
    <>
      <Sheet composition="split" height="opening" label={t.kicker}>
        <Tile area="text" kind="paper" mark={1} className={styles.lead}>
          <Display className={money.display}>
            {t.headline} <span className={money.red}>{t.headlineRed}</span>
          </Display>
          <Lede>{t.standfirst}</Lede>
        </Tile>

        <Tile area="slab" kind="media" mark={2}>
          <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
          <Notch corner="bottom-start" mark={3}>
            <Tag dot>{t.kicker}</Tag>
          </Notch>
        </Tile>

        <Tile area="a" kind="spot" mark={4} className={styles.count}>
          <Kicker>{t.marketLabel}</Kicker>
          <div className={styles.countFigure}>
            <BigFigure className={styles.figure}>
              <Figure value={settled ? coins.length : null} locale={locale} withheld={withheld} />
            </BigFigure>
            <Lede>{m.countLabel}</Lede>
          </div>
        </Tile>

        <Tile area="b" kind="paper" mark={5} className={styles.ways}>
          <DotDisc rings={6} className={styles.disc} />
          <Cta href={WHATSAPP_LINK} external tone="primary" onward>
            {t.foundersCta}
          </Cta>
          <Cta href={navHref(locale, 'economics')} tone="secondary">
            {m.economicsCta}
          </Cta>
        </Tile>
      </Sheet>

      <Sheet composition="notch" label={t.marketLabel} id="market">
        <Tile area="a" kind="paper" mark={1} className={styles.filter}>
          <Kicker>{t.filterLabel}</Kicker>
          <BigFigure className={styles.figure}>
            <Figure value={settled ? municipalities.length : null} locale={locale} withheld={withheld} />
          </BigFigure>
          <Lede>{t.colMuni}</Lede>
          {municipalities.length > 0 ? (
            <PillGroup pills={pills} value={muni} onChange={setMuni} label={t.filterLabel} />
          ) : null}
        </Tile>

        <Tile area="slab" kind="paper" mark={2} className={styles.market}>
          <Title id={MARKET_TITLE_ID}>{t.marketLabel}</Title>
          <MarketBody read={read} coins={filtered} locale={locale} t={t} />
        </Tile>

        <Tile area="b" kind="ink" mark={3} className={styles.total}>
          <Kicker>{t.colRaised}</Kicker>
          <BigFigure className={money.amount}>
            <Shekels value={settled ? sumOf(filtered, (c) => c.totalRaised) : null} locale={locale} withheld={withheld} />
          </BigFigure>
        </Tile>

        <Tile area="c" kind="paper" mark={4} className={styles.total}>
          <Kicker>{t.colVolume}</Kicker>
          <BigFigure className={money.amount}>
            <Shekels value={settled ? measuredSum(filtered.map((c) => c.volume24h)) : null} locale={locale} withheld={withheld} />
          </BigFigure>
        </Tile>
      </Sheet>
    </>
  );
}

/* ---------- The market's slab: its rows, or the read's state ---------- */

interface MarketBodyProps {
  readonly read: MarketRead;
  readonly coins: readonly TrendingCoin[];
  readonly locale: Locale;
  readonly t: CoinMarketCopy;
}

function MarketBody({ read, coins, locale, t }: MarketBodyProps) {
  if (read.status === 'loading') return <MarketSkeleton label={t.loadingLabel} />;
  if (read.status === 'error') return <Notice>{t.loadError}</Notice>;
  if (coins.length === 0) return <EmptyMarket t={t} />;
  return <MarketTable coins={coins} locale={locale} t={t} />;
}

function MarketTable({ coins, locale, t }: Omit<MarketBodyProps, 'read'>) {
  const { withheld } = BENTO_COPY[locale];
  const topRaised = coins.reduce((max, c) => Math.max(max, Number.isFinite(c.totalRaised) ? c.totalRaised : 0), 0);
  return (
    <div className={styles.table}>
      <div className={styles.columns} aria-hidden>
        <span>{t.colToken}</span>
        <span>{t.colMuni}</span>
        <span>{t.colRaised}</span>
        <span>{t.colChange}</span>
        <span>{t.colVolume}</span>
      </div>
      <ol className={styles.rows} aria-labelledby={MARKET_TITLE_ID}>
        {coins.map((coin, i) => {
          const change = coin.priceChange24h;
          const share = { ['--share' as string]: shareOf(coin.totalRaised, topRaised) } as CSSProperties;
          return (
            <li key={coin.voteId}>
              <Link className={styles.row} href={`${localePrefix(locale)}/coin/${coin.voteId}`}>
                <span className={styles.token}>
                  <span className={styles.rank}>{String(i + 1).padStart(2, '0')}</span>
                  <span className={styles.name}>
                    <span className={styles.symbol}>{deriveSymbol(coin)}</span>
                    <span className={styles.issue}>
                      <bdi>{coin.voteTitle}</bdi>
                    </span>
                  </span>
                </span>

                <span className={styles.cell}>
                  <span className={styles.cellLabel}>{t.colMuni}</span>
                  <span>
                    <bdi>{coin.municipality || '-'}</bdi>
                  </span>
                </span>

                <span className={styles.cell}>
                  <span className={styles.cellLabel}>{t.colRaised}</span>
                  <span className={styles.raised}>{formatCurrency(coin.totalRaised, locale)}</span>
                  <span className={money.meter} aria-hidden>
                    <span className={money.meterFill} style={share} />
                  </span>
                </span>

                <span className={styles.cell}>
                  <span className={styles.cellLabel}>{t.colChange}</span>
                  {change === null ? (
                    <span>{withheld}</span>
                  ) : (
                    <span className={change >= 0 ? styles.up : styles.down}>
                      <span aria-hidden>{change >= 0 ? '↗' : '↘'}</span>{' '}
                      {/* A signed figure reads left to right in either edition. */}
                      <span dir="ltr">{formatPercent(change)}</span>
                    </span>
                  )}
                </span>

                <span className={styles.cell}>
                  <span className={styles.cellLabel}>{t.colVolume}</span>
                  <span>
                    {coin.volume24h === null ? withheld : formatCurrency(coin.volume24h, locale)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------- States ---------- */

function MarketSkeleton({ label }: { readonly label: string }) {
  return (
    <div className={styles.skeletonRows} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={styles.skeletonRow}>
          <Skeleton size="sm" />
          <Skeleton />
        </span>
      ))}
    </div>
  );
}

function EmptyMarket({ t }: { readonly t: CoinMarketCopy }) {
  return (
    <div className={styles.empty}>
      <TitleSm>{t.emptyTitle}</TitleSm>
      <Lede>{t.emptyText}</Lede>
      <Cta href={WHATSAPP_LINK} external tone="primary" onward>
        {t.foundersCta}
      </Cta>
    </div>
  );
}
