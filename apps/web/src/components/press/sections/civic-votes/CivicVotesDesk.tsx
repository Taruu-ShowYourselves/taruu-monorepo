import { civicSceneVotes } from '@/server/read/civic-scene';
import { civicBallots } from '@/server/read/civic-ballots';
import { buildScopes } from '@/lib/living-consensus/build-scene';
import type { VoteVariant } from '@/lib/living-consensus/civic-votes';
import { formatCount } from '@/lib/living-consensus/civic-format';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import type { CivicScope } from '@/lib/living-consensus/domain';
import type { Locale } from '@/lib/i18n';
import { CIVIC_VOTES_COPY } from './copy';
import { CivicVotesClient } from './CivicVotesClient';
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
}

function townHref(path: string, scope: string) {
  return `${path}?${new URLSearchParams({ scope }).toString()}`;
}

function TownLinks({
  scopes,
  current,
  path,
  locale,
}: {
  scopes: readonly CivicScope[];
  current: string;
  path: string;
  locale: Locale;
}) {
  return (
    <ul className={styles.towns}>
      {scopes.map((scope) => (
        <li key={scope.id}>
          <a
            className={styles.townLink}
            href={townHref(path, scope.id)}
            aria-current={scope.id === current ? 'page' : undefined}
          >
            {scope.id} <span className={styles.nums}>({formatCount(scope.openCount, locale)})</span>
          </a>
        </li>
      ))}
    </ul>
  );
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
  const ballots = current ? await civicBallots(current, renderedAt) : null;
  const headId = `civic-votes-${variant}`;

  return (
    <section className={styles.section} aria-labelledby={headId} data-variant={variant}>
      <header className={styles.head}>
        <p className={styles.kicker}>{t.kicker}</p>
        <h2 id={headId} className={styles.town}>
          {current ?? t.allTowns}
        </h2>
        <p className={styles.deck}>{t.deck}</p>
        <nav aria-label={t.townsLabel}>
          <TownLinks
            scopes={scopes.slice(0, CIVIC_VOTES.scopeLinks)}
            current={current ?? ''}
            path={path}
            locale={locale}
          />
          {scopes.length > CIVIC_VOTES.scopeLinks ? (
            <details className={styles.allTowns}>
              <summary>{t.allTowns}</summary>
              <TownLinks
                scopes={scopes.slice(CIVIC_VOTES.scopeLinks)}
                current={current ?? ''}
                path={path}
                locale={locale}
              />
            </details>
          ) : null}
        </nav>
      </header>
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
        />
      )}
    </section>
  );
}
