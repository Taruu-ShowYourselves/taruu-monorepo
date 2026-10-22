import type { Metadata } from 'next';
import Link from 'next/link';
import { ResultAsync } from 'neverthrow';
import { KNESSET_SCOPE, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_KNESSET_COPY } from '@sync/civic/press/CivicKnesset.copy';
import { KNESSET_AGENDA_COPY } from '@sync/civic/press/KnessetAgenda.copy';
import { MUNICIPAL_ANCHOR } from '@sync/civic/press/national-board';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Arrow, DotDisc, Figure } from '@/components/press/bento/parts';
import {
  BigFigure,
  Cta,
  Display,
  Kicker,
  Lede,
  Tag,
  Title,
  TitleSm,
} from '@/components/press/bento/type';
import { KnessetAgenda } from '@/components/press/sections/KnessetAgenda';
import {
  buildKnessetAgenda,
  formatAgendaDate,
  isOpenSitting,
  newestSittings,
  weekdayOf,
} from '@/components/press/sections/knessetAgendaData';
import {
  getActiveVotesWithOptions,
  getKnessetItemsByVoteIds,
  getLatestClosedVotes,
} from '@/lib/supabase/db';
import { KNESSET_DESK } from '@/lib/living-consensus/params';
import { houseMatchedVotes } from '@/server/read/government';
import { subjectOf } from '@/server/read/subject';
import { dbError } from '@/server/http/errors';
import { ReadFailedDesk } from '@/components/press/ReadFailedDesk';
import { navHref, type Locale } from '@/lib/i18n';
import styles from './page.module.css';

export const revalidate = 300;

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'כנסת ישראל · סדר היום',
    description:
      'המהדורה הארצית של תַּרְאוּ: סדר יומה של מליאת הכנסת, סעיף אחר סעיף, ' +
      'עם הצבעה אזרחית מאומתת על כל נושא.',
  },
  en: {
    title: 'The Knesset · agenda',
    description:
      "Taruu's national edition: the Knesset plenum agenda, item by item, " +
      'with a verified civic vote on every topic.',
  },
};

/** The house's plate and the decision's, by source, with the kit's own words for them. */
const KNESSET_PLATE = '/press/routes/route-knesset.webp';
const DECISION_PLATE = '/images/civic-engraving.png';
const plateOf = (locale: Locale, src: string) =>
  BENTO_COPY[locale].plates.find((plate) => plate.src === src) ?? BENTO_COPY[locale].rail;

interface KnessetPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: KnessetPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

/**
 * /knesset - the plenum day order (docs/SITE_BENTO.md §5, Civic;
 * docs/SITE_BENTO_LIVE.md §2). The opening is a `notch`: the house's plate
 * with the desk's name cut into it, beside the count of open national
 * ballots (or, with none open, what the plenum decided in the sittings on
 * the page), the standfirst and the newest sitting. The day order runs below
 * in a `column`, the decision's plate pinned beside it: every sitting with
 * an open item, and the newest closed sittings, each closed item printing
 * the public's answer beside the plenum's roll call. With no sitting at all
 * the opening carries the notice and the page ends there.
 */
export default async function KnessetPage({ params }: KnessetPageProps) {
  const { locale } = await params;
  const t = CIVIC_KNESSET_COPY[locale];
  const a = KNESSET_AGENDA_COPY[locale];

  // The day order is what this page is about: its sittings, their items and
  // the plenum's roll calls are read together, and a failure of any keeps the
  // last good print (`subjectOf`), never an empty agenda or a closed item
  // without its roll call.
  const read = subjectOf(
    await ResultAsync.combine([
      ResultAsync.fromPromise(getActiveVotesWithOptions(KNESSET_SCOPE), (cause) =>
        dbError('knesset.open', cause)
      ),
      ResultAsync.fromPromise(
        getLatestClosedVotes({ scope: 'national', limit: KNESSET_DESK.closedRead }),
        (cause) => dbError('knesset.closed', cause)
      ),
      houseMatchedVotes(KNESSET_DESK.closedRead),
    ]).andThen(([open, closed, matched]) => {
      const votes = [...open, ...closed.map((vote) => ({ ...vote, source: null }))];
      return ResultAsync.fromPromise(getKnessetItemsByVoteIds(votes.map((v) => v.id)), (cause) =>
        dbError('knesset.items', cause)
      ).map((items) => ({ open, votes, closed, matched, items }));
    })
  );
  if (read === null) return <ReadFailedDesk />;
  const { open, votes, closed, matched, items } = read;
  const agenda = newestSittings(
    buildKnessetAgenda(votes, items, { plenum: new Map(matched.map((m) => [m.voteId, m])) }),
    KNESSET_DESK.closedSittings,
    closed.length === KNESSET_DESK.closedRead
  );
  const hasContent = agenda.sessions.length > 0 || agenda.extras.length > 0;
  const allOpen = agenda.sessions.every(isOpenSitting);
  // What the plenum decided by roll call in the sittings the page prints.
  const called = agenda.sessions.flatMap((session) =>
    session.rows.flatMap((row) => (row.plenum ? [row.plenum] : []))
  );
  const passed = called.filter((call) => call.houseAccepted).length;

  const house = plateOf(locale, KNESSET_PLATE);
  const decision = plateOf(locale, DECISION_PLATE);
  const newest = agenda.sessions[0];
  const newestDate = formatAgendaDate(newest?.sessionDate ?? null);
  const newestWeekday = weekdayOf(newest?.sessionDate ?? null, locale);

  return (
    <BentoMain page="knesset">
      <Sheet composition="notch" height="opening" label={t.openingLabel}>
        <Tile area="slab" kind="media" mark={1}>
          <RisoField src={fieldSrcOf(house.src, house.alt)} alt={house.alt} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.kicker}</Tag>
            <Display>
              {t.headlineLead} <span className={styles.accent}>{t.headlineAccent}</span>
            </Display>
          </Notch>
        </Tile>

        {open.length > 0 ? (
          <Tile area="a" kind="spot" mark={3} labelledBy="knesset-open">
            <Tag dot>
              <span id="knesset-open">{t.openTag}</span>
            </Tag>
            <BigFigure className={styles.figure}>
              <Figure value={open.length} locale={locale} withheld={t.withheld} />
            </BigFigure>
            <Lede>{t.openLabel}</Lede>
          </Tile>
        ) : called.length > 0 ? (
          <Tile area="a" kind="spot" mark={3} labelledBy="knesset-decided">
            <Tag dot>
              <span id="knesset-decided">{t.recordTag}</span>
            </Tag>
            <BigFigure className={styles.figure}>
              <Figure value={called.length} locale={locale} withheld={t.withheld} />
            </BigFigure>
            <Lede>{t.recordLabel}</Lede>
            <p className={styles.split}>
              {t.recordSplit(countOf(passed, locale), countOf(called.length - passed, locale))}
            </p>
          </Tile>
        ) : (
          <Tile area="a" kind="spot" mark={3} labelledBy="knesset-notice">
            <Tag dot>{t.noticeStamp}</Tag>
            <TitleSm as="p" id="knesset-notice" className={styles.notice}>
              {t.noticeLede}
            </TitleSm>
            <Cta href={WHATSAPP_FOUNDERS_LINK} tone="secondary" external onward>
              {t.foundersCta}
            </Cta>
          </Tile>
        )}

        <Tile area="b" kind="paper" mark={4} className={styles.standfirst}>
          <DotDisc rings={6} className={styles.disc} />
          <Lede>{t.standfirst}</Lede>
          {/* The desk answers "what is on the agenda"; the roster answers
              "who decides it, and how did they vote last time". */}
          <Cta href={navHref(locale, 'government')} tone="secondary" onward>
            {t.rosterCta}
          </Cta>
        </Tile>

        {newest ? (
          <Tile area="c" kind="ink" mark={5} className={styles.sitting}>
            <Kicker>{t.sittingKicker}</Kicker>
            <TitleSm as="p">
              {a.plenumSession}
              {newest.sessionNumber ? a.sessionNo(newest.sessionNumber) : ''}
            </TitleSm>
            {newestDate ? (
              <p className={styles.sittingDate}>
                {newestWeekday ? `${newestWeekday}, ` : ''}
                {newestDate}
              </p>
            ) : null}
            <p className={styles.sittingMeta}>
              {newest.knessetNum ? <span>{a.knessetNum(newest.knessetNum)}</span> : null}
              <span>
                <Figure value={agenda.sessions.length} locale={locale} withheld={t.withheld} />{' '}
                {t.sittingsLabel}
              </span>
            </p>
          </Tile>
        ) : (
          <Tile area="c" kind="ink" mark={5} className={styles.sitting}>
            <Lede>{hasContent ? t.agendaLede : t.noticeNote}</Lede>
            <Link href={navHref(locale, `#${MUNICIPAL_ANCHOR}`)} className={styles.inkLink}>
              {t.backLink}
              <Arrow />
            </Link>
          </Tile>
        )}
      </Sheet>

      {hasContent ? (
        <Sheet composition="column" label={t.agendaLabel} id="agenda">
          <Tile area="head" kind="bare" mark={1} className={styles.agendaHead}>
            <Kicker>{t.agendaKicker}</Kicker>
            <Title>{allOpen ? t.agendaTitle : t.recordTitle}</Title>
            <Lede>{allOpen ? t.agendaLede : t.recordLede}</Lede>
          </Tile>

          <Tile area="strip" kind="bare" mark={2} className={styles.agenda}>
            <KnessetAgenda agenda={agenda} locale={locale} />
          </Tile>

          <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
            <Cta href={navHref(locale, `#${MUNICIPAL_ANCHOR}`)} tone="secondary" onward>
              {t.backLink}
            </Cta>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external onward>
              {t.foundersCta}
            </Cta>
          </Tile>

          <Tile area="tall" kind="media" mark={4} className={styles.tall}>
            <div className={styles.pinned}>
              <RisoField
                src={fieldSrcOf(decision.src, decision.alt)}
                alt={decision.alt}
              />
            </div>
          </Tile>
        </Sheet>
      ) : null}
    </BentoMain>
  );
}
