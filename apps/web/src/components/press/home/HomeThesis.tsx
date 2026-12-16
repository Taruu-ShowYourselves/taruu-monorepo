import {
  BeatMandateStage,
  BeatScoresStage,
} from '@/components/press/CinematicIntro/stages/BeatStages';
import { ConsensusDesk } from '@/components/press/sections/ConsensusDesk';
import { FacebookWall } from '@/components/press/sections/FacebookWall';
import { ThesisChapters } from '@/components/press/sections/ThesisChapters';
import type { Locale } from '@/lib/i18n';

/**
 * The four claims as the production home printed them (`thesis`,
 * RUNNING_ORDERS.home, owner direction 2026-12-17): four standing chapters,
 * each claim in front of the part of the product that makes it true - the
 * listening claim in front of the posts being listened to, the majority in
 * front of the live river, the score in front of the scores, the court in
 * front of the mandate sheet.
 *
 * One section holds the four, so the piece is one section of the page like
 * every other (docs/HOME_SHEETS.md §2): the chapters are no bento sheet, and
 * the sheets' places on the page count one section per piece.
 */
export function HomeThesis({ locale }: { readonly locale: Locale }) {
  return (
    <section>
      <ThesisChapters
        locale={locale}
        backdrops={[
          /* The listening claim stands in front of what is being listened
             to: the top-engagement posts, in Facebook's own chrome. */
          <FacebookWall key="facebook" locale={locale} />,
          {
            /* drifting: the majority claim stands in front of a LIVE river,
               not a still of one. */
            node: <ConsensusDesk key="desk" locale={locale} decorative drifting />,
            washed: true,
          },
          /* The scores and the mandate are surveyed fields: under the
             desktop width they set in flow under their claim (stacked). */
          { node: <BeatScoresStage key="scores" locale={locale} />, stacked: true },
          { node: <BeatMandateStage key="mandate" locale={locale} />, stacked: true },
        ]}
      />
    </section>
  );
}
