import { civicSceneVotes } from '@/server/read/civic-scene';
import { civicBallots } from '@/server/read/civic-ballots';
import { closedBallots } from '@/server/read/closed-ballots';
import { KNESSET_SCOPE } from '@sync/shared';
import { buildScopes } from '@/lib/living-consensus/build-scene';
import type { VoteVariant } from '@/lib/living-consensus/civic-votes';
import type { Locale } from '@/lib/i18n';
import { CIVIC_VOTES_COPY } from './copy';
import { CivicVotesClient } from './CivicVotesClient';
import { CivicVotesLive } from './CivicVotesLive';
import { SectionHead } from './SectionHead';
import { ClosedRecord } from './ClosedRecord';
import { localePrefix } from '@/lib/i18n';
import styles from './CivicVotes.module.css';

interface CivicVotesDeskProps {
  readonly locale: Locale;
  readonly variant: VoteVariant;
  /** Requested town (`?scope=`); the busiest town when absent or unknown. */
  readonly scope: string | null;
  readonly topic: string | null;
  /** My Concerns: `?cat=` and `?q=` as they arrived. */
  readonly concerns: string | null;
  readonly query: string | null;
  /** The path the section lives on, for the town links. */
  readonly path: string;
  /**
   * `preview`: towns are server links (the preview route reads `?scope=`).
   * `home`: a cached page - the leading town ships with it, others load on
   * demand. What Was Decided and Since You Were Here always render as preview.
   */
  readonly mode?: 'preview' | 'home';
}

/**
 * The civic votes section (docs/CIVIC_VOTES_SECTION.md): one town's open
 * questions, in the chosen variant. The town index comes from the scene read;
 * the town's ballots from their own read. Towns are links - the choice is in
 * the URL, and every town is one request away.
 */
export async function CivicVotesDesk({
  locale,
  variant,
  scope,
  topic,
  concerns,
  query,
  path,
  mode = 'preview',
}: CivicVotesDeskProps) {
  const t = CIVIC_VOTES_COPY[locale];
  const renderedAt = Date.now();
  const scene = await civicSceneVotes();
  if (scene.isErr()) {
    return (
      <section className={styles.section}>
        <p className={styles.notice}>{t.unavailable}</p>
      </section>
    );
  }
  const scopes = buildScopes(scene.value);
  const current = scopes.find((entry) => entry.id === scope)?.id ?? scopes[0]?.id ?? null;
  const headId = `civic-votes-${variant}`;
  const townHref = (town: string) => `${path}?${new URLSearchParams({ scope: town }).toString()}`;
  const head = (town: string | null) => (
    <SectionHead
      headId={headId}
      town={town}
      scopes={scopes}
      locale={locale}
      t={t}
      hrefFor={townHref}
    />
  );
  if (mode === 'home' && current && variant !== 'record' && variant !== 'since') {
    const ballots = await civicBallots(current, renderedAt);
    return (
      <section className={styles.section} aria-labelledby={headId} data-variant={variant}>
        {ballots.isErr() ? (
          <>
            {head(current)}
            <p className={styles.notice}>{t.unavailable}</p>
          </>
        ) : (
          <CivicVotesLive
            variant={variant}
            locale={locale}
            headId={headId}
            scopes={scopes}
            initialScope={current}
            initialBallots={ballots.value}
            renderedAt={renderedAt}
          />
        )}
      </section>
    );
  }
  if (variant === 'record') {
    const [city, knesset] = await Promise.all([
      current ? closedBallots(current, renderedAt) : null,
      closedBallots(KNESSET_SCOPE, renderedAt),
    ]);
    const openQuery = current ? `?${new URLSearchParams({ scope: current }).toString()}` : '';
    return (
      <section
        className={styles.section}
        aria-labelledby={`civic-votes-${variant}`}
        data-variant={variant}
      >
        {head(current)}
        <ClosedRecord
          locale={locale}
          t={t}
          openHref={`${localePrefix(locale)}/votes/preview/next${openQuery}`}
          columns={[
            {
              key: 'city',
              heading: `${t.recordCity}${current ? ` · ${current}` : ''}`,
              ballots: city && city.isOk() ? city.value : null,
            },
            {
              key: 'knesset',
              heading: t.recordKnesset,
              ballots: knesset.isOk() ? knesset.value : null,
            },
          ]}
        />
      </section>
    );
  }
  const [ballots, closed] = await Promise.all([
    current ? civicBallots(current, renderedAt) : null,
    // Since You Were Here reads the town's closures beside its open ballots.
    current && variant === 'since' ? closedBallots(current, renderedAt) : null,
  ]);

  return (
    <section className={styles.section} aria-labelledby={headId} data-variant={variant}>
      {head(current)}
      {ballots === null ? (
        <p className={styles.notice}>{t.empty}</p>
      ) : ballots.isErr() ? (
        <p className={styles.notice}>{t.unavailable}</p>
      ) : (
        <CivicVotesClient
          key={current}
          variant={variant}
          locale={locale}
          ballots={ballots.value}
          renderedAt={renderedAt}
          initialTopic={topic}
          initialConcerns={concerns}
          initialQuery={query}
          scope={current}
          closed={closed && closed.isOk() ? closed.value : null}
        />
      )}
    </section>
  );
}
