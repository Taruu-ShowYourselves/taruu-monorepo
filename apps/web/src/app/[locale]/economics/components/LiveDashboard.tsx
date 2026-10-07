'use client';

import { useEffect, useState } from 'react';
import { COLOPHON_COPY } from '@sync/civic/press/Colophon.copy';
import { ECON_DASHBOARD_COPY } from '@sync/civic/press/Economics.copy';
import { EXPLAIN_COPY } from '@sync/civic/press/Explain.copy';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { navHref, type Locale } from '@/lib/i18n';
import { wordsAt } from '@/lib/launch';
import styles from '@/components/press/explain/Explain.module.css';

interface NetworkStats {
  totalRaised: number;
  activeVotes: number;
  /** Ballots cast (user_votes rows), not distinct residents; labelled as such. */
  totalVoters: number;
  municipalities: number;
  weeklyGrowth: number;
}

interface TrendingCoin {
  voteId: string;
  voteTitle: string;
  municipality: string;
  priceChange24h: number | null;
  volume24h: number | null;
  totalRaised: number;
  tokenMint?: string;
  imageUrl?: string | null;
}

/**
 * The live dashboard (docs/SITE_BENTO.md §5) as a `column`: the network's
 * four figures in the strip, the read's state in the foot, the leading BAGS
 * in the tall tile. The reads are the page's own, unchanged: /api/stats/network
 * and /api/bags/trending, refreshed every 30 seconds. A figure prints only
 * from a read; while loading or after a failure it is withheld.
 */
export function LiveDashboard({ locale }: { locale: Locale }) {
  const t = wordsAt(ECON_DASHBOARD_COPY[locale], Date.now());
  const x = EXPLAIN_COPY[locale];
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [coins, setCoins] = useState<TrendingCoin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const [statsRes, coinsRes] = await Promise.all([
          fetch('/api/stats/network'),
          fetch('/api/bags/trending?limit=5'),
        ]);

        if (statsRes.ok) {
          const statsData = await statsRes.json();
          setStats(statsData.stats);
        }

        if (coinsRes.ok) {
          const coinsData = await coinsRes.json();
          setCoins(coinsData.coins || []);
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError(t.loadError);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
    // Refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [t.loadError]);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat(t.numberLocale, {
      style: 'currency',
      currency: 'ILS',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  const formatNumber = (num: number) => new Intl.NumberFormat(t.numberLocale).format(num);

  const formatPercent = (num: number) => `${num >= 0 ? '+' : ''}${(num * 100).toFixed(0)}%`;

  // Pilot honesty: "no real activity yet" is a composed pre-launch state.
  const hasActivity = Boolean(stats && stats.totalVoters > 0) || coins.length > 0;
  const withheld = loading ? x.loading : '-';

  const figures = [
    { label: t.statRaised, value: stats ? formatCurrency(stats.totalRaised) : null },
    { label: t.statActiveVotes, value: stats ? formatNumber(stats.activeVotes) : null },
    { label: t.statVoters, value: stats ? formatNumber(stats.totalVoters) : null },
    { label: t.statMunicipalities, value: stats ? formatNumber(stats.municipalities) : null },
  ];

  return (
    <Sheet composition="column" label={t.kicker}>
      <Tile area="head" kind="bare" mark={1}>
        <Kicker>{t.kicker}</Kicker>
        <Title>
          {t.headlineLead} <span className={styles.accent}>{t.headlineAccent}</span>
        </Title>
        <Lede>{t.standfirst}</Lede>
      </Tile>
      <Tile area="strip" kind="paper" mark={2}>
        <dl className={styles.figures} aria-busy={loading}>
          {figures.map((figure) => (
            <div key={figure.label} className={styles.figureCell}>
              <dt className={styles.figureLabel}>{figure.label}</dt>
              <dd className={styles.figureValue}>
                {figure.value ?? <span className={styles.meta}>{withheld}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </Tile>
      <Tile area="foot" kind="paper" mark={3}>
        <div role="status">
          {loading ? (
            <p className={styles.meta}>{x.loading}</p>
          ) : error ? (
            <p className={styles.empty}>{error}</p>
          ) : !hasActivity ? (
            <div className={styles.stack}>
              <TitleSm>{t.preLaunchTitle}</TitleSm>
              <Lede>{t.preLaunchBody}</Lede>
            </div>
          ) : (
            <Tag dot>{t.kicker}</Tag>
          )}
        </div>
        <div className={styles.actions}>
          <Cta href={navHref(locale, 'treasury')} tone="secondary" onward>
            {COLOPHON_COPY[locale].treasury}
          </Cta>
        </div>
      </Tile>
      <Tile area="tall" kind="paper" mark={4}>
        <TitleSm>{t.trendingTitle}</TitleSm>
        {coins.length > 0 ? (
          <ol className={styles.rows}>
            {coins.map((coin) => (
              <li key={coin.voteId} className={styles.rowItem}>
                <span className={styles.stepBody}>
                  <strong>{coin.voteTitle}</strong>
                  <MunicipalityLink name={coin.municipality} className={styles.meta} locale={locale} />
                </span>
                <span className={styles.stepBody}>
                  {coin.priceChange24h === null ? (
                    <span className={styles.meta}>{withheld}</span>
                  ) : (
                    <span className={coin.priceChange24h >= 0 ? styles.accent : styles.meta}>
                      {formatPercent(coin.priceChange24h)}
                    </span>
                  )}
                  <span className={styles.meta}>{formatCurrency(coin.totalRaised)}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.empty}>{loading ? x.loading : x.trendingEmpty}</p>
        )}
      </Tile>
    </Sheet>
  );
}
