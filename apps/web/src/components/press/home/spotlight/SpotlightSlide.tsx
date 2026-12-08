'use client';

import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import type { Count } from '@sync/civic/living-consensus/civic-format';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { SPOTLIGHT_COPY } from '@sync/civic/press/Spotlight.copy';
import { TallyBar } from '@/components/press/bento/TallyBar';
import { DotDisc } from '@/components/press/bento/parts';
import { Cta } from '@/components/press/bento/type';
import type { BoothBox } from '@/lib/home-bento';
import { cardFactsOf, type CardFacts } from '@/lib/home-spotlight';
import type { Locale } from '@/lib/i18n';
import styles from './Spotlight.module.css';

/** Where a card stands: the spotlight, the cascade within reach, or parked beyond it. */
export type SlideSpot = 'lead' | 'cascade' | 'parked';

export const spotOf = (distance: number, reach: number): SlideSpot =>
  distance === 0 ? 'lead' : Math.abs(distance) <= reach ? 'cascade' : 'parked';

interface SpotlightSlideProps {
  readonly box: BoothBox;
  readonly now: number | null;
  readonly locale: Locale;
  /** Signed, in reading order: positive is a later vote (`spotlightSlots`). */
  readonly distance: number;
  readonly reach: number;
  readonly position: { readonly ordinal: Count; readonly count: Count };
  /** The ballots the reader saw land on this vote (`useBallotBeats`); each prints one pulse. */
  readonly beat: number;
  /** Where the title and the action go: the vote's page, or on the demo the record. */
  readonly href: string;
  /** The action's words: the act, or on the demo the way back to the record. */
  readonly act: string;
  /** The empty state's action, named for the act. */
  readonly actFirst: string;
  /** The empty state's cuts sentence, only once the server read a floor (§3.5). */
  readonly emptyCuts: string | null;
  /** The population cuts, printed under the action of the spotlight's card only. */
  readonly cuts: ReactNode;
  readonly onBring: () => void;
}

/** The meta line: place and source, then the record's clock in words after a middle dot. */
function Meta({ facts, as: Element }: { readonly facts: CardFacts; readonly as: 'p' | 'span' }) {
  return (
    <Element className={styles.meta}>
      <span>{facts.place}</span>
      {facts.clock ? (
        <>
          <span aria-hidden> · </span>
          <span data-tone={facts.clock.tone}>{facts.clock.phrase}</span>
        </>
      ) : null}
    </Element>
  );
}

/**
 * One open vote as the spotlight prints it (docs/HOME_SPOTLIGHT.md §3.5,
 * §3.6): a group named by its place in the set, holding two faces in one
 * cell, so a card's box is the same whichever it shows and a move shifts
 * nothing but its print.
 *   - The spotlight's face: the meta line, the title (the link to the vote),
 *     the answer count as the lead figure, the bar and its legend, the one
 *     action above the cuts; with no ballots, the empty state in their place.
 *   - The cascade's face: its meta line, its title in two lines, its count
 *     and, once anyone has answered, its live bar; one button, stretched
 *     over the face, brings the vote to the spotlight, and no link.
 * Its headings nest under the spotlight's head (an h2): the title an h3,
 * the empty state's line an h4.
 * Each face is as tall as what it prints; the card's hidden face still
 * holds the stage's height, so the stage never shifts under a move.
 * The page shows one face per card (`Spotlight.module.css`); on a phone,
 * every card shows its spotlight face in the scroll row.
 */
export function SpotlightSlide({
  box,
  now,
  locale,
  distance,
  reach,
  position,
  beat,
  href,
  act,
  actFirst,
  emptyCuts,
  cuts,
  onBring,
}: SpotlightSlideProps) {
  const t = SPOTLIGHT_COPY[locale];
  const facts = cardFactsOf(box, now, locale);
  const answered = box.tally.total > 0;
  // One pulse per ballot the reader saw land, on whichever face the card shows.
  const pulse = beat > 0 ? <span key={beat} className={styles.beat} aria-hidden /> : null;
  // A parked card waits, unseen, behind the cascade's last card on its side:
  // never past the stage, and it rises from there when a move brings it in reach.
  const style = {
    ['--distance' as string]: Math.max(-reach, Math.min(reach, distance)),
  } as CSSProperties;

  return (
    <div
      role="group"
      aria-roledescription={t.slide}
      aria-label={t.position(position.ordinal, position.count)}
      className={styles.slide}
      data-spot={spotOf(distance, reach)}
      data-side={distance > 0 ? 'after' : distance < 0 ? 'before' : undefined}
      data-vote={box.vote.id}
      style={style}
    >
      <div className={styles.leadFace}>
        {pulse}
        <Meta facts={facts} as="p" />
        <h3 className={styles.title}>
          <Link href={href} className={styles.titleLink}>
            {facts.title}
          </Link>
        </h3>
        {answered ? (
          <>
            <p className={styles.lead}>
              <span className={styles.figure}>{facts.answers.text}</span>
              <span className={styles.caption}>{t.answers(facts.answers)}</span>
            </p>
            <TallyBar tally={box.tally} locale={locale} />
            <div className={styles.act}>
              <Cta href={href}>{act}</Cta>
            </div>
            {cuts}
          </>
        ) : (
          <div className={styles.empty}>
            <DotDisc rings={3} className={styles.emptyMark} />
            <h4 className={styles.emptyTitle}>{t.emptyTitle}</h4>
            <p className={styles.emptyBody}>
              {emptyCuts === null ? t.emptyBody : `${t.emptyBody} ${emptyCuts}`}
            </p>
            <div className={styles.act}>
              <Cta href={href}>{actFirst}</Cta>
            </div>
          </div>
        )}
      </div>

      <div className={styles.cascadeFace}>
        <div className={styles.cascadeBody}>
          <button
            type="button"
            className={styles.bring}
            aria-label={t.bring(facts.title)}
            onClick={onBring}
          >
            <Meta facts={facts} as="span" />
            <span className={styles.cascadeTitle}>{facts.title}</span>
            <span className={styles.cascadeCount}>
              {answered ? (
                <>
                  <span className={styles.figureInline}>{facts.answers.text}</span>{' '}
                  {t.answers(facts.answers)}
                </>
              ) : (
                LIVE_TALLY_COPY[locale].noVotes
              )}
            </span>
          </button>
          {answered ? (
            <div className={styles.cascadeBar} aria-hidden>
              <TallyBar tally={box.tally} locale={locale} labels={false} />
            </div>
          ) : null}
        </div>
        {pulse}
      </div>
    </div>
  );
}
