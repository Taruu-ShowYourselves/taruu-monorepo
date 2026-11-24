/**
 * The live map desk (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the country at
 * the full height of the spread on the far column, every open municipal
 * topic pinned to its town; the reading matter - the kicker, the headline,
 * the standfirst, the figures, the chosen town's docket and the ranked town
 * list - in one column beside it. Pure: the field's pins, the reader's
 * choice and the theme in, an element tree out.
 */
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import { DESK_FRAME, LABEL_HALF, PIN_COUNT_FONT_PX, PIN_LABEL } from '@sync/civic/press/israel-map';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MAP_COPY, type MapCopy } from '@sync/civic/press/IsraelMap.copy';
import { openedTown, pinRadius, type MapPin, type MapReadings } from '@sync/civic/press/map-pins';
import {
  box,
  card,
  choice,
  column,
  country,
  dot,
  filled,
  inked,
  kicker,
  row,
  rule,
  runsOf,
  section,
  text,
  withId,
  type Locale,
  type Theme,
  type Wash,
} from '../components';
import type { BoxElement, Element } from '../layout';
import type { FontSpec } from '../text';
import { fluid, press } from '../tokens';
import type { Desks } from './desks';
import { sheetReserve } from './dock';
import type { FrameSize } from './home';
import { rulers, type Rulers } from './intro';

/**
 * The desk's sizes, as IsraelMapDesk.module.css writes them: fluid clamps
 * in rem, vw and vh, and plain rems.
 */
/**
 * `map-halo` (IsraelMapDesk.module.css): the active pin's halo, a 1-unit red
 * ring `pinRadius + 4` about it (IsraelMapDeskClient.tsx), scales 0.7 to 1.8
 * and fades 0.7 to none over 1.8 s on the press ease, timed from when the
 * pin became active; under reduced motion it holds at 1.3 and 0.5.
 */
const HALO = {
  ms: 1800,
  gap: 4,
  stroke: 1,
  from: { scale: 0.7, alpha: 0.7 },
  to: { scale: 1.8, alpha: 0 },
  held: { scale: 1.3, alpha: 0.5 },
} as const;

/** The active pin's halo, in model px at the map's scale. */
const halo = (name: string, count: number, scale: number): Wash => ({
  kind: 'wash',
  id: `map-desk:pin:${name}:halo`,
  tint: 'red',
  shape: 'ring',
  radius: (pinRadius(count) + HALO.gap) * scale,
  width: HALO.stroke * scale,
  loop: {
    ms: HALO.ms,
    delayMs: 0,
    timing: press.motion.ease,
    alternate: false,
    base: { spread: 0, ...HALO.from },
    frames: [
      { at: 0, values: { spread: 0, ...HALO.from } },
      { at: 1, values: { spread: 0, ...HALO.to } },
    ],
  },
  held: { spread: 0, ...HALO.held },
});

const MAP = {
  /** `.section`: min-block-size 100svh less the nav (clamp(3.75rem, 5vw, 4.5rem)), padding-block clamp(space-4, 2.5vh, space-8), a heavy rule above. */
  padBlock: { minRem: 1, vh: 2.5, maxRem: 2 },
  /** `.inner`: min(100% - 2 gutters, 78rem); columns minmax(20rem, 34rem) and the rest; column gap clamp(space-8, 5vw, space-16); row gap space-6. */
  innerMaxRem: 78,
  columnMinRem: 20,
  columnMaxRem: 34,
  columnGap: { minRem: 2, vw: 5, maxRem: 4 },
  rowGapRem: 1.5,
  /** `.column` gap space-5; `.head` gap space-3. */
  blocksGapRem: 1.25,
  headGapRem: 0.75,
  /** `.headline`: clamp(text-3xl, 3.4vw, text-5xl), 900, line-height 1.02. */
  headlineFont: { minRem: 2.074, vw: 3.4, maxRem: 2.986 },
  headlineWeight: 900,
  headlineLead: 1.02,
  /** `.standfirst`: clamp(text-sm, 1.2vw, text-base) over 42ch, line-height 1.55, in the soft ink. */
  standfirstFont: { minRem: 0.833, vw: 1.2, maxRem: 1 },
  standfirstCh: 42,
  standfirstLead: 1.55,
  /** `.figures`: gap clamp(space-6, 3vw, space-10), padding-block-start space-3 over a hair; a figure's gap 0.15rem. */
  figuresGap: { minRem: 1.5, vw: 3, maxRem: 2.5 },
  figuresTopRem: 0.75,
  figureGapRem: 0.15,
  /** `.figureNum`: clamp(text-2xl, 2.4vw, text-3xl) 900, line-height 1, the signups in the red; `.figureLabel`: text-xs 700 in the faint ink. */
  figureFont: { minRem: 1.728, vw: 2.4, maxRem: 2.074 },
  figureWeight: 900,
  figureLead: 1,
  labelWeight: 700,
  /** `.docket`: padding space-4 space-5, gap space-3, a rule around at the card radius; `.docketTown` text-2xl 900, the count text-xs 800 in the red, gap space-3. */
  docketPadRem: { vertical: 1, horizontal: 1.25 },
  docketGapRem: 0.75,
  townWeight: 900,
  countWeight: 800,
  /** `.docketList` max-block-size clamp(11rem, 30vh, 18rem); `.docketItem` text-sm in the soft ink, line-height 1.45, padding-block space-2, gap space-3, over a hair; the ballots text-xs 900. */
  listMax: { minRem: 11, vh: 30, maxRem: 18 },
  itemPadRem: 0.5,
  itemGapRem: 0.75,
  itemLead: 1.45,
  ballotsWeight: 900,
  /** `.deskLink`: text-xs 800 over its own hair. */
  linkWeight: 800,
  /** `.townRow`: padding space-2, gap space-3, over a hair, the chosen one behind the red rule at its start; `.townName` text-sm 700; `.townCount` text-xs in the faint ink. */
  rowPadRem: 0.5,
  rowGapRem2: 0.75,
  rowNameWeight: 700,
  /** `.mapWrap`: rows 1fr auto, gap space-3; `.map`: block-size clamp(22rem, 68svh, 48rem) at the desk frame's aspect, centred. */
  mapGapRem: 0.75,
  mapHeight: { minRem: 22, vh: 68, maxRem: 48 },
  /** `.mapFoot`: padding-block-start space-2 over a hair; `.legend` text-xs in the faint ink, its dot 0.6em in the red, gap space-2. */
  footTopRem: 0.5,
  legendDotEm: 0.6,
  legendGapRem: 0.5,
  /** `.pinCount`: 900, punched to paper; `.pin[data-active] .pinCore` in the ink. */
  pinCountWeight: 900,
  /** `.empty`: mono text-sm in the soft ink. */
  /** Stacked (`max-width: 800px`): one column, the map under the reading. */
  stackBelowPx: 800,
  /** A pin's hit target: the layout's floor, 44 CSS px (the site's is a 16-unit disc). */
  hitPx: 44,
  /**
   * The entrance (`IsraelMapDesk.module.css`, "Entrance", its own observer
   * at 0.25): the reading column's children rise 14 px and fade in over
   * 0.6 s on `--np-ease`, 80 ms apart; the map after 120 ms.
   */
  entrance: {
    threshold: 0.25,
    ms: 600,
    riseCss: 14,
    columnDelaysMs: [0, 80, 160, 240, 320],
    mapDelayMs: 120,
  },
} as const;

/** The type steps the desk sets its small faces at. */
const STEP = { xs: -2, sm: -1, '2xl': 3 } as const;

/** The docket's link to the town's desk. */
const townPath = (town: string): string => `municipality/${encodeURIComponent(town)}`;

/** A figure: the count over its label; a count that could not be read prints withheld, as the site's does. */
function figure(r: Rulers, value: number | null, label: string, red: boolean): BoxElement {
  const { t } = r;
  const font = t.fontPx(fluid(MAP.figureFont, r.css), 'display', MAP.figureWeight);
  const labelFont = t.font(STEP.xs, 'meta', MAP.labelWeight);
  const shown = value === null ? BENTO_COPY[t.locale].withheld : formatCount(value, t.locale);
  return column({ gap: r.rem(MAP.figureGapRem), align: 'start' }, [
    text(runsOf(shown, font, red ? 'red' : 'body'), {
      lineHeight: font.sizePx * MAP.figureLead,
    }),
    inked('faint', {}, [text(runsOf(label, labelFont), { lineHeight: t.lineHeight(labelFont) })]),
  ]);
}

/** The ruled line of ledger figures; the ballots figure earns its place only once someone has voted. */
function figures(r: Rulers, words: MapCopy, stats: MapReadings['stats']): BoxElement {
  const { t } = r;
  return column({ align: 'stretch' }, [
    rule(t, 'hair'),
    row({ gap: r.fl(MAP.figuresGap), padding: { top: r.rem(MAP.figuresTopRem) }, wrap: true }, [
      figure(r, stats.signups, words.figSignups, true),
      figure(r, stats.topics, words.figTopics, false),
      figure(r, stats.towns, words.figTowns, false),
      ...(stats.ballots > 0 ? [figure(r, stats.ballots, words.figBallots, false)] : []),
    ]),
  ]);
}

/** A docket row's height: its hair, its padding, its title line. */
const docketItemHeight = (r: Rulers): number =>
  r.t.font(STEP.sm, 'body').sizePx * MAP.itemLead + 2 * r.rem(MAP.itemPadRem) + r.t.rule('hair');

/** The docket rows that print: the town's agenda as far as the list's height holds. */
const docketRows = (r: Rulers, town: MapPin): number =>
  Math.min(town.topics.length, Math.max(1, Math.floor(r.fl(MAP.listMax) / docketItemHeight(r))));

/** The chosen town's docket: its name and count, its agenda as far as the list's height holds, the link to its desk. */
function docket(r: Rulers, locale: Locale, words: MapCopy, town: MapPin): BoxElement {
  const { t } = r;
  const nameFont = t.font(STEP['2xl'], 'display', MAP.townWeight);
  const countFont = t.font(STEP.xs, 'meta', MAP.countWeight);
  const itemFont = t.font(STEP.sm, 'body');
  const ballotsFont = t.font(STEP.xs, 'meta', MAP.ballotsWeight);
  const items = town.topics.slice(0, docketRows(r, town)).map((topic) =>
    column({ align: 'stretch' }, [
      rule(t, 'hair'),
      row(
        {
          gap: r.rem(MAP.itemGapRem),
          padding: { vertical: r.rem(MAP.itemPadRem) },
          align: 'center',
          justify: 'between',
        },
        [
          inked('soft', { grow: 1, shrink: 1 }, [
            text(runsOf(topic.title, itemFont), {
              lineHeight: itemFont.sizePx * MAP.itemLead,
              lines: 1,
            }),
          ]),
          ...(topic.ballots > 0
            ? [
                text(runsOf(words.ballotsUnit(formatCount(topic.ballots, t.locale)), ballotsFont), {
                  lineHeight: t.lineHeight(ballotsFont),
                  style: { shrink: 0 },
                }),
              ]
            : []),
        ]
      ),
    ])
  );
  return card(
    t,
    'rule',
    {
      padding: {
        vertical: r.rem(MAP.docketPadRem.vertical),
        horizontal: r.rem(MAP.docketPadRem.horizontal),
      },
      gap: r.rem(MAP.docketGapRem),
      align: 'stretch',
    },
    [
      row({ gap: r.rem(MAP.docketGapRem), align: 'center', wrap: true }, [
        text(
          runsOf(town.name, nameFont),
          { lineHeight: t.lineHeight(nameFont) },
          {
            id: 'map-desk:docket:town',
          }
        ),
        text(runsOf(words.topicsUnit(town.count), countFont, 'red'), {
          lineHeight: t.lineHeight(countFont),
        }),
      ]),
      column({ align: 'stretch' }, items, { id: 'map-desk:docket:list' }),
      column({ alignSelf: 'start' }, [
        choice(t, `${words.deskLink} ${town.name} ${words.deskGlyph}`, {
          id: 'map-desk:docket:desk',
          target: { kind: 'leaves', path: townPath(town.name) },
          // `.deskLink:hover`: the red.
          hover: { ink: 'red' },
          step: STEP.xs,
          role: 'meta',
          weight: MAP.linkWeight,
        }),
        rule(t, 'hair'),
      ]),
    ],
    { id: 'map-desk:docket', radius: t.radius('card') }
  );
}

/** A town row's height: its hair, its padding, its name line. */
const townRowHeight = (r: Rulers): number =>
  r.t.rule('hair') +
  2 * r.rem(MAP.rowPadRem) +
  r.t.lineHeight(r.t.font(STEP.sm, 'body', MAP.rowNameWeight));

/**
 * The ranked town list: each row a choice of the docket's town, the chosen
 * one marked at its start. `held` rows print - the site's column stops at
 * the section's height and scrolls the rest; here the rows past it are one
 * choice away, on the map.
 */
function townList(
  r: Rulers,
  words: MapCopy,
  pins: readonly MapPin[],
  current: MapPin,
  held: number
): BoxElement {
  const { t } = r;
  const nameFont = t.font(STEP.sm, 'body', MAP.rowNameWeight);
  const countFont = t.font(STEP.xs, 'meta');
  return column(
    { align: 'stretch' },
    pins.slice(0, held).map((pin) =>
      column({ align: 'stretch' }, [
        rule(t, 'hair'),
        row(
          { align: 'center', gap: r.rem(MAP.rowGapRem2), justify: 'between' },
          [
            ...(pin.name === current.name
              ? [filled('red', { width: t.rule('rule'), alignSelf: 'stretch' }, [])]
              : []),
            box({ padding: r.rem(MAP.rowPadRem), grow: 1 }, [
              text(runsOf(pin.name, nameFont), { lineHeight: t.lineHeight(nameFont) }),
            ]),
            inked('faint', { padding: r.rem(MAP.rowPadRem) }, [
              text(runsOf(words.topicsUnit(pin.count), countFont), {
                lineHeight: t.lineHeight(countFont),
              }),
            ]),
          ],
          {
            id: `map-desk:town:${pin.name}`,
            meta: { role: 'choice', target: { kind: 'acts', act: 'map', town: pin.name } },
          }
        ),
      ])
    ),
    { id: 'map-desk:towns' }
  );
}

/**
 * The country with its pins: the outline fitted to the box, each town's disc
 * at its projected point (the count punched in it past one topic), the
 * chosen town's in the ink and last, its name on a plate above it held
 * inside the frame. Every pin is a choice of the docket's town over a hit
 * target the layout's floor wide.
 */
function countryMap(
  r: Rulers,
  words: MapCopy,
  pins: readonly MapPin[],
  current: MapPin | null,
  height: number
): BoxElement {
  const { t } = r;
  const scale = height / DESK_FRAME.height;
  const width = DESK_FRAME.width * scale;
  const hit = MAP.hitPx * t.zoom;
  const countFont = t.fontPx((PIN_COUNT_FONT_PX * scale) / t.zoom, 'meta', MAP.pinCountWeight);
  const labelFont = t.fontPx((PIN_LABEL.fontPx * scale) / t.zoom, 'meta', PIN_LABEL.weight);
  const ordered = [...pins].sort(
    (a, b) => Number(a.name === current?.name) - Number(b.name === current?.name)
  );
  const marks = ordered.flatMap((pin): Element[] => {
    const chosen = pin.name === current?.name;
    const radius = pinRadius(pin.count) * scale;
    const cx = (pin.x - DESK_FRAME.minX) * scale;
    const cy = (pin.y - DESK_FRAME.minY) * scale;
    const side = Math.max(2 * radius, hit);
    const disc = filled(
      chosen ? 'ink' : 'red',
      { width: 2 * radius, height: 2 * radius, align: 'center', justify: 'center' },
      pin.count > 1
        ? [text(runsOf(String(pin.count), countFont), { lineHeight: t.lineHeight(countFont) })]
        : [],
      { radius, ...(chosen ? { motion: { loop: halo(pin.name, pin.count, scale) } } : {}) }
    );
    const target = row(
      {
        position: 'absolute',
        inset: { left: cx - side / 2, top: cy - side / 2 },
        width: side,
        height: side,
        align: 'center',
        justify: 'center',
      },
      [disc],
      {
        id: `map-desk:pin:${pin.name}`,
        meta: { role: 'choice', target: { kind: 'acts', act: 'map', town: pin.name } },
      }
    );
    if (!chosen) return [target];
    // The name plate, held inside the frame so a coastal town's name is not sliced by its edge.
    const plateWidth = 2 * LABEL_HALF * scale;
    const plateHeight = PIN_LABEL.lineHeightPx * scale;
    const left = Math.min(Math.max(0, cx - LABEL_HALF * scale), width - plateWidth);
    const top = cy - radius - PIN_LABEL.gapPx * scale - plateHeight;
    return [
      target,
      box(
        { position: 'absolute', inset: { left, top }, width: plateWidth, height: plateHeight },
        [text(runsOf(pin.name, labelFont), { lineHeight: plateHeight, textAlign: 'center' })],
        { id: 'map-desk:pin-label' }
      ),
    ];
  });
  return box(
    { width, height, position: 'relative', shrink: 0 },
    [country({ position: 'absolute', inset: { all: 0 } }, { id: 'map-desk:country' }), ...marks],
    { id: 'map-desk:map' }
  );
}

/** The caption line under the country: what the pins mean. */
function foot(r: Rulers, words: MapCopy): BoxElement {
  const { t } = r;
  const font = t.font(STEP.xs, 'meta');
  return column({ align: 'stretch' }, [
    rule(t, 'hair'),
    row(
      { padding: { top: r.rem(MAP.footTopRem) }, align: 'center', gap: r.rem(MAP.legendGapRem) },
      [
        dot(font.sizePx * MAP.legendDotEm, 'red'),
        inked('faint', {}, [
          text(runsOf(words.legendPin, font), { lineHeight: t.lineHeight(font) }),
        ]),
      ]
    ),
  ]);
}

export function mapDesk(
  t: Theme,
  locale: Locale,
  frame: FrameSize,
  map: MapReadings | null,
  desks: Desks
): BoxElement {
  const r = rulers(t, frame);
  const words = MAP_COPY[locale];
  const stacked = r.css.width <= MAP.stackBelowPx;
  // A ledger that could not be read draws the country without pins, and each tile says so in words.
  const pins = map?.pins ?? [];
  const current = openedTown(pins, desks.map.chosen, desks.locality.town);
  const headlineFont = t.fontPx(fluid(MAP.headlineFont, r.css), 'display', MAP.headlineWeight);
  const standfirstFont = t.fontPx(fluid(MAP.standfirstFont, r.css), 'body');
  const emptyFont = t.font(STEP.sm, 'meta');
  const unreadable = (id: string): BoxElement =>
    inked(
      'soft',
      {},
      [
        text(runsOf(BENTO_COPY[locale].unreadable, emptyFont), {
          lineHeight: t.lineHeight(emptyFont),
        }),
      ],
      { id }
    );
  const head = column({ gap: r.rem(MAP.headGapRem), align: 'start' }, [
    kicker(t, words.kicker, { step: STEP.xs, tick: true, id: 'map-desk:kicker' }),
    text(
      runsOf(words.headline, headlineFont),
      { lineHeight: headlineFont.sizePx * MAP.headlineLead },
      { id: 'map-desk:headline' }
    ),
    inked('soft', { maxWidth: t.ch(standfirstFont, MAP.standfirstCh) }, [
      text(runsOf(words.standfirst, standfirstFont), {
        lineHeight: standfirstFont.sizePx * MAP.standfirstLead,
      }),
    ]),
  ]);
  // The reading column's width: the grid's first track, 20-34rem of what the inner spread leaves.
  const innerWidth = Math.min(frame.width - 2 * t.space(6), r.rem(MAP.innerMaxRem));
  const columnWidth = Math.min(
    r.rem(MAP.columnMaxRem),
    Math.max(r.rem(MAP.columnMinRem), innerWidth - r.fl(MAP.columnGap))
  );
  // The column stops at the section's height (`.column` max-block-size 100%):
  // what the head, the figures and the docket leave is the town rows that print.
  const budget = frame.height - sheetReserve(r) - 2 * r.fl(MAP.padBlock);
  const linesOf = (copy: string, font: FontSpec, width: number): number =>
    Math.max(1, Math.ceil((copy.length * t.ch(font, 1)) / width));
  const kickerFont = t.font(STEP.xs, 'meta');
  const headHeight =
    t.lineHeight(kickerFont) +
    linesOf(words.headline, headlineFont, columnWidth) * headlineFont.sizePx * MAP.headlineLead +
    linesOf(
      words.standfirst,
      standfirstFont,
      Math.min(columnWidth, t.ch(standfirstFont, MAP.standfirstCh))
    ) *
      standfirstFont.sizePx *
      MAP.standfirstLead +
    2 * r.rem(MAP.headGapRem);
  const figureFont = t.fontPx(fluid(MAP.figureFont, r.css), 'display', MAP.figureWeight);
  const figuresHeight =
    t.rule('hair') +
    r.rem(MAP.figuresTopRem) +
    figureFont.sizePx * MAP.figureLead +
    r.rem(MAP.figureGapRem) +
    t.lineHeight(t.font(STEP.xs, 'meta', MAP.labelWeight));
  const docketHeight =
    current === null
      ? t.lineHeight(emptyFont)
      : 2 * r.rem(MAP.docketPadRem.vertical) +
        2 * t.rule('rule') +
        t.lineHeight(t.font(STEP['2xl'], 'display', MAP.townWeight)) +
        docketRows(r, current) * docketItemHeight(r) +
        t.lineHeight(t.font(STEP.xs, 'meta', MAP.linkWeight)) +
        t.rule('hair') +
        2 * r.rem(MAP.docketGapRem);
  const left = budget - headHeight - figuresHeight - docketHeight - 3 * r.rem(MAP.blocksGapRem);
  const held = stacked ? pins.length : Math.max(1, Math.floor(left / townRowHeight(r)));
  const reading = column(
    {
      gap: r.rem(MAP.blocksGapRem),
      align: 'stretch',
      ...(stacked ? { alignSelf: 'stretch' } : { width: columnWidth, shrink: 0 }),
    },
    [
      withId(head, 'map-desk:head'),
      map === null
        ? unreadable('map-desk:figures')
        : withId(figures(r, words, map.stats), 'map-desk:figures'),
      ...(map === null
        ? [unreadable('map-desk:empty')]
        : current === null
          ? [
              inked(
                'soft',
                {},
                [text(runsOf(words.empty, emptyFont), { lineHeight: t.lineHeight(emptyFont) })],
                { id: 'map-desk:empty' }
              ),
            ]
          : [docket(r, locale, words, current), townList(r, words, map.pins, current, held)]),
    ],
    { id: 'map-desk:reading' }
  );
  const mapHeight = r.fl(MAP.mapHeight);
  const mapColumn = column(
    { gap: r.rem(MAP.mapGapRem), align: 'center', justify: 'center', grow: 1, shrink: 1 },
    [countryMap(r, words, pins, current, mapHeight), foot(r, words)],
    { id: 'map-desk:field' }
  );
  const inner = (stacked ? column : row)(
    {
      gap: stacked ? r.rem(MAP.rowGapRem) : r.fl(MAP.columnGap),
      align: 'stretch',
      width: '100%',
      maxWidth: r.rem(MAP.innerMaxRem),
      alignSelf: 'center',
      grow: 1,
    },
    [reading, mapColumn],
    { id: 'map-desk:inner' }
  );
  const { entrance } = MAP;
  return section(
    t,
    {
      id: 'map-desk',
      surface: 'paper',
      entrance: {
        threshold: entrance.threshold,
        ms: entrance.ms,
        riseCss: entrance.riseCss,
        rows: [
          ...reading.children.flatMap((child, index) =>
            child.id === undefined
              ? []
              : [{ id: child.id, delayMs: entrance.columnDelaysMs[index] ?? 0 }]
          ),
          { id: 'map-desk:field', delayMs: entrance.mapDelayMs },
        ],
      },
      // A sheet (`main > section`): a viewport tall, the dock reserved above the rule.
      full: true,
      frameHeight: frame.height,
      style: {
        padding: { horizontal: t.space(6), top: sheetReserve(r), bottom: 0 },
        maxWidth: frame.width,
      },
    },
    [
      rule(t, 'heavy'),
      column({ padding: { vertical: r.fl(MAP.padBlock) }, grow: 1, align: 'stretch' }, [inner]),
    ]
  );
}
