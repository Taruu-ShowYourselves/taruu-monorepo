'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { SealCard } from '@/components/press';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { DotDisc, Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { Notice, Skeleton, Tally } from '@/components/press/money/Tally';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { localePrefix, type Locale } from '@/lib/i18n';
import { WHATSAPP_LINK, formatCurrency, formatNumber } from './format';
import { Shekels } from './Shekels';
import kit from '@/components/press/bento/Bento.module.css';
import money from '@/components/press/money/Money.module.css';
import styles from '../[id]/page.module.css';

interface IssueCoin {
  id: string;
  voteId: string;
  tokenMint: string | null;
  tokenName: string;
  tokenSymbol: string;
  tokenDecimals?: number;
  totalSupply: string | null;
  totalPurchased: string | null;
  /** Stored in agorot - divide by 100 for ILS. */
  totalValueILS: number;
  tradingEnabled: boolean;
  isFrozen: boolean;
  launchTxHash?: string | null;
  holderCount: number;
  createdAt?: string;
}

interface Holder {
  id: string;
  displayName: string;
  walletAddress?: string | null;
  tokenAmount: string;
  /** Stored in agorot - divide by 100 for ILS. */
  investedILS: number;
  isLocalResident: boolean;
}

interface VoteInfo {
  title?: string;
  municipality?: string;
  status?: string;
}

/**
 * The dossier's reads. `missing` is a vote with no BAG (or no such vote);
 * `error` is a read that failed. A failed holders read leaves the coin
 * standing and withholds only the ledger.
 */
type DossierRead =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'missing' }
  | {
      readonly status: 'ready';
      readonly coin: IssueCoin;
      readonly vote: VoteInfo | null;
      readonly holders: readonly Holder[] | null;
    };

interface CoinDossierProps {
  voteId: string;
  locale?: Locale;
}

interface CoinDossierCopy {
  statusLabels: Record<string, string>;
  loadError: string;
  loadingLabel: string;
  emptyTitle: string;
  emptyText: string;
  emptyMarketCta: string;
  foundersCta: string;
  crumb: string;
  kicker: string;
  tradeLive: string;
  tradeFrozen: string;
  statRaised: string;
  statHolders: string;
  statSupply: string;
  statPurchased: string;
  backKicker: string;
  backLine1: string;
  backStrong: string;
  backLine2: string;
  backNote: string;
  backCta: string;
  backFrozen: string;
  backNotOpen: string;
  mintTitle: string;
  sealSupply: string;
  sealHolders: string;
  sealStatus: string;
  sealTrading: string;
  sealFrozen: string;
  noMint: string;
  explainerTitle: string;
  explainerText: string;
  voteCta: string;
  economicsLink: string;
  ledgerTitle: string;
  ledgerEmpty: string;
  colHolder: string;
  colAmount: string;
  colInvested: string;
  residentTag: string;
  externalTag: string;
}

const COPY: Record<Locale, CoinDossierCopy> = {
  he: {
    statusLabels: {
      active: 'פעילה',
      ended: 'הסתיימה',
      resolving: 'בהכרעה',
      resolved: 'הוכרעה',
      draft: 'טיוטה',
    },
    loadError: 'לא הצלחנו לטעון את תיק ה-BAG כרגע.',
    loadingLabel: 'טוען',
    emptyTitle: 'אין BAG להצבעה הזו.',
    emptyText:
      'ייתכן שההצבעה עדיין לא פתחה BAG ב-bags.fm, או שהמזהה שגוי. חזרו לשוק או הצטרפו לפיילוט.',
    emptyMarketCta: '← לשוק ה-BAGS',
    foundersCta: 'קבוצת המייסדים',
    crumb: '← שוק ה-BAGS',
    kicker: 'מטבע ההצבעה · BAGS.FM',
    tradeLive: '● נסחר',
    tradeFrozen: '□ קפוא',
    statRaised: 'גויס · ₪',
    statHolders: 'מחזיקים',
    statSupply: 'היצע כולל',
    statPurchased: 'נרכש',
    backKicker: 'גבו את ההחלטה · BACK',
    backLine1: 'כל אחד יכול לגבות את ה-BAG, תושב או מבחוץ.',
    backStrong: 'ההצבעה שמורה לתושבים מאומתים; הגיבוי הכלכלי פתוח לכולם.',
    backLine2: 'ככל שה-BAG גדל, לביצוע החלטת הרוב יש יותר משאבים אמיתיים מאחוריו.',
    backNote: 'המסחר רץ על bags.fm: מסילות כסף עצמאיות על בלוקצ׳יין ציבורי, מחוץ לפלטפורמה.',
    backCta: 'גבו ב-bags.fm',
    backFrozen: 'המסחר ב-BAG קפוא כרגע.',
    backNotOpen: 'ה-BAG עדיין לא נפתח למסחר.',
    mintTitle: 'הטבעה על השרשרת',
    sealSupply: 'היצע',
    sealHolders: 'מחזיקים',
    sealStatus: 'מצב',
    sealTrading: 'נסחר',
    sealFrozen: 'קפוא',
    noMint: 'טרם נרשמה כתובת הטבעה על השרשרת.',
    explainerTitle: 'איך זה עובד',
    explainerText:
      'לכל הצבעה נפתח BAG משלה ב-bags.fm: מטבע ממים מבוסס בלוקצ׳יין, ממותג סביב הפלטפורמה. תושבים מקומיים ואנשים מבחוץ קונים את ה-BAG ומשקיעים בתנועה הכלכלית של ההצבעה, בדיוק כמו במניה, כדי לתמוך בביצוע החלטת הרוב. ה-BAG שקוף, סחיר, וחתום בבלוקצ׳יין: ככל שהוא גדל, לנושא יש יותר משאבים אמיתיים מאחוריו.',
    voteCta: 'להצבעה שמאחורי ה-BAG',
    economicsLink: 'איך הכלכלה עובדת ←',
    ledgerTitle: 'פנקס המחזיקים',
    ledgerEmpty: 'עדיין אין מחזיקים רשומים ל-BAG הזה.',
    colHolder: 'מחזיק',
    colAmount: 'כמות',
    colInvested: 'הושקע · ₪',
    residentTag: 'תושב מאומת',
    externalTag: 'חיצוני',
  },
  en: {
    statusLabels: {
      active: 'Active',
      ended: 'Ended',
      resolving: 'Being resolved',
      resolved: 'Resolved',
      draft: 'Draft',
    },
    loadError: 'We could not load the BAG dossier right now.',
    loadingLabel: 'Loading',
    emptyTitle: 'No BAG for this vote.',
    emptyText:
      'The vote may not have opened a BAG on bags.fm yet, or the ID is wrong. Return to the market or join the pilot.',
    emptyMarketCta: '→ To the BAGS market',
    foundersCta: 'The founders’ group',
    crumb: '→ The BAGS market',
    kicker: 'The vote’s coin · BAGS.FM',
    tradeLive: '● Trading',
    tradeFrozen: '□ Frozen',
    statRaised: 'Raised · ₪',
    statHolders: 'Holders',
    statSupply: 'Total supply',
    statPurchased: 'Purchased',
    backKicker: 'Back the decision · BACK',
    backLine1: 'Anyone can back the BAG, resident or outsider.',
    backStrong: 'The vote is reserved for verified residents; the financial backing is open to all.',
    backLine2: 'As the BAG grows, the execution of the majority’s decision has more real resources behind it.',
    backNote: 'Trading runs on bags.fm: independent money rails on a public blockchain, outside the platform.',
    backCta: 'Back it on bags.fm',
    backFrozen: 'Trading in this BAG is currently frozen.',
    backNotOpen: 'The BAG has not yet opened for trading.',
    mintTitle: 'The on-chain mint',
    sealSupply: 'Supply',
    sealHolders: 'Holders',
    sealStatus: 'Status',
    sealTrading: 'Trading',
    sealFrozen: 'Frozen',
    noMint: 'No on-chain mint address has been recorded yet.',
    explainerTitle: 'How it works',
    explainerText:
      'Every vote opens a BAG of its own on bags.fm: a blockchain-based meme coin, branded around the platform. Local residents and outsiders buy the BAG and invest in the vote’s economic momentum, just like a share, to support the execution of the majority’s decision. The BAG is transparent, tradable and sealed on the blockchain: as it grows, the issue has more real resources behind it.',
    voteCta: 'To the vote behind the BAG',
    economicsLink: 'How the economics work →',
    ledgerTitle: 'The holders’ ledger',
    ledgerEmpty: 'No holders are registered for this BAG yet.',
    colHolder: 'Holder',
    colAmount: 'Amount',
    colInvested: 'Invested · ₪',
    residentTag: 'Verified resident',
    externalTag: 'External',
  },
};

const LEDGER_TITLE_ID = 'coin-ledger-title';

/** Agorot to shekels; null when the read carried no number. */
const toILS = (agorot: number): number | null => (Number.isFinite(agorot) ? agorot / 100 : null);

/** A count the API sends as a string or a number; '-' only where it sent none. */
const countOf = (value: string | number | null | undefined, locale: Locale): string => {
  const n = value === null || value === undefined ? Number.NaN : Number(value);
  return Number.isFinite(n) ? formatNumber(n, locale) : '-';
};

/** A response's JSON, or null when the body is not JSON. */
async function jsonOf(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

const plateOf = (locale: Locale, src: string) =>
  BENTO_COPY[locale].plates.find((plate) => plate.src === src) ?? BENTO_COPY[locale].rail;
const LOCAL_PLATE = '/press/routes/route-local.webp';

/**
 * One BAG's dossier in the bento print (docs/SITE_BENTO.md §5): a `ribbon`
 * (its name, the plate, the raise on spot, the counts, the ask to back it)
 * over a `split` (the holders' ledger, the mint, how it works). A vote with
 * no BAG, or a failed read, prints a `split` opening that says which.
 */
export function CoinDossier({ voteId, locale = 'he' }: CoinDossierProps) {
  const t = COPY[locale];
  const [read, setRead] = useState<DossierRead>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [coinRes, holdersRes, voteRes] = await Promise.all([
          fetch(`/api/votes/${voteId}/issue-coin`),
          fetch(`/api/votes/${voteId}/issue-coin/holders?limit=100`),
          fetch(`/api/votes/${voteId}`),
        ]);

        if (cancelled) return;

        // No such vote is a missing BAG; any other failure is a failed read.
        if (coinRes.status === 404) {
          setRead({ status: 'missing' });
          return;
        }
        if (!coinRes.ok) {
          setRead({ status: 'error' });
          return;
        }
        const coinData = (await jsonOf(coinRes)) as { issueCoin?: IssueCoin | null } | null;
        if (coinData === null) throw new Error('unreadable coin');
        if (!coinData.issueCoin) {
          if (!cancelled) setRead({ status: 'missing' });
          return;
        }

        const holdersData = holdersRes.ok
          ? ((await jsonOf(holdersRes)) as { holders?: unknown } | null)
          : null;
        const holders = Array.isArray(holdersData?.holders) ? (holdersData.holders as Holder[]) : null;

        const voteData = voteRes.ok
          ? ((await jsonOf(voteRes)) as { vote?: Record<string, unknown> } & Record<string, unknown> | null)
          : null;
        const v = voteData?.vote ?? voteData;
        const vote: VoteInfo | null = v
          ? {
              title: v.title as string | undefined,
              municipality: (v.municipality ?? v.municipalityId ?? v.municipality_id) as string | undefined,
              status: v.status as string | undefined,
            }
          : null;

        if (!cancelled) setRead({ status: 'ready', coin: coinData.issueCoin, vote, holders });
      } catch {
        if (!cancelled) setRead({ status: 'error' });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [voteId]);

  switch (read.status) {
    case 'loading':
      return <DossierLoading voteId={voteId} locale={locale} t={t} />;
    case 'error':
      return (
        <DossierMessage locale={locale} t={t} backLabel={t.crumb}>
          <Notice>{t.loadError}</Notice>
        </DossierMessage>
      );
    case 'missing':
      return (
        <DossierMessage locale={locale} t={t} title={t.emptyTitle} backLabel={t.emptyMarketCta}>
          <Lede>{t.emptyText}</Lede>
        </DossierMessage>
      );
    case 'ready':
      return <Dossier read={read} voteId={voteId} locale={locale} t={t} />;
  }
}

/* ---------- The dossier ---------- */

interface DossierProps {
  readonly read: Extract<DossierRead, { status: 'ready' }>;
  readonly voteId: string;
  readonly locale: Locale;
  readonly t: CoinDossierCopy;
}

function Dossier({ read, voteId, locale, t }: DossierProps) {
  const { coin, vote, holders } = read;
  const { withheld, rail } = BENTO_COPY[locale];
  const local = plateOf(locale, LOCAL_PLATE);
  const prefix = localePrefix(locale);
  const live = coin.tradingEnabled && !coin.isFrozen;
  const statusLabel = vote?.status ? t.statusLabels[vote.status] ?? vote.status : null;
  const holderCount = countOf(coin.holderCount, locale);
  const supply = countOf(coin.totalSupply, locale);

  return (
    <>
      <Sheet composition="ribbon" label={`${coin.tokenName} ${coin.tokenSymbol}`}>
        <Tile area="head" kind="paper" mark={1} className={styles.head}>
          <Link className={styles.crumb} href={`${prefix}/coin`}>
            {t.crumb}
          </Link>
          <Kicker>{t.kicker}</Kicker>
          <Display className={money.display}>
            {coin.tokenName} <span className={styles.symbol}>{coin.tokenSymbol}</span>
          </Display>
          <div className={styles.subline}>
            {vote?.title ? (
              <p className={styles.voteTitle}>
                <bdi>{vote.title}</bdi>
              </p>
            ) : null}
            <p className={styles.meta}>
              {vote?.municipality ? (
                <MunicipalityLink name={vote.municipality} locale={locale} className={styles.metaLink} />
              ) : null}
              {statusLabel ? <span>{statusLabel}</span> : null}
              <Tag>{live ? t.tradeLive : t.tradeFrozen}</Tag>
            </p>
          </div>
        </Tile>

        <Tile area="media" kind="media" mark={2}>
          <RisoField src={fieldSrcOf(rail.src, rail.alt)} alt={rail.alt} className={kit.field} />
        </Tile>

        <Tile area="ctrl" kind="spot" mark={3} className={styles.stat}>
          <Kicker>{t.statRaised}</Kicker>
          <BigFigure className={money.amount}>
            <Shekels value={toILS(coin.totalValueILS)} locale={locale} withheld={withheld} />
          </BigFigure>
        </Tile>

        <Tile area="note" kind="paper" mark={4} className={styles.stat}>
          <Tally
            rows={[
              { label: t.statHolders, value: holderCount },
              { label: t.statSupply, value: supply },
              { label: t.statPurchased, value: countOf(coin.totalPurchased, locale) },
            ]}
          />
        </Tile>

        <Tile area="wide" kind="ink" mark={5} className={styles.back}>
          <Kicker>{t.backKicker}</Kicker>
          <p className={styles.backLine}>
            {t.backLine1} <strong>{t.backStrong}</strong> {t.backLine2}
          </p>
          <Lede>{t.backNote}</Lede>
          <div className={money.push}>
            {live && coin.tokenMint ? (
              <Cta href={`https://bags.fm/${coin.tokenMint}`} external tone="secondary" onward>
                {t.backCta}
              </Cta>
            ) : (
              <p className={styles.closed}>
                <span aria-hidden>□</span> {coin.isFrozen ? t.backFrozen : t.backNotOpen}
              </p>
            )}
          </div>
        </Tile>
      </Sheet>

      <Sheet composition="split" label={t.ledgerTitle}>
        <Tile area="slab" kind="paper" mark={1} className={styles.ledger}>
          <div className={styles.ledgerHead}>
            <Title id={LEDGER_TITLE_ID}>{t.ledgerTitle}</Title>
            <span className={styles.ledgerCount}>
              <Figure value={holders === null ? null : holders.length} locale={locale} withheld={withheld} />
            </span>
          </div>
          <HoldersLedger holders={holders} locale={locale} t={t} />
        </Tile>

        <Tile area="a" kind="paper" mark={2} className={styles.mint}>
          <TitleSm as="h2">{t.mintTitle}</TitleSm>
          {coin.tokenMint ? (
            <SealCard
              hash={coin.tokenMint}
              status={live ? 'sealed' : 'pending'}
              href={`https://solscan.io/token/${coin.tokenMint}`}
              locale={locale}
              meta={[
                { label: t.sealSupply, value: supply },
                { label: t.sealHolders, value: holderCount },
                { label: t.sealStatus, value: live ? t.sealTrading : t.sealFrozen },
              ]}
            />
          ) : (
            <p className={styles.quiet}>{t.noMint}</p>
          )}
        </Tile>

        <Explainer voteId={voteId} locale={locale} t={t} />

        <Tile area="b" kind="media" mark={4}>
          <RisoField src={fieldSrcOf(local.src, local.alt)} alt={local.alt} className={kit.field} />
        </Tile>
      </Sheet>
    </>
  );
}

/** How a BAG works, and the ways to its vote and to the economics: words, not a read. */
function Explainer({ voteId, locale, t }: { readonly voteId: string; readonly locale: Locale; readonly t: CoinDossierCopy }) {
  const prefix = localePrefix(locale);
  return (
    <Tile area="text" kind="paper" mark={3} className={styles.explainer}>
      <TitleSm as="h2">{t.explainerTitle}</TitleSm>
      <Lede>{t.explainerText}</Lede>
      <div className={`${money.actions} ${money.push} ${styles.explainerWays}`}>
        <Cta href={`${prefix}/votes/${voteId}`} onward>
          {t.voteCta}
        </Cta>
        <Link href={`${prefix}/economics`} className={`${money.textLink} ${styles.inlineLink}`}>
          {t.economicsLink}
        </Link>
      </div>
    </Tile>
  );
}

function HoldersLedger({
  holders,
  locale,
  t,
}: {
  readonly holders: readonly Holder[] | null;
  readonly locale: Locale;
  readonly t: CoinDossierCopy;
}) {
  if (holders === null) return <Notice>{t.loadError}</Notice>;
  if (holders.length === 0) {
    return (
      <p className={styles.quiet}>
        <span aria-hidden>□</span> {t.ledgerEmpty}
      </p>
    );
  }
  return (
    <div className={styles.table}>
      <div className={styles.columns} aria-hidden>
        <span>{t.colHolder}</span>
        <span>{t.colAmount}</span>
        <span>{t.colInvested}</span>
      </div>
      <ul className={styles.rows} aria-labelledby={LEDGER_TITLE_ID}>
        {holders.map((h) => {
          const invested = toILS(h.investedILS);
          return (
            <li key={h.id} className={styles.holder}>
              <span className={styles.who}>
                <span className={styles.holderName}>
                  <bdi>{h.displayName}</bdi>
                </span>
                <Tag dot={h.isLocalResident}>{h.isLocalResident ? t.residentTag : t.externalTag}</Tag>
              </span>
              <span className={styles.cell}>
                <span className={styles.cellLabel}>{t.colAmount}</span>
                <span>{countOf(h.tokenAmount, locale)}</span>
              </span>
              <span className={styles.cell}>
                <span className={styles.cellLabel}>{t.colInvested}</span>
                <span>{invested === null ? '-' : formatCurrency(invested, locale)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- States ---------- */

/** The dossier's shape while its reads are in flight: every figure a placeholder. */
function DossierLoading({ voteId, locale, t }: { readonly voteId: string; readonly locale: Locale; readonly t: CoinDossierCopy }) {
  const { rail } = BENTO_COPY[locale];
  const local = plateOf(locale, LOCAL_PLATE);
  return (
    <>
      <Sheet composition="ribbon" label={t.kicker}>
        <Tile area="head" kind="paper" mark={1} className={styles.head}>
          <Link className={styles.crumb} href={`${localePrefix(locale)}/coin`}>
            {t.crumb}
          </Link>
          <Kicker as="h1">{t.kicker}</Kicker>
          <div className={styles.skeletons} role="status" aria-busy="true" aria-label={t.loadingLabel}>
            <Skeleton size="lg" />
            <Skeleton />
            <Skeleton size="sm" />
          </div>
        </Tile>
        <Tile area="media" kind="media" mark={2}>
          <RisoField src={fieldSrcOf(rail.src, rail.alt)} alt={rail.alt} className={kit.field} />
        </Tile>
        <Tile area="ctrl" kind="spot" mark={3} className={styles.stat}>
          <Kicker>{t.statRaised}</Kicker>
          <Skeleton size="lg" />
        </Tile>
        <Tile area="note" kind="paper" mark={4} className={styles.stat}>
          <span className={styles.skeletons}>
            <Skeleton />
            <Skeleton />
            <Skeleton />
          </span>
        </Tile>
        <Tile area="wide" kind="ink" mark={5} className={styles.back}>
          <Kicker>{t.backKicker}</Kicker>
          <span className={styles.skeletons}>
            <Skeleton />
            <Skeleton />
            <Skeleton size="sm" />
          </span>
        </Tile>
      </Sheet>

      <Sheet composition="split" label={t.ledgerTitle}>
        <Tile area="slab" kind="paper" mark={1} className={styles.ledger}>
          <Title>{t.ledgerTitle}</Title>
          <Skeleton size="block" />
        </Tile>
        <Tile area="a" kind="paper" mark={2} className={styles.mint}>
          <TitleSm as="h2">{t.mintTitle}</TitleSm>
          <Skeleton size="block" />
        </Tile>
        <Explainer voteId={voteId} locale={locale} t={t} />
        <Tile area="b" kind="media" mark={4}>
          <RisoField src={fieldSrcOf(local.src, local.alt)} alt={local.alt} className={kit.field} />
        </Tile>
      </Sheet>
    </>
  );
}

interface DossierMessageProps {
  readonly locale: Locale;
  readonly t: CoinDossierCopy;
  /** The opening's display line; without one, the desk's tag is the page's heading. */
  readonly title?: string;
  readonly backLabel: string;
  readonly children: ReactNode;
}

/** No BAG, or no read: what happened, in words, and the ways back. */
function DossierMessage({ locale, t, title, backLabel, children }: DossierMessageProps) {
  const plate = BENTO_COPY[locale].slab;
  const tag = <Tag dot>{t.kicker}</Tag>;
  return (
    <Sheet composition="split" height="opening" label={title ?? t.kicker}>
      <Tile area="text" kind="paper" mark={1} className={styles.message}>
        {title ? <Display className={money.display}>{title}</Display> : null}
        {children}
      </Tile>

      <Tile area="slab" kind="media" mark={2}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />
        <Notch corner="bottom-start" mark={3}>
          {title ? tag : <h1 className={styles.tagHeading}>{tag}</h1>}
        </Notch>
      </Tile>

      <Tile area="a" kind="paper" mark={4} className={styles.way}>
        <DotDisc rings={6} className={styles.disc} />
        <Cta href={`${localePrefix(locale)}/coin`} tone="secondary">
          {backLabel}
        </Cta>
      </Tile>

      <Tile area="b" kind="ink" mark={5} className={styles.way}>
        <Cta href={WHATSAPP_LINK} external tone="secondary" onward>
          {t.foundersCta}
        </Cta>
      </Tile>
    </Sheet>
  );
}
