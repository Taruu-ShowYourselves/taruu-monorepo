import type { Metadata } from 'next';
import Link from 'next/link';
import { KNESSET_SCOPE, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_KNESSET_COPY } from '@sync/civic/press/CivicKnesset.copy';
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
import { KnessetAgenda, KNESSET_AGENDA_COPY } from '@/components/press/sections/KnessetAgenda';
import {
  buildKnessetAgenda,
  formatAgendaDate,
  weekdayOf,
} from '@/components/press/sections/knessetAgendaData';
import { getActiveVotesWithOptions, getKnessetItemsByVoteIds } from '@/lib/supabase/db';
import { navHref, type Locale } from '@/lib/i18n';
import kit from '@/components/press/bento/Bento.module.css';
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
 * /knesset - the plenum day order (docs/SITE_BENTO.md §5, Civic). The
 * opening is a `notch`: the house's plate with the desk's name cut into it,
 * beside the count of open national ballots, the standfirst and the newest
 * sitting. The day order itself runs below in a `column`, the decision's
 * plate pinned beside it. With no agenda in the edition the opening carries
 * the notice and the page ends there.
 */
export default async function KnessetPage({ params }: KnessetPageProps) {
  const { locale } = await params;
  const t = CIVIC_KNESSET_COPY[locale];
  const a = KNESSET_AGENDA_COPY[locale];

  // Degrade to the empty agenda when the DB is unreachable (build-time
  // prerender in CI has no service-role key - #39); ISR refills at runtime.
  const votes = await getActiveVotesWithOptions(KNESSET_SCOPE).catch(() => []);
  const items = await getKnessetItemsByVoteIds(votes.map((v) => v.id)).catch(() => []);
  const agenda = buildKnessetAgenda(votes, items);
  const hasContent = agenda.sessions.length > 0 || agenda.extras.length > 0;

  const house = plateOf(locale, KNESSET_PLATE);
  const decision = plateOf(locale, DECISION_PLATE);
  const newest = agenda.sessions[0];
  const newestDate = formatAgendaDate(newest?.sessionDate ?? null);
  const newestWeekday = weekdayOf(newest?.sessionDate ?? null, locale);

  return (
    <BentoMain page="knesset">
      <Sheet composition="notch" height="opening" label={t.openingLabel}>
        <Tile area="slab" kind="media" mark={1}>
          <RisoField src={fieldSrcOf(house.src, house.alt)} alt={house.alt} className={kit.field} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.kicker}</Tag>
            <Display>
              {t.headlineLead} <span className={styles.accent}>{t.headlineAccent}</span>
            </Display>
          </Notch>
        </Tile>

        {hasContent ? (
          <Tile area="a" kind="spot" mark={3} labelledBy="knesset-open">
            <Tag dot>
              <span id="knesset-open">{t.openTag}</span>
            </Tag>
            <BigFigure className={styles.figure}>
              <Figure value={votes.length} locale={locale} withheld={t.withheld} />
            </BigFigure>
            <Lede>{t.openLabel}</Lede>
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
            <Link href={navHref(locale, '#consensus-desk')} className={styles.inkLink}>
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
            <Title>{t.agendaTitle}</Title>
            <Lede>{t.agendaLede}</Lede>
          </Tile>

          <Tile area="strip" kind="bare" mark={2} className={styles.agenda}>
            <KnessetAgenda agenda={agenda} locale={locale} />
          </Tile>

          <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
            <Cta href={navHref(locale, '#consensus-desk')} tone="secondary" onward>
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
                className={kit.field}
              />
            </div>
          </Tile>
        </Sheet>
      ) : null}
    </BentoMain>
  );
}
