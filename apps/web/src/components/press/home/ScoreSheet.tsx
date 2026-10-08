import 'server-only';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { STAGE_COPY } from '@sync/civic/press/BeatStages.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { navRevealAttr } from '@sync/civic/press/nav-reveal';
import { plainOf, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import { SHOWN_AUTHORITIES } from '@sync/civic/press/score-cards';
import { PlanList } from '@/components/press/bento/PlanList';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Figure, Headline, Inset, Orbit, ScoreColumns } from '@/components/press/bento/parts';
import { Actions, ctaClass, Kicker, Lede, titleClass } from '@/components/press/bento/type';
import { GOV_COPY } from '@/components/press/government/copy';
import { plateOf } from '@/components/press/government/plates';
import { ChapterCta } from '@/components/press/sections/ChapterCta';
import { CHAPTER_DOORS } from '@/components/press/sections/ChapterCta.copy';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { ScoreText } from '@/components/uikit/score-text';
import type { Locale } from '@/lib/i18n';
import { governmentStats } from '@/server/read/government';
import { municipalityCivicStatsRead } from '@/server/read/municipality-stats';
import { busiestAuthorities, houseAxes } from './score-sheet';

/** The thesis beat this sheet argues: the score. */
const SCORE_BEAT = 2;

/**
 * The score (docs/HOME_SHEETS.md §3.4), a `column`: the claim and its door,
 * the house's score on its five axes, the busiest authorities, and the
 * Knesset plate with the house's evidence on its arc. Every score is read
 * or printed unmeasured; a read that fails says so in its tile.
 */
export async function ScoreSheet({ locale }: { readonly locale: Locale }) {
  const s = STAGE_COPY[locale];
  const g = GOV_COPY[locale];
  const b = BENTO_COPY[locale];
  const beat = THESIS_BEATS[locale][SCORE_BEAT];
  const [gov, authorities] = await Promise.all([governmentStats(), municipalityCivicStatsRead()]);
  const stats = gov.unwrapOr(null);

  return (
    <Sheet
      composition="column"
      label={plainOf(beat.head)}
      data-section={homeSectionAttr('claim')}
      data-nav-reveal={navRevealAttr('claim')}
    >
      <Tile area="head" kind="bare" mark={1}>
        <Kicker>{s.scoresKicker}</Kicker>
        <Headline as="h2" text={beat.head} mosaic={false} className={titleClass} />
        <Actions>
          <ChapterCta
            kind={CHAPTER_DOORS[SCORE_BEAT]}
            locale={locale}
            className={ctaClass}
            tone="primary"
          />
        </Actions>
      </Tile>

      <Tile area="strip" mark={2} labelledBy="score-index">
        <Kicker id="score-index">{g.indexTitle}</Kicker>
        {gov.isErr() ? (
          <Lede>{b.unreadable}</Lede>
        ) : (
          <ScoreColumns
            scores={houseAxes(stats, g)}
            unmeasured={g.unmeasured}
            label={g.indexTitle}
          />
        )}
      </Tile>

      <Tile area="foot" mark={3} labelledBy="score-authorities">
        <Kicker id="score-authorities">{s.authoritiesKicker}</Kicker>
        {authorities.match(
          (rows) =>
            rows.length === 0 ? (
              <Lede>{b.withheld}</Lede>
            ) : (
              <PlanList
                rows={busiestAuthorities(rows, SHOWN_AUTHORITIES).map((authority, index) => ({
                  key: authority.municipality,
                  href: municipalityHref(authority.municipality, locale),
                  label: authority.municipality,
                  side:
                    authority.overallScore === null ? (
                      g.unmeasured
                    ) : (
                      <ScoreText score={authority.overallScore} />
                    ),
                  detail:
                    index === 0 ? (
                      <span>
                        <Figure
                          value={authority.openTopics}
                          locale={locale}
                          withheld={b.withheld}
                        />{' '}
                        {g.railOpen}
                      </span>
                    ) : undefined,
                }))}
              />
            ),
          () => (
            <Lede>{b.unreadable}</Lede>
          )
        )}
      </Tile>

      <PlateTile area="tall" plate={plateOf(locale, 'knesset')} fit="cover" mark={4}>
        <Inset label={g.matchedCountLabel}>
          <Orbit
            items={[
              {
                key: 'matched',
                figure: (
                  <Figure
                    value={stats?.matchedItems ?? null}
                    locale={locale}
                    withheld={b.withheld}
                  />
                ),
                label: g.railMatched,
              },
              {
                key: 'agreed',
                figure: (
                  <Figure
                    value={stats?.agreedItems ?? null}
                    locale={locale}
                    withheld={b.withheld}
                  />
                ),
                label: g.verdictAgreed,
              },
              {
                key: 'ballots',
                figure: (
                  <Figure
                    value={stats?.ballotsCounted ?? null}
                    locale={locale}
                    withheld={b.withheld}
                  />
                ),
                label: g.railBallots,
              },
            ]}
          />
        </Inset>
      </PlateTile>
    </Sheet>
  );
}
