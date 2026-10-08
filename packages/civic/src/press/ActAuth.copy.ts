/**
 * The membership desk's words (docs/SITE_BENTO.md §5, §6): sign-in, sign-up,
 * the two-step challenge and the connect-social step. Sign-in and sign-up share one desk and one
 * shape of copy; the challenge's error codes are the API's
 * (`/api/auth/mfa/verify`).
 */

import type { Locale } from '../i18n/config';

export interface MembershipCopy {
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly errors: {
    readonly authFailed: string;
    readonly stateMismatch: string;
    readonly callbackFailed: string;
    readonly accessDenied: string;
    readonly generic: string;
  };
  readonly googleCta: string;
  readonly googleCtaLoading: string;
  readonly freeNote: string;
  readonly termsPrefix: string;
  readonly termsLink: string;
  readonly termsJoin: string;
  readonly privacyLink: string;
  readonly dividerPrompt: string;
  readonly switchCta: string;
  readonly features: { readonly scope: string; readonly oneVoice: string; readonly openResults: string };
  readonly trust: string;
  readonly brand: {
    readonly line: string;
    readonly lineRed: string;
    readonly sub: string;
    /** What a member follows, each the way to where it is printed. */
    readonly followsLabel: string;
    readonly follows: readonly { readonly label: string; readonly href: string }[];
  };
}

export const SIGN_IN_COPY: Record<Locale, MembershipCopy> = {
  he: {
    kicker: 'דלפק המשתתפים · כניסה',
    titleLead: 'חוזרים',
    titleRed: 'לסדר היום.',
    standfirst:
      'היכנסו ללוח שלכם. ראו מה עומד להצבעה בעיר, אילו נושאים מקודמים בכנסת ומה קורה בממשלה, והוסיפו את הקול שלכם למניין.',
    errors: {
      authFailed: 'ההתחברות נכשלה. נסו שוב.',
      stateMismatch: 'שגיאת אבטחה. נסו שוב.',
      callbackFailed: 'שגיאה בתהליך ההתחברות.',
      accessDenied: 'הגישה נדחתה.',
      generic: 'לא הצלחנו להשלים את הכניסה. נסו שוב בעוד רגע.',
    },
    googleCta: 'כניסה עם Google',
    googleCtaLoading: 'נכנסים…',
    freeNote: 'לאחר הכניסה תחזרו ללוח שלכם.',
    termsPrefix: 'בכניסה אתם מסכימים',
    termsLink: 'לתנאי השימוש',
    termsJoin: 'ול',
    privacyLink: 'מדיניות הפרטיות',
    dividerPrompt: 'עוד אין לכם חשבון?',
    switchCta: 'פתחו חשבון בחינם',
    features: {
      scope: 'עיר · כנסת · ממשלה',
      oneVoice: 'קול אחד בכל הצבעה',
      openResults: 'תוצאות גלויות',
    },
    trust: 'בין בחירות לבחירות, הקול שלכם עדיין יכול להיספר.',
    brand: {
      line: 'העיר זזה. הכנסת מצביעה. הממשלה פועלת.',
      lineRed: 'איפה אתם עומדים?',
      sub: 'חזרו לראות מה פתוח, מה השתנה ואיפה נדרשת עכשיו עמדה ציבורית.',
      followsLabel: 'מה עוקבים אחריו כאן',
      follows: [
        { label: 'נושאים עירוניים', href: 'explore' },
        { label: 'סדר היום בכנסת', href: 'knesset' },
        { label: 'פעולות הממשלה', href: 'government' },
      ],
    },
  },
  en: {
    kicker: 'Participants’ desk · Sign in',
    titleLead: 'Back to',
    titleRed: 'the agenda.',
    standfirst:
      'Sign in to your board. See what is up for a vote in your city, which items are moving in the Knesset and what the government is doing, and add your voice to the count.',
    errors: {
      authFailed: 'Sign-in failed. Try again.',
      stateMismatch: 'Security error. Try again.',
      callbackFailed: 'An error occurred during sign-in.',
      accessDenied: 'Access denied.',
      generic: 'We could not complete the sign-in. Try again in a moment.',
    },
    googleCta: 'Sign in with Google',
    googleCtaLoading: 'Signing in…',
    freeNote: 'After signing in you will return to your board.',
    termsPrefix: 'By signing in you agree to the',
    termsLink: 'Terms of Use',
    termsJoin: 'and the ',
    privacyLink: 'Privacy Policy',
    dividerPrompt: 'No account yet?',
    switchCta: 'Create a free account',
    features: {
      scope: 'City · Knesset · Government',
      oneVoice: 'One voice in every vote',
      openResults: 'Results in the open',
    },
    trust: 'Between elections, your voice can still be counted.',
    brand: {
      line: 'The city moves. The Knesset votes. The government acts.',
      lineRed: 'Where do you stand?',
      sub: 'Come back to see what is open, what has changed and where a public position is needed now.',
      followsLabel: 'What you follow here',
      follows: [
        { label: 'City topics', href: 'explore' },
        { label: 'The Knesset agenda', href: 'knesset' },
        { label: "The government's actions", href: 'government' },
      ],
    },
  },
};

export const SIGN_UP_COPY: Record<Locale, MembershipCopy> = {
  he: {
    kicker: 'דלפק המשתתפים · פתיחת חשבון',
    titleLead: 'הקול שלכם',
    titleRed: 'נכנס למניין.',
    standfirst:
      'פתחו חשבון בחינם והצביעו על מה שקורה בעיר, בכנסת ובממשלה. הקול שלכם יצטרף לקולות מאומתים אחרים וייכלל בתוצאה גלויה שאפשר לבדוק.',
    errors: {
      authFailed: 'ההרשמה נכשלה. נסו שוב.',
      stateMismatch: 'שגיאת אבטחה. נסו שוב.',
      callbackFailed: 'שגיאה בתהליך ההרשמה.',
      accessDenied: 'הגישה נדחתה.',
      generic: 'לא הצלחנו להשלים את ההרשמה. נסו שוב בעוד רגע.',
    },
    googleCta: 'פתיחת חשבון עם Google',
    googleCtaLoading: 'פותחים חשבון…',
    freeNote: 'ההרשמה וההשתתפות חינם. האימות מתבצע בעת ההצבעה.',
    termsPrefix: 'בהרשמה אתם מסכימים',
    termsLink: 'לתנאי השימוש',
    termsJoin: 'ול',
    privacyLink: 'מדיניות הפרטיות',
    dividerPrompt: 'כבר יש לכם חשבון?',
    switchCta: 'להתחברות',
    features: {
      scope: 'עיר · כנסת · ממשלה',
      oneVoice: 'אדם אחד, קול אחד בכל הצבעה',
      openResults: 'תוצאות שקופות',
    },
    trust: 'פותחים חשבון. בוחרים רשות. מצביעים.',
    brand: {
      line: 'כתבתם. שיתפתם. צעקתם.',
      lineRed: 'מי ספר אתכם בכנסת ובממשלה?',
      sub: 'פוסט בודד נעלם בפיד. תַּרְאוּ מרכזת קולות מאומתים על מה שקורה בעיר, בכנסת ובממשלה, ומציגה את תוצאת המשתתפים בגלוי.',
      followsLabel: 'מה עוקבים אחריו כאן',
      follows: [
        { label: 'מה קורה בעיר', href: 'explore' },
        { label: 'מה עולה בכנסת', href: 'knesset' },
        { label: 'מה עושה הממשלה', href: 'government' },
      ],
    },
  },
  en: {
    kicker: 'Participants’ desk · New account',
    titleLead: 'Your voice',
    titleRed: 'joins the count.',
    standfirst:
      'Open a free account and vote on what is happening in your city, in the Knesset and in the government. Your voice joins other verified voices and is counted in an open result that anyone can check.',
    errors: {
      authFailed: 'Sign-up failed. Try again.',
      stateMismatch: 'Security error. Try again.',
      callbackFailed: 'An error occurred during sign-up.',
      accessDenied: 'Access denied.',
      generic: 'We could not complete the sign-up. Try again in a moment.',
    },
    googleCta: 'Open an account with Google',
    googleCtaLoading: 'Opening your account…',
    freeNote: 'Sign-up and participation are free. Verification takes place when you vote.',
    termsPrefix: 'By signing up you agree to the',
    termsLink: 'Terms of Use',
    termsJoin: 'and the ',
    privacyLink: 'Privacy Policy',
    dividerPrompt: 'Already have an account?',
    switchCta: 'Sign in',
    features: {
      scope: 'City · Knesset · Government',
      oneVoice: 'One person, one voice in every vote',
      openResults: 'Transparent results',
    },
    trust: 'Open an account. Choose your municipality. Vote.',
    brand: {
      line: 'You wrote. You shared. You shouted.',
      lineRed: 'Who counted you in the Knesset and the government?',
      sub: 'A single post disappears into the feed. Taruu gathers verified voices on what is happening in the city, the Knesset and the government, and shows the participants’ result in the open.',
      followsLabel: 'What you follow here',
      follows: [
        { label: 'What is happening in the city', href: 'explore' },
        { label: 'What comes before the Knesset', href: 'knesset' },
        { label: 'What the government does', href: 'government' },
      ],
    },
  },
};

/** The API's challenge error codes, as `/api/auth/mfa/verify` answers them. */
export type ChallengeErrorCode =
  | 'INVALID_CODE'
  | 'CHALLENGE_EXPIRED'
  | 'CHALLENGE_REPLAYED'
  | 'CHALLENGE_EXHAUSTED'
  | 'NO_PENDING_CHALLENGE'
  | 'INVALID_CHALLENGE'
  | 'RATE_LIMITED';

export interface ChallengeCopy {
  readonly kicker: string;
  readonly title: string;
  readonly totpPrompt: string;
  readonly recoveryPrompt: string;
  readonly codeLabel: string;
  readonly errors: Readonly<Record<ChallengeErrorCode, string>>;
  readonly transient: string;
  /** `{n}` is replaced by the count. */
  readonly attemptsLeft: string;
  readonly restart: string;
  readonly submit: string;
  readonly submitting: string;
  readonly toRecovery: string;
  readonly toTotp: string;
  /** The rail: why this step is asked, in the order the page reads it. */
  readonly whyTitle: string;
  readonly why: readonly string[];
}

export const CHALLENGE_COPY: Record<Locale, ChallengeCopy> = {
  he: {
    kicker: 'דלפק המשתתפים · אימות',
    title: 'אימות דו-שלבי',
    totpPrompt: 'הזינו את הקוד בן 6 הספרות מאפליקציית האימות שלכם.',
    recoveryPrompt: 'הזינו אחד מקודי השחזור ששמרתם בעת ההרשמה לאימות הדו-שלבי.',
    codeLabel: 'קוד אימות',
    errors: {
      INVALID_CODE: 'הקוד שגוי. נסו שוב.',
      CHALLENGE_EXPIRED: 'זמן האימות פג. יש להתחבר מחדש.',
      CHALLENGE_REPLAYED: 'האימות כבר הושלם או בוטל. יש להתחבר מחדש.',
      CHALLENGE_EXHAUSTED: 'יותר מדי ניסיונות. יש להתחבר מחדש.',
      NO_PENDING_CHALLENGE: 'לא נמצא אימות פעיל. יש להתחבר מחדש.',
      INVALID_CHALLENGE: 'לא נמצא אימות פעיל. יש להתחבר מחדש.',
      RATE_LIMITED: 'יותר מדי ניסיונות. נסו שוב מאוחר יותר.',
    },
    transient: 'שגיאה זמנית. נסו שוב.',
    attemptsLeft: 'נותרו {n} ניסיונות',
    restart: 'חזרה להתחברות',
    submit: 'אימות',
    submitting: 'מאמת…',
    toRecovery: 'איבדתם גישה לאפליקציה? השתמשו בקוד שחזור',
    toTotp: 'חזרה לקוד מהאפליקציה',
    whyTitle: 'למה הצעד הזה',
    why: [
      'בחשבון שלכם מופעל אימות דו-שלבי.',
      'הכניסה עם Google הצליחה. הקוד משלים אותה.',
      'אחרי אימות הקוד תעברו ללוח שלכם.',
    ],
  },
  en: {
    kicker: 'Participants’ desk · Verification',
    title: 'Two-step verification',
    totpPrompt: 'Enter the 6-digit code from your authenticator app.',
    recoveryPrompt: 'Enter one of the recovery codes you saved when you set up two-step verification.',
    codeLabel: 'Verification code',
    errors: {
      INVALID_CODE: 'That code is wrong. Try again.',
      CHALLENGE_EXPIRED: 'The verification timed out. Sign in again.',
      CHALLENGE_REPLAYED: 'This verification was already completed or cancelled. Sign in again.',
      CHALLENGE_EXHAUSTED: 'Too many attempts. Sign in again.',
      NO_PENDING_CHALLENGE: 'No verification is in progress. Sign in again.',
      INVALID_CHALLENGE: 'No verification is in progress. Sign in again.',
      RATE_LIMITED: 'Too many attempts. Try again later.',
    },
    transient: 'A temporary error. Try again.',
    attemptsLeft: '{n} attempts left',
    restart: 'Back to sign-in',
    submit: 'Verify',
    submitting: 'Verifying…',
    toRecovery: 'Lost access to the app? Use a recovery code',
    toTotp: 'Back to the app code',
    whyTitle: 'Why this step',
    why: [
      'Your account has two-step verification turned on.',
      'Your Google sign-in went through. The code completes it.',
      'Once the code checks out, you go on to your board.',
    ],
  },
};

/** The connect-social step's words: the identity score, its sources, and the way on. */
export interface ConnectSocialCopy {
  readonly loading: string;
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly scoreLabel: string;
  readonly levelLabel: string;
  readonly errors: { readonly facebook: string; readonly instagram: string; readonly dismissLabel: string };
  readonly status: { readonly connected: string; readonly connect: string; readonly connecting: string };
  readonly document: {
    /** The ID card's glyph in its row. */
    readonly glyph: string;
    readonly title: string;
    readonly meta: string;
    readonly ready: string;
    readonly pending: string;
    readonly rejected: string;
    readonly scan: string;
  };
  /** `{n}` is replaced by the source's weight (`IDENTITY_SCORE_WEIGHTS`). */
  readonly points: { readonly google: string; readonly social: string; readonly socialMeta: string };
  readonly privacyNote: string;
  readonly continueApp: string;
  readonly continueWithout: string;
  readonly skip: string;
  /** The ink tile's head and line, over the continue and skip actions. */
  readonly next: string;
  readonly nextLine: string;
  /** The sources sheet: its head, and the door to the settings page that manages them. */
  readonly sources: {
    readonly kicker: string;
    readonly title: string;
    readonly settingsNote: string;
    readonly settingsCta: string;
  };
}

export const CONNECT_SOCIAL_COPY: Record<Locale, ConnectSocialCopy> = {
  he: {
    loading: 'טוען…',
    kicker: 'אימות זהות · IDENTITY',
    titleLead: 'שפרו את',
    titleRed: 'ציון הזהות.',
    standfirst: 'חברו תעודה מזהה ועוד רשתות חברתיות כדי להעלות את ציון הזהות שלכם.',
    scoreLabel: 'הציון הנוכחי שלכם',
    levelLabel: 'רמה',
    errors: {
      facebook: 'שגיאה בהתחברות לפייסבוק',
      instagram: 'שגיאה בהתחברות לאינסטגרם',
      dismissLabel: 'סגור',
    },
    status: {
      connected: 'מחובר',
      connect: 'חברו',
      connecting: 'מתחבר…',
    },
    document: {
      glyph: 'ת״ז',
      title: 'סריקת תעודת זהות',
      meta: 'אימות תעודה מלא, בעיבוד על המכשיר בלבד',
      ready: 'מאומת',
      pending: 'ממתין לבדיקה',
      rejected: 'נדרשת סריקה מחדש',
      scan: 'סרקו תעודה',
    },
    points: {
      google: '+{n} נקודות',
      social: '+{n} נקודות',
      socialMeta: '+{n} נקודות לציון',
    },
    privacyNote: 'אנחנו לא מפרסמים בשמכם ולא משתפים מידע. החיבור משמש לאימות זהות בלבד.',
    continueApp: 'המשך לאפליקציה',
    continueWithout: 'המשך בלי לחבר',
    skip: 'אפשר לחבר גם אחר כך בהגדרות',
    next: 'הצעד הבא',
    nextLine: 'ממשיכים ללוח שלכם, עם מה שכבר חובר.',
    sources: {
      kicker: 'מקורות האימות',
      title: 'מה נספר בציון',
      settingsNote: 'אפשר לחבר ולנתק חשבונות גם אחר כך, בהגדרות החשבון.',
      settingsCta: 'פתיחת הגדרות החיבורים',
    },
  },
  en: {
    loading: 'Loading…',
    kicker: 'Identity verification · IDENTITY',
    titleLead: 'Raise your',
    titleRed: 'identity score.',
    standfirst: 'Connect your ID and more social networks to raise your identity score.',
    scoreLabel: 'Your current score',
    levelLabel: 'Level',
    errors: {
      facebook: 'Facebook connection failed',
      instagram: 'Instagram connection failed',
      dismissLabel: 'Close',
    },
    status: {
      connected: 'Connected',
      connect: 'Connect',
      connecting: 'Connecting…',
    },
    document: {
      glyph: 'ID',
      title: 'ID scan',
      meta: 'Full document verification, processed only on your device',
      ready: 'Verified',
      pending: 'Pending review',
      rejected: 'Rescan required',
      scan: 'Scan ID',
    },
    points: {
      google: '+{n} points',
      social: '+{n} points',
      socialMeta: '+{n} points toward your score',
    },
    privacyNote:
      'We never post on your behalf and never share your information. The connection is used for identity verification only.',
    continueApp: 'Continue to the app',
    continueWithout: 'Continue without connecting',
    skip: 'You can also connect later in Settings',
    next: 'Next step',
    nextLine: 'On to your board, with what is already connected.',
    sources: {
      kicker: 'Verification sources',
      title: 'What counts toward the score',
      settingsNote: 'You can connect and disconnect accounts later too, in your account settings.',
      settingsCta: 'Open connection settings',
    },
  },
};
