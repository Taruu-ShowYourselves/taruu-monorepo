/**
 * The locality desk (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the town, the
 * device's position and its ask, the quick picks, the door to every town.
 * Pure: the locality's state and the theme in, a section out.
 */

import { quickPicksFor } from '@sync/civic/locality';
import { chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { LOCALITY_DESK_COPY } from '@sync/civic/press/LocalityDesk.copy';
import {
  accented,
  card,
  choice,
  column,
  door,
  framed,
  heading,
  inked,
  kicker,
  paragraph,
  row,
  rule,
  runsOf,
  section,
  spacer,
  text,
  type Locale,
  type Press,
  type Target,
  type Theme,
} from '../../components';
import type { BoxElement, Element } from '../../layout';
import type { Locality } from '../desks';
import { rulers } from '../intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { DOOR_LABEL_WEIGHT, RED_HOVER, SMALL, SMALLER, STEPS, label, sheet } from '../rules';
import type { FrameSize } from '../rules';

/**
 * The locality desk's sizes: the stylesheet's rows (`LocalityDesk.module.css`)
 * in rem, vw and CSS px, read at the theme's zoom.
 */
export const LOCALITY = {
  /** `.inner`: the panel column's bounds, the columns' gap, the inner width. */
  panelMinRem: 20,
  panelMaxRem: 26,
  columnGap: { minRem: 2, vw: 4, maxRem: 3 },
  rowGapRem: 1.5,
  innerMaxRem: 74,
  /** `.desk`: the block padding. */
  padding: { minRem: 1.5, vw: 5, maxRem: 3 },
  /** `@media (max-width: 800px) .inner`: one column under this CSS width. */
  stackBelowPx: 800,
  /** `.chip`: the body face at this weight. */
  chipWeight: 600,
  /** `.chip:active`: `transform: scale(0.96)`. */
  chipPress: { move: { scale: 0.96 } } satisfies Press,
  /**
   * The faces' presence (`LocalityDesk.tsx` `faceMotion`, under
   * `AnimatePresence mode="wait"`): out to opacity 0 and 6 px up, in from
   * opacity 0 and 6 px down, 0.2 s on `NP_EASE`.
   */
  face: {
    exit: { opacity: 0, yCss: -6 },
    enter: { opacity: 0, yCss: 6 },
    ms: 200,
  },
} as const;

/** A hair-ruled quiet link (`.quiet`): the label in the meta face over its own rule. */
export const quiet = (t: Theme, label: string, id: string, target: Target): BoxElement =>
  column({ alignSelf: 'center' }, [
    choice(t, label, { id, target, role: 'meta', step: SMALLER, hover: RED_HOVER }),
    rule(t, 'hair'),
  ]);

/**
 * The locality panel's face: what the reader can do about their town. A
 * settled reader may change it or read the whole country; a detected town
 * asks to be confirmed; otherwise the ask - the red locate door, "או", the
 * quick picks as pills, the town field (which takes no typing on the
 * canvas) with its bordered door, the country, the privacy line - and the
 * device's failure, if any, in the red.
 */
export function localityPanel(t: Theme, locale: Locale, locality: Locality): Element[] {
  const words = LOCALITY_DESK_COPY[locale];
  const country = quiet(t, words.readAll, 'locality:all', {
    kind: 'leaves',
    path: chapterDoor('desk', null, locale).path,
  });
  if (locality.detected) {
    return [
      door(t, `${words.confirmYes} ${words.confirmGlyph}`, {
        id: 'locality:confirm',
        target: { kind: 'acts', act: 'town', town: locality.detected },
        stretch: true,
      }),
      door(t, words.confirmNo, {
        id: 'locality:dismiss',
        target: { kind: 'acts', act: 'dismiss' },
        variant: 'outline',
        stretch: true,
      }),
    ];
  }
  if (locality.town && !locality.asking) {
    return [
      door(t, words.change, {
        id: 'locality:change',
        target: { kind: 'acts', act: 'change' },
        variant: 'ink',
        stretch: true,
      }),
      country,
    ];
  }
  const failure = locality.failed
    ? {
        unsupported: words.errNoGeoSupport,
        nearby: words.errNoMatchNearby,
        permission: words.errNoPermission,
      }[locality.failed]
    : null;
  const orFont = t.font(SMALLER, 'meta', DOOR_LABEL_WEIGHT);
  const divider = row({ align: 'center', gap: t.space(2) }, [
    rule(t, 'hair', { grow: 1, alignSelf: 'center' }),
    inked('faint', {}, [text(runsOf(words.or, orFont), { lineHeight: t.lineHeight(orFont) })]),
    rule(t, 'hair', { grow: 1, alignSelf: 'center' }),
  ]);
  const chips = row(
    { gap: t.space(2), wrap: true, justify: 'center' },
    quickPicksFor(locality.town).map(({ name }, index) =>
      framed(
        t,
        'hair',
        { padding: { vertical: t.space(2), horizontal: t.space(4) } },
        [
          choice(t, name, {
            id: `locality:town:${index}`,
            target: { kind: 'acts', act: 'town', town: name },
            step: SMALL,
            weight: LOCALITY.chipWeight,
            press: LOCALITY.chipPress,
          }),
        ],
        { radius: t.radius('pill') }
      )
    )
  );
  const fieldFont = t.font(STEPS.standfirst, 'body');
  const field = row({ align: 'end', gap: t.space(3) }, [
    column({ grow: 1, shrink: 1, gap: t.space(2) }, [
      inked('soft', {}, [
        text(runsOf(words.townPlaceholder, fieldFont), { lineHeight: t.lineHeight(fieldFont) }),
      ]),
      rule(t, 'rule'),
    ]),
    // The site's disabled button: paper, a hair outline, the label let up.
    framed(t, 'hair', { padding: { vertical: t.space(3), horizontal: t.space(6) } }, [
      inked('faint', {}, [
        paragraph(t, words.openBoard, { role: 'display', weight: DOOR_LABEL_WEIGHT }),
      ]),
    ]),
  ]);
  const privacyFont = t.font(SMALLER, 'meta');
  return [
    locality.locating
      ? label(t, words.locating)
      : door(t, words.locateCta, {
          id: 'locality:locate',
          target: { kind: 'acts', act: 'locate' },
          stretch: true,
        }),
    ...(failure ? [paragraph(t, failure, { step: SMALL, ink: 'red' })] : []),
    divider,
    chips,
    field,
    country,
    inked('faint', { alignSelf: 'stretch' }, [
      text(runsOf(words.privacy, privacyFont), {
        lineHeight: t.lineHeight(privacyFont),
        textAlign: 'center',
      }),
    ]),
  ];
}

/**
 * The locality desk: whose day this is. The story column asks for the
 * reader's town - or, once they chose, names it in the red - and the panel
 * beside it (a card, 20 to 26rem, under the story on a narrow frame) holds
 * what they can do about it. Heavy rules close the desk above and below.
 */
export function localityDesk(
  t: Theme,
  locale: Locale,
  locality: Locality,
  frame: FrameSize
): BoxElement {
  const words = LOCALITY_DESK_COPY[locale];
  const r = rulers(t, frame);
  const headline = { step: STEPS.headline, id: 'locality-desk:headline' } as const;
  // One face per composition, as the site's (`LocalityDesk.tsx` `face`): locating shares the ask's.
  const faceName = locality.detected
    ? 'confirm'
    : locality.town && !locality.asking
      ? 'settled'
      : 'ask';
  const presence = { motion: { presence: { face: faceName, ...LOCALITY.face } } };
  const face = locality.detected
    ? {
        kicker: words.kicker,
        headline: accented(t, words.confirmLede, locality.detected, headline),
        lede: words.confirmAsk,
      }
    : locality.town && !locality.asking
      ? {
          kicker: words.settledKicker,
          headline: accented(t, words.settledLede, locality.town, headline),
          lede: words.settledNote,
        }
      : {
          kicker: words.kicker,
          headline: heading(t, words.askHeadline, headline),
          lede: words.askLede,
        };
  const story = column(
    { gap: t.space(3), grow: 1, shrink: 1, basis: 0 },
    [
      kicker(t, face.kicker, { tick: true }),
      face.headline,
      inked('soft', {}, [paragraph(t, face.lede, { step: STEPS.body })]),
    ],
    { id: 'locality:story', ...presence }
  );
  const panel = card(
    t,
    'rule',
    {
      padding: t.space(6),
      gap: t.space(3),
      basis: r.rem(LOCALITY.panelMaxRem),
      minWidth: r.rem(LOCALITY.panelMinRem),
      shrink: 1,
    },
    // The site's `.panelFace`: the card stands, its face comes and goes.
    [
      column({ gap: t.space(3) }, localityPanel(t, locale, locality), {
        id: 'locality:face',
        ...presence,
      }),
    ],
    { id: 'locality:panel', radius: t.radius('card') }
  );
  const stacked = r.css.width <= LOCALITY.stackBelowPx;
  const inner = stacked
    ? column({ gap: r.rem(LOCALITY.rowGapRem), alignSelf: 'stretch' }, [story, panel])
    : row(
        {
          gap: r.fl(LOCALITY.columnGap),
          align: 'start',
          alignSelf: 'center',
          width: '100%',
          maxWidth: r.rem(LOCALITY.innerMaxRem),
        },
        [story, panel]
      );
  return section(
    t,
    sheet(t, frame, {
      id: 'locality-desk',
      surface: 'desk',
      padding: { horizontal: t.space(6), bottom: 0 },
    }),
    [
      rule(t, 'heavy'),
      spacer(r.fl(LOCALITY.padding)),
      inner,
      spacer(r.fl(LOCALITY.padding)),
      rule(t, 'heavy'),
    ]
  );
}
