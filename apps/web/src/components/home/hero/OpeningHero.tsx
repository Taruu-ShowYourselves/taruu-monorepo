import 'server-only';
/**
 * The home's hero (docs/HOME_VOTE_DESK.md §2 Hero): one ink tile over the
 * vote desk, in its measure and an opening's height. At the reading side's
 * start the paper's reminder (`OPENING_COPY`) under the masthead's tagline,
 * its stress in the accent, and one action down to the ballot (its arrow
 * pointing there); beside
 * it the two leading open ballots seated live in their chambers
 * (`HeroLive`), and the votes coming in along the foot. The page's one h1 is
 * the desk's question, so the reminder is an h2 set as display.
 */
import type { ReactNode } from 'react';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Actions, Cta, Display, Kicker, Lede } from '@/components/press/bento/type';
import type { Locale } from '@/lib/i18n';
import { DESK_QUESTION_ID, recordDeskBallot } from '@/lib/vote-desk';
import { leadingVotes } from '@/server/read/booth';
import { deskEdition } from '../desk/desk-edition';
import palette from '../desk/Tones.module.css';
import { HeroLive } from './HeroLive';
import styles from './OpeningHero.module.css';

/** The reminder's `*text*` stress, set in the press accent. */
const stressed = (text: string): ReactNode[] =>
  emphasisParts(text).map(({ text: part, stressed: on }, index) =>
    on ? (
      <em key={index} className={styles.stress}>
        {part}
      </em>
    ) : (
      <span key={index}>{part}</span>
    )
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
    <Sheet composition="solo" height="opening" label={t.kicker} className={styles.sheet}>
      <Tile area="main" kind="ink" mark={1} className={palette.ink}>
        {/* A night region (docs/DESIGN_TOKENS.md §11.2): its Uxy colour
            roles resolve to the night set, the ink's own black. */}
        <div className={styles.layout} data-theme="dark">
          <div className={styles.copy}>
            <Kicker className={styles.kicker}>{t.kicker}</Kicker>
            <Display as="h2" className={styles.display}>
              {stressed(t.headline)}
            </Display>
            <Lede className={styles.lede}>{t.standfirst}</Lede>
            <Actions>
              <Cta href={`#${DESK_QUESTION_ID}`} tone="spot" onward="down" className={styles.cta}>
                {t.cta}
              </Cta>
            </Actions>
          </div>
          <HeroLive
            locale={locale}
            configured={edition.source}
            recordLeaders={leaders}
            startTick={edition.startTick}
          />
        </div>
      </Tile>
    </Sheet>
  );
}
