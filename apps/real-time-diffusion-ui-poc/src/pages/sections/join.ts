/**
 * How to join (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the ask, its three
 * routes with their plates, the doors. Pure: the copy and the theme in, a
 * section out; the route plates' sources for the pictures engine.
 */

import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import {
  box,
  choice,
  column,
  door,
  inked,
  picture,
  row,
  rule,
  section,
  spacer,
  type Locale,
  type Theme,
} from '../../components';
import type { BoxElement } from '../../layout';
import { CSS_REM } from '../../tokens';
import { rulers } from '../intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { INK_HOVER, sheet, styled } from '../rules';
import type { FrameSize } from '../rules';

/** Where the join section's red door and its quiet link lead (`HowToJoin`'s lead actions). */
export const JOIN_DOOR = 'sign-up';
export const JOIN_ASIDE = 'what-is-taruu';

/**
 * The join section's sizes: the stylesheet's rows (`HowToJoin.module.css`) in
 * rem, vw, vh and ch, read at the theme's zoom.
 */
export const JOIN = {
  /** `.inner`: the column's width and the gap between the lead, the doors and the routes. */
  innerMaxRem: 64,
  innerGap: { minRem: 2, vh: 5, maxRem: 3.5 },
  /** `.lead`, `.headline`, `.standfirst`, `.kicker`. */
  leadGap: { minRem: 0.75, vh: 1.6, maxRem: 1.25 },
  headlineFont: { minRem: 2.2, vw: 3.6, maxRem: 4 },
  headlineWeight: 900,
  headlineCh: 16,
  standfirstFont: { minRem: 1, vw: 1.35, maxRem: 1.22 },
  standfirstCh: 46,
  kickerFont: { minRem: 0.6, vw: 0.75, maxRem: 0.72 },
  kickerWeight: 800,
  /** `.leadActions`. */
  actionsGap: { minRem: 0.85, vw: 1.6, maxRem: 1.5 },
  actionsTop: { minRem: 0.5, vh: 1.2, maxRem: 1 },
  /** `.routes`: three across, then one under 1000 CSS px (`@media (max-width: 1000px)`). */
  routesMaxRem: 68,
  routesGap: { minRem: 1.25, vw: 2.5, maxRem: 2.5 },
  stackBelowPx: 1000,
  stackedMaxRem: 42,
  stackedGap: { minRem: 1.1, vh: 3, maxRem: 1.75 },
  /** `.route`: the rule above, the gap within. */
  routeTop: { minRem: 0.85, vh: 1.8, maxRem: 1.35 },
  routeGapRem: 0.55,
  /** `.routePlate`: the plate's height and the space under it (its 26% border is under the veil floor). */
  plateHeight: { minRem: 6, vh: 15, maxRem: 9.5 },
  plateBottomRem: 0.35,
  /** `.routeIndex`, `.routeLabel`, `.routeBody`, `.routeCta`. */
  indexFont: { minRem: 0.62, vw: 0.8, maxRem: 0.76 },
  indexWeight: 800,
  labelFont: { minRem: 1.15, vw: 1.8, maxRem: 1.55 },
  labelWeight: 850,
  bodyFont: { minRem: 0.94, vw: 1.15, maxRem: 1.05 },
  bodyCh: 34,
  ctaFont: { minRem: 0.68, vw: 0.82, maxRem: 0.78 },
  ctaWeight: 800,
  ctaTopRem: 0.35,
  /**
   * The entrance (`HowToJoin.module.css`, "Entrance", armed by `<Reveal />`
   * at its default threshold): the lead's rows and the routes rise 16 px and
   * fade in over 0.6 s on `--np-ease`, the lead's children 90 ms apart, the
   * first two routes after 240 and 380 ms; the stylesheet names no delay for
   * a third, so it plays at once.
   */
  entrance: {
    threshold: 0.25,
    ms: 600,
    riseCss: 16,
    leadDelaysMs: [0, 90, 180, 270],
    routeDelaysMs: [240, 380],
  },
} as const;

/** Where the site keeps the routes' plates. */
export const ROUTE_PLATES = '/press/routes/';

/** The plates the join section prints, by source. */
export const routePlates = (locale: Locale): string[] =>
  HOW_TO_JOIN_COPY[locale].routes.map((route) => `${ROUTE_PLATES}${route.art}`);

/** The widest a plate prints, model px: a route's third of the routes' width at the theme's zoom. */
export const plateWidthPx = (t: Theme): number =>
  Math.ceil((JOIN.routesMaxRem / HOW_TO_JOIN_COPY.he.routes.length) * CSS_REM * t.zoom);

/**
 * How to join (`.section`, centred): the lead - the kicker in the red, the
 * headline, the standfirst in the soft ink - the red door and the quiet link
 * beside it, then the three routes across (one under 1000 CSS px), each a
 * rule, its **plate** (the site's illustration as lightness in the glyph
 * channel, bench30; its border's share is under the veil floor), the index
 * in the red, the label, the body and the door in the red over its rule.
 */
export function join(t: Theme, locale: Locale, frame: FrameSize): BoxElement {
  const words = HOW_TO_JOIN_COPY[locale];
  const r = rulers(t, frame);
  const stacked = r.css.width <= JOIN.stackBelowPx;
  const routes = words.routes.map((route) => {
    return column(
      {
        gap: r.rem(JOIN.routeGapRem),
        basis: 0,
        grow: 1,
        shrink: 1,
        ...(stacked ? { alignSelf: 'stretch' } : {}),
      },
      [
        rule(t, 'rule'),
        spacer(r.fl(JOIN.routeTop) - r.rem(JOIN.routeGapRem)),
        // The site's border on the plate (26% ink) is under the veil floor: the plate alone prints.
        picture(
          `${ROUTE_PLATES}${route.art}`,
          { height: r.fl(JOIN.plateHeight), alignSelf: 'stretch' },
          { id: `join:plate:${route.href}` }
        ),
        spacer(r.rem(JOIN.plateBottomRem)),
        styled(r, route.index, JOIN.indexFont, 'meta', JOIN.indexWeight, { ink: 'red' }),
        styled(r, route.label, JOIN.labelFont, 'display', JOIN.labelWeight, { lead: 'tight' }),
        inked('soft', {}, [
          styled(r, route.body, JOIN.bodyFont, 'body', undefined, { ch: JOIN.bodyCh }),
        ]),
        box({ height: r.rem(JOIN.ctaTopRem), grow: 1 }, []),
        column({ alignSelf: 'start' }, [
          choice(t, route.cta, {
            id: `join:${route.href}`,
            hover: INK_HOVER,
            target: { kind: 'leaves', path: route.href },
            role: 'meta',
            ink: 'red',
          }),
          rule(t, 'rule'),
        ]),
      ],
      { id: `join:route:${route.href}` }
    );
  });
  const lead = column({ gap: r.fl(JOIN.leadGap), align: 'center' }, [
    styled(r, words.kicker, JOIN.kickerFont, 'meta', JOIN.kickerWeight, {
      ink: 'red',
      align: 'center',
      id: 'join:kicker',
    }),
    styled(r, words.headline, JOIN.headlineFont, 'display', JOIN.headlineWeight, {
      align: 'center',
      ch: JOIN.headlineCh,
      id: 'join:headline',
      lead: 'tight',
    }),
    inked(
      'soft',
      { alignSelf: 'center' },
      [
        styled(r, words.standfirst, JOIN.standfirstFont, 'body', undefined, {
          align: 'center',
          ch: JOIN.standfirstCh,
        }),
      ],
      { id: 'join:standfirst' }
    ),
    row(
      {
        gap: r.fl(JOIN.actionsGap),
        align: 'center',
        wrap: true,
        justify: 'center',
        margin: { top: r.fl(JOIN.actionsTop) },
      },
      [
        door(t, words.primaryCta, {
          id: 'join:door',
          target: { kind: 'leaves', path: JOIN_DOOR },
        }),
        choice(t, words.secondaryCta, {
          id: `join:${JOIN_ASIDE}`,
          hover: INK_HOVER,
          target: { kind: 'leaves', path: JOIN_ASIDE },
          role: 'meta',
        }),
      ],
      { id: 'join:actions' }
    ),
  ]);
  const grid = stacked
    ? column(
        { gap: r.fl(JOIN.stackedGap), maxWidth: r.rem(JOIN.stackedMaxRem), alignSelf: 'center' },
        routes
      )
    : row(
        {
          gap: r.fl(JOIN.routesGap),
          align: 'stretch',
          alignSelf: 'center',
          width: '100%',
          maxWidth: r.rem(JOIN.routesMaxRem),
        },
        routes
      );
  const { entrance } = JOIN;
  const leadRows = ['join:kicker', 'join:headline', 'join:standfirst', 'join:actions'];
  return section(
    t,
    sheet(t, frame, {
      id: 'join',
      entrance: {
        threshold: entrance.threshold,
        ms: entrance.ms,
        riseCss: entrance.riseCss,
        rows: [
          ...leadRows.map((id, index) => ({ id, delayMs: entrance.leadDelaysMs[index] ?? 0 })),
          ...words.routes.map((route, index) => ({
            id: `join:route:${route.href}`,
            delayMs: entrance.routeDelaysMs[index] ?? 0,
          })),
        ],
      },
    }),
    [
      column(
        {
          gap: r.fl(JOIN.innerGap),
          alignSelf: 'center',
          width: '100%',
          maxWidth: r.rem(JOIN.innerMaxRem),
          align: 'stretch',
        },
        [lead, grid]
      ),
    ]
  );
}
