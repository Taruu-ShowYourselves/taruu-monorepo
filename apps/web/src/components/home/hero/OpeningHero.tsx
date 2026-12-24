import 'server-only';
/**
 * The home's hero (docs/HOME_CANVAS_BUILD.md §4.1, docs/HOME_VOTE_DESK.md §2
 * Hero): the sheet's paper round a stone panel, in the desk's measure and an
 * opening's height. At the reading side's start the eyebrow, the headline
 * fitted to its column with its stress in the accent (`FittedHeadline`), the
 * standfirst with its bold runs, and two actions: the filled one down to the
 * ballot and the quiet one to how it works. Beside it the night board: the
 * day's live figure, the two leading open ballots seated live in their
 * chambers, the newest vote along its foot (`HeroLive`). Across the panel's
 * foot the strip of what is heard (`HeardStripRead`). The page's one h1 is
 * the desk's question, so the headline is an h2 set as display.
 */
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import { DESK_QUESTION_ID, recordDeskBallot } from '@/lib/vote-desk';
import { leadingVotes } from '@/server/read/booth';
import { deskEdition } from '../desk/desk-edition';
import { FittedHeadline } from './FittedHeadline';
import { HeardStripRead } from './HeardStripRead';
import { HeardStripShell } from './HeardStripView';
import { HeroLive } from './HeroLive';
import styles from './OpeningHero.module.css';

/** The standfirst's `*text*` runs, set in bold. */
const bolded = (text: string): ReactNode[] =>
  emphasisParts(text).map(({ text: part, stressed }, index) =>
    stressed ? <strong key={index}>{part}</strong> : <span key={index}>{part}</span>
  );

export function OpeningHero({ locale }: { readonly locale: Locale }) {
  const t = OPENING_HERO_COPY[locale];
  const edition = deskEdition();
  // Handed on in flight, as the desk's read is: the demo never waits on
  // it, and the record suspends on it (HeroLive).
  const leaders = leadingVotes()
    .map((votes) => votes.map(recordDeskBallot))
    .unwrapOr([]);

  return (
    <Sheet composition="solo" height="opening" label={t.label} className={styles.sheet}>
      <Tile area="main" kind="bare" mark={1}>
        <div className={styles.layout}>
          <div className={styles.copy}>
            <p className={styles.kicker}>{t.kicker}</p>
            <FittedHeadline
              text={t.headline}
              className={styles.headline}
              stressClassName={styles.stress}
            />
            <p className={styles.lede}>{bolded(t.lead)}</p>
            <div className={styles.actions}>
              <Cta href={`#${DESK_QUESTION_ID}`} tone="spot" onward className={styles.cta}>
                {t.cta}
              </Cta>
              <Link href={navHref(locale, t.howItWorks.href)} className={styles.how}>
                {t.howItWorks.label}
              </Link>
            </div>
          </div>
          <HeroLive
            locale={locale}
            configured={edition.source}
            recordLeaders={leaders}
            startTick={edition.startTick}
          />
          {/* Its reads stream in their own boundary: the opening never waits on them. */}
          <Suspense fallback={<HeardStripShell locale={locale} />}>
            <HeardStripRead locale={locale} />
          </Suspense>
        </div>
      </Tile>
    </Sheet>
  );
}
