'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { MUNICIPALITIES } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile, type TileKind } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { PillGroup } from '@/components/press/money/PillGroup';
import { Notice, Skeleton, Tally } from '@/components/press/money/Tally';
import type { Locale } from '@/lib/i18n';
import { formatCurrency, intlTagOf } from '../../coin/components/format';
import { Shekels } from '../../coin/components/Shekels';
import money from '@/components/press/money/Money.module.css';
import styles from './TreasuryDashboard.module.css';

interface Transaction {
  id: string;
  type: 'deposit' | 'allocation' | 'withdrawal' | 'fee_claim' | 'token_purchase' | 'nft_mint';
  amountILS: number;
  amountSOL?: number;
  description: string;
  createdAt: string;
  voteTitle?: string;
}

/**
 * What the fund's two reads vouch for. The summary read carries the balance,
 * the SOL and the active votes; the ledger read carries the transactions.
 * Each is null where its read failed or carried no number, never zero.
 */
interface FundRead {
  readonly balanceILS: number | null;
  readonly balanceSOL: number | null;
  readonly activeVotes: number | null;
  readonly transactions: readonly Transaction[] | null;
}

type BoardState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly read: FundRead };

/** The figures the board prints, each derived from a read or withheld. */
interface FundFigures extends FundRead {
  readonly local: number | null;
  readonly external: number | null;
  readonly resolved: number | null;
  /** Every local shekel's worth once outside support is added; no basis without local money. */
  readonly multiplier: number | null;
}

/** The split the receipt prints (its own words: 70% to the fund, 30% to operations). */
const FUND_SHARE = 0.7;
const OPS_SHARE = 1 - FUND_SHARE;
/** The ledger rows one read returns; the votes figure counts within them. */
const LEDGER_WINDOW = 25;

const LOCAL_PLATE = '/press/routes/route-local.webp';

/** A ledger line's date, as the shared `formatDate` sets it, in the edition's locale. */
const DATE_FORMAT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' };

const PILLS = MUNICIPALITIES.map((name) => ({ value: name as string, label: name }));

const NO_READ: FundRead = { balanceILS: null, balanceSOL: null, activeVotes: null, transactions: null };

const numberOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const sumOf = (transactions: readonly Transaction[], types: readonly Transaction['type'][]): number =>
  transactions
    .filter((tx) => types.includes(tx.type))
    .reduce((sum, tx) => sum + Math.max(0, tx.amountILS), 0);

/** The board's figures from its reads; anything a read did not vouch for stays null. */
function figuresOf(board: BoardState): FundFigures {
  const read = board.status === 'ready' ? board.read : NO_READ;
  const { transactions } = read;
  const local = transactions === null ? null : sumOf(transactions, ['deposit']);
  const external = transactions === null ? null : sumOf(transactions, ['token_purchase', 'fee_claim']);
  const resolved =
    transactions === null ? null : new Set(transactions.map((tx) => tx.voteTitle).filter(Boolean)).size;
  const multiplier = local !== null && external !== null && local > 0 ? (local + external) / local : null;
  return { ...read, local, external, resolved, multiplier };
}

const shareStyle = (share: number): CSSProperties => ({ ['--share' as string]: share });

interface TreasuryDashboardProps {
  locale?: Locale;
}

interface TreasuryDashboardCopy {
  txTypes: Record<Transaction['type'], string>;
  allocationAria: (localPct: string, externalPct: string) => string;
  allocationLocal: string;
  allocationExternal: string;
  emptyTitle: string;
  emptyText: string;
  boardKicker: string;
  boardTitle: string;
  boardTitleRed: string;
  selectLabel: string;
  statBalance: string;
  statLocal: string;
  statLocalMeta: string;
  statExternal: string;
  statExternalMeta: string;
  statMultiplier: string;
  multiplierMeta: (x: string) => string;
  allocationTitle: string;
  receiptKicker: string;
  receiptFund: string;
  receiptOps: string;
  receiptTotal: string;
  receiptFooter: string;
  /** `{n}` is the ledger window the figure counts within. */
  resolvedLabel: string;
  activeLabel: string;
  historyTitle: string;
}

const COPY: Record<Locale, TreasuryDashboardCopy> = {
  he: {
    txTypes: {
      deposit: 'הפקדה',
      allocation: 'הקצאה',
      withdrawal: 'משיכה',
      fee_claim: 'תביעת עמלות',
      token_purchase: 'רכישת טוקנים',
      nft_mint: 'הנפקת NFT',
    },
    allocationAria: (localPct, externalPct) =>
      `תרומות מקומיות ${localPct} אחוז, תמיכה חיצונית ${externalPct} אחוז`,
    allocationLocal: 'תרומות מקומיות',
    allocationExternal: 'תמיכה חיצונית',
    emptyTitle: 'בקרוב',
    emptyText: 'הדשבורד החי ייפתח עם ההצבעה הראשונה.',
    boardKicker: 'הדשבורד החי',
    boardTitle: 'לוח שקיפות',
    boardTitleRed: 'בזמן אמת.',
    selectLabel: 'בחירת רשות',
    statBalance: 'יתרה כוללת',
    statLocal: 'תרומות מקומיות',
    statLocalMeta: 'מתושבי הרשות',
    statExternal: 'תמיכה חיצונית',
    statExternalMeta: 'מתומכים חיצוניים',
    statMultiplier: 'מכפיל SocialFi',
    multiplierMeta: (x) => `כל ₪1 מקומי הפך ל-₪${x}`,
    allocationTitle: 'התפלגות הכנסות',
    receiptKicker: 'חלוקה · ALLOCATION',
    receiptFund: '70% לקרן הרשות',
    receiptOps: '30% תפעול הפלטפורמה',
    receiptTotal: 'סך הקרן',
    receiptFooter: 'כל סכום מתועד · חתום בבלוקצ׳יין · ביקורת חשבונאית עצמאית',
    resolvedLabel: 'הצבעות ב־{n} הרשומות האחרונות',
    activeLabel: 'הצבעות פעילות',
    historyTitle: 'היסטוריית תנועות',
  },
  en: {
    txTypes: {
      deposit: 'Deposit',
      allocation: 'Allocation',
      withdrawal: 'Withdrawal',
      fee_claim: 'Fee claim',
      token_purchase: 'Token purchase',
      nft_mint: 'NFT mint',
    },
    allocationAria: (localPct, externalPct) =>
      `Local contributions ${localPct} percent, external support ${externalPct} percent`,
    allocationLocal: 'Local contributions',
    allocationExternal: 'External support',
    emptyTitle: 'Coming soon',
    emptyText: 'The live dashboard opens with the first vote.',
    boardKicker: 'The live dashboard',
    boardTitle: 'A transparency board,',
    boardTitleRed: 'in real time.',
    selectLabel: 'Choose a municipality',
    statBalance: 'Total balance (ILS)',
    statLocal: 'Local contributions',
    statLocalMeta: 'From the municipality’s residents',
    statExternal: 'External support',
    statExternalMeta: 'From outside backers',
    statMultiplier: 'SocialFi multiplier',
    multiplierMeta: (x) => `Every local ₪1 became ₪${x}`,
    allocationTitle: 'Revenue breakdown',
    receiptKicker: 'The split · ALLOCATION',
    receiptFund: '70% to the municipal fund',
    receiptOps: '30% platform operations',
    receiptTotal: 'Fund total',
    receiptFooter: 'Every amount recorded · Signed on the blockchain · Independent accounting audit',
    resolvedLabel: 'Votes in the latest {n} entries',
    activeLabel: 'Active votes',
    historyTitle: 'Transaction history',
  },
};

/**
 * The live fund board in the bento print (docs/SITE_BENTO.md §5): a
 * `mosaic` of the chosen municipality's figures (the balance as the one
 * floating glass figure, the multiplier on spot) beside its plate, then a
 * `column` of the ledger, the split and the local/external breakdown. The
 * municipality pills stay mounted while a read is in flight; only the
 * figures wait. A failed read withholds its figures and says so.
 */
export function TreasuryDashboard({ locale = 'he' }: TreasuryDashboardProps) {
  const t = COPY[locale];
  const m = MONEY_COPY[locale].treasury;
  const { withheld } = BENTO_COPY[locale];
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>(MUNICIPALITIES[0]);
  const [board, setBoard] = useState<BoardState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const fetchTreasury = async () => {
      try {
        // Summary: { treasury: { balanceILS, balanceSOL, totalCollectedILS, activeVotesCount, ... } }
        const res = await fetch(`/api/treasury/${selectedMunicipality}`);
        const summary = res.ok
          ? (((await res.json()).treasury as Record<string, unknown> | null | undefined) ?? null)
          : null;

        // Ledger from the dedicated endpoint (the split + resolved count are
        // derived from it - never fabricated). A failed read stays null.
        let transactions: Transaction[] | null = null;
        try {
          const txRes = await fetch(
            `/api/treasury/${selectedMunicipality}/transactions?limit=${LEDGER_WINDOW}`
          );
          if (txRes.ok) {
            const txData = await txRes.json();
            transactions = ((txData.transactions || []) as Record<string, unknown>[]).map(
              (row): Transaction => ({
                id: String(row.id),
                type: row.type as Transaction['type'],
                amountILS: typeof row.amountILS === 'number' ? row.amountILS : 0,
                amountSOL: typeof row.amountSOL === 'number' ? row.amountSOL : undefined,
                description:
                  (row.description as string) ||
                  COPY[locale].txTypes[row.type as Transaction['type']] ||
                  '',
                createdAt: String(row.createdAt),
                voteTitle: row.voteTitle as string | undefined,
              })
            );
          }
        } catch {
          // No ledger read: its figures stay withheld.
        }

        if (cancelled) return;
        setBoard({
          status: 'ready',
          read: {
            balanceILS: summary
              ? numberOf(summary.totalCollectedILS) ?? numberOf(summary.balanceILS)
              : null,
            balanceSOL: summary ? numberOf(summary.balanceSOL) : null,
            activeVotes: summary ? numberOf(summary.activeVotesCount) : null,
            transactions,
          },
        });
      } catch (err) {
        console.error('Error fetching treasury:', err);
        if (!cancelled) setBoard({ status: 'error' });
      }
    };

    fetchTreasury();
    return () => {
      cancelled = true;
    };
  }, [selectedMunicipality, locale]);

  // A new municipality empties the figures, never the board: the pills stay put.
  const choose = (value: string) => {
    if (value === selectedMunicipality) return;
    setSelectedMunicipality(value);
    setBoard({ status: 'loading' });
  };

  const loading = board.status === 'loading';
  const f = figuresOf(board);
  const failed =
    board.status === 'error' ||
    (board.status === 'ready' && (f.balanceILS === null || f.transactions === null));
  const plate =
    BENTO_COPY[locale].plates.find((p) => p.src === LOCAL_PLATE) ?? BENTO_COPY[locale].rail;
  const shekels = (value: number | null) => <Shekels value={value} locale={locale} withheld={withheld} />;
  const share = (part: number) => (f.balanceILS === null ? null : f.balanceILS * part);

  return (
    <>
      <Sheet composition="mosaic" label={`${t.boardTitle} ${t.boardTitleRed}`} id="board">
        <Tile area="head" kind="paper" mark={1} className={styles.head}>
          <Kicker className={styles.live}>
            <i className={styles.liveDot} aria-hidden />
            {t.boardKicker}
          </Kicker>
          <Title>
            {t.boardTitle} <span className={money.red}>{t.boardTitleRed}</span>
          </Title>
          <PillGroup
            pills={PILLS}
            value={selectedMunicipality}
            onChange={choose}
            label={t.selectLabel}
            className={styles.picker}
          />
          <p className={styles.srOnly} role="status">
            {loading ? m.loadingLabel : ''}
          </p>
          {failed ? <Notice>{m.errorText}</Notice> : null}
        </Tile>

        <Stat
          area="a"
          kind="glass"
          mark={2}
          label={t.statBalance}
          loading={loading}
          figure={shekels(f.balanceILS)}
          meta={f.balanceSOL === null ? null : `${f.balanceSOL.toFixed(2)} SOL`}
        />
        <Stat
          area="b"
          kind="paper"
          mark={3}
          label={t.statLocal}
          loading={loading}
          figure={shekels(f.local)}
          meta={t.statLocalMeta}
        />
        <Stat
          area="c"
          kind="paper"
          mark={4}
          label={t.statExternal}
          loading={loading}
          figure={shekels(f.external)}
          meta={t.statExternalMeta}
        />
        <Stat
          area="d"
          kind="spot"
          mark={5}
          label={t.statMultiplier}
          loading={loading}
          figure={
            f.multiplier === null ? (
              <Figure value={null} locale={locale} withheld={withheld} />
            ) : (
              <span>
                {f.multiplier.toFixed(2)}
                <span className={styles.times}>x</span>
              </span>
            )
          }
          meta={f.multiplier === null ? null : t.multiplierMeta(f.multiplier.toFixed(2))}
        />
        <Stat
          area="e"
          kind="paper"
          mark={6}
          label={t.resolvedLabel.replace('{n}', String(LEDGER_WINDOW))}
          loading={loading}
          figure={<Figure value={f.resolved} locale={locale} withheld={withheld} />}
        />
        <Stat
          area="f"
          kind="paper"
          mark={7}
          label={t.activeLabel}
          loading={loading}
          figure={<Figure value={f.activeVotes} locale={locale} withheld={withheld} />}
        />

        <Tile area="tall" kind="media" mark={8}>
          <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
          <Notch corner="top-center" mark={9}>
            <Tag dot>{selectedMunicipality}</Tag>
          </Notch>
        </Tile>
      </Sheet>

      <Sheet composition="column" label={t.historyTitle} id="history">
        <Tile area="head" kind="bare" mark={1}>
          <Title>{t.historyTitle}</Title>
        </Tile>

        <Tile area="strip" kind="paper" mark={2} className={styles.strip}>
          {loading ? (
            <span className={styles.skeletons} aria-hidden>
              <Skeleton />
              <Skeleton />
              <Skeleton />
              <Skeleton size="sm" />
            </span>
          ) : f.transactions === null ? (
            <p className={styles.quiet}>
              <Figure value={null} locale={locale} withheld={withheld} />
            </p>
          ) : f.transactions.length > 0 ? (
            <ol className={styles.txList}>
              {f.transactions.map((tx) => (
                <TransactionRow key={tx.id} transaction={tx} locale={locale} typeLabels={t.txTypes} />
              ))}
            </ol>
          ) : (
            <ComingSoonBoard t={t} />
          )}
        </Tile>

        <Tile area="foot" kind="paper" mark={3} className={styles.receipt}>
          <Kicker>{t.receiptKicker}</Kicker>
          {loading ? (
            <span className={styles.skeletons} aria-hidden>
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </span>
          ) : (
            <Tally
              rows={[
                { label: t.receiptFund, value: shekels(share(FUND_SHARE)) },
                { label: t.receiptOps, value: shekels(share(OPS_SHARE)) },
                { label: t.receiptTotal, value: shekels(f.balanceILS), strong: true },
              ]}
            />
          )}
          <p className={styles.receiptFooter}>{t.receiptFooter}</p>
        </Tile>

        <Tile area="tall" kind="paper" mark={4} className={styles.allocationTile}>
          <div className={styles.pinned}>
            <TitleSm as="h2">{t.allocationTitle}</TitleSm>
            {loading ? (
              <span className={styles.skeletons} aria-hidden>
                <Skeleton />
                <Skeleton />
              </span>
            ) : (
              <AllocationLedger local={f.local} external={f.external} t={t} withheld={withheld} />
            )}
          </div>
        </Tile>
      </Sheet>
    </>
  );
}

/* ---------- Pieces ---------- */

interface StatProps {
  readonly area: string;
  readonly kind: TileKind;
  readonly mark: number;
  readonly label: string;
  readonly loading: boolean;
  readonly figure: ReactNode;
  readonly meta?: string | null;
}

/** One of the board's figures: its label, the figure (or its placeholder), a line under it. */
function Stat({ area, kind, mark, label, loading, figure, meta }: StatProps) {
  return (
    <Tile area={area} kind={kind} mark={mark} className={styles.stat}>
      <Kicker>{label}</Kicker>
      <div className={styles.statBody}>
        {loading ? <Skeleton size="lg" /> : <BigFigure className={money.amount}>{figure}</BigFigure>}
        {meta && !loading ? <p className={styles.statMeta}>{meta}</p> : null}
      </div>
    </Tile>
  );
}

/** Local against external money, as two measured shares; withheld without both reads or any money. */
function AllocationLedger({
  local,
  external,
  t,
  withheld,
}: {
  local: number | null;
  external: number | null;
  t: TreasuryDashboardCopy;
  withheld: string;
}) {
  const total = local !== null && external !== null ? local + external : null;
  const measured = total !== null && total > 0;
  const localPct = measured ? ((local ?? 0) / total) * 100 : null;
  const externalPct = measured ? ((external ?? 0) / total) * 100 : null;
  const rows = [
    { name: t.allocationLocal, share: localPct, tone: undefined },
    { name: t.allocationExternal, share: externalPct, tone: 'ink' },
  ] as const;

  return (
    <div
      className={styles.allocation}
      role="img"
      aria-label={
        localPct !== null && externalPct !== null
          ? t.allocationAria(localPct.toFixed(0), externalPct.toFixed(0))
          : withheld
      }
    >
      {rows.map((row) => (
        <div key={row.name} className={styles.allocationRow}>
          <span className={styles.allocationName}>{row.name}</span>
          <span className={styles.allocationPct}>{row.share === null ? null : `${row.share.toFixed(0)}%`}</span>
          <span className={money.meter} data-size="lg">
            <span className={money.meterFill} data-tone={row.tone} style={shareStyle(row.share ?? 0)} />
          </span>
        </div>
      ))}
      {measured ? null : <p className={styles.quiet}>{withheld}</p>}
    </div>
  );
}

/** Single ledger line - type · description · date · amount. */
function TransactionRow({
  transaction,
  locale,
  typeLabels,
}: {
  transaction: Transaction;
  locale: Locale;
  typeLabels: TreasuryDashboardCopy['txTypes'];
}) {
  const label = typeLabels[transaction.type];
  const isPositive = transaction.amountILS >= 0;
  const date = new Date(transaction.createdAt);

  return (
    <li className={styles.tx}>
      <span className={styles.txType}>
        <Tag>{label}</Tag>
      </span>
      <span className={styles.txInfo}>
        <span className={styles.txDesc}>
          <bdi>{transaction.description}</bdi>
        </span>
        {transaction.voteTitle ? (
          <span className={styles.txVote}>
            <bdi>{transaction.voteTitle}</bdi>
          </span>
        ) : null}
      </span>
      {Number.isNaN(date.getTime()) ? null : (
        <time className={styles.txDate} dateTime={transaction.createdAt}>
          {new Intl.DateTimeFormat(intlTagOf(locale), DATE_FORMAT).format(date)}
        </time>
      )}
      <span className={styles.txAmount} data-sign={isPositive ? 'in' : 'out'}>
        {isPositive ? '+' : ''}
        {formatCurrency(transaction.amountILS, locale)}
      </span>
    </li>
  );
}

/** Honest "coming soon" empty state - never fake metrics. */
function ComingSoonBoard({ t }: { t: TreasuryDashboardCopy }) {
  return (
    <div className={styles.empty}>
      <i className={styles.liveDot} aria-hidden />
      <TitleSm as="p">{t.emptyTitle}</TitleSm>
      <Lede>{t.emptyText}</Lede>
    </div>
  );
}
