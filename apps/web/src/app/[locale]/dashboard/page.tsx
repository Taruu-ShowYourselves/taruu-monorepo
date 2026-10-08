'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { motion } from 'framer-motion';
import { NewsButton, Segmented, TallyBar } from '@/components/press';
import { useReducedMotion, useVotingGate } from '@/hooks';
import { resolveLocationState } from '@/lib/locationStatus';
import { MunicipalityLink, municipalityHref } from '@/components/uikit/municipality-link';
import { CertificateCard, type Certificate } from '@/components/certificate/CertificateCard';
import {
  getIdentityLevelLabel,
  getIdentityLevelDescription,
  GPS_SCORE_WEIGHT,
  IDENTITY_SCORE_WEIGHTS,
} from '@sync/shared';
import { voterGate } from '@/lib/verification';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import { easings } from '@sync/design-tokens/animations';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { DASHBOARD_DESK_COPY } from '@sync/civic/press/ActDesk.copy';
import { TOWN_CARD_COPY } from '@sync/civic/press/TownCard.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { Figure } from '@/components/press/bento/parts';
import { TownRecord } from '@/components/press/bento/TownCards';
import { FlowLoading } from '@/components/press/act/ActTiles';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

interface DashboardStats {
  totalVotes: number;
  activeVotes: number;
  votesCreated: number;
}

interface RecentVote {
  id: string;
  title: string;
  status: 'active' | 'ended';
  votedAt: string;
  option: string;
}

interface RegistrationStats {
  registeredTotal: number;
  registeredInMunicipality: number | null;
  municipalityWithheld: boolean;
}

/** The open votes in the reader's own town, as the read stands. */
type CityRead =
  | { readonly state: 'reading' }
  | { readonly state: 'failed' }
  | { readonly state: 'read'; readonly votes: readonly { id: string; title: string }[] };

type DashboardTab =
  | 'history'
  | 'certificates'
  | 'fund'
  | 'news'
  | 'settings';

interface DashboardCopy {
  tabs: { value: DashboardTab; label: string }[];
  loading: string;
  voteTitleFallback: string;
  voteOptionFallback: string;
  mastheadKicker: string;
  helloPrefix: string;
  nameFallback: string;
  /** Includes its trailing glyph - direction-semantic, mirrored between RTL and LTR. */
  setLocation: string;
  editionPrefix: string;
  verifiedBadge: string;
  /** Includes its trailing glyph - direction-semantic, mirrored between RTL and LTR. */
  verifyLocation: string;
  verifyKicker: string;
  verifyNotStarted: string;
  /** In-progress line composes `${verifyInProgressPrefix}${done}/${total}${verifyInProgressSuffix}`. */
  verifyInProgressPrefix: string;
  verifyInProgressSuffix: string;
  verifyFailed: string;
  verifyStartCta: string;
  verifyStatusCta: string;
  identityKicker: string;
  /** Includes its trailing glyph - direction-semantic, mirrored between RTL and LTR. */
  improveScore: string;
  /** The scored steps to a ballot, printed in running order like desk tiles. */
  stepsKicker: string;
  stepGoogle: string;
  stepGoogleMeta: string;
  stepResidency: string;
  stepResidencyMeta: string;
  stepSocial: string;
  stepSocialMeta: string;
  stepPointsSuffix: string;
  stepDone: string;
  stepOpen: string;
  /** Gate line composes `${gateHavePrefix}${total}${gateNeedMid}${required}${gateNeedSuffix}`. */
  gateHavePrefix: string;
  gateNeedMid: string;
  gateNeedSuffix: string;
  gateClearedLine: string;
  gateCta: string;
  totalVotesLabel: string;
  activeVotesLabel: string;
  createdVotesLabel: string;
  communityKicker: string;
  registeredLabel: string;
  /** City breakdown composes `${registeredInCityPrefix}${n}${registeredInCityMid}${city}`. */
  registeredInCityPrefix: string;
  registeredInCityMid: string;
  cityFallbackYours: string;
  municipalityWithheld: string;
  registeredTotalMeta: string;
  statLoadError: string;
  fundStatLabel: string;
  fundStatNote: string;
  bagsStatLabel: string;
  bagsStatNote: string;
  activeInCityPrefix: string;
  cityFallbackYour: string;
  cityLineSingle: string;
  /** Plural line composes `${n}${cityLinePluralSuffix}`. */
  cityLinePluralSuffix: string;
  allVotesCta: string;
  viewActiveVotes: string;
  createVote: string;
  sectionsAria: string;
  historyKicker: string;
  historyEmpty: string;
  startVoting: string;
  /** Includes the leading '▍' mark. */
  recordChoicePrefix: string;
  statusActive: string;
  statusEnded: string;
  certsKicker: string;
  certsEmpty: string;
  toActiveVotes: string;
  fundKicker: string;
  soonTitle: string;
  fundSoonText: string;
  newsKicker: string;
  newsSoonText: string;
  settingsKicker: string;
  settingsProfile: string;
  settingsProfileMeta: string;
  settingsMunicipality: string;
  settingsMunicipalityFallback: string;
  settingsNotifications: string;
  settingsNotificationsMeta: string;
  settingsAccounts: string;
  settingsAccountsMeta: string;
  /** Direction-semantic arrow glyph, mirrored between RTL and LTR. */
  arrow: string;
  /** BCP 47 tag for the edition date, vote dates and grouped figures. */
  dateLocale: string;
}

const COPY: Record<Locale, DashboardCopy> = {
  he: {
    tabs: [
      { value: 'history', label: 'הצבעות' },
      { value: 'certificates', label: 'תעודות' },
      { value: 'fund', label: 'הקרן · בקרוב' },
      { value: 'news', label: 'חדשות' },
      { value: 'settings', label: 'הגדרות' },
    ],
    loading: 'טוען את הגיליון…',
    voteTitleFallback: 'הצבעה',
    voteOptionFallback: 'בעד',
    mastheadKicker: 'הגיליון האישי שלכם · YOUR LEDGER',
    helloPrefix: 'שלום, ',
    nameFallback: 'משתמש',
    setLocation: 'הגדר מיקום ←',
    editionPrefix: 'מהדורה · ',
    verifiedBadge: '✓ מאומת',
    verifyLocation: 'אמת את המיקום ←',
    verifyKicker: 'אימות תושבות · נדרש כדי להצביע',
    verifyNotStarted: 'התחילו את תהליך אימות התושבות כדי שהקול שלכם ייספר.',
    verifyInProgressPrefix: 'בתהליך: ',
    verifyInProgressSuffix: ' צ׳ק-אינים הושלמו.',
    verifyFailed: 'האימות נכשל. אפשר לנסות שוב.',
    verifyStartCta: 'התחילו אימות',
    verifyStatusCta: 'צפו בסטטוס',
    identityKicker: 'ציון זהות',
    improveScore: 'הוסיפו חשבונות לשיפור הציון ←',
    stepsKicker: 'הדרך לקלפי · THE ROUTE TO A BALLOT',
    stepGoogle: 'חשבון Google',
    stepGoogleMeta: 'האימות הראשוני, נרשם בהתחברות',
    stepResidency: 'אימות תושבוּת GPS',
    stepResidencyMeta: 'הצ׳ק-אין הראשון פותח את הקלפי',
    stepSocial: 'פייסבוק ואינסטגרם',
    stepSocialMeta: '10 נקודות לכל חשבון מקושר',
    stepPointsSuffix: ' נק׳',
    stepDone: 'הושלם',
    stepOpen: 'פתוח',
    gateHavePrefix: 'יש לכם ',
    gateNeedMid: ' מתוך ',
    gateNeedSuffix: ' הנקודות הדרושות להצבעה.',
    gateClearedLine: 'הגעתם לסף. אתם רשאים להצביע.',
    gateCta: 'להשלמת האימות ←',
    totalVotesLabel: 'סה״כ הצבעות',
    activeVotesLabel: 'פעילות',
    createdVotesLabel: 'שיצרתם',
    communityKicker: 'המספרים של הקהילה · COMMUNITY',
    registeredLabel: 'נרשמו לפלטפורמה',
    registeredInCityPrefix: 'מתוכם ',
    registeredInCityMid: ' ב',
    cityFallbackYours: 'עיר שלכם',
    municipalityWithheld: 'הפילוח העירוני ייחשף כשיצטרפו עוד תושבים',
    registeredTotalMeta: 'סך כל הנרשמים',
    statLoadError: 'לא הצלחנו לטעון את הנתון כרגע.',
    fundStatLabel: 'הקרן הקהילתית',
    fundStatNote: 'תיפתח עם ההצבעה הראשונה.',
    bagsStatLabel: 'שווי התיקים',
    bagsStatNote: 'מדד ההשקעה הקהילתית יעלה בהמשך.',
    activeInCityPrefix: 'פעיל ב',
    cityFallbackYour: 'עיר שלך',
    cityLineSingle: 'הצבעה אחת פתוחה מחכה לקול שלכם.',
    cityLinePluralSuffix: ' הצבעות פתוחות מחכות לקול שלכם.',
    allVotesCta: 'לכל ההצבעות',
    viewActiveVotes: 'צפייה בהצבעות פעילות',
    createVote: 'יצירת הצבעה חדשה',
    sectionsAria: 'מדורי הגיליון',
    historyKicker: 'ההצבעות האחרונות שלכם · SETTLED RECORD',
    historyEmpty: 'עוד לא הצבעתם. הצבעות שתשתתפו בהן יירשמו כאן.',
    startVoting: 'התחילו להצביע',
    recordChoicePrefix: '▍ הצבעתם: ',
    statusActive: '● פעיל',
    statusEnded: '□ הסתיים',
    certsKicker: 'התעודות שלכם · CIVIC CERTIFICATES',
    certsEmpty:
      'עוד אין לכם תעודות. תעודה אזרחית מונפקת אוטומטית כשהצבעה שהשתתפתם בה מסתיימת, כרישום חתום של ההשתתפות.',
    toActiveVotes: 'להצבעות הפעילות',
    fundKicker: 'הקרן הקהילתית · TREASURY',
    soonTitle: 'בקרוב',
    fundSoonText: 'הקרן הקהילתית תיפתח עם ההצבעה הראשונה. עד אז אין מה להציג כאן.',
    newsKicker: 'חדשות ועדכונים · NEWS',
    newsSoonText: 'עדכונים מהקהילה ומהפעילות המקומית יופיעו כאן בהמשך.',
    settingsKicker: 'הגדרות · SETTINGS',
    settingsProfile: 'פרופיל אישי',
    settingsProfileMeta: 'שם, טלפון, תמונה',
    settingsMunicipality: 'רשות מקומית',
    settingsMunicipalityFallback: 'לא נבחרה',
    settingsNotifications: 'התראות',
    settingsNotificationsMeta: 'דוא״ל, פוש, עדכוני הצבעות',
    settingsAccounts: 'חשבונות מקושרים',
    settingsAccountsMeta: 'שיפור ציון הזהות',
    arrow: '←',
    dateLocale: 'he-IL',
  },
  en: {
    tabs: [
      { value: 'history', label: 'Votes' },
      { value: 'certificates', label: 'Certificates' },
      { value: 'fund', label: 'The fund · soon' },
      { value: 'news', label: 'News' },
      { value: 'settings', label: 'Settings' },
    ],
    loading: 'Loading your edition…',
    voteTitleFallback: 'Vote',
    voteOptionFallback: 'In favor',
    mastheadKicker: 'YOUR LEDGER',
    helloPrefix: 'Hello, ',
    nameFallback: 'reader',
    setLocation: 'Set location →',
    editionPrefix: 'Edition · ',
    verifiedBadge: '✓ Verified',
    verifyLocation: 'Verify location →',
    verifyKicker: 'Residency verification · Required to vote',
    verifyNotStarted: 'Start the residency verification process so your voice is counted.',
    verifyInProgressPrefix: 'In progress: ',
    verifyInProgressSuffix: ' check-ins completed.',
    verifyFailed: 'Verification failed. You can try again.',
    verifyStartCta: 'Start verification',
    verifyStatusCta: 'View status',
    identityKicker: 'Identity score',
    improveScore: 'Add accounts to improve the score →',
    stepsKicker: 'The route to a ballot',
    stepGoogle: 'Google account',
    stepGoogleMeta: 'The first proof, recorded at sign-in',
    stepResidency: 'GPS residency check',
    stepResidencyMeta: 'The first check-in opens the ballot',
    stepSocial: 'Facebook and Instagram',
    stepSocialMeta: '10 points per linked account',
    stepPointsSuffix: ' pts',
    stepDone: 'Done',
    stepOpen: 'Open',
    gateHavePrefix: 'You hold ',
    gateNeedMid: ' of the ',
    gateNeedSuffix: ' points a ballot requires.',
    gateClearedLine: 'You have cleared the threshold. You may vote.',
    gateCta: 'Finish verification →',
    totalVotesLabel: 'Total votes',
    activeVotesLabel: 'Active',
    createdVotesLabel: 'Created by you',
    communityKicker: 'The community in figures · COMMUNITY',
    registeredLabel: 'Registered on the platform',
    registeredInCityPrefix: 'Including ',
    registeredInCityMid: ' in ',
    cityFallbackYours: 'your city',
    municipalityWithheld: 'The municipal breakdown will be revealed as more residents join',
    registeredTotalMeta: 'All registrants',
    statLoadError: 'We could not load this figure right now.',
    fundStatLabel: 'The community fund',
    fundStatNote: 'Opens with the first vote.',
    bagsStatLabel: 'Portfolio value',
    bagsStatNote: 'The community investment index arrives later.',
    activeInCityPrefix: 'Active in ',
    cityFallbackYour: 'your city',
    cityLineSingle: 'One open vote is waiting for your voice.',
    cityLinePluralSuffix: ' open votes are waiting for your voice.',
    allVotesCta: 'All votes',
    viewActiveVotes: 'View active votes',
    createVote: 'Create a new vote',
    sectionsAria: 'Ledger sections',
    historyKicker: 'Your recent votes · SETTLED RECORD',
    historyEmpty: 'You have not voted yet. Votes you take part in will be recorded here.',
    startVoting: 'Start voting',
    recordChoicePrefix: '▍ You voted: ',
    statusActive: '● Active',
    statusEnded: '□ Ended',
    certsKicker: 'CIVIC CERTIFICATES',
    certsEmpty:
      'You have no certificates yet. A civic certificate is issued automatically when a vote you took part in ends, as a signed record of your participation.',
    toActiveVotes: 'To the active votes',
    fundKicker: 'The community fund · TREASURY',
    soonTitle: 'Coming soon',
    fundSoonText: 'The community fund opens with the first vote. Until then there is nothing to show here.',
    newsKicker: 'News and updates',
    newsSoonText: 'Updates from the community and from local activity will appear here.',
    settingsKicker: 'SETTINGS',
    settingsProfile: 'Personal profile',
    settingsProfileMeta: 'Name, phone, photo',
    settingsMunicipality: 'Municipality',
    settingsMunicipalityFallback: 'Not selected',
    settingsNotifications: 'Notifications',
    settingsNotificationsMeta: 'Email, push, vote updates',
    settingsAccounts: 'Linked accounts',
    settingsAccountsMeta: 'Improve your identity score',
    arrow: '→',
    dateLocale: 'en-GB',
  },
};

/**
 * Placeholder for a statistic that does not exist yet.
 *
 * The community fund and the Issue Coin ("bags") valuation are not implemented
 * in the MVP. Keeping the card in the layout preserves the information
 * architecture, but it is deliberately UI-ONLY: it calls no endpoint and holds
 * no number. Showing ₪0 here would be indistinguishable from a real empty fund,
 * which is exactly the kind of fake figure this dashboard must never print.
 */
interface ComingSoonStatCopy {
  soon: string;
}

const COMING_SOON_COPY: Record<Locale, ComingSoonStatCopy> = {
  he: { soon: 'בקרוב' },
  en: { soon: 'Coming soon' },
};

function ComingSoonStat({
  label,
  note,
  locale = 'he',
}: {
  label: string;
  note: string;
  locale?: Locale;
}) {
  const t = COMING_SOON_COPY[locale];
  return (
    <div className={styles.soonStat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statSoon}>
        <i aria-hidden className={styles.statSoonMark} />
        {t.soon}
      </span>
      <span className={styles.statMeta}>{note}</span>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  // Client component under `/[locale]`: the segment is the only locale source
  // here, and it is untyped at the params boundary. An unknown value falls back
  // to the default edition rather than rendering an undefined copy deck.
  const params = useParams<{ locale?: string }>();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = COPY[locale];
  const prefix = localePrefix(locale);
  const reduced = useReducedMotion();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentVotes, setRecentVotes] = useState<RecentVote[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationStats | null>(null);
  const [city, setCity] = useState<CityRead>({ state: 'reading' });
  const [dataLoading, setDataLoading] = useState(true);
  const [tab, setTab] = useState<DashboardTab>('history');
  // Server truth for the ballot gate. The session profile carries the identity
  // points but not the residency evidence (a check-in lives in
  // `verification_runs`), so computing it here would tell a resident who has
  // already checked in that residency is still missing.
  const serverGate = useVotingGate(isAuthenticated);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`${prefix}/sign-in?redirect=${prefix}/dashboard`);
      return;
    }

    // Fetch dashboard data from API
    const fetchData = async () => {
      try {
        // Fetch stats and participations in parallel
        const [statsResponse, participationsResponse] = await Promise.all([
          fetch('/api/user/stats'),
          fetch('/api/user/participations'),
        ]);

        // Parse stats
        if (statsResponse.ok) {
          const statsData = await statsResponse.json();
          setStats({
            totalVotes: statsData.votesParticipated || 0,
            activeVotes: 0, // Will be calculated from participations
            votesCreated: statsData.votesCreated || 0,
          });
        }

        // Parse participations for recent votes
        if (participationsResponse.ok) {
          const participationsData = await participationsResponse.json();
          const participations = participationsData.participations || [];

          // Count active votes
          const activeCount = participations.filter(
            (p: any) => p.vote?.status === 'active'
          ).length;

          // Update stats with active count
          setStats((prev) => prev ? { ...prev, activeVotes: activeCount } : null);

          // Transform to RecentVote format (take last 5)
          const recentVotesData: RecentVote[] = participations
            .slice(0, 5)
            .map((p: any) => ({
              id: p.voteId,
              title: p.vote?.title || t.voteTitleFallback,
              status: (p.vote?.status === 'active' ? 'active' : 'ended') as 'active' | 'ended',
              votedAt: new Date(p.createdAt).toLocaleDateString(t.dateLocale),
              option: p.option?.text || t.voteOptionFallback,
            }));

          setRecentVotes(recentVotesData);
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
        // Set empty data on error
        setStats({ totalVotes: 0, activeVotes: 0, votesCreated: 0 });
        setRecentVotes([]);
      } finally {
        setDataLoading(false);
      }
    };

    // NOTE: the MVP is free, so this dashboard deliberately fetches no billing,
    // token or personal-contribution data. GET /api/user/treasury-contributions
    // is intentionally retained server-side (with its SQL-enforced ownership)
    // for when the fund opens - it is simply not called from here.

    // Community registration figures - public aggregate counts, no per-user
    // data. Left null on failure so the panel can say so instead of showing a
    // zero that reads as "nobody registered".
    const fetchRegistrations = async () => {
      const municipality = user?.municipality;
      const query = municipality
        ? `?municipality=${encodeURIComponent(municipality)}`
        : '';
      try {
        const res = await fetch(`/api/stats/registrations${query}`);
        if (!res.ok) return;
        const data = await res.json();
        const s = data.stats;
        if (!s || typeof s.registeredTotal !== 'number') return;
        setRegistrations({
          registeredTotal: s.registeredTotal,
          registeredInMunicipality:
            typeof s.registeredInMunicipality === 'number'
              ? s.registeredInMunicipality
              : null,
          municipalityWithheld: Boolean(s.municipalityWithheld),
        });
      } catch (error) {
        console.error('Error fetching registration stats:', error);
      }
    };

    // Civic certificates (NFTs) - auto-issued on resolution, view-only.
    const fetchCertificates = async () => {
      try {
        const res = await fetch('/api/user/nfts');
        if (!res.ok) return;
        const data = await res.json();
        setCertificates((data.nfts || []) as Certificate[]);
      } catch (error) {
        console.error('Error fetching certificates:', error);
      }
    };

    // Retention hook: open votes in the reader's own city, waiting for a ballot.
    // A failed read is a failure, never "nothing open".
    const fetchActiveInCity = async () => {
      const municipality = user?.municipality;
      if (!municipality) {
        setCity({ state: 'read', votes: [] });
        return;
      }
      try {
        const res = await fetch(
          `/api/votes?municipality=${encodeURIComponent(municipality)}&status=active`
        );
        if (!res.ok) {
          setCity({ state: 'failed' });
          return;
        }
        const data = await res.json();
        const votes = ((data.votes || []) as { id: string; title: string }[]).map(
          (v) => ({ id: v.id, title: v.title })
        );
        setCity({ state: 'read', votes });
      } catch (error) {
        console.error('Error fetching active city votes:', error);
        setCity({ state: 'failed' });
      }
    };

    if (isAuthenticated) {
      fetchData();
      fetchCertificates();
      fetchActiveInCity();
      fetchRegistrations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Intentionally omit user to prevent refetch on every user update; we only want to fetch once when authenticated
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || dataLoading) {
    return <FlowLoading page="dashboard" label={t.loading} plate={BENTO_COPY[locale].slab} />;
  }

  const activeInCity = city.state === 'read' ? city.votes : [];

  // Get identity level info
  const identityLevel = user?.identityScore?.level || 'basic';
  const identityTotal = user?.identityScore?.total || 0;
  const verificationPhase = user?.verificationStatus?.phase || 'not_started';
  const isVerified = verificationPhase === 'completed';

  // The ballot gate: the server's answer once it lands, the local reading of
  // the profile until then. The local one can only understate residency, so the
  // worst first paint is a figure that grows - never a ballot promised and then
  // withdrawn.
  const gate = serverGate ?? voterGate(user);
  const breakdown = user?.identityScore?.breakdown;
  const socialEarned =
    (breakdown?.facebook ?? 0) + (breakdown?.instagram ?? 0);
  const verificationSteps = [
    {
      label: t.stepGoogle,
      meta: t.stepGoogleMeta,
      worth: IDENTITY_SCORE_WEIGHTS.google,
      earned: breakdown?.google ?? 0,
      done: (breakdown?.google ?? 0) > 0,
    },
    {
      label: t.stepResidency,
      meta: t.stepResidencyMeta,
      worth: GPS_SCORE_WEIGHT,
      // The GPS points live inside the stored score now (issue #71); the gate
      // reports residency as a hard boolean requirement instead of points.
      earned: breakdown?.gps ?? 0,
      done: gate.residencyVerified,
    },
    {
      label: t.stepSocial,
      meta: t.stepSocialMeta,
      worth: IDENTITY_SCORE_WEIGHTS.facebook + IDENTITY_SCORE_WEIGHTS.instagram,
      earned: socialEarned,
      done: socialEarned > 0,
    },
  ];
  const locationState = resolveLocationState(user?.municipality, isVerified);

  // Real newspaper issue number: days since the paper's epoch - same for
  // every reader on a given day, counts up daily like a printed daily.
  const PAPER_EPOCH = Date.UTC(2025, 0, 1);
  const issueNo = Math.floor((Date.now() - PAPER_EPOCH) / 86_400_000);
  const today = new Date().toLocaleDateString(t.dateLocale);

  const reveal = (delay = 0) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.22, ease: easings.press, delay },
        };

  // The print's own words and plates (docs/SITE_BENTO.md §5). A figure the
  // stats read could not vouch for prints as withheld, never as a zero.
  const desk = DASHBOARD_DESK_COPY[locale];
  const plates = BENTO_COPY[locale];
  const gateLine = gate.canVote
    ? t.gateClearedLine
    : `${t.gateHavePrefix}${gate.total}${t.gateNeedMid}${gate.required}${t.gateNeedSuffix}`;
  const figures = [
    { key: 'total', value: stats ? stats.totalVotes : null, label: t.totalVotesLabel },
    { key: 'active', value: stats ? stats.activeVotes : null, label: t.activeVotesLabel },
    { key: 'created', value: stats ? stats.votesCreated : null, label: t.createdVotesLabel },
  ];

  return (
    <BentoMain page="dashboard">
      {/* ===== The personal edition: name, place and figures; the next step in the rail ===== */}
      <Sheet composition="notch" label={t.mastheadKicker}>
        <Tile area="slab" kind="paper" mark={1} className={styles.edition}>
          <motion.div className={styles.stack} {...reveal(0)}>
            <Tag dot>{t.mastheadKicker}</Tag>
            <Display className={styles.hello}>
              {t.helloPrefix}
              <span className={act.red}>{user?.firstName || t.nameFallback}</span>.
            </Display>
            <div className={styles.editionMeta}>
              {/* Location. Never falls back to a default town - see
                  resolveLocationState. Each state carries its own way forward. */}
              {locationState === 'unset' ? (
                <button
                  type="button"
                  className={styles.metaCta}
                  onClick={() => router.push(`${prefix}/settings/municipality`)}
                >
                  {t.setLocation}
                </button>
              ) : (
                <MunicipalityLink name={user?.municipality} locale={locale} className={styles.place} />
              )}
              {/* Verification slot. Omitted while the town is unset, because
                  residency cannot be verified before a town is chosen - the
                  "הגדר מיקום" CTA above is the real next step, and a second
                  competing CTA would only split it. */}
              {locationState === 'verified' && (
                <span className={styles.badgeOk}>{t.verifiedBadge}</span>
              )}
              {locationState === 'unverified' && (
                <button
                  type="button"
                  className={styles.metaCta}
                  onClick={() => router.push(`${prefix}/verification`)}
                >
                  {t.verifyLocation}
                </button>
              )}
            </div>
          </motion.div>

          <div className={styles.figures}>
            <Kicker>{desk.figuresKicker}</Kicker>
            <dl className={styles.figureRow}>
              {figures.map((figure) => (
                <div key={figure.key} className={styles.figureCell}>
                  <dt className={styles.figureLabel}>{figure.label}</dt>
                  <dd className={styles.figureValue}>
                    <Figure value={figure.value} locale={locale} withheld={desk.figureWithheld} />
                  </dd>
                </div>
              ))}
            </dl>
            {stats === null && (
              <p className={act.alert} role="status">
                {t.statLoadError}
              </p>
            )}
          </div>
        </Tile>

        <PlateTile area="a" plate={plates.slab} mark={2} className={act.plate}>
          <Notch corner="bottom-start" mark={3}>
            <Tag dot>
              {t.editionPrefix}
              {issueNo} · {today}
            </Tag>
          </Notch>
        </PlateTile>

        {/* The next step: the verification dispatch until residency is
            complete, the ballot gate's standing once it is. */}
        <Tile area="b" kind="ink" mark={4} className={styles.next}>
          {!isVerified ? (
            <>
              <Kicker>{t.verifyKicker}</Kicker>
              <p className={styles.nextLine}>
                {verificationPhase === 'not_started'
                  ? t.verifyNotStarted
                  : verificationPhase === 'in_progress'
                    ? `${t.verifyInProgressPrefix}${user?.verificationStatus?.checkInsCompleted || 0}/${user?.verificationStatus?.checkInsTotal || 0}${t.verifyInProgressSuffix}`
                    : t.verifyFailed}
              </p>
              <div className={act.actions}>
                <NewsButton
                  variant="red"
                  size="md"
                  onClick={() => router.push(`${prefix}/verification`)}
                  trailing={<span aria-hidden>{t.arrow}</span>}
                >
                  {verificationPhase === 'not_started'
                    ? t.verifyStartCta
                    : t.verifyStatusCta}
                </NewsButton>
              </div>
            </>
          ) : (
            <>
              <Kicker>{desk.nextKicker}</Kicker>
              <span className={styles.nextBadge}>{t.verifiedBadge}</span>
              <p className={styles.nextLine}>{gateLine}</p>
            </>
          )}
        </Tile>

        <Tile area="c" kind="paper" mark={5}>
          <Kicker>{desk.actionsKicker}</Kicker>
          <div className={act.actions}>
            <NewsButton
              variant="ink"
              size="md"
              onClick={() => router.push(`${prefix}/votes`)}
            >
              {t.viewActiveVotes}
            </NewsButton>
            <NewsButton
              variant="outline"
              size="md"
              onClick={() => router.push(`${prefix}/votes/create`)}
            >
              {t.createVote}
            </NewsButton>
          </div>
        </Tile>
      </Sheet>

      {/* ===== Identity: the score over the route to a ballot and the community's figures ===== */}
      <Sheet composition="mosaic" label={t.identityKicker}>
        <Tile area="head" kind="paper" mark={1} className={styles.identity}>
          <div className={styles.identityTop}>
            <Kicker>{t.identityKicker}</Kicker>
            <span className={`${styles.levelBadge} ${styles[identityLevel] || ''}`}>
              {getIdentityLevelLabel(identityLevel)}
            </span>
          </div>
          <div className={styles.identityBody}>
            <p className={styles.identityFigure}>
              <BigFigure as="span">{identityTotal}</BigFigure>
              <span className={styles.identityMax}>/ 100</span>
            </p>
            <div className={styles.identityRead}>
              <TallyBar pct={Math.min(100, Math.max(0, identityTotal))} />
              <Lede>{getIdentityLevelDescription(identityLevel)}</Lede>
            </div>
          </div>
          {/* The route to a ballot is printed below as three numbered tiles:
              which step, what it is worth, whether it is done. Printed because
              "ציון זהות 40" alone never said what 40 was short of. */}
          <div className={styles.gateRow}>
            <Kicker>{t.stepsKicker}</Kicker>
            <p className={gate.canVote ? styles.gateCleared : styles.gateShort}>{gateLine}</p>
            <div className={styles.inlineLinks}>
              {!gate.canVote && (
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={() => router.push(`${prefix}/verification`)}
                >
                  {t.gateCta}
                </button>
              )}
              {identityTotal < 100 && (
                <button
                  type="button"
                  className={styles.inlineLink}
                  onClick={() => router.push(`${prefix}/settings/social-connections`)}
                >
                  {t.improveScore}
                </button>
              )}
            </div>
          </div>
        </Tile>

        {verificationSteps.map((step, i) => (
          <Tile
            key={step.label}
            area={(['a', 'b', 'c'] as const)[i] ?? 'a'}
            kind="paper"
            mark={i + 2}
            className={styles.step}
          >
            <span aria-hidden className={step.done ? styles.stepNumDone : styles.stepNum}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <TitleSm>{step.label}</TitleSm>
            <p className={styles.stepMeta}>{step.meta}</p>
            <p className={styles.stepFoot}>
              <span className={styles.stepPoints}>
                {step.earned}/{step.worth}
                {t.stepPointsSuffix}
              </span>
              <span className={step.done ? styles.stepStateDone : styles.stepState}>
                {step.done ? t.stepDone : t.stepOpen}
              </span>
            </p>
          </Tile>
        ))}

        {/* Registered residents - real figures, never fabricated. */}
        <Tile area="d" kind="paper" mark={5} className={styles.statCard}>
          <Kicker>{t.communityKicker}</Kicker>
          <span className={styles.statLabel}>{t.registeredLabel}</span>
          {registrations ? (
            <>
              <span className={styles.statNum}>
                {registrations.registeredTotal.toLocaleString(t.dateLocale)}
              </span>
              <span className={styles.statMeta}>
                {registrations.registeredInMunicipality !== null
                  ? `${t.registeredInCityPrefix}${registrations.registeredInMunicipality.toLocaleString(t.dateLocale)}${t.registeredInCityMid}${user?.municipality || t.cityFallbackYours}`
                  : registrations.municipalityWithheld
                    ? t.municipalityWithheld
                    : t.registeredTotalMeta}
              </span>
            </>
          ) : (
            <span className={styles.statError}>{t.statLoadError}</span>
          )}
        </Tile>

        {/* Community fund + Issue Coins are not live in the MVP. Render an
            honest placeholder rather than a zero or an invented figure -
            no endpoint is called for these cards on purpose. */}
        <Tile area="e" kind="paper" mark={6}>
          <ComingSoonStat label={t.fundStatLabel} note={t.fundStatNote} locale={locale} />
        </Tile>
        <Tile area="f" kind="paper" mark={7}>
          <ComingSoonStat label={t.bagsStatLabel} note={t.bagsStatNote} locale={locale} />
        </Tile>

        <PlateTile area="tall" plate={plates.rail} mark={8} className={act.plateTall} />
      </Sheet>

      {/* ===== The ledger: the tabbed sections over the city's open votes ===== */}
      <Sheet composition="column" label={t.sectionsAria}>
        <Tile area="head" kind="paper" mark={1} className={styles.tabsHead}>
          <Segmented<DashboardTab>
            segments={t.tabs}
            value={tab}
            onChange={setTab}
            variant="ink"
            aria-label={t.sectionsAria}
            className={styles.tabs}
          />
        </Tile>

        <Tile area="strip" kind="paper" mark={2} className={styles.panel}>
          {/* --- HISTORY --- */}
          {tab === 'history' && (
            <>
              <Kicker>{t.historyKicker}</Kicker>
              {recentVotes.length === 0 ? (
                <div className={styles.emptyState}>
                  {/* With the stats read failed, an empty list cannot be
                      vouched for as "not voted yet": say the read failed. */}
                  {stats === null ? (
                    <p className={act.alert} role="status">
                      {t.statLoadError}
                    </p>
                  ) : (
                    <Lede>{t.historyEmpty}</Lede>
                  )}
                  <div className={act.actions}>
                    <NewsButton
                      variant="red"
                      size="md"
                      onClick={() => router.push(`${prefix}/votes`)}
                    >
                      {t.startVoting}
                    </NewsButton>
                  </div>
                </div>
              ) : (
                <ul className={styles.recordList}>
                  {recentVotes.map((vote) => (
                    <li
                      key={vote.id}
                      className={styles.record}
                      onClick={() => router.push(`${prefix}/votes/${vote.id}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          router.push(`${prefix}/votes/${vote.id}`);
                        }
                      }}
                    >
                      <div className={styles.recordMain}>
                        <h3 className={styles.recordTitle}>{vote.title}</h3>
                        <div className={styles.recordMeta}>
                          <span className={styles.recordChoice}>
                            {t.recordChoicePrefix}
                            {vote.option}
                          </span>
                          <span className={styles.recordDate}>{vote.votedAt}</span>
                        </div>
                      </div>
                      <span className={`${styles.recordStatus} ${styles[vote.status]}`}>
                        {vote.status === 'active' ? t.statusActive : t.statusEnded}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {/* --- CERTIFICATES --- */}
          {tab === 'certificates' && (
            <>
              <Kicker>{t.certsKicker}</Kicker>
              {certificates.length === 0 ? (
                <div className={styles.emptyState}>
                  <Lede>{t.certsEmpty}</Lede>
                  <div className={act.actions}>
                    <NewsButton
                      variant="red"
                      size="md"
                      onClick={() => router.push(`${prefix}/votes`)}
                    >
                      {t.toActiveVotes}
                    </NewsButton>
                  </div>
                </div>
              ) : (
                <div className={styles.certGrid}>
                  {certificates.map((cert) => (
                    <CertificateCard key={cert.id} cert={cert} locale={locale} />
                  ))}
                </div>
              )}
            </>
          )}

          {/* --- COMMUNITY FUND --- */}
          {/* UI-only. The fund is not live in the MVP, so the reader's
              contribution ledger is deliberately NOT fetched or rendered
              here - no totals, no rows, no zero balance. */}
          {tab === 'fund' && (
            <>
              <Kicker>{t.fundKicker}</Kicker>
              <div className={styles.soon}>
                <i aria-hidden className={act.dot} />
                <TitleSm>{t.soonTitle}</TitleSm>
                <Lede>{t.fundSoonText}</Lede>
              </div>
            </>
          )}

          {/* --- NEWS --- */}
          {/* UI-only. There is deliberately no news backend, API, table or
              sample article behind this: an empty promise is honest, an
              invented headline is not. */}
          {tab === 'news' && (
            <>
              <Kicker>{t.newsKicker}</Kicker>
              <div className={styles.soon}>
                <i aria-hidden className={act.dot} />
                <TitleSm>{t.soonTitle}</TitleSm>
                <Lede>{t.newsSoonText}</Lede>
              </div>
            </>
          )}

          {/* --- SETTINGS --- */}
          {tab === 'settings' && (
            <>
              <Kicker>{t.settingsKicker}</Kicker>
              <ul className={styles.settingsList}>
                {[
                  {
                    label: t.settingsProfile,
                    meta: t.settingsProfileMeta,
                    href: `${prefix}/settings/profile`,
                  },
                  {
                    label: t.settingsMunicipality,
                    meta: user?.municipality || t.settingsMunicipalityFallback,
                    href: `${prefix}/settings/municipality`,
                  },
                  {
                    label: t.settingsNotifications,
                    meta: t.settingsNotificationsMeta,
                    href: `${prefix}/settings/notifications`,
                  },
                  {
                    label: t.settingsAccounts,
                    meta: t.settingsAccountsMeta,
                    href: `${prefix}/settings/social-connections`,
                  },
                ].map((s) => (
                  <li
                    key={s.href}
                    className={styles.settingsRow}
                    role="button"
                    tabIndex={0}
                    onClick={() => router.push(s.href)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(s.href);
                      }
                    }}
                  >
                    <div className={styles.settingsText}>
                      <span className={styles.settingsLabel}>{s.label}</span>
                      <span className={styles.settingsMeta}>{s.meta}</span>
                    </div>
                    <span className={styles.settingsArrow} aria-hidden>
                      {t.arrow}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Tile>

        {/* Open votes in the reader's own city, waiting for a ballot. An empty
            read prints its own line rather than leaving the foot blank. */}
        <Tile area="foot" kind="paper" mark={3} className={styles.city}>
          <Kicker>
            {t.activeInCityPrefix}
            {user?.municipality || t.cityFallbackYour}
            {activeInCity.length > 0 ? ` · ${activeInCity.length}` : null}
          </Kicker>
          {activeInCity.length > 0 ? (
            <>
              <p className={styles.cityLine}>
                {activeInCity.length === 1
                  ? t.cityLineSingle
                  : `${activeInCity.length}${t.cityLinePluralSuffix}`}
              </p>
              <ul className={styles.cityList}>
                {activeInCity.slice(0, 3).map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      className={styles.cityItem}
                      onClick={() => router.push(`${prefix}/votes/${v.id}`)}
                    >
                      <i aria-hidden className={act.dot} />
                      <span>{v.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className={act.actions}>
                <NewsButton
                  variant="red"
                  size="md"
                  onClick={() => router.push(`${prefix}/votes`)}
                >
                  {t.allVotesCta}
                </NewsButton>
              </div>
            </>
          ) : city.state === 'failed' ? (
            <>
              <div role="alert">
                <Lede>{BENTO_COPY[locale].unreadable}</Lede>
              </div>
              <div className={act.actions}>
                <Cta href={`${prefix}/votes`} tone="secondary" onward>
                  {t.allVotesCta}
                </Cta>
              </div>
            </>
          ) : city.state === 'reading' ? null : user?.municipality ? (
            /* Nothing open in the reader's town: its record stands in, what was
               heard there and what closed, and the way to its table. */
            <>
              <Lede>{desk.cityEmpty(user.municipality)}</Lede>
              <div className={styles.cityRecord}>
                <TownRecord town={user.municipality} locale={locale} />
              </div>
              <div className={act.actions}>
                <Cta href={municipalityHref(user.municipality, locale)} tone="secondary" onward>
                  {TOWN_CARD_COPY[locale].table(user.municipality)}
                </Cta>
              </div>
            </>
          ) : (
            <>
              <Lede>{desk.cityUnset}</Lede>
              <div className={act.actions}>
                <Cta href={`${prefix}/votes`} tone="secondary" onward>
                  {t.allVotesCta}
                </Cta>
              </div>
            </>
          )}
        </Tile>

        <PlateTile area="tall" plate={plates.plates[2] ?? plates.slab} mark={4} className={act.plateTall} />
      </Sheet>
    </BentoMain>
  );
}
