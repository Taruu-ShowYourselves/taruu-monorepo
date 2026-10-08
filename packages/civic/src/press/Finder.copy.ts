/**
 * The town finder (docs/SITE_BENTO_LIVE.md §7): the bar's search opened into
 * every authority the site names, by its name or by the spelling residents
 * type, onward to its table. Its title is the home's own action, "find your
 * town's table", so the button and the finder say the same thing.
 */

import type { Locale } from '../i18n/config';
import type { MunicipalityKind } from '@sync/shared';
import { agree, type Count } from '../living-consensus/civic-format';

export interface FinderCopy {
  /** What the finder does, for its accessible description. */
  readonly description: string;
  readonly placeholder: string;
  readonly empty: string;
  readonly group: string;
  /** A town's residents by the registry's latest count. */
  readonly residents: (count: Count) => string;
  /** A council's kind, where its point is its seat rather than a town. */
  readonly kinds: Readonly<Record<Exclude<MunicipalityKind, 'town'>, string>>;
  /** The way from the finder to every authority on the map. */
  readonly onward: string;
  /** The keyboard shortcut that opens the finder, as the bar shows it. */
  readonly shortcut: string;
}

export const FINDER_COPY: Record<Locale, FinderCopy> = {
  he: {
    description: 'כל רשות בשמה, או באיות שתושבים מקלידים, ומשם ללוח שלה.',
    placeholder: 'הקלידו שם רשות',
    empty: 'אין רשות בשם הזה. נסו איות אחר.',
    group: 'רשויות',
    residents: (count) => agree('he', count, { one: 'תושב אחד', other: `${count.text} תושבים` }),
    kinds: { regional: 'מועצה אזורית', industrial: 'מועצה תעשייתית' },
    onward: 'כל הרשויות על המפה',
    shortcut: 'Ctrl K',
  },
  en: {
    description: 'Every authority by its name, or by the spelling residents type, and on to its table.',
    placeholder: 'Type an authority',
    empty: 'No authority by that name. Try another spelling.',
    group: 'Authorities',
    residents: (count) => agree('en', count, { one: 'one resident', other: `${count.text} residents` }),
    kinds: { regional: 'Regional council', industrial: 'Industrial council' },
    onward: 'Every authority on the map',
    shortcut: 'Ctrl K',
  },
};
