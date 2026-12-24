/**
 * The words of the desk's briefing (docs/HOME_CANVAS_BUILD.md §4.2): the
 * pull-up under the vote desk, its chapters and their leads. Figures arrive
 * formatted, counts as `Count`; the ballot's own words (its title, place and
 * options) are never written here.
 */
import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { ChamberKind } from '../living-consensus/chamber';

/** The briefing's chapters, in the order its tabs print them, and its full report. */
export type BriefingTab =
  | 'brief'
  | 'history'
  | 'impact'
  | 'proposers'
  | 'gap'
  | 'live'
  | 'map'
  | 'all';

/** The steps of the briefing's player, each drawn from a chapter. */
export type BriefingStepName = 'proposal' | 'changes' | 'history' | 'sides' | 'impact' | 'stands';

/** Which way the voters lean, for and against being the first two options. */
export type BriefingLean = 'for' | 'against' | 'split';

/** How the voters stand beside the chamber that decides. */
export type BriefingVerdict = 'publicFor' | 'houseFor' | 'close' | 'publicMore' | 'houseMore';

/** A chamber that votes for itself (a hundred voters is a scale, not a chamber). */
export type VotingChamber = Exclude<ChamberKind, 'hundred'>;

export interface DeskBriefingCopy {
  /** The briefing's region, named for the reader. */
  readonly label: string;
  /** The entry band's words: which ballot's data lies under it (the canvas board's teaser). */
  readonly dataOf: (title: string) => string;
  readonly tabsLabel: string;
  readonly tabs: Readonly<Record<BriefingTab, string>>;
  /** `day` arrives formatted (`formatCivicDay`). */
  readonly closesOn: (day: string) => string;
  /** The folder's way on: the next chapter, by name. */
  readonly next: (chapter: string) => string;
  readonly showAll: string;
  readonly reportTitle: string;
  readonly reportNote: string;
  readonly reportBack: string;
  readonly reportTop: string;
  readonly gap: {
    readonly veiledLead: string;
    readonly veiledSub: string;
    readonly publicLead: Readonly<Record<BriefingLean, string>>;
    readonly publicSub: (forPercent: number, againstPercent: number) => string;
    /** Where the chamber's own vote is not on the record. */
    readonly houseUnknown: Readonly<Record<ChamberKind, string>>;
    readonly gapLead: (verdict: BriefingVerdict, chamber: VotingChamber) => string;
    readonly gapSub: (
      forPercent: number,
      houseForPercent: number,
      points: number,
      chamber: VotingChamber
    ) => string;
  };
  readonly live: {
    readonly lead: string;
    readonly sub: string;
    readonly arrivalsTitle: string;
  };
  /** The in-brief chapter: its player, why it comes up now, the two sides, what is not known. */
  readonly brief: {
    readonly playerTitle: string;
    readonly playerLabel: string;
    /**
     * `at` and `of` count from one; `still` is a player that does not play by
     * itself (motion reduced), so it is never said to be paused.
     */
    readonly status: (
      at: number,
      of: number,
      state: 'playing' | 'paused' | 'done' | 'still'
    ) => string;
    readonly play: string;
    readonly pause: string;
    readonly backStep: string;
    readonly nextStep: string;
    readonly steps: Readonly<Record<BriefingStepName, string>>;
    /** Where a step leads: its chapter in full. */
    readonly toChapter: (chapter: string) => string;
    readonly onTable: (title: string) => string;
    readonly sidesSay: string;
    readonly impactSay: string;
    /** Before the visitor answers: how many voted, and that the results wait for them. */
    readonly standsVeiled: (voters: string) => string;
    readonly votersRow: string;
    readonly closesRow: string;
    readonly sidesTitle: string;
    readonly forTitle: string;
    readonly againstTitle: string;
    readonly unknownTitle: string;
    readonly sourcesTitle: string;
  };
  readonly impact: {
    /** Where the record says no more than the groups it touches. */
    readonly lead: (groups: Count) => string;
  };
  readonly proposers: {
    readonly lead: (members: Count) => string;
    readonly roles: Readonly<Record<'initiator' | 'joined', string>>;
  };
  readonly map: {
    readonly turnoutLead: (town: string) => string;
    readonly reachLead: (town: string) => string;
    /** The other towns with a ballot open on the desk, marked on the map. */
    readonly reachSub: (others: Count) => string;
    readonly reachAria: (town: string, others: Count) => string;
  };
  /** Each chapter's source line: the demo's stamp, or the record and when it was read. */
  readonly source: {
    readonly demo: string;
    /** `at` arrives as the civic clock's hour, or null where the stream states none. */
    readonly tally: (at: string | null) => string;
    readonly open: string;
    /** An editorial chapter on the record: its own sources print beside it. */
    readonly briefing: string;
  };
}

const CHAMBER_HE: Readonly<
  Record<VotingChamber, { readonly name: string; readonly members: string }>
> = {
  knesset: { name: 'הכנסת', members: 'חברי הכנסת' },
  council: { name: 'המועצה', members: 'חברי המועצה' },
};

const CHAMBER_EN: Readonly<
  Record<VotingChamber, { readonly name: string; readonly members: string }>
> = {
  knesset: { name: 'the Knesset', members: 'Knesset members' },
  council: { name: 'the council', members: 'council members' },
};

export const DESK_BRIEFING_COPY: Record<Locale, DeskBriefingCopy> = {
  he: {
    label: 'הנתונים של ההצבעה',
    dataOf: (title) => `הנתונים של ${title}`,
    tabsLabel: 'פרקי ההצבעה',
    tabs: {
      brief: 'ההצעה בקצרה',
      history: 'מי כבר ניסה',
      impact: 'על מי זה ישפיע',
      proposers: 'מי מציע',
      gap: 'התוצאות',
      live: 'ממש עכשיו',
      map: 'המפה',
      all: 'הדוח המלא',
    },
    closesOn: (day) => `ההצבעה נסגרת ב־${day}`,
    next: (chapter) => `הבא: ${chapter}`,
    showAll: 'להציג הכול כדוח מלא',
    reportTitle: 'הדוח המלא',
    reportNote: 'כל הפרקים בעמוד אחד.',
    reportBack: 'חזרה לפרקים',
    reportTop: 'לראש הדוח',
    gap: {
      veiledLead: 'התוצאות נפתחות אחרי שתצביעו.',
      veiledSub: 'כך הן לא משפיעות על ההחלטה שלכם.',
      publicLead: {
        for: 'רוב המצביעים בעד.',
        against: 'רוב המצביעים נגד.',
        split: 'המצביעים חלוקים.',
      },
      publicSub: (forPercent, againstPercent) => `${forPercent}% בעד, ${againstPercent}% נגד.`,
      houseUnknown: {
        knesset: 'הצבעת הכנסת עוד לא מתועדת כאן.',
        council: 'הצבעת המועצה עוד לא מתועדת כאן.',
        hundred: '',
      },
      gapLead: (verdict, chamber) => {
        const house = CHAMBER_HE[chamber].name;
        const leads: Record<BriefingVerdict, string> = {
          publicFor: `המצביעים בעד, ${house} לא.`,
          houseFor: `${house} בעד, המצביעים לא.`,
          close: `המצביעים ו${house} כמעט מסכימים.`,
          publicMore: `המצביעים תומכים יותר מ${house}.`,
          houseMore: `${house} תומכת יותר מהמצביעים.`,
        };
        return leads[verdict];
      },
      gapSub: (forPercent, houseForPercent, points, chamber) =>
        `${forPercent}% בעד בין המצביעים, ${houseForPercent}% בעד בין ${CHAMBER_HE[chamber].members} שהצביעו. פער של ${points} נקודות.`,
    },
    live: {
      lead: 'הקולות ממשיכים להיכנס.',
      sub: 'כל קול חדש מופיע כאן ברגע שהוא נכנס.',
      arrivalsTitle: 'קולות נכנסים להצבעה הזו',
    },
    brief: {
      playerTitle: 'התדריך שלכם',
      playerLabel: 'תדריך על ההצעה',
      status: (at, of, state) =>
        `שלב ${at} מתוך ${of}${state === 'paused' ? ', מושהה' : state === 'done' ? '. זה הכול, עכשיו אתם מחליטים.' : ''}`,
      play: 'ניגון',
      pause: 'השהיה',
      backStep: 'לשלב הקודם',
      nextStep: 'לשלב הבא',
      steps: {
        proposal: 'ההצעה',
        changes: 'מה משתנה',
        history: 'מי כבר ניסה',
        sides: 'שני הצדדים',
        impact: 'על מי זה משפיע',
        stands: 'איפה זה עומד',
      },
      toChapter: (chapter) => `לפרק המלא: ${chapter}`,
      onTable: (title) => `על השולחן: ${title}.`,
      sidesSay: 'לא כולם רואים את זה אותו דבר. הנה הטיעון המרכזי מכל צד.',
      impactSay: 'אם ההצעה תעבור, אלה הקבוצות שהיא נוגעת בהן.',
      standsVeiled: (voters) =>
        `${voters} כבר הצביעו. את התוצאות אשמור עד שתצביעו, כדי לא להשפיע עליכם.`,
      votersRow: 'מצביעים עד עכשיו',
      closesRow: 'ההצבעה נסגרת',
      sidesTitle: 'שני הצדדים',
      forTitle: 'מה אומרים התומכים',
      againstTitle: 'מה אומרים המתנגדים',
      unknownTitle: 'מה עוד לא ידוע',
      sourcesTitle: 'מקורות',
    },
    impact: {
      lead: (groups) =>
        `ההצעה נוגעת ב־${groups.text} ${agree('he', groups, { one: 'קבוצה', other: 'קבוצות' })}.`,
    },
    proposers: {
      lead: (members) =>
        `${members.text} ${agree('he', members, { one: 'חבר כנסת מציע', other: 'חברי כנסת מציעים' })} את ההצעה.`,
      roles: { initiator: 'יוזם ההצעה', joined: 'הצטרף להצעה' },
    },
    map: {
      turnoutLead: (town) => `הכי הרבה קולות מגיעים מ${town}.`,
      reachLead: (town) => `ההצבעה פתוחה לתושבי ${town}.`,
      reachSub: (others) =>
        others.value === 0
          ? ''
          : `על השולחן עכשיו גם ${others.text} ${agree('he', others, { one: 'רשות נוספת', other: 'רשויות נוספות' })}, ${others.value === 1 ? 'מסומנת' : 'מסומנות'} במפה.`,
      reachAria: (town, others) =>
        `${town} על המפה${others.value > 0 ? `, ועוד ${others.text} ${agree('he', others, { one: 'רשות', other: 'רשויות' })} עם הצבעה פתוחה` : ''}`,
    },
    source: {
      demo: 'נתוני הדגמה.',
      tally: (at) => `מקור: ספירת הקולות באתר${at ? `, נכון ל־${at}` : ''}.`,
      open: 'מקור: ההצבעות הפתוחות באתר.',
      briefing: 'מקור: התדריך של ההצעה באתר.',
    },
  },
  en: {
    label: 'The vote’s data',
    dataOf: (title) => `The data on ${title}`,
    tabsLabel: 'The vote’s chapters',
    tabs: {
      brief: 'In brief',
      history: 'Who tried before',
      impact: 'Who it affects',
      proposers: 'Who proposes',
      gap: 'Results',
      live: 'Right now',
      map: 'The map',
      all: 'Full report',
    },
    closesOn: (day) => `Voting closes on ${day}`,
    next: (chapter) => `Next: ${chapter}`,
    showAll: 'Show it all as one report',
    reportTitle: 'The full report',
    reportNote: 'Every chapter on one page.',
    reportBack: 'Back to the chapters',
    reportTop: 'To the top of the report',
    gap: {
      veiledLead: 'Results open once you vote.',
      veiledSub: 'That way they cannot sway your answer.',
      publicLead: {
        for: 'Most voters are for.',
        against: 'Most voters are against.',
        split: 'Voters are split.',
      },
      publicSub: (forPercent, againstPercent) => `${forPercent}% for, ${againstPercent}% against.`,
      houseUnknown: {
        knesset: 'How the Knesset voted is not on the record here yet.',
        council: 'How the council voted is not on the record here yet.',
        hundred: '',
      },
      gapLead: (verdict, chamber) => {
        const house = CHAMBER_EN[chamber].name;
        const leads: Record<BriefingVerdict, string> = {
          publicFor: `Voters are for it; ${house} is not.`,
          houseFor: `${house.charAt(0).toUpperCase()}${house.slice(1)} is for it; voters are not.`,
          close: `Voters and ${house} almost agree.`,
          publicMore: `Voters back it more than ${house} does.`,
          houseMore: `${house.charAt(0).toUpperCase()}${house.slice(1)} backs it more than voters do.`,
        };
        return leads[verdict];
      },
      gapSub: (forPercent, houseForPercent, points, chamber) =>
        `${forPercent}% for among voters, ${houseForPercent}% for among the ${CHAMBER_EN[chamber].members} who voted: a gap of ${points} points.`,
    },
    live: {
      lead: 'The votes keep coming in.',
      sub: 'Each new vote shows here as it lands.',
      arrivalsTitle: 'Votes coming in on this one',
    },
    brief: {
      playerTitle: 'Your briefing',
      playerLabel: 'A briefing on the proposal',
      status: (at, of, state) =>
        `Step ${at} of ${of}${state === 'paused' ? ', paused' : state === 'done' ? '. That is all: now you decide.' : ''}`,
      play: 'Play',
      pause: 'Pause',
      backStep: 'Previous step',
      nextStep: 'Next step',
      steps: {
        proposal: 'The proposal',
        changes: 'What changes',
        history: 'Who tried before',
        sides: 'Both sides',
        impact: 'Who it affects',
        stands: 'Where it stands',
      },
      toChapter: (chapter) => `The full chapter: ${chapter}`,
      onTable: (title) => `On the table: ${title}.`,
      sidesSay: 'Not everyone sees it the same way. Here is the main case on each side.',
      impactSay: 'If it passes, these are the groups it touches.',
      standsVeiled: (voters) =>
        `${voters} have voted. The results wait until you vote, so they cannot sway you.`,
      votersRow: 'voters so far',
      closesRow: 'voting closes',
      sidesTitle: 'Both sides',
      forTitle: 'What supporters say',
      againstTitle: 'What opponents say',
      unknownTitle: 'Not known yet',
      sourcesTitle: 'Sources',
    },
    impact: {
      lead: (groups) =>
        `It touches ${groups.text} ${agree('en', groups, { one: 'group', other: 'groups' })}.`,
    },
    proposers: {
      lead: (members) =>
        `${members.text} ${agree('en', members, { one: 'member proposes', other: 'members propose' })} it.`,
      roles: { initiator: 'Initiator', joined: 'Joined' },
    },
    map: {
      turnoutLead: (town) => `Most votes come from ${town}.`,
      reachLead: (town) => `Open to the residents of ${town}.`,
      reachSub: (others) =>
        others.value === 0
          ? ''
          : `${others.text} more ${agree('en', others, { one: 'authority has', other: 'authorities have' })} a vote on the table now, marked on the map.`,
      reachAria: (town, others) =>
        `${town} on the map${others.value > 0 ? `, with ${others.text} more ${agree('en', others, { one: 'authority', other: 'authorities' })} voting` : ''}`,
    },
    source: {
      demo: 'Demo data.',
      tally: (at) => `Source: the votes counted on the site${at ? `, as of ${at}` : ''}.`,
      open: 'Source: the votes open on the site.',
      briefing: 'Source: the proposal’s briefing on the site.',
    },
  },
};
