'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  CouncilMetric,
  PublicCouncilProfile,
} from '@sync/shared/contracts';
import { CIVIC_TIME_ZONE } from '@sync/shared';
import { BENTO_COPY, type BentoPlate } from '@sync/civic/press/Bento.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { RisoField } from '@/components/press/bento/RisoField';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import type { Locale } from '@/lib/i18n';
import { localePath } from '@/lib/i18n';
import styles from './page.module.css';

type ViewState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error' }
  | { kind: 'ready'; profile: PublicCouncilProfile };

interface CouncilCopy {
  /** One label per metric the contract returns. */
  labels: Record<MetricKey, string>;
  statusStale: string;
  statusUnavailable: string;
  statusFresh: string;
  unavailableCopy: string;
  definitionSummary: string;
  sourcePrefix: string;
  asOf: string;
  updated: string;
  noSource: string;
  eyebrow: string;
  loadingAria: string;
  backHome: string;
  notFoundTitle: string;
  notFoundBody: string;
  errorTitle: string;
  errorBody: string;
  intro: string;
  generatedAt: (date: string) => string;
  metricsAria: string;
  emptyAria: string;
  emptyTitle: string;
  emptyBody: string;
  linksAria: string;
  allVotes: string;
  civicSpace: string;
  privacyAria: string;
  privacyTitle: string;
  privacyBody: string;
  /** BCP 47 tag for the counts and the source dates. */
  dateLocale: string;
}

type MetricKey =
  | 'officialPopulation'
  | 'registeredUsers'
  | 'communityManagers'
  | 'payingUsers'
  | 'relevantVotes'
  | 'activeVotes';

const COPY: Record<Locale, CouncilCopy> = {
  he: {
    labels: {
      officialPopulation: 'אוכלוסייה רשמית',
      registeredUsers: 'משתמשים רשומים',
      communityManagers: 'מנהלי קהילה',
      payingUsers: 'משתמשים משלמים',
      relevantVotes: 'הצבעות רלוונטיות',
      activeVotes: 'הצבעות פעילות',
    },
    statusStale: 'דורש רענון',
    statusUnavailable: 'לא זמין',
    statusFresh: 'מעודכן',
    unavailableCopy: 'הנתון יופיע לאחר אימות המקור.',
    definitionSummary: 'איך הנתון מחושב?',
    sourcePrefix: 'מקור: ',
    asOf: 'נכון ל-',
    updated: 'עודכן ',
    noSource: 'מקור מלא טרם פורסם.',
    eyebrow: 'פרופיל מועצה · COUNCIL',
    loadingAria: 'טוען נתוני מועצה',
    backHome: 'חזרה לעמוד הראשי',
    notFoundTitle: 'המועצה לא נמצאה',
    notFoundBody: 'לא מצאנו מועצה ציבורית שמתאימה לכתובת הזו.',
    errorTitle: 'הנתונים אינם זמינים כרגע',
    errorBody:
      'לא הצלחנו לטעון את נתוני המועצה. אפשר לנסות שוב בעוד כמה דקות.',
    intro:
      'תמונה ציבורית של האוכלוסייה הרשמית והקהילה הפעילה בתַּרְאוּ. הנתונים מצרפיים בלבד - ללא פרטים על אנשים.',
    generatedAt: (date) => `תמונת מצב נוצרה ב-${date}`,
    metricsAria: 'מדדי המועצה',
    emptyAria: 'מועצה ללא פעילות',
    emptyTitle: 'הקהילה המקומית עוד לא התחילה לפעול',
    emptyBody:
      'זו אינה שגיאה: כרגע אין משתמשים, מנהלים או הצבעות משויכים למועצה בתַּרְאוּ.',
    linksAria: 'קישורי מועצה',
    allVotes: 'לכל ההצבעות במועצה',
    civicSpace: 'למרחב האזרחי הקיים',
    privacyAria: 'הערת פרטיות',
    privacyTitle: 'שקיפות בלי חשיפה.',
    privacyBody:
      'העמוד מציג ספירות ומקורות בלבד. שמות, כתובות, פרטי זיהוי ופרטי תשלום אינם נכללים בתגובה הציבורית.',
    dateLocale: 'he-IL',
  },
  en: {
    labels: {
      officialPopulation: 'Official population',
      registeredUsers: 'Registered users',
      communityManagers: 'Community managers',
      payingUsers: 'Paying users',
      relevantVotes: 'Relevant votes',
      activeVotes: 'Active votes',
    },
    statusStale: 'Needs refresh',
    statusUnavailable: 'Unavailable',
    statusFresh: 'Current',
    unavailableCopy: 'The figure appears once its source is verified.',
    definitionSummary: 'How is this figure calculated?',
    sourcePrefix: 'Source: ',
    asOf: 'as of ',
    updated: 'updated ',
    noSource: 'A full source has not been published yet.',
    eyebrow: 'COUNCIL PROFILE',
    loadingAria: 'Loading council figures',
    backHome: 'Back to the front page',
    notFoundTitle: 'Council not found',
    notFoundBody: 'We found no public council matching this address.',
    errorTitle: 'The figures are unavailable right now',
    errorBody:
      'We could not load the council figures. Try again in a few minutes.',
    intro:
      "A public picture of the official population and the active community on Taruu. The figures are aggregate only - no details about individuals.",
    generatedAt: (date) => `Snapshot generated on ${date}`,
    metricsAria: 'Council metrics',
    emptyAria: 'Council with no activity',
    emptyTitle: 'The local community has not started yet',
    emptyBody:
      'This is not an error: no users, managers or votes are attached to this council on Taruu right now.',
    linksAria: 'Council links',
    allVotes: "To all the council's votes",
    civicSpace: 'To the existing civic space',
    privacyAria: 'Privacy note',
    privacyTitle: 'Transparency without exposure.',
    privacyBody:
      'This page shows counts and sources only. Names, addresses, identifying details and payment details are not part of the public response.',
    dateLocale: 'en-GB',
  },
};

function dateFormatter(t: CouncilCopy) {
  return new Intl.DateTimeFormat(t.dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: CIVIC_TIME_ZONE,
  });
}

function formatDate(t: CouncilCopy, value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormatter(t).format(date);
}


/** The six metric cards take the mosaic's six cells, in the contract's order. */
const METRIC_AREAS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

/** The council counter plate, by its file, so its alt text is the kit's own. */
const councilPlateOf = (edition: Locale): BentoPlate => {
  const b = BENTO_COPY[edition];
  return b.plates.find((plate) => plate.src.endsWith('route-local.webp')) ?? b.slab;
};

/** A plate printed as a riso field filling its media tile. */
function Plate({ plate }: { plate: BentoPlate }) {
  return <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />;
}

function MetricCard({
  metric,
  label,
  area,
  mark,
  id,
  edition,
  t,
}: {
  metric: CouncilMetric;
  label: string;
  area: string;
  mark: number;
  id: string;
  edition: Locale;
  t: CouncilCopy;
}) {
  const stateLabel =
    metric.status === 'stale'
      ? t.statusStale
      : metric.status === 'unavailable'
        ? t.statusUnavailable
        : t.statusFresh;

  return (
    <Tile area={area} kind="paper" mark={mark} as="article" labelledBy={id} className={styles.metric}>
      <div className={styles.metricTop}>
        <TitleSm as="h3" id={id}>
          {label}
        </TitleSm>
        <span className={styles.status} data-status={metric.status}>
          {stateLabel}
        </span>
      </div>
      <BigFigure className={styles.metricValue}>
        <Figure value={metric.value} locale={edition} withheld={t.statusUnavailable} />
      </BigFigure>
      {metric.status === 'unavailable' ? <Lede>{t.unavailableCopy}</Lede> : null}
      <details className={styles.definition}>
        <summary>{t.definitionSummary}</summary>
        <p>{metric.definition}</p>
      </details>
      {metric.source ? (
        <p className={styles.source}>
          <span>{t.sourcePrefix}</span>
          {metric.source.url ? (
            <a href={metric.source.url} target="_blank" rel="noreferrer">
              {metric.source.name}
            </a>
          ) : (
            <span>{metric.source.name}</span>
          )}
          <span>
            {' · '}
            {t.asOf}
            {formatDate(t, metric.source.asOf)}
          </span>
          <span>
            {' · '}
            {t.updated}
            {formatDate(t, metric.source.updatedAt)}
          </span>
        </p>
      ) : (
        <p className={styles.source}>{t.noSource}</p>
      )}
    </Tile>
  );
}

/** The opening's shape while the profile loads: the plate, and the tiles to come. */
function LoadingState({ edition, t }: { edition: Locale; t: CouncilCopy }) {
  return (
    <BentoMain page="council">
      <Sheet composition="split" height="opening" label={t.eyebrow}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={councilPlateOf(edition)} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.eyebrow}</Tag>
            <span className={styles.skeletonTitle} aria-hidden />
          </Notch>
        </Tile>
        <Tile area="a" kind="paper" mark={3}>
          <div className={styles.skeleton} role="status" aria-busy="true" aria-label={t.loadingAria}>
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLine} />
          </div>
        </Tile>
        <Tile area="text" kind="paper" mark={4}>
          <span className={styles.skeletonBlock} aria-hidden />
        </Tile>
        <Tile area="b" kind="paper" mark={5}>
          <span className={styles.skeletonBlock} aria-hidden />
        </Tile>
      </Sheet>
    </BentoMain>
  );
}

/** Not found, or not loaded: what happened, in words, and the way back. */
function MessageState({
  title,
  children,
  edition,
  t,
}: {
  title: string;
  children: React.ReactNode;
  edition: Locale;
  t: CouncilCopy;
}) {
  return (
    <BentoMain page="council">
      <Sheet composition="notch" height="opening" label={title}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={councilPlateOf(edition)} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.eyebrow}</Tag>
            <Display className={styles.name}>{title}</Display>
          </Notch>
        </Tile>
        <Tile area="a" kind="paper" mark={3}>
          <div role="status">
            <Lede>{children}</Lede>
          </div>
        </Tile>
        <Tile area="b" kind="media" mark={4}>
          <Plate plate={BENTO_COPY[edition].rail} />
        </Tile>
        <Tile area="c" kind="paper" mark={5}>
          <Cta href={localePath(edition)} tone="secondary" onward>
            {t.backHome}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}

/**
 * One council's public profile (docs/SITE_BENTO.md §5): a `split` opening
 * (the name on the council plate, the intro, the links, the privacy note)
 * over a `mosaic` of its six aggregate metrics. Aggregates only: the API's
 * contract carries no person, and this page prints nothing it does not read.
 */
export function CouncilPublicPage({
  identifier,
  locale,
}: {
  identifier: string;
  locale: string;
}) {
  const edition: Locale = locale === 'en' ? 'en' : 'he';
  const t = COPY[edition];
  const router = useRouter();
  const [state, setState] = useState<ViewState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(
          `/api/councils/${encodeURIComponent(identifier)}`,
          { signal: controller.signal }
        );
        if (response.status === 404) {
          setState({ kind: 'not-found' });
          return;
        }
        if (!response.ok) throw new Error(`Council API returned ${response.status}`);

        const profile = (await response.json()) as PublicCouncilProfile;
        setState({ kind: 'ready', profile });

        const currentPath = decodeURI(window.location.pathname);
        if (currentPath !== profile.council.canonicalUrl) {
          router.replace(profile.council.canonicalUrl);
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setState({ kind: 'error' });
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [identifier, locale, router]);

  if (state.kind === 'loading') return <LoadingState edition={edition} t={t} />;
  if (state.kind === 'not-found') {
    return (
      <MessageState title={t.notFoundTitle} edition={edition} t={t}>
        {t.notFoundBody}
      </MessageState>
    );
  }
  if (state.kind === 'error') {
    return (
      <MessageState title={t.errorTitle} edition={edition} t={t}>
        {t.errorBody}
      </MessageState>
    );
  }

  const { profile } = state;
  const metrics = Object.entries(profile.metrics) as [MetricKey, CouncilMetric][];
  const empty =
    profile.metrics.registeredUsers.value === 0 &&
    profile.metrics.communityManagers.value === 0 &&
    profile.metrics.relevantVotes.value === 0;

  return (
    <BentoMain page="council">
      <Sheet composition="split" height="opening" label={profile.council.name}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={councilPlateOf(edition)} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.eyebrow}</Tag>
            <Display className={styles.name}>{profile.council.name}</Display>
          </Notch>
        </Tile>
        <Tile area="a" kind="paper" mark={3} className={styles.intro}>
          <Lede>{t.intro}</Lede>
          <Kicker>{t.generatedAt(formatDate(t, profile.generatedAt))}</Kicker>
        </Tile>
        <Tile area="text" kind="paper" mark={4} as="nav" label={t.linksAria} className={styles.links}>
          <Cta href={profile.links.votes} onward>
            {t.allVotes}
          </Cta>
          <Cta href={profile.links.civicSpace} tone="secondary">
            {t.civicSpace}
          </Cta>
        </Tile>
        <Tile area="b" kind="ink" mark={5} as="aside" label={t.privacyAria}>
          <TitleSm as="p">{t.privacyTitle}</TitleSm>
          <Lede>{t.privacyBody}</Lede>
        </Tile>
      </Sheet>

      <Sheet composition="mosaic" label={t.metricsAria}>
        <Tile area="head" kind="bare" mark={1} className={styles.metricsHead}>
          <Title>{t.metricsAria}</Title>
          {empty ? (
            <section className={styles.empty} aria-label={t.emptyAria}>
              <TitleSm as="h3">{t.emptyTitle}</TitleSm>
              <Lede>{t.emptyBody}</Lede>
            </section>
          ) : null}
        </Tile>
        {metrics.map(([key, metric], index) => (
          <MetricCard
            key={key}
            id={`council-metric-${key}`}
            area={METRIC_AREAS[index] ?? 'f'}
            mark={index + 2}
            label={t.labels[key]}
            metric={metric}
            edition={edition}
            t={t}
          />
        ))}
        <Tile area="tall" kind="media" mark={metrics.length + 2}>
          <Plate plate={BENTO_COPY[edition].rail} />
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
