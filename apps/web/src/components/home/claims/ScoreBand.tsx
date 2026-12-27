import 'server-only';
import type { ResultAsync } from 'neverthrow';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { navRevealAttr } from '@sync/civic/press/nav-reveal';
import { SCORE_SECTION_COPY } from '@sync/civic/press/ScoreSection.copy';
import { ScoreDesk } from '@/components/home/score/ScoreDesk';
import { cityView, govView, type BodyView } from '@/components/home/score/score-model';
import { GOV_COPY } from '@/components/press/government/copy';
import { houseAxes } from '@/components/press/home/score-sheet';
import type { Locale } from '@/lib/i18n';
import type { AppError } from '@/server/http/errors';
import { governmentStats } from '@/server/read/government';
import { municipalityCivicStatsRead } from '@/server/read/municipality-stats';
import { logWithheld } from '@/server/read/withheld';
import band from './Band.module.css';
import styles from './ScoreBand.module.css';

const HEADLINE_ID = 'claim-score';

/** A body from its read (named for the log), or nothing: a failed read is withheld. */
const bodyOf = <T,>(name: string, read: ResultAsync<T, AppError>, view: (data: T) => BodyView) =>
  read.match(view, (error): BodyView | null => logWithheld('claim-score', name, error));

/**
 * The score (docs/HOME_CANVAS_BUILD.md §4.4, canvas board `Score-D-s6q3`): the claim that
 * authorities are scored, then the Knesset and the field of local authorities, each with its
 * overall score, its axes and how it earns them. The reads are made here and handed to the
 * section's island as plain data; the home's `claim` census section. With both reads withheld
 * the section does not print: a score with no body is a claim without its evidence.
 */
export async function ScoreBand({ locale }: { readonly locale: Locale }) {
  const copy = SCORE_SECTION_COPY[locale];
  const format = (value: number) => countOf(value, locale).text;
  const bodies = await Promise.all([
    bodyOf('governmentStats', governmentStats(), (stats) =>
      govView(stats, houseAxes(stats, GOV_COPY[locale]), format)
    ),
    bodyOf('municipalityCivicStatsRead', municipalityCivicStatsRead(), (stats) =>
      cityView(stats, format)
    ),
  ]);
  const printed = bodies.filter((body) => body !== null);
  if (printed.length === 0) return null;

  return (
    <section
      className={`${band.band} ${styles.ground}`}
      aria-labelledby={HEADLINE_ID}
      data-section={homeSectionAttr('claim')}
      data-nav-reveal={navRevealAttr('claim')}
    >
      <ScoreDesk locale={locale} bodies={printed}>
        <h2 id={HEADLINE_ID} className={`${band.headline} ${styles.headline}`}>
          {copy.headline}
        </h2>
      </ScoreDesk>
    </section>
  );
}
