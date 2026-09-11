import type { Locale } from '@/lib/i18n';

/**
 * Every string the door prints, in both editions.
 *
 * Kept in one file rather than beside each component, and deliberately short
 * enough to read end to end: the whole design of this variant is that a first
 * visit is six short beats, and the fastest way to keep it that way is to be
 * able to see all of them at once.
 *
 * The beats, in order, are the three questions a stranger arrives with:
 *   orient  - what is this place
 *   asksOf  - who is asking me something, and about where
 *   <title> - the question itself (data, not copy)
 *   sides   - what I can say
 *   hint    - what happens if I say it
 *   standing/turnout - whether it matters
 */
export interface DoorCopy {
  wordmark: string;
  /** One line, no jargon: what this site is for. */
  orient: string;
  /**
   * The mechanism in three beats, printed as a strip rather than a paragraph.
   *
   * Lifted verbatim in substance from WhatIsTaruu's own `mechanism` block -
   * מגבשים / מאמתים / מכריעים - because the door must not invent a claim about
   * what happens to a ballot. If the product's claim changes, it changes there
   * first and this follows.
   */
  mechanism: readonly string[];
  arenaLabel: string;
  arenaLocal: string;
  arenaKnesset: string;
  arenaEmpty: string;
  /** Place + what kind of thing this is. Never a verb that demands a question
   *  after it - see the note on `ask`. */
  openIn: (place: string) => string;
  sideFor: string;
  sideAgainst: string;
  castAriaOf: (side: string, question: string) => string;
  /**
   * The ask and the mechanic in one line, printed between the topic and the
   * two sides.
   *
   * It carries the grammar the data cannot. Topic titles arrive from ingest
   * as policy noun-phrases ("use of municipal infrastructure without payment
   * to the public purse"), not as questions, so a frame reading "Ra'anana
   * asks:" writes a cheque the next line never cashes - and For/Against sits
   * under it with nothing to attach to. Asking it here instead makes any
   * title answerable, and puts "what am I doing" immediately above the
   * control that does it.
   */
  ask: string;
  askMechanic: string;
  tallyAria: string;
  turnoutOf: (count: number) => string;
  firstVoter: string;
  standingFor: string;
  standingAgainst: string;
  nextTopic: string;
  nextTopicAria: string;
  allTopicsOf: (count: number) => string;
  refreshFailed: string;
  emptyKicker: string;
  emptyHeadline: string;
  emptyBody: string;
  emptyCta: string;
  arrow: string;
}

export const DOOR_COPY: Record<Locale, DoorCopy> = {
  he: {
    wordmark: 'תרו',
    orient: 'קלפי אזרחית פתוחה על החלטות אמיתיות - ברשויות המקומיות ובכנסת.',
    mechanism: [
      'מגבשים נושא',
      'מאמתים כל קול',
      'עמדה שאי אפשר להסיט הצדה',
    ],
    arenaLabel: 'איפה מצביעים',
    arenaLocal: 'רשויות מקומיות',
    arenaKnesset: 'כנסת',
    arenaEmpty: 'אין כרגע שאלות פתוחות בזירה הזו.',
    openIn: (place) => `נושא פתוח · ${place}`,
    sideFor: 'בעד',
    sideAgainst: 'נגד',
    castAriaOf: (side, question) => `${side} - ${question}`,
    ask: 'אתם בעד או נגד?',
    askMechanic: 'הבחירה פותחת את הקלפי לאישור. אפשר לעצור בכל שלב.',
    tallyAria: 'מצב ההצבעה כרגע',
    turnoutOf: (count) => `${count.toLocaleString('he-IL')} תושבים כבר הצביעו`,
    firstVoter: 'אתם הראשונים להצביע כאן',
    standingFor: 'בעד',
    standingAgainst: 'נגד',
    nextTopic: 'שאלה אחרת',
    nextTopicAria: 'הציגו שאלה אחרת',
    allTopicsOf: (count) => `כל ${count.toLocaleString('he-IL')} השאלות הפתוחות`,
    refreshFailed: 'המספרים הם מהטעינה האחרונה',
    emptyKicker: 'נפתחים בקרוב',
    emptyHeadline: 'הקלפי עוד לא נפתחה.',
    emptyBody:
      'ברגע שהשאלה הראשונה נפתחת, היא תעמוד כאן. הצטרפו לקבוצת המייסדים כדי לדעת מתי.',
    emptyCta: 'קבוצת המייסדים',
    arrow: '←',
  },
  en: {
    wordmark: 'Taruu',
    orient: 'An open civic ballot on real decisions - in local authorities and in the Knesset.',
    mechanism: [
      'Frame the question',
      'Verify every vote',
      'A position that cannot be brushed aside',
    ],
    arenaLabel: 'Where you are voting',
    arenaLocal: 'Local authorities',
    arenaKnesset: 'Knesset',
    arenaEmpty: 'No questions are open in this arena right now.',
    openIn: (place) => `Open · ${place}`,
    sideFor: 'For',
    sideAgainst: 'Against',
    castAriaOf: (side, question) => `${side} - ${question}`,
    ask: 'Are you for or against?',
    askMechanic: 'Your choice opens the ballot to confirm. You can stop at any point.',
    tallyAria: 'Where the vote stands',
    turnoutOf: (count) => `${count.toLocaleString('en-US')} residents have voted`,
    firstVoter: 'You would be the first to vote here',
    standingFor: 'For',
    standingAgainst: 'Against',
    nextTopic: 'Another question',
    nextTopicAria: 'Show another question',
    allTopicsOf: (count) => `All ${count.toLocaleString('en-US')} open questions`,
    refreshFailed: 'Figures are from the last load',
    emptyKicker: 'Opening soon',
    emptyHeadline: 'The ballot box is not open yet.',
    emptyBody:
      'The moment the first question opens, it stands here. Join the founders group to know when.',
    emptyCta: 'The founders group',
    arrow: '→',
  },
};
