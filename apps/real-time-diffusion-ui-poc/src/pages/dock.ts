/**
 * The nav dock (docs/REAL_TIME_DIFFUSION_UI.md §13.6): the site's pinned
 * masthead nav (`Masthead` `.navDock`, overlay mode) as an overlay root -
 * laid out at the viewport's size, its box at the viewport's top edge on
 * opaque paper over a rule: the small wordmark at the start, the live pulse
 * and the primary links in the centre, the founders' door and the sign-in at
 * the end; two rows on a phone. Shown over the sections that reveal it
 * (`NAV_REVEAL`), slid in and out by the presenter. Pure: the locale in, an
 * element tree out.
 */

import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import {
  BREAKPOINTS,
  box,
  choice,
  column,
  door,
  filled,
  ground,
  row,
  rule,
  runsOf,
  text,
  type HoverSpec,
  type Locale,
  type Theme,
  type Wash,
} from '../components';
import type { BoxElement, Element } from '../layout';
import { CSS_TIMING, type Fluid } from '../tokens';
import type { FrameSize } from './home';
import { rulers, type Rulers } from './intro';

export const DOCK_ID = 'nav-dock';

/** The dock's height (`--np-nav-h`): what a full-height section subtracts. */
export const NAV_HEIGHT: Fluid = { minRem: 3.75, vw: 5, maxRem: 4.5 };

/**
 * What a sheet reserves above its content (`HomepageExperience.module.css`
 * `.siteLayer main > section { padding-block-start: calc(var(--np-nav-h) +
 * var(--space-2)) }`): the dock's height and a `--space-2`, so a kicker flush
 * against the dock sits on its bottom rule.
 */
export const SHEET_RESERVE_ROW = 2;
export const sheetReserve = (r: Rulers): number => r.fl(NAV_HEIGHT) + r.t.space(SHEET_RESERVE_ROW);

/**
 * The dock's table, each row the site's rule (`Masthead.module.css`,
 * `tokens.css`): sizes in rems and vw, weights, shares.
 */
export const DOCK = {
  /** Below this CSS width the dock sets in two rows (`@media (max-width: 767px)`). */
  stackBelowPx: BREAKPOINTS.md,
  /** `--np-nav-h` on a phone: taller, for the two rows. */
  phoneHeightRem: 5.25,
  /** `.navDock` `padding-inline: var(--np-gutter)`; `--space-3` on a phone. */
  gutter: { minRem: 1.5, vw: 4, maxRem: 4 } satisfies Fluid,
  phoneGutterRem: 0.75,
  /** `.nav` `gap`; `--space-2` on a phone. */
  navGap: { minRem: 0.5, vw: 1.6, maxRem: 1.5 } satisfies Fluid,
  phoneNavGapRem: 0.5,
  /** `.navCenter` `gap`, `.navList` `gap`, `.guestActions` `gap`. */
  centreGap: { minRem: 0.5, vw: 1.4, maxRem: 1 } satisfies Fluid,
  listGap: { minRem: 0.5, vw: 1.6, maxRem: 1.25 } satisfies Fluid,
  actionsGap: { minRem: 0.5, vw: 1, maxRem: 0.75 } satisfies Fluid,
  /** `.navWordmark`: the display face at 900, `clamp(--text-xl, 2vw, --text-3xl)`, line-height 1; `--text-xl` on a phone. */
  wordmarkFont: { minRem: 1.44, vw: 2, maxRem: 2.074 } satisfies Fluid,
  phoneWordmarkRem: 1.44,
  wordmarkWeight: 900,
  wordmarkLead: 1,
  /** `.navLink`: the display face at 700, `clamp(--text-sm, 1.15vw, --text-base)`, over a rule that turns red on hover. */
  linkFont: { minRem: 0.833, vw: 1.15, maxRem: 1 } satisfies Fluid,
  linkWeight: 700,
  linkPadRem: 0.25,
  /** `.liveDashboardLink`: the meta face at 800 in a red knockout, its dot and gap in rems. */
  pulseFont: { minRem: 0.72, vw: 1, maxRem: 0.833 } satisfies Fluid,
  pulseWeight: 800,
  pulsePad: {
    vertical: { minRem: 0.38, vw: 0.5, maxRem: 0.48 } satisfies Fluid,
    horizontal: { minRem: 0.55, vw: 0.85, maxRem: 0.78 } satisfies Fluid,
  },
  pulseDotRem: 0.42,
  pulseGapRem: 0.48,
  /** `.signIn`: the meta face at 700, `clamp(0.76rem, 1vw, --text-sm)`, over a rule that turns red on hover. */
  signInFont: { minRem: 0.76, vw: 1, maxRem: 0.833 } satisfies Fluid,
  signInWeight: 700,
  /** `NewsButton` `.sm`: the founders' door a step down, padded `--space-2` by `--space-4`. */
  doorStep: -1,
  /** `.navDockHidden`: `translateY(-110%)` - the dock parks this share of its height above the viewport. */
  hiddenShare: 1.1,
} as const;

/** `.navLink:hover`, `.signIn:hover`: the red, and the rule under the label in the red. */
const LINK_HOVER: HoverSpec = { ink: 'red', underline: { rule: 'rule', ink: 'red' } };

/** The site's anchor for the live dashboard on its homepage. */
const LIVE_DASHBOARD = '#live-dashboard';

export interface DockInput {
  readonly locale: Locale;
}

const font = (r: Rulers, size: Fluid, weight: number, role: 'display' | 'meta' = 'meta') =>
  r.t.fontPx(r.fl(size) / r.t.zoom, role, weight);

/** The small wordmark, its period in the red: a choice that opens the page's top. */
function wordmark(r: Rulers, name: string, stacked: boolean): BoxElement {
  const face = stacked
    ? r.t.fontPx((DOCK.phoneWordmarkRem * r.rem(1)) / r.t.zoom, 'display', DOCK.wordmarkWeight)
    : font(r, DOCK.wordmarkFont, DOCK.wordmarkWeight, 'display');
  return row(
    { align: 'center', shrink: 0 },
    [
      text(
        [
          { text: name, font: face, key: 'body' },
          { text: '.', font: face, key: 'red' },
        ],
        { lineHeight: face.sizePx * DOCK.wordmarkLead }
      ),
    ],
    {
      id: 'dock:home',
      meta: { role: 'choice', target: { kind: 'opens', section: 'opening' } },
    }
  );
}

/**
 * `live-dashboard-pulse` (Masthead.module.css): a white ring spreads 0.42rem
 * from the live dot over 1.8 s ease-out, 0.34 of the white to none by 60%.
 */
const LIVE_PULSE = { ms: 1800, spreadRem: 0.42, alpha: 0.34, spreadAt: 0.6 } as const;

const livePulseRing = (r: Rulers, dotSide: number): Wash => {
  const out = { spread: r.rem(LIVE_PULSE.spreadRem), scale: 1, alpha: 0 };
  return {
    kind: 'wash',
    id: 'dock:live:pulse',
    tint: 'paper-box',
    shape: 'shadow',
    radius: dotSide / 2,
    width: 0,
    loop: {
      ms: LIVE_PULSE.ms,
      delayMs: 0,
      timing: CSS_TIMING.easeOut,
      alternate: false,
      base: { spread: 0, scale: 1, alpha: LIVE_PULSE.alpha },
      frames: [
        { at: LIVE_PULSE.spreadAt, values: out },
        { at: 1, values: out },
      ],
    },
    held: null,
  };
};

/** The live pulse: a red knockout with its dot and label, leaving for the dashboard. */
function livePulse(r: Rulers, label: string): BoxElement {
  const face = font(r, DOCK.pulseFont, DOCK.pulseWeight);
  const dotSide = r.rem(DOCK.pulseDotRem);
  return row(
    { align: 'center', shrink: 0 },
    [
      filled(
        'red',
        {
          padding: {
            vertical: r.fl(DOCK.pulsePad.vertical),
            horizontal: r.fl(DOCK.pulsePad.horizontal),
          },
          gap: r.rem(DOCK.pulseGapRem),
          align: 'center',
        },
        [
          // The dot punches to paper as a rule does: a paper square in the red.
          box({ width: dotSide, height: dotSide, shrink: 0 }, [], {
            meta: { role: 'rule' },
            motion: { loop: livePulseRing(r, dotSide) },
          }),
          text(runsOf(label, face), { lineHeight: r.t.lineHeight(face) }),
        ]
      ),
    ],
    {
      id: 'dock:live',
      meta: { role: 'choice', target: { kind: 'leaves', path: LIVE_DASHBOARD } },
    }
  );
}

/** The primary links, each over its rule. */
function links(r: Rulers, items: readonly { label: string; href: string }[]): Element[] {
  const face = font(r, DOCK.linkFont, DOCK.linkWeight, 'display');
  return items.map((item) =>
    choice(r.t, item.label, {
      id: `dock:nav:${item.href}`,
      target: { kind: 'leaves', path: item.href },
      hover: LINK_HOVER,
      font: face,
      style: { padding: { vertical: r.rem(DOCK.linkPadRem) }, shrink: 0 },
    })
  );
}

/** The guest's actions: the founders' door and the sign-in. */
function actions(r: Rulers, founders: string, signIn: string): BoxElement {
  const face = font(r, DOCK.signInFont, DOCK.signInWeight);
  return row({ align: 'center', gap: r.fl(DOCK.actionsGap), shrink: 0 }, [
    door(r.t, founders, {
      id: 'dock:founders',
      target: { kind: 'visits', url: WHATSAPP_FOUNDERS_LINK },
      step: DOCK.doorStep,
      padding: { vertical: r.t.space(2), horizontal: r.t.space(4) },
    }),
    choice(r.t, signIn, {
      id: 'dock:sign-in',
      target: { kind: 'leaves', path: 'sign-in' },
      hover: LINK_HOVER,
      font: face,
      style: { padding: { vertical: r.rem(DOCK.linkPadRem) }, shrink: 0 },
    }),
  ]);
}

/** The dock's tree for a viewport: the root at the viewport's size, the dock at its top. */
export function navDock(t: Theme, viewport: FrameSize, input: DockInput): BoxElement {
  const r = rulers(t, viewport);
  const words = MASTHEAD_COPY[input.locale];
  const stacked = r.css.width < DOCK.stackBelowPx;
  const brand = wordmark(r, words.wordmark, stacked);
  const centre = row(
    {
      align: 'center',
      justify: stacked ? 'start' : 'center',
      gap: r.fl(stacked ? DOCK.navGap : DOCK.listGap),
      grow: 1,
      shrink: 1,
    },
    [livePulse(r, words.livePulse), ...links(r, words.nav)]
  );
  const guest = actions(r, words.foundersGroup, words.signIn);
  const nav = stacked
    ? column(
        {
          gap: r.rem(DOCK.phoneNavGapRem),
          padding: { vertical: r.t.space(2) },
          minHeight: r.rem(DOCK.phoneHeightRem),
          justify: 'center',
        },
        [
          row({ align: 'center', justify: 'between', gap: r.rem(DOCK.phoneNavGapRem) }, [
            brand,
            guest,
          ]),
          centre,
        ]
      )
    : row({ align: 'center', gap: r.fl(DOCK.navGap), minHeight: r.fl(NAV_HEIGHT) }, [
        brand,
        centre,
        guest,
      ]);
  const dock = ground(
    {
      width: viewport.width,
      padding: { horizontal: stacked ? r.rem(DOCK.phoneGutterRem) : r.fl(DOCK.gutter) },
    },
    [nav, rule(t, 'rule')],
    { id: DOCK_ID }
  );
  return column({ width: viewport.width, height: viewport.height }, [dock], {
    id: 'overlay:dock',
  });
}
