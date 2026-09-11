'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { KNESSET_SCOPE } from '@sync/shared';
import { isMunicipality, municipalityHref } from '@/components/uikit/municipality-link';
import { Segmented } from '@/components/press';
import { localePrefix, type Locale } from '@/lib/i18n';
import { useReducedMotion } from '@/hooks';
import { sidesOf, type DoorArena, type DoorTopic } from './ballot';
import { DOOR_COPY } from './copy';
import { BallotSides } from './BallotSides';
import { StandingRail } from './StandingRail';
import { PreLaunchDoor } from './PreLaunchDoor';
import styles from './DoorScreen.module.css';

/** How often the door re-reads the tallies. Matches the API's own cache window. */
const REFRESH_MS = 30_000;

interface ApiOption {
  id: string;
  label: string;
  voteCount: number;
}

interface ApiVote {
  id: string;
  title: string;
  municipality: string;
  status: string;
  participantCount: number;
  options?: ApiOption[];
}

interface DoorScreenProps {
  /** Already ordered by the server - see `orderForDoor`. */
  topics: DoorTopic[];
  locale: Locale;
}

/**
 * Homepage variant 2 - the door.
 *
 * One live question, two ways to answer it. The control edition argues its
 * case across a broadsheet; this one tests the opposite hypothesis - that what
 * stops a resident is the distance to their first ballot, not the absence of
 * an argument for taking one.
 *
 * The page opens by saying what it is and how it works, because a stranger
 * who cannot answer "what is this place" will not answer anything else
 * either. Then it names the arena, then it asks.
 *
 * Everything a reader can act on is server-rendered and works before this
 * component hydrates: both sides are links carrying `?option=`. Hydration
 * adds the tally refresh, the arena switch, and the next-question pull, and
 * none of the three is load-bearing.
 */
export function DoorScreen({ topics, locale }: DoorScreenProps) {
  const t = DOOR_COPY[locale];
  const reduced = useReducedMotion();

  const [live, setLive] = useState(topics);
  /* Open on whichever arena actually has something in it, local first. */
  const [arena, setArena] = useState<DoorArena>(() =>
    topics.some((topic) => topic.arena === 'local') ? 'local' : 'knesset'
  );
  const [index, setIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);

  /* Only the figures are refreshed, never the running order. Re-ranking on a
     poll would slide a different question under a reader mid-decision - the
     door would be answering a question they had not read. */
  useEffect(() => {
    if (topics.length === 0) return;
    let cancelled = false;

    const pull = async () => {
      setRefreshing(true);
      try {
        const res = await fetch('/api/votes?status=active&include=options');
        if (!res.ok) throw new Error(`votes ${res.status}`);
        const data = (await res.json()) as { votes?: ApiVote[] };
        if (cancelled) return;

        const fresh = new Map(
          (data.votes ?? [])
            .filter((v) => v.status === 'active')
            .map((v) => [v.id, v] as const)
        );

        setLive((current) =>
          current.map((topic) => {
            const next = fresh.get(topic.id);
            if (!next?.options) return topic;
            return {
              ...topic,
              participantCount: next.participantCount,
              options: next.options.map((o) => ({
                id: o.id,
                text: o.label,
                votes: o.voteCount,
              })),
            };
          })
        );
        setStale(false);
      } catch {
        /* The numbers on screen are still the last true ones - say so rather
           than blanking them or inventing a retry spinner. */
        if (!cancelled) setStale(true);
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    };

    const timer = setInterval(pull, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [topics.length]);

  const counts = useMemo(
    () => ({
      local: live.filter((topic) => topic.arena === 'local').length,
      knesset: live.filter((topic) => topic.arena === 'knesset').length,
    }),
    [live]
  );

  const queue = useMemo(
    () => live.filter((topic) => topic.arena === arena),
    [live, arena]
  );

  const topic = queue[index] ?? null;
  const sides = useMemo(() => (topic ? sidesOf(topic.options) : null), [topic]);

  const chooseArena = useCallback((next: DoorArena) => {
    setArena(next);
    setIndex(0);
  }, []);

  const showNext = useCallback(() => {
    setIndex((i) => (i + 1) % Math.max(queue.length, 1));
  }, [queue.length]);

  const place = topic
    ? isMunicipality(topic.municipality)
      ? { name: topic.municipality, href: municipalityHref(topic.municipality, locale) }
      : topic.municipality === KNESSET_SCOPE
        ? { name: topic.municipality, href: `${localePrefix(locale)}/knesset` }
        : { name: topic.municipality, href: null }
    : null;

  const swap = reduced
    ? { initial: false as const, animate: {}, exit: {} }
    : {
        initial: { opacity: 0, clipPath: 'inset(0 0 100% 0)' },
        animate: { opacity: 1, clipPath: 'inset(0 0 0% 0)' },
        exit: { opacity: 0, clipPath: 'inset(100% 0 0 0)' },
        transition: { duration: 0.26, ease: [0.2, 0, 0, 1] as const },
      };

  return (
    <div className={`np-page ${styles.screen}`}>
      <div className={styles.stage}>
        {/* Beat 1 - what this place is, and how a ballot here actually works.
            Outside the swap: neither changes when the question does, and
            re-animating them on every swap would say they might. */}
        <header className={`${styles.intro} ${styles.rise}`}>
          <span className={styles.wordmark}>{t.wordmark}</span>
          <p className={styles.orient}>{t.orient}</p>
          <ol className={styles.mechanism}>
            {t.mechanism.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </header>

        {live.length === 0 ? (
          <PreLaunchDoor locale={locale} />
        ) : (
          <>
            {/* Beat 2 - which arena. A switch rather than a mixed queue: a
                resident who never sees that Knesset questions are open here
                cannot choose to answer one, and the national stream is not a
                footnote to the municipal one. */}
            <div className={`${styles.arena} ${styles.rise}`} style={{ '--door-i': 1 } as CSSProperties}>
              <span className={styles.arenaLabel}>{t.arenaLabel}</span>
              <Segmented
                aria-label={t.arenaLabel}
                value={arena}
                onChange={chooseArena}
                segments={[
                  {
                    value: 'local' as DoorArena,
                    label: `${t.arenaLocal} · ${counts.local.toLocaleString(locale === 'he' ? 'he-IL' : 'en-US')}`,
                  },
                  {
                    value: 'knesset' as DoorArena,
                    label: `${t.arenaKnesset} · ${counts.knesset.toLocaleString(locale === 'he' ? 'he-IL' : 'en-US')}`,
                  },
                ]}
              />
            </div>

            {!topic || !sides ? (
              <p className={styles.arenaEmpty}>{t.arenaEmpty}</p>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={topic.id} className={styles.ballot} {...swap}>
                  <p className={`${styles.kicker} ${styles.rise}`}>
                    <span className={styles.livedot} aria-hidden />
                    {place?.href ? (
                      <Link href={place.href} className={styles.placeLink}>
                        {t.openIn(place.name)}
                      </Link>
                    ) : (
                      t.openIn(place?.name ?? '')
                    )}
                  </p>

                  <h1
                    className={`${styles.question} ${styles.rise}`}
                    style={{ '--door-i': 1 } as CSSProperties}
                  >
                    {topic.title}
                  </h1>

                  <p
                    className={`${styles.ask} ${styles.rise}`}
                    style={{ '--door-i': 2 } as CSSProperties}
                  >
                    <strong className={styles.askLead}>{t.ask}</strong>{' '}
                    <span className={styles.askMechanic}>{t.askMechanic}</span>
                  </p>

                  <div className={styles.rise} style={{ '--door-i': 3 } as CSSProperties}>
                    <BallotSides
                      voteId={topic.id}
                      question={topic.title}
                      sides={sides}
                      locale={locale}
                    />
                  </div>

                  {/* Inside the swap: the standing belongs to this question.
                      Outside, it stayed put while the question under it
                      changed - the one moment where a tally on screen would
                      describe a different ballot. */}
                  <div
                    className={`${styles.standing} ${styles.rise}`}
                    style={{ '--door-i': 4 } as CSSProperties}
                  >
                    <StandingRail
                      sides={sides}
                      participantCount={topic.participantCount}
                      refreshing={refreshing}
                      locale={locale}
                    />
                    {stale ? <p className={styles.notice}>{t.refreshFailed}</p> : null}
                  </div>
                </motion.div>
              </AnimatePresence>
            )}
          </>
        )}
      </div>

      <footer className={styles.foot}>
        <div className={styles.footLinks}>
          {queue.length > 1 ? (
            <button
              type="button"
              className={styles.next}
              onClick={showNext}
              aria-label={t.nextTopicAria}
            >
              <span className={styles.glyph} aria-hidden>{t.arrow}</span>
              {t.nextTopic}
            </button>
          ) : null}

          {live.length > 0 ? (
            <Link href={`${localePrefix(locale)}/votes`} className={styles.allTopics}>
              <span className={styles.glyph} aria-hidden>{t.arrow}</span>
              {t.allTopicsOf(live.length)}
            </Link>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
