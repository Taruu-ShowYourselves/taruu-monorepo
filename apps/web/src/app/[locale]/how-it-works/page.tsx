import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BENTO_COPY, topicsLabelOf } from '@sync/civic/press/Bento.copy';
import { marksOfPins } from '@sync/civic/press/map-marks';
import { STAGE_COPY } from '@sync/civic/press/BeatStages.copy';
import { EXPLAIN_COPY, explainPlate } from '@sync/civic/press/Explain.copy';
import { HOW_HERO_COPY } from '@sync/civic/press/HowItWorks.copy';
import {
  MECHANISM_STEPS,
  MECHANISM_STORY_COPY,
  type MechanismStep,
} from '@sync/civic/press/MechanismStory.copy';
import type { LedgerReadout } from '@sync/civic/living-consensus/ledger';
import { MAP_COPY } from '@sync/civic/press/IsraelMap.copy';
import { scoreCards } from '@sync/civic/press/score-cards';
import { emphasisParts, OPENING_COPY, plainOf, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { MapField } from '@/components/press/bento/MapField';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { ScrollStory } from '@/components/press/bento/ScrollStory';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure, Headline } from '@/components/press/bento/parts';
import { BigFigure, Cta, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { ChapterDoor } from '@/components/press/explain/ChapterDoor';
import { LedgerFigure, LiveLedger } from '@/components/press/home/LiveLedger';
import { formatScore } from '@/lib/civic/score';
import { navHref, type Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';
import { governmentStats } from '@/server/read/government';
import { ledger } from '@/server/read/ledger';
import { civicMandate } from '@/server/read/mandate';
import { mapReadings } from '@/server/read/map-readings';
import { municipalityCivicStats } from '@/server/read/municipality-stats';
import explain from '@/components/press/explain/Explain.module.css';
import styles from './page.module.css';

interface HowItWorksMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, HowItWorksMetaCopy> = {
  he: {
    title: 'איך זה עובד?',
    description:
      'ארבעה פרקים, כל אחד על הראיות שלו: מאזינים לאזרחים בפייסבוק, פותחים הצבעה אזרחית, הרשות צוברת ציון - ואם היא לא מכבדת את המנדט, פונים לבית משפט.',
  },
  en: {
    title: 'How does it work?',
    description:
      'Four chapters, each on its own evidence: listening to citizens on Facebook, opening civic ballots, the authority accruing a score - and court, if the mandate is not honoured.',
  },
};

interface HowItWorksPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: HowItWorksPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/* The chapters read live ledgers; same trade as the homepage - a
   fresh-enough shell, never a per-request SSR. */
export const revalidate = 60;

/** The shared copy's `*text*` emphasis, set as the kit's stress. */
function stressed(text: string): ReactNode[] {
  return emphasisParts(text).map(({ text: part, stressed: on }, index) =>
    on ? (
      <span key={index} className={explain.mark}>
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

const chapterId = (index: number) => `chapter-${index + 1}`;

/** The live ledger's figure for each step the ledger counts; the mandate's step is read for the page. */
const LEDGER_FIELD: Readonly<Partial<Record<MechanismStep, keyof LedgerReadout>>> = {
  listen: 'sourcesWatched',
  heard: 'heardAll',
  vote: 'votesOpen',
  decide: 'votesClosed',
};

/**
 * The mechanism, argued in full (docs/SITE_BENTO.md §5).
 *
 * The homepage keeps one claim (the score) and sends the reader here for the
 * rest: this page prints the four thesis chapters in order, each on the live
 * read that makes it true - the country's open topics behind the listening
 * claim, the newest ballots behind the majority, the score cards, the
 * mandate. Every figure is a read or withheld; a score the ledger has not
 * measured prints as unmeasured, never as a demonstration.
 *
 * Between the claim and the chapters, the mechanism's five steps run as a
 * scroll story (docs/SITE_BENTO_LIVE.md §6), each with the record's figure
 * for it: four from the live ledger, polled while the page is open, and the
 * mandate's decisions read for the page.
 *
 * Running order: `ribbon` (the claim) · `solo` (the five steps) · `split`
 * (listening, on the map) · `column` (the majority) · `mosaic` (the score) ·
 * `notch` (the mandate).
 */
export default async function HowItWorksPage({ params }: HowItWorksPageProps) {
  const { locale } = await params;
  const [figures, map, gov, authorities, mandate, reading] = await Promise.all([
    bentoFigures(),
    mapReadings(),
    governmentStats(),
    municipalityCivicStats(),
    civicMandate(),
    ledger(),
  ]);

  const opening = OPENING_COPY[locale];
  const beats = THESIS_BEATS[locale];
  const bento = BENTO_COPY[locale];
  const stage = STAGE_COPY[locale];
  const mapCopy = MAP_COPY[locale];
  const x = EXPLAIN_COPY[locale];
  const second = HOW_HERO_COPY[locale];
  const chapter = (index: number) => `${x.chapterUnit} ${index + 1}`;
  const numberFormat = new Intl.NumberFormat(locale === 'he' ? 'he-IL' : 'en-IL');
  // The explainer's cards stand a stamped demonstration in for any score
  // not read (score-cards.ts), a failed read included: never a measured figure.
  const cards = scoreCards(
    {
      gov: gov.unwrapOr(null),
      authorities: authorities.map((authority) => ({
        municipality: authority.municipality,
        openTopics: authority.openTopics ?? 0,
        overallScore: authority.overallScore,
      })),
    },
    stage,
    stage.knessetScope
  );
  const clauses = mandate === null ? [] : [...mandate.national, ...mandate.municipal].slice(0, 4);
  const [listen, majority, score, court] = beats;
  const story = MECHANISM_STORY_COPY[locale];
  const steps = MECHANISM_STEPS.map((step) => {
    const field = LEDGER_FIELD[step];
    return {
      key: step,
      ...story.steps[step],
      figure: field ? (
        <LedgerFigure field={field} locale={locale} />
      ) : (
        <Figure value={mandate?.totals.decided ?? null} locale={locale} withheld={bento.withheld} />
      ),
    };
  });

  return (
    <BentoMain page="how-it-works">
      <Sheet composition="ribbon" label={plainOf(opening.headline)}>
        <Tile area="head" kind="bare" mark={1}>
          <Headline text={opening.headline} className={styles.headline} mosaic={false} />
          <Lede>{plainOf(opening.standfirst)}</Lede>
        </Tile>
        <PlateTile area="media" plate={explainPlate(locale, 'vote')} mark={2} className={explain.mediaMin} />
        <Tile area="ctrl" kind="paper" mark={3}>
          <div className={`${explain.actions} ${explain.push}`}>
            <Cta href={navHref(locale, 'feed')} onward>
              {opening.cta}
            </Cta>
            <Cta href={navHref(locale, 'what-is-taruu')} tone="secondary">
              {second.secondaryCta}
            </Cta>
          </div>
        </Tile>
        <Tile area="note" kind="glass" mark={4}>
          <Tag dot>{bento.latestKicker}</Tag>
          <BigFigure className={explain.push}>
            <Figure value={figures.openVotes} locale={locale} withheld={bento.withheld} />
          </BigFigure>
          <p className={explain.figureLabel}>{bento.orbitOpenVotes}</p>
        </Tile>
        <Tile area="wide" kind="paper" mark={5} as="nav" label={x.chaptersLabel}>
          <Kicker>{x.chaptersLabel}</Kicker>
          <ol className={explain.lozenges}>
            {beats.map((beat, index) => (
              <li key={beat.head}>
                <a href={`#${chapterId(index)}`} className={explain.lozenge}>
                  <span className={explain.stepNo}>{chapter(index)}</span>
                  <span className={explain.stepText}>{plainOf(beat.head)}</span>
                </a>
              </li>
            ))}
          </ol>
        </Tile>
      </Sheet>

      <LiveLedger initial={reading.unwrapOr(null)}>
        <Sheet composition="solo" label={story.label} id="mechanism">
          <ScrollStory kicker={story.kicker} title={story.title} steps={steps} />
        </Sheet>
      </LiveLedger>

      {listen ? (
        <Sheet composition="split" label={chapter(0)} id={chapterId(0)}>
          <Tile area="slab" kind="media" mark={1}>
            <div className={styles.mapBox}>
              <MapField
                locale={locale}
                marks={map ? marksOfPins(map.pins) : null}
                alt={bento.mapAlt}
                labelOf={(mark) => `${mark.name}: ${topicsLabelOf(bento, mark.open)}`}
                emptyLabel={bento.mapEmpty}
                unreadableLabel={bento.unreadable}
              />
            </div>
            <Notch corner="top-center" mark={2}>
              <Tag dot>{mapCopy.kicker}</Tag>
            </Notch>
          </Tile>
          <Tile area="text" kind="paper" mark={3}>
            <Kicker>{chapter(0)}</Kicker>
            <Title>{stressed(listen.head)}</Title>
            {listen.note ? <Lede>{stressed(listen.note)}</Lede> : null}
            <div className={`${explain.actions} ${explain.push}`}>
              <ChapterDoor kind="desk" locale={locale} />
            </div>
          </Tile>
          <Tile area="a" kind="paper" mark={4}>
            <BigFigure>
              <Figure value={map?.stats.towns ?? null} locale={locale} withheld={bento.withheld} />
            </BigFigure>
            <p className={explain.figureLabel}>{mapCopy.figTowns}</p>
          </Tile>
          <Tile area="b" kind="paper" mark={5}>
            <BigFigure>
              <Figure value={map?.stats.topics ?? null} locale={locale} withheld={bento.withheld} />
            </BigFigure>
            <p className={explain.figureLabel}>{mapCopy.figTopics}</p>
          </Tile>
        </Sheet>
      ) : null}

      {majority ? (
        <Sheet composition="column" label={chapter(1)} id={chapterId(1)}>
          <Tile area="head" kind="bare" mark={1}>
            <Kicker>{chapter(1)}</Kicker>
            <Title>{stressed(majority.head)}</Title>
            {majority.note ? <Lede>{stressed(majority.note)}</Lede> : null}
          </Tile>
          <Tile area="strip" kind="paper" mark={2}>
            <Kicker>{bento.latestKicker}</Kicker>
            {figures.latest !== null && figures.latest.length > 0 ? (
              <ol className={explain.lozenges}>
                {figures.latest.map((vote) => (
                  <li key={vote.id}>
                    <a href={navHref(locale, `votes/${vote.id}`)} className={explain.lozenge}>
                      <TitleSm as="span">{vote.title}</TitleSm>
                      <span className={explain.meta}>{vote.place}</span>
                      <span className={explain.stepText}>
                        <Figure value={vote.ballots} locale={locale} withheld={bento.withheld} />{' '}
                        {bento.ballotsUnit}
                      </span>
                    </a>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={explain.empty}>
                {figures.latest === null ? bento.unreadable : bento.latestEmpty}
              </p>
            )}
          </Tile>
          <Tile area="foot" kind="paper" mark={3}>
            <div className={explain.actions}>
              <BigFigure>
                <Figure value={figures.openVotes} locale={locale} withheld={bento.withheld} />
              </BigFigure>
              <p className={explain.figureLabel}>{bento.orbitOpenVotes}</p>
            </div>
            <div className={explain.actions}>
              <ChapterDoor kind="vote" locale={locale} />
            </div>
          </Tile>
          <PlateTile area="tall" plate={explainPlate(locale, 'engraving')} mark={4} />
        </Sheet>
      ) : null}

      {score ? (
        <Sheet composition="mosaic" label={chapter(2)} id={chapterId(2)}>
          <Tile area="head" kind="bare" mark={1}>
            <Kicker>{`${chapter(2)} · ${stage.scoresKicker}`}</Kicker>
            <Title>{stressed(score.head)}</Title>
          </Tile>
          {cards.slice(0, 6).map((card, index) => {
            const measured = !card.demo && card.score !== null;
            const value = measured ? (card.score ?? 0) : 0;
            return (
              <Tile key={card.key} area={['a', 'b', 'c', 'd', 'e', 'f'][index] ?? 'f'} kind="paper" mark={index + 2}>
                <p className={explain.meta}>{card.sub}</p>
                <TitleSm>{card.label}</TitleSm>
                {measured ? (
                  <>
                    <span className={`${explain.score} ${explain.push}`}>{formatScore(value)}</span>
                    <span className={explain.scoreTrack} aria-hidden>
                      <i
                        style={{
                          insetInlineStart: `${50 + Math.min(0, value) / 2}%`,
                          inlineSize: `${Math.abs(value) / 2}%`,
                        }}
                      />
                      <u />
                    </span>
                  </>
                ) : (
                  <p className={`${explain.empty} ${explain.push}`}>{stage.scoreUnmeasured}</p>
                )}
              </Tile>
            );
          })}
          <PlateTile area="tall" plate={explainPlate(locale, 'knesset')} mark={8}>
            <Notch corner="bottom-start" mark={9}>
              <ChapterDoor kind="score" locale={locale} />
            </Notch>
          </PlateTile>
        </Sheet>
      ) : null}

      {court ? (
        <Sheet composition="notch" label={chapter(3)} id={chapterId(3)}>
          <Tile area="slab" kind="paper" mark={1}>
            <Kicker>{chapter(3)}</Kicker>
            <Title>{stressed(court.head)}</Title>
            {court.note ? <Lede>{stressed(court.note)}</Lede> : null}
            <div className={explain.stack}>
              <Kicker>{stage.mandateKicker}</Kicker>
              {clauses.length > 0 ? (
                <>
                  <p className={explain.meta}>{stage.mandateLead}</p>
                  <ol className={explain.clauses}>
                    {clauses.map((clause) => (
                      <li key={clause.voteId} className={explain.clause}>
                        <span className={explain.clauseShare}>
                          {clause.share}%<small>{stage.mandateShareUnit}</small>
                        </span>
                        <a href={navHref(locale, `votes/${clause.voteId}`)} className={explain.clauseBody}>
                          <strong>{clause.position}</strong>
                          <span className={explain.meta}>
                            {numberFormat.format(clause.ballots)} {stage.ballotsUnit} · {clause.municipality}
                          </span>
                          <span className={explain.clauseTrack} aria-hidden>
                            <i style={{ inlineSize: `${clause.share}%` }} />
                          </span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <div className={explain.empty}>
                  {mandate === null ? (
                    bento.unreadable
                  ) : (
                    <>
                      <strong>{stage.mandateEmpty}</strong> {stage.mandateEmptyNote}
                    </>
                  )}
                </div>
              )}
            </div>
          </Tile>
          <Tile area="a" kind="spot" mark={2}>
            <Tag dot>{stage.mandateKicker}</Tag>
            <div className={`${explain.actions} ${explain.push}`}>
              <ChapterDoor kind="mandate" locale={locale} tone="secondary" />
            </div>
          </Tile>
          <PlateTile
            area="b"
            plate={explainPlate(locale, 'voterSeal')}
            fit="contain"
            mark={3}
            className={explain.mediaMin}
          />
          <Tile area="c" kind="paper" mark={4}>
            <Cta href={navHref(locale, 'what-is-taruu')} tone="secondary" onward>
              {second.secondaryCta}
            </Cta>
          </Tile>
        </Sheet>
      ) : null}
    </BentoMain>
  );
}
