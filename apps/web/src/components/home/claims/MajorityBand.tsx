import 'server-only';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { ballotField, type BallotField } from '@sync/civic/living-consensus/claims';
import { MANDATE_MIN_BALLOTS } from '@sync/civic/living-consensus/mandate';
import { HOME_CLAIMS_COPY } from '@sync/civic/press/HomeClaims.copy';
import { plainOf, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import { ChapterCta } from '@/components/press/sections/ChapterCta';
import { CHAPTER_DOORS } from '@/components/press/sections/ChapterCta.copy';
import type { Locale } from '@/lib/i18n';
import { activeVotes } from '@/server/read/active-votes';
import band from './Band.module.css';
import styles from './MajorityBand.module.css';

/** The thesis beat this band argues: the civic majority. */
const MAJORITY_BEAT = 1;

const HEADLINE_ID = 'claim-majority';

type RingState = 'open' | 'gathering' | 'carried';

const stateOf = (ballot: { readonly cast: number; readonly carried: boolean }): RingState =>
  ballot.carried ? 'carried' : ballot.cast > 0 ? 'gathering' : 'open';

/**
 * Claim 2, the civic majority (docs/HOME_VOTE_DESK.md "The claims"): the
 * claim beside how many ballots are open, where, and how many votes they
 * hold; under it the ballot field, a ring an open ballot, filling with its
 * votes toward the mandate's floor and solid in the accent once it holds it.
 */
export async function MajorityBand({ locale }: { readonly locale: Locale }) {
  const beat = THESIS_BEATS[locale][MAJORITY_BEAT];
  const t = HOME_CLAIMS_COPY[locale];
  const field: BallotField | null = (await activeVotes())
    .map((rows) =>
      ballotField(
        rows.map((row) => ({
          id: row.id,
          municipality: row.municipality_id,
          votes: row.options.map((option) => option.votes ?? 0),
        })),
        MANDATE_MIN_BALLOTS
      )
    )
    .unwrapOr(null);
  const count = (value: number) => countOf(value, locale);
  const floor = count(MANDATE_MIN_BALLOTS);

  return (
    <section className={`${band.band} ${band.ink}`} data-theme="dark" aria-labelledby={HEADLINE_ID}>
      <div className={styles.head}>
        <div className={band.claim}>
          <h2 id={HEADLINE_ID} className={band.headline}>
            {plainOf(beat.head)}
          </h2>
          {beat.note ? <p className={band.note}>{beat.note}</p> : null}
        </div>
        {field !== null && field.ballots.length > 0 ? (
          <div className={styles.facts}>
            <p className={styles.sentence}>
              {t.majority.open(
                count(field.ballots.length),
                count(field.knesset),
                count(field.local)
              )}{' '}
              {t.majority.cast(count(field.cast))}
            </p>
            <ul className={styles.legend}>
              <li className={styles.legendItem}>
                <span className={styles.ring} data-state="open" aria-hidden />
                {t.majority.legendOpen}
              </li>
              <li className={styles.legendItem}>
                <span
                  className={styles.ring}
                  data-state="gathering"
                  style={{ ['--fill' as string]: 0.5 }}
                  aria-hidden
                />
                {t.majority.legendGathering}
              </li>
              <li className={styles.legendItem}>
                <span className={styles.ring} data-state="carried" aria-hidden />
                {t.majority.legendCarried(floor)}
              </li>
            </ul>
          </div>
        ) : null}
      </div>

      {field === null ? (
        <p className={band.empty}>{t.unreadable}</p>
      ) : field.ballots.length === 0 ? (
        <p className={band.empty}>{t.majority.noneOpen}</p>
      ) : (
        <div
          className={styles.field}
          role="img"
          aria-label={t.majority.fieldAria(
            count(field.ballots.length),
            count(field.carried),
            floor
          )}
        >
          {field.ballots.map((ballot) => (
            <span
              key={ballot.id}
              className={styles.ring}
              data-state={stateOf(ballot)}
              style={{ ['--fill' as string]: ballot.fill }}
            />
          ))}
        </div>
      )}

      <ChapterCta
        kind={CHAPTER_DOORS[MAJORITY_BEAT]}
        locale={locale}
        className={band.door}
        glyph={false}
      />
    </section>
  );
}
