/**
 * The opening's words - the civic field's metric labels, the ledger's header,
 * the brand, the locale switch, the question scenes - shared by the intro and
 * the diffusion canvas (which cannot take a React module into its bundle).
 */

import type { Locale } from '../i18n/config';
import { OPENING_COPY, THESIS_BEATS, type ThesisBeat } from './thesisBeats';

export interface IntroCopy {
  /** Thesis ledger (CivicSignalMap). */
  metricMunicipalities: string;
  metricKnessetTopics: string;
  metricMunicipalTopics: string;
  metricFacebookGroups: string;
  metricFacebookPosts: string;
  metricPeopleInvolved: string;
  metricBestCity: string;
  metricPressingKnesset: string;
  ledgerAria: string;
  ledgerHeader: string;
  measuringNow: string;
  /** Shared measures. */
  voted: string;
  postsWord: string;
  /** Municipal dispatch card. */
  heatTitle: string;
  scanned: string;
  onePost: string;
  inGroupOf: string;
  measuredOn: string;
  facebookSourceLink: string;
  activeVoteCta: string;
  /** Direction-semantic "continue" glyph: Hebrew ←, English →. */
  backGlyph: string;
  /** Proposal briefs; `{subject}` is replaced with the live title. */
  briefRegulate: string;
  briefAffirm: string;
  briefAdvance: string;
  /** Brand. */
  brandName: string;
  socialsAria: string;
  /** Label of the *other* locale, shown on the language switch. */
  localeSwitchLabel: string;
  localeSwitchAria: string;
  sectionAria: string;
  /** The argument, read after the desks rather than in front of them. */
  beatsSectionAria: string;
  /** Question scene, split to preserve the animated inline markup. */
  q1pre: string;
  q1mark: string;
  q1mid: string;
  q1em: string;
  q1end: string;
  q2pre: string;
  q2mark: string;
  q2mid: string;
  q2strong: string;
  participantCountLabel: string;
  municipalDecisionsLabel: string;
  nationalDecisionsLabel: string;
  primaryCta: string;
  secondaryCta: string;
  scrollCue: string;
  /** Comparison scene. */
  muniPanelTitle: string;
  mapAria: string;
  legendActive: string;
  legendAreas: string;
  knessetPanelTitle: string;
  knessetLede: string;
  relevanceLabel: string;
  coverageLabel: string;
  knessetVoteCta: string;
  officialDocLink: string;
  mediaSourceLink: string;
  connecting: string;
  fullAgendaCta: string;
  /**
   * Thesis scene. The splash states the mechanism, but one screen of prose is
   * a wall - so it is cut into beats the scroll plays one at a time: wordmark,
   * what we watch, what forms, what it compels. How a resident actually joins
   * is deliberately not here; it belongs after the desks, once they have seen
   * what is open in their town (see the HowToJoin section).
   */
  thesisLede: string;
  /**
   * The offer the wordmark makes, in the brand's own imperative - carried as
   * two fields because it sets as two lines. As one string the balancer broke
   * it wherever the measure ran out, which put the opening quote mark at the
   * end of one line and its pair at the end of the next.
   */
  thesisAskLead: string;
  thesisAskQuote: string;
  /**
   * The homepage's one-screen opening. The full and thesis stories keep the
   * wordmark's offer (lede + ask); the opening story states the paper's
   * purpose instead - the reminder that used to close the page - and, under
   * it, the mechanism in one sentence. The reminder reads as the site's
   * masthead motto, so it is the homepage's h1.
   */
  openingHeadline: string;
  openingStandfirst: string;
  /**
   * Each beat is a claim and, where the claim needs one, the condition it
   * holds under. Carried as two fields because they are set as two things:
   * as one string the whole beat ran at display scale, and a sentence with a
   * clause in it became four lines of 40px type - a wall, on the one screen
   * that has to be read at a glance.
   */
  thesisBeats: readonly ThesisBeat[];
}

export const INTRO_COPY: Record<Locale, IntroCopy> = {
  he: {
    metricMunicipalities: "רשויות במסד הנתונים",
    metricKnessetTopics: "נושאי כנסת",
    metricMunicipalTopics: "נושאים עירוניים",
    metricFacebookGroups: "קבוצות פייסבוק שהתגלו",
    metricFacebookPosts: "פוסטים שנצפו",
    metricPeopleInvolved: "אזרחים מעורבים",
    metricBestCity: "העיר המובילה במעורבות אזרחית",
    metricPressingKnesset: "הצבעת הכנסת הבוערת",
    ledgerAria: "שדה הנתונים האזרחי של תראו",
    ledgerHeader: "תַּרְאוּ מודדת עכשיו",
    measuringNow: "נמדד עכשיו",
    voted: "הצביעו",
    postsWord: "פוסטים",
    heatTitle: "חום ציבורי - ריאקציות ותגובות במקור",
    scanned: "סרקנו",
    onePost: "פוסט אחד",
    inGroupOf: "בקבוצת הפייסבוק של",
    measuredOn: "נמדד",
    facebookSourceLink: "למקור בפייסבוק ↗",
    activeVoteCta: "להצבעה הפעילה",
    backGlyph: "←",
    briefRegulate: "ההצעה מבקשת להסדיר בחקיקה את {subject}.",
    briefAffirm: "הסעיף מבקש לאשר את {subject}.",
    briefAdvance: "הסעיף מבקש לקדם את {subject}.",
    brandName: "תַּרְאוּ",
    socialsAria: "תַּרְאוּ ברשתות החברתיות",
    localeSwitchLabel: "EN",
    localeSwitchAria: "Switch to English",
    sectionAria: "מרעש ציבורי לסדר יום משותף",
    beatsSectionAria: "איך תַּרְאוּ הופכת רעש ציבורי למנדט",
    q1pre: "אם ",
    q1mark: "מיליון אנשים",
    q1mid: " מתלוננים ",
    q1em: "בפייסבוק",
    q1end: ",",
    q2pre: "למה ",
    q2mark: "אף אחד",
    q2mid: " לא ",
    q2strong: "שומע אותם?",
    participantCountLabel: "אזרחים משתתפים",
    municipalDecisionsLabel: "החלטות אזרחיות (בתהליך) בעניינים אזרחיים",
    nationalDecisionsLabel: "החלטות אזרחיות (בתהליך) בעניינים מדיניים",
    primaryCta: "להשתתפות במשאלי העם",
    secondaryCta: "לסדר היום הציבורי",
    scrollCue: "גללו",
    muniPanelTitle: "מוקדי עניין עירוניים",
    mapAria: "מפת ישראל עם מוקדי שיח ציבורי",
    legendActive: "מוקד פעיל",
    legendAreas: "אזורים באוויר",
    knessetPanelTitle: "סדר היום בכנסת",
    knessetLede: "הנושאים הארציים שמצטברים עכשיו לקול ציבורי מדיד.",
    relevanceLabel: "רלוונטיות",
    coverageLabel: "סיקור",
    knessetVoteCta: "להצבעה הפעילה ←",
    officialDocLink: "למסמך הרשמי ↗",
    mediaSourceLink: "מקור תקשורתי ↗",
    connecting: "מתחבר למסד הנתונים…",
    fullAgendaCta: "לכל סדר היום הציבורי",
    thesisLede:
      "מאפשרת לאזרחים לבנות ריבונות אזרחית סביב נושאים שבהם הרשות או הממשלה *לא מבצעות את המנדט הציבורי* שהוטל עליהן.",
    thesisAskLead: "ואומרת לכם",
    thesisAskQuote: "תראו להם מה אתם *באמת* רוצים",
    openingHeadline: OPENING_COPY.he.headline,
    openingStandfirst: OPENING_COPY.he.standfirst,
    thesisBeats: THESIS_BEATS.he,
  },
  en: {
    metricMunicipalities: "Municipalities in the database",
    metricKnessetTopics: "Knesset topics",
    metricMunicipalTopics: "Municipal topics",
    metricFacebookGroups: "Facebook groups discovered",
    metricFacebookPosts: "Posts observed",
    metricPeopleInvolved: "Citizens involved",
    metricBestCity: "Leading city in civic engagement",
    metricPressingKnesset: "The most pressing Knesset vote",
    ledgerAria: "Taruu's civic data field",
    ledgerHeader: "Taruu is measuring now",
    measuringNow: "Measuring now",
    voted: "voted",
    postsWord: "posts",
    heatTitle: "Public heat - reactions and comments at the source",
    scanned: "We scanned",
    onePost: "one post",
    inGroupOf: "in the Facebook group of",
    measuredOn: "Measured",
    facebookSourceLink: "Source on Facebook ↗",
    activeVoteCta: "To the active vote",
    backGlyph: "→",
    briefRegulate: "The bill seeks to anchor {subject} in legislation.",
    briefAffirm: "The item seeks to approve {subject}.",
    briefAdvance: "The item seeks to advance {subject}.",
    brandName: "Taruu",
    socialsAria: "Taruu on social networks",
    localeSwitchLabel: "עברית",
    localeSwitchAria: "מעבר לעברית",
    sectionAria: "From public noise to a shared agenda",
    beatsSectionAria: "How Taruu turns public noise into a mandate",
    q1pre: "If ",
    q1mark: "a million people",
    q1mid: " are complaining on ",
    q1em: "Facebook",
    q1end: ",",
    q2pre: "why does ",
    q2mark: "no one",
    q2mid: " ",
    q2strong: "hear them?",
    participantCountLabel: "Participating citizens",
    municipalDecisionsLabel: "Civic decisions in progress on local issues",
    nationalDecisionsLabel: "Civic decisions in progress on national issues",
    primaryCta: "To the live topic map",
    secondaryCta: "To the public agenda",
    scrollCue: "Scroll",
    muniPanelTitle: "Municipal focal points",
    mapAria: "Map of Israel with centers of public discussion",
    legendActive: "Active hotspot",
    legendAreas: "areas on air",
    knessetPanelTitle: "The Knesset agenda",
    knessetLede: "The national topics now accumulating into a measurable public voice.",
    relevanceLabel: "Relevance",
    coverageLabel: "Coverage",
    knessetVoteCta: "To the active vote →",
    officialDocLink: "Official document ↗",
    mediaSourceLink: "Media source ↗",
    connecting: "Connecting to the database…",
    fullAgendaCta: "The full public agenda",
    thesisLede:
      "lets citizens build civic sovereignty around the issues where the authority or the government *is not delivering the public mandate* it was given.",
    thesisAskLead: "and says to you",
    thesisAskQuote: "show them what you *really* want",
    openingHeadline: OPENING_COPY.en.headline,
    openingStandfirst: OPENING_COPY.en.standfirst,
    thesisBeats: THESIS_BEATS.en,
  },
};
