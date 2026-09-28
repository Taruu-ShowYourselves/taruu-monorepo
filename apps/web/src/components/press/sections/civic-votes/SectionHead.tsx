import type { MouseEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import type { CivicScope } from '@/lib/living-consensus/domain';
import { formatCount } from '@/lib/living-consensus/civic-format';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import type { CivicVotesCopy } from './copy';
import styles from './CivicVotes.module.css';

interface SectionHeadProps {
  readonly headId: string;
  readonly town: string | null;
  readonly scopes: readonly CivicScope[];
  readonly locale: Locale;
  readonly t: CivicVotesCopy;
  /** Each town's link - a real URL, so a town opens in a new tab too. */
  readonly hrefFor: (scope: string) => string;
  /** When given, a plain click switches town in place instead of navigating. */
  readonly onPick?: (scope: string) => void;
  /** A town is loading - the list says so, and stays usable. */
  readonly busy?: boolean;
}

const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

function TownLinks({
  scopes,
  current,
  locale,
  hrefFor,
  onPick,
}: Pick<SectionHeadProps, 'scopes' | 'locale' | 'hrefFor' | 'onPick'> & { current: string }) {
  return (
    <ul className={styles.towns}>
      {scopes.map((scope) => (
        <li key={scope.id}>
          <a
            className={styles.townLink}
            href={hrefFor(scope.id)}
            aria-current={scope.id === current ? 'page' : undefined}
            onClick={
              onPick
                ? (event) => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    onPick(scope.id);
                  }
                : undefined
            }
          >
            {scope.id} <span className={styles.nums}>({formatCount(scope.openCount, locale)})</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The section's head: kicker, the town as the title, the deck, and every town. */
export function SectionHead({
  headId,
  town,
  scopes,
  locale,
  t,
  hrefFor,
  onPick,
  busy = false,
}: SectionHeadProps) {
  const links = { locale, hrefFor, onPick, current: town ?? '' };
  return (
    <header className={styles.head} aria-busy={busy || undefined}>
      <p className={styles.kicker}>{t.kicker}</p>
      {/* Focus lands here when a topic answered from the section has left it (`focusAfter`). */}
      <h2 id={headId} className={styles.town} tabIndex={-1}>
        {town ?? t.allTowns}
      </h2>
      <p className={styles.deck}>{t.deck}</p>
      <nav aria-label={t.townsLabel}>
        <TownLinks scopes={scopes.slice(0, CIVIC_VOTES.scopeLinks)} {...links} />
        {scopes.length > CIVIC_VOTES.scopeLinks ? (
          <details className={styles.allTowns}>
            <summary>{t.allTowns}</summary>
            <TownLinks scopes={scopes.slice(CIVIC_VOTES.scopeLinks)} {...links} />
          </details>
        ) : null}
      </nav>
    </header>
  );
}
