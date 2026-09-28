'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VoteVariant } from '@/lib/living-consensus/civic-votes';
import type { CivicScope } from '@/lib/living-consensus/domain';
import { CIVIC_VOTES_COPY } from './copy';
import { CivicVotesClient } from './CivicVotesClient';
import { SectionHead } from './SectionHead';
import styles from './CivicVotes.module.css';

interface CivicVotesLiveProps {
  readonly variant: VoteVariant;
  readonly locale: Locale;
  readonly headId: string;
  readonly scopes: readonly CivicScope[];
  readonly initialScope: string;
  readonly initialBallots: readonly CivicBallot[];
  readonly renderedAt: number;
}

type Status = 'ready' | 'loading' | 'failed';

const scopeHref = (scope: string) => `?${new URLSearchParams({ scope }).toString()}`;

/**
 * The section on a cached page (the homepage): the leading town arrives with
 * the page; any other town loads from /api/civic-ballots on demand - the same
 * pattern the Living Consensus field uses. The town and the topic stay in the
 * URL (`?scope=`, `?topic=`), and a shared link opens on them.
 */
export function CivicVotesLive({
  variant,
  locale,
  headId,
  scopes,
  initialScope,
  initialBallots,
  renderedAt,
}: CivicVotesLiveProps) {
  const t = CIVIC_VOTES_COPY[locale];
  const [scope, setScope] = useState(initialScope);
  const [ballots, setBallots] = useState(initialBallots);
  const [status, setStatus] = useState<Status>('ready');
  // The topic a shared link names; read on the client, as the page is cached.
  const [topic, setTopic] = useState<string | null>(null);
  const request = useRef(0);

  const load = useCallback(async (next: string) => {
    const ticket = ++request.current;
    setStatus('loading');
    try {
      const response = await fetch(`/api/civic-ballots?municipality=${encodeURIComponent(next)}`);
      if (!response.ok) throw new Error(`civic ballots ${response.status}`);
      const body = (await response.json()) as { ballots: CivicBallot[] };
      if (ticket !== request.current) return;
      setScope(next);
      setBallots(body.ballots);
      setStatus('ready');
      const url = new URL(window.location.href);
      url.searchParams.set('scope', next);
      window.history.replaceState(window.history.state, '', url);
    } catch {
      if (ticket === request.current) setStatus('failed');
    }
  }, []);

  // A shared link opens on its town, and on its topic.
  useEffect(() => {
    const params = new URL(window.location.href).searchParams;
    setTopic(params.get('topic'));
    const wanted = params.get('scope');
    if (wanted && wanted !== initialScope && scopes.some((entry) => entry.id === wanted)) {
      void load(wanted);
    }
  }, [initialScope, scopes, load]);

  return (
    <>
      <SectionHead
        headId={headId}
        town={scope}
        scopes={scopes}
        locale={locale}
        t={t}
        hrefFor={scopeHref}
        onPick={(next) => void (next === scope ? undefined : load(next))}
        busy={status === 'loading'}
      />
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status === 'loading' ? t.opening : status === 'failed' ? t.unavailable : ''}
      </p>
      {status === 'failed' ? <p className={styles.notice}>{t.unavailable}</p> : null}
      <div className={styles.live} data-loading={status === 'loading' || undefined}>
        <CivicVotesClient
          key={scope}
          variant={variant}
          locale={locale}
          ballots={ballots}
          renderedAt={renderedAt}
          initialTopic={topic}
          initialConcerns={null}
          initialQuery={null}
          scope={scope}
        />
      </div>
    </>
  );
}
