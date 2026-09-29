/**
 * The colophon (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the site's dark footer
 * on the ink paper - the ask to stay and its form, the imprint, the columns,
 * the bottom row. Pure: the copy, the clock and the theme in, a section out.
 */

import { CONTACT_EMAIL, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { COLOPHON_COPY, type ColophonCopy } from '@sync/civic/press/Colophon.copy';
import { hasLaunched } from '@sync/civic/launch';
import { SUBSCRIBE_FORM_COPY } from '@sync/civic/press/SubscribeForm.copy';
import {
  box,
  choice,
  column,
  door,
  filled,
  kicker,
  paragraph,
  row,
  rule,
  runsOf,
  section,
  text,
  veil,
  type Locale,
  type Target,
  type Theme,
} from '../../components';
import type { BoxElement, Element, Style, TextElement } from '../../layout';
import { type Fluid } from '../../tokens';
import { rulers, type Rulers } from '../intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { RED_HOVER } from '../rules';
import type { FrameSize } from '../rules';

/**
 * The colophon's table (`Colophon.module.css`, `SubscribeForm.module.css`,
 * `NewsButton.module.css`): its breakpoints, sizes, shares and the site's
 * opacities on the ink paper.
 */
export const COLOPHON = {
  /** `.subscribe` and `.imprint` set in two columns from this CSS width (`@media (min-width: 900px)`). */
  twoColumnsFromPx: 900,
  /** `.cols` drops to two columns under this width (`@media (max-width: 600px)`). */
  narrowColsBelowPx: 600,
  /** `.colophon` `padding-block: clamp(--space-10, 4vw, --space-16)`. */
  padBlock: { minRem: 2.5, vw: 4, maxRem: 4 } satisfies Fluid,
  /** `.subHead`: the display face at 900, `clamp(--text-4xl, 5.5vw, --text-8xl)`, line-height 0.88. */
  subHeadFont: { minRem: 2.488, vw: 5.5, maxRem: 5.16 } satisfies Fluid,
  subHeadWeight: 900,
  subHeadLead: 0.88,
  /** `.imprint` at two columns: `1.4fr 2fr`, the brand to the columns of pages. */
  imprint: { brand: 1.4, nav: 2 },
  /** `.tagline` `max-width: 22rem`. */
  taglineMaxRem: 22,
  /** `.input`: the meta face, `clamp(--text-base, 1.6vw, --text-xl)`, `min-inline-size: 16rem`. */
  inputFont: { minRem: 1, vw: 1.6, maxRem: 1.44 } satisfies Fluid,
  inputMinRem: 16,
  /** The site's opacities on the ink paper, each a veil (`.tagline`, `.col a`, `.contactMail`, `.bottom`, `.fieldKicker`). */
  alpha: { tagline: 0.75, link: 0.82, mail: 0.92, bottom: 0.55, fieldKicker: 0.7 },
  /** `.contactMail` `padding-block-end: 0.12em` over its red hair rule. */
  mailRuleGapEm: 0.12,
  /** `NewsButton` `.sm` and `.lg`: a door's step on the scale and its padding rows. */
  door: {
    sm: { step: -1, padding: { vertical: 2, horizontal: 4 } },
    lg: { step: 1, padding: { vertical: 4, horizontal: 8 } },
  },
  /** The site's mono weights on the ink paper: `.kicker` and the heads at 800, `.fieldKicker` and `.contactMail` at 700. */
  weight: { head: 800, field: 700, link: 500, liveFlag: 800 },
  /** The scale's steps the colophon sets: `--text-xs`, `--text-sm`, `--text-lg`, `--text-5xl`. */
  step: { xs: -2, sm: -1, lg: 1, wordmark: 6 },
} as const;

/** The colophon's three columns of pages (`.cols`): each head's copy and its pages' copy and paths, in the site's order. */
export const COLOPHON_COLUMNS = [
  {
    head: 'productHead',
    pages: [
      ['about', 'about'],
      ['votes', 'votes'],
      ['economics', 'economics'],
      ['treasury', 'treasury'],
    ],
  },
  {
    head: 'supportHead',
    pages: [
      ['faq', 'faq'],
      ['pricing', 'pricing'],
      ['contact', 'support'],
    ],
  },
  {
    head: 'legalHead',
    pages: [
      ['privacy', 'privacy'],
      ['terms', 'terms'],
      ['refund', 'refund'],
    ],
  },
] as const satisfies readonly {
  readonly head: keyof ColophonCopy;
  readonly pages: readonly (readonly [keyof ColophonCopy, string])[];
}[];

/** The site's anchor for the subscribe form on its homepage. */
export const SUBSCRIBE_ANCHOR = '#subscribe';

/** A small mono line in the red: the colophon's heads (`.contactLabel`, `.colHead`). */
export const redHead = (t: Theme, copy: string, style: Style = {}): TextElement =>
  paragraph(t, copy, {
    step: COLOPHON.step.xs,
    role: 'meta',
    weight: COLOPHON.weight.head,
    ink: 'red',
    style,
  });

/**
 * The subscribe half's ask: the kicker with its square and the accented
 * headline, its second line the next vote's once the site has launched.
 */
export function colophonAsk(
  t: Theme,
  r: Rulers,
  words: ColophonCopy,
  launched: boolean
): BoxElement {
  const face = t.fontPx(r.fl(COLOPHON.subHeadFont) / t.zoom, 'display', COLOPHON.subHeadWeight);
  return column({ grow: 1, shrink: 1, basis: 0 }, [
    kicker(t, words.kicker, { tick: true, step: COLOPHON.step.sm }),
    text(
      [
        ...runsOf(words.subHead, face),
        { text: ` ${launched ? words.subHeadRedLive : words.subHeadRed}`, font: face, key: 'red' },
      ],
      {
        lineHeight: face.sizePx * COLOPHON.subHeadLead,
        balance: 0,
        style: { margin: { top: t.space(3), bottom: t.space(4) } },
      },
      { id: 'colophon:head' }
    ),
  ]);
}

/**
 * The subscribe half's form: the live flag as a red band once launched (the
 * clock's slot), the field's kicker, and the slab - the field printing its
 * label on paper beside the red door - each leaving for the site's form.
 */
export function colophonForm(t: Theme, r: Rulers, locale: Locale, launched: boolean): BoxElement {
  const words = SUBSCRIBE_FORM_COPY[locale];
  const flagFace = t.font(COLOPHON.step.lg, 'meta', COLOPHON.weight.liveFlag);
  const inputFace = t.fontPx(r.fl(COLOPHON.inputFont) / t.zoom, 'meta');
  const leaves: Target = { kind: 'leaves', path: SUBSCRIBE_ANCHOR };
  const flag = filled(
    'red',
    {
      padding: { vertical: t.space(3), horizontal: t.space(4) },
      alignSelf: 'stretch',
      justify: 'center',
      margin: { bottom: t.space(6) },
    },
    [
      text(runsOf(COLOPHON_COPY[locale].liveFlag, flagFace), {
        lineHeight: t.lineHeight(flagFace),
        textAlign: 'center',
        style: { grow: 1 },
      }),
    ]
  );
  // The field: the site's paper input, printed as a glyph-ink fill with its label punched to the ink paper.
  const field = box(
    { grow: 1, shrink: 1, minWidth: r.rem(COLOPHON.inputMinRem) },
    [
      filled(
        'ink',
        {
          padding: { vertical: t.space(4), horizontal: t.space(5) },
          grow: 1,
          justify: 'center',
        },
        [text(runsOf(words.emailLabel, inputFace), { lineHeight: t.lineHeight(inputFace) })]
      ),
    ],
    { id: 'colophon:field', meta: { role: 'choice', target: leaves } }
  );
  const { lg } = COLOPHON.door;
  return column({ gap: t.space(2), grow: 1, shrink: 1, basis: 0 }, [
    ...(launched ? [flag] : []),
    veil(COLOPHON.alpha.fieldKicker, {}, [
      paragraph(t, words.fieldKicker, {
        step: COLOPHON.step.xs,
        role: 'meta',
        weight: COLOPHON.weight.field,
      }),
    ]),
    row({ align: 'stretch', wrap: true }, [
      field,
      door(t, words.submit, {
        id: 'colophon:subscribe',
        target: leaves,
        step: lg.step,
        stretch: true,
        padding: {
          vertical: t.space(lg.padding.vertical),
          horizontal: t.space(lg.padding.horizontal),
        },
      }),
    ]),
  ]);
}

/** The imprint's brand: the wordmark, the tagline, the founders' door, the desk's address. */
export function colophonBrand(t: Theme, r: Rulers, words: ColophonCopy): BoxElement {
  const mailFace = t.font(0, 'meta', COLOPHON.weight.field);
  const { sm } = COLOPHON.door;
  return column({ grow: COLOPHON.imprint.brand, shrink: 1, basis: 0, align: 'start' }, [
    choice(t, words.wordmark, {
      id: 'colophon:home',
      target: { kind: 'opens', section: 'opening' },
      step: COLOPHON.step.wordmark,
      role: 'display',
      weight: COLOPHON.subHeadWeight,
    }),
    veil(
      COLOPHON.alpha.tagline,
      { maxWidth: r.rem(COLOPHON.taglineMaxRem), margin: { vertical: t.space(3) } },
      [paragraph(t, words.tagline, { step: COLOPHON.step.lg })]
    ),
    box({ margin: { top: t.space(2) } }, [
      door(t, `${words.foundersCta} ${words.arrow}`, {
        id: 'colophon:founders',
        target: { kind: 'visits', url: WHATSAPP_FOUNDERS_LINK },
        step: sm.step,
        padding: {
          vertical: t.space(sm.padding.vertical),
          horizontal: t.space(sm.padding.horizontal),
        },
      }),
    ]),
    column({ gap: t.space(1), margin: { top: t.space(4) }, align: 'start' }, [
      redHead(t, words.contactLabel),
      veil(COLOPHON.alpha.mail, {}, [
        column({ align: 'start' }, [
          choice(t, CONTACT_EMAIL, {
            id: 'colophon:mail',
            target: { kind: 'visits', url: `mailto:${CONTACT_EMAIL}` },
            role: 'meta',
            weight: COLOPHON.weight.field,
            hover: RED_HOVER,
            style: { padding: { bottom: mailFace.sizePx * COLOPHON.mailRuleGapEm } },
          }),
          // The address's rule is the red (`border-block-end` in the red): a red fill a hair high.
          filled('red', { height: t.rule('hair'), alignSelf: 'stretch' }, []),
        ]),
      ]),
    ]),
  ]);
}

/** The imprint's three columns of pages, two on a narrow phone. */
export function colophonColumns(t: Theme, r: Rulers, words: ColophonCopy): BoxElement {
  const narrow = r.css.width < COLOPHON.narrowColsBelowPx;
  return row(
    { gap: t.space(6), grow: COLOPHON.imprint.nav, shrink: 1, basis: 0, wrap: narrow },
    COLOPHON_COLUMNS.map((col) =>
      column({ gap: t.space(2), grow: 1, shrink: 1, basis: 0, align: 'start' }, [
        redHead(t, words[col.head], { margin: { bottom: t.space(1) } }),
        ...col.pages.map(([key, path]) =>
          veil(COLOPHON.alpha.link, {}, [
            choice(t, words[key], {
              id: `colophon:${path}`,
              target: { kind: 'leaves', path },
              role: 'display',
              weight: COLOPHON.weight.link,
            }),
          ])
        ),
      ])
    )
  );
}

/**
 * The colophon (`Colophon`, §13.7): the site's dark footer on the ink paper -
 * the subscribe half over the masthead rule, the imprint, the hair, the
 * bottom row. The site's faint inks are veils above the floor, so they print
 * whole; its hair rule at 30% prints whole too, as structure.
 */
export function colophon(t: Theme, locale: Locale, frame: FrameSize, now: number): BoxElement {
  const words = COLOPHON_COPY[locale];
  const r = rulers(t, frame);
  const twoColumns = r.css.width >= COLOPHON.twoColumnsFromPx;
  const launched = hasLaunched(now);
  const halves = (style: Style, children: readonly Element[]) =>
    twoColumns
      ? row({ ...style, gap: t.space(8) }, children)
      : column({ ...style, gap: t.space(8) }, children);
  return section(
    t,
    {
      id: 'colophon',
      surface: 'ink',
      style: { padding: { horizontal: t.space(6), vertical: r.fl(COLOPHON.padBlock) } },
    },
    [
      halves({ align: twoColumns ? 'end' : 'stretch', padding: { bottom: t.space(8) } }, [
        colophonAsk(t, r, words, launched),
        colophonForm(t, r, locale, launched),
      ]),
      rule(t, 'heavy'),
      halves({ padding: { top: t.space(8) } }, [
        colophonBrand(t, r, words),
        colophonColumns(t, r, words),
      ]),
      rule(t, 'hair', { margin: { top: t.space(6), bottom: t.space(4) } }),
      veil(COLOPHON.alpha.bottom, {}, [
        row({ justify: 'between', align: 'center', gap: t.space(3), wrap: true }, [
          paragraph(t, words.copyright, { step: COLOPHON.step.xs, role: 'meta' }),
          paragraph(t, words.credit, { step: COLOPHON.step.xs, role: 'meta' }),
        ]),
      ]),
    ]
  );
}
