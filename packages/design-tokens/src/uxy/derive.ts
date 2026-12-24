/**
 * Seed → the generated token set: the complete light file, the dark and reduced-motion
 * overrides, and the DTCG resolver that joins them. Pure: same seed, same files.
 */
import { contrast, leastContrast, type Hex } from './color.ts';
import { DEFICIENCIES, deltaE } from './cvd.ts';
import { HEIGHTS, shadowLadder } from './depth.ts';
import {
  colorValue,
  dimension,
  duration,
  EXT,
  explicitTypes,
  tokensOf,
  FORMAT_SCHEMA,
  merge,
  omit,
  RESOLVER_SCHEMA,
  token,
  type Provenance,
  type Tree,
} from './dtcg.ts';
import { distinctRoles } from './hue.ts';
import {
  palette,
  ROLES,
  SURFACES,
  type FamilyInks,
  type FamilyPalette,
  type Palette,
  type Role,
  type SeriesHuePalette,
  type SeriesInks,
  type SeriesPalette,
  type Surface,
  type Wash,
} from './palette.ts';
import { chain, err, ok, type Result } from './result.ts';
import { remToPx, typeLevels, type FluidSize, type TypeLevel } from './scale.ts';
import { readSeed, type FamilySet, type HolderPad, type Seed } from './seed.ts';
import { seriesOrder, type SeriesOrder } from './series.ts';

export const FILES = {
  tokens: 'uxy.tokens.json',
  dark: 'uxy.dark.tokens.json',
  reduced: 'uxy.reduced.tokens.json',
  resolver: 'uxy.resolver.json',
} as const;

export interface Derived {
  readonly seed: Seed;
  /** House mode: both palettes carry their series in slot order, slot 1 first. Palette mode: families. */
  readonly light: Palette;
  readonly dark: Palette;
  /** The series order both themes share (house mode); null in palette mode. */
  readonly series: SeriesOrder | null;
  readonly type: readonly TypeLevel[];
  readonly files: Readonly<Record<keyof typeof FILES, Tree>>;
}

const by = (reels: readonly string[], derived: string): Provenance => ({
  reels,
  basis: 'derived',
  derived,
});

/** A value the product's owner painted: the seed states it, the source says where from. */
const OWNER = "the owner's canvas token sheet (uxy/taruu.canvas.css, §11.6)";
const owned = (derived?: string): Provenance => ({
  reels: [],
  basis: 'product',
  source: OWNER,
  ...(derived ? { derived } : {}),
});

const SURFACE_USE: Readonly<Record<Surface, string>> = {
  well: 'A sunk area: a field, a well. One well step under the ground.',
  ground: 'The page behind the sheet.',
  cell: 'The sheet, and the columns beside the work that stand on it.',
  raised: 'A tile; a panel over a picture.',
  float: 'What is held over the page: held bars, the phone bottom bar.',
  top: 'What opens over the interface: dialog, sheet, menu, popover, toast. Lightest by night.',
};

const ROLE_USE: Readonly<Record<Role, string>> = {
  primary: 'The one accent: the loud action, links, selection (reel 39: one accent, one meaning).',
  danger:
    "Destructive acts and error lines only, in a hue outside the accent's reserve (reels 39, 43); direction is said by sign and word, never colour alone (reel 22).",
};

const color = (hex: Hex, does: string, prov: Provenance, alpha = 1) =>
  token('color', colorValue(hex, alpha), does, prov);

const wash = (w: Wash, does: string, prov: Provenance) => color(w.hex, does, prov, w.alpha);

const alias = (path: string, does: string, prov: Provenance) =>
  token('color', `{${path}}`, does, prov);

const ratio = (n: number): string => `${n.toFixed(2)}:1`;

/** What a series slot is for, said once for every slot. */
const SERIES_USE =
  'A categorical series: the mark that tells one entity from the others in a chart, a strip or a legend. Never text: its values and labels keep the text inks.';

const neutralStatus = (): Tree => ({
  mark: alias(
    'color.line.strong',
    "A scale's midpoint as a mark: no hue.",
    by([], '= color.line.strong')
  ),
  ink: alias(
    'color.text.secondary',
    "A scale's midpoint as text: no hue.",
    by([], '= color.text.secondary')
  ),
});

/**
 * House mode: the scale's bad end and midpoint are the danger role and the quiet inks themselves:
 * DTCG aliases. A CSS alias resolves where it is declared and its descendants inherit the resolved
 * value, so an alias to a themed token is declared in every theme's file, and each theme's block
 * resolves it in its own region.
 */
const seriesAliasTree = (): Tree => ({
  color: {
    status: {
      bad: Object.fromEntries(
        (['mark', 'ink', 'tint'] as const).map((k) => [
          k,
          alias(
            `color.action.danger.${k}`,
            'A bad state, a falling score: the danger hue, with its sign or label.',
            by(['43'], `= color.action.danger.${k}`)
          ),
        ])
      ),
      neutral: neutralStatus(),
    },
  },
});

/**
 * A family's meaning as ink, mark and tint: the family's text band for words; its text band as a
 * mark by day and its bright band by night (the band that reads on that ground); its tint.
 */
const meaningOf = (family: string, night: boolean, does: string, rule: string): Tree => ({
  ink: alias(
    `color.family.${family}.text`,
    `${does} As text, where its family reads as words (color.family.${family}.text).`,
    by(['22', '43'], rule)
  ),
  mark: alias(
    `color.family.${family}.${night ? 'bright' : 'text'}`,
    `${does} As a mark: with its sign or label, never colour alone.`,
    by(['22', '43'], rule)
  ),
  tint: alias(`color.family.${family}.tint`, `${does} Behind it, as a ground.`, by(['26'], rule)),
});

/**
 * Palette mode (§11.6): the vote and the grades are aliases of the families the seed names, and
 * abstaining wears the neutral inks; good is a vote for, bad a vote against. Declared in every
 * theme's file, so each region resolves them to its own family colours.
 */
const familyAliasTree = (set: FamilySet, night: boolean): Tree => {
  const { meaning } = set;
  const rule = (m: string) =>
    `seed.series.families meaning ${m}: the ${meaning[m as keyof typeof meaning]} family`;
  const step = (path: string, k: string, does: string) =>
    alias(`${path}.${k}`, does, by(['22', '43'], `= ${path}.${k}`));
  const grade = (path: string, does: string): Tree =>
    Object.fromEntries((['ink', 'mark', 'tint'] as const).map((k) => [k, step(path, k, does)]));
  return {
    color: {
      vote: {
        for: meaningOf(meaning.for, night, 'A vote for; a score that rises.', rule('for')),
        against: meaningOf(
          meaning.against,
          night,
          'A vote against; a score that falls.',
          rule('against')
        ),
        abstain: {
          ink: alias(
            'color.text.secondary',
            'An abstention, as text: no hue.',
            by([], '= color.text.secondary')
          ),
          mark: alias(
            'color.text.quiet',
            'An abstention as a mark: no hue, >= contrast.large on every ground.',
            by([], '= color.text.quiet')
          ),
          tint: alias(
            'color.surface.ground',
            'Behind an abstention: the ground, no hue.',
            by([], '= color.surface.ground')
          ),
        },
      },
      status: {
        good: grade('color.vote.for', 'A good grade: a vote for.'),
        bad: grade('color.vote.against', 'A bad grade: a vote against.'),
        mid: meaningOf(meaning.mid, night, 'A grade in the middle band.', rule('mid')),
        neutral: neutralStatus(),
      },
    },
  };
};

const surfaceTree = (p: Palette, authored: { well: boolean; raised: boolean }): Tree => {
  const night = p.theme === 'dark';
  const ladder = night
    ? `night ladder: ground at seed.night.groundL in the ink's hue; each height one equal OKLCH-lightness step (${(p.step ?? 0).toFixed(4)}) up, the least step at which every adjacent pair reads >= contrast.well`
    : authored.raised
      ? 'day: ground = seed.color.ground; cell = float = top = seed.color.paper, raised = seed.color.white (height told by shadow)'
      : 'day: ground = seed.color.ground; cell = raised = float = top = seed.color.paper (height told by shadow)';
  const rule = (name: Surface): Provenance =>
    !night && name === 'well' && authored.well
      ? owned('= seed.color.well; checked one contrast.well step under the ground')
      : !night && name === 'raised' && authored.raised
        ? owned(
            '= seed.color.white; checked within contrast.well of the cell, so height is still told by shadow'
          )
        : by(['00', '26'], name === 'well' ? 'one contrast.well step under the ground' : ladder);
  return Object.fromEntries(
    SURFACES.map((name) => [name, color(p.surface[name], SURFACE_USE[name], rule(name))])
  );
};

/** The day's lightest colour, as the rules name it: the seed's white where it names one, else paper. */
const lightestOf = (s: Seed): string => (s.color.white ? 'the seed white' : 'paper');

const roleTree = (s: Seed, p: Palette, r: Role): Tree => {
  const inks = p.action[r];
  const light = lightestOf(s);
  return {
    mark: color(
      inks.mark,
      `${ROLE_USE[r]} As a mark: charts, dots, rings.`,
      by(['39', '43'], 'nearest lightness of the seed reading >= contrast.nonText on every surface')
    ),
    fill: color(
      inks.fill,
      `${ROLE_USE[r]} As a fill that carries words.`,
      by(
        ['17', '43'],
        `the seed, moved along its lightness until ${light} reads >= contrast.text on it; else the ink`
      )
    ),
    on: color(
      inks.on,
      'Words on the fill.',
      by(['43'], `${light} if it reads >= contrast.text on the fill, else the ink`)
    ),
    ink: color(
      inks.ink,
      `${ROLE_USE[r]} As text.`,
      by(
        ['22', '43'],
        'nearest lightness of the seed reading >= contrast.text on every ground, tinted grounds included'
      )
    ),
    tint: wash(
      inks.tint,
      'Behind a lit row or chip.',
      by(['26', '43'], r === 'primary' ? 'mark at state.tint' : 'mark at state.alertTint')
    ),
  };
};

/** The colours both modes share, first: surfaces, inks, lines, actions. */
const commonColorTree = (s: Seed, p: Palette): Tree => {
  const night = p.theme === 'dark';
  return {
    color: {
      surface: surfaceTree(p, { well: s.color.well !== null, raised: s.color.white !== null }),
      text: {
        primary: color(
          p.text.primary,
          'Words.',
          by(
            ['07', '12'],
            night
              ? 'the ink hue at seed.night.inkL'
              : 'seed.color.ink; checked >= contrast.text on every ground'
          )
        ),
        quiet: color(
          p.text.quiet,
          'Large words only (24 px, or 18.66 px at 600): a receded word in a figure or a cloud, never a sentence.',
          by(
            ['28', '43'],
            'softest lightness of the ink reading >= contrast.large on every ground, tinted grounds included'
          )
        ),
        secondary: color(
          p.text.secondary,
          'Quieter words: meta lines, captions, placeholders, the optional mark. Still a word.',
          by(
            ['07', '12', '33', '43'],
            'softest lightness of the ink reading >= contrast.text on every ground, tinted grounds included'
          )
        ),
      },
      line: {
        strong: color(
          p.line.strong,
          "A field's edge, a meaningful mark, an icon that carries meaning. Never sets a word.",
          by(
            ['12', '43'],
            'softest lightness of the ink reading >= contrast.nonText on every ground'
          )
        ),
        subtle: color(
          p.line.subtle,
          'A divider between rows only: none under a heading, none after the last row.',
          by(['04'], 'softest lightness of the ink reading >= contrast.line on every surface')
        ),
      },
      action: Object.fromEntries(ROLES.map((r) => [r, roleTree(s, p, r)])),
    },
  };
};

/** The colours both modes share, after the data colours: focus, link, scrim, outline. */
const commonTailTree = (s: Seed, p: Palette): Tree => {
  const night = p.theme === 'dark';
  return {
    color: {
      focus: color(
        p.focus,
        'The focus ring: >= contrast.nonText on every surface (WCAG 2.4.13).',
        s.color.info
          ? by(
              ['03'],
              'seed.color.info, nearest lightness reading >= contrast.nonText on every surface'
            )
          : { reels: [], basis: 'standard', derived: '= color.action.primary.ink' }
      ),
      ...(p.link
        ? {
            link: color(
              p.link,
              'Links: words that go somewhere, in the info hue.',
              by(
                ['03', '43'],
                'seed.color.info, nearest lightness reading >= contrast.text on every ground, tinted grounds included'
              )
            ),
          }
        : {}),
      scrim: wash(
        p.scrim,
        'Dims what a modal covers: dialogs and modal sheets, not menus, popovers or toasts. Over a map the dim goes and the lift stays.',
        by(
          ['26'],
          night
            ? 'the well step at the least share at which a raised surface falls to the ground lightness'
            : 'the ink at the least share at which the dimmed page reads >= contrast.nonText against the top surface'
        )
      ),
      image: {
        outline: wash(
          p.outline,
          'A veil around a picture: black by day, white by night, at opacity.outline.',
          {
            reels: [],
            basis: 'house',
            source: 'Beneath surface-depth.md, imagery outline',
          }
        ),
      },
    },
  };
};

/** House mode: the derived categorical series and the good status. */
const seriesColorTree = (s: Seed, p: SeriesPalette, reach: SeriesOrder): Tree => ({
  color: {
    series: Object.fromEntries(
      p.series.map((x, i) => [
        String(i + 1),
        {
          mark: color(
            x.mark,
            SERIES_USE,
            by(
              ['39', '43'],
              `hue ${x.hue.toFixed(2)} outside every resolved role's reserve; ${x.tier} tier, ${x.beyond ? "past the band's contrast edge (no lightness of the band held)" : "in the theme's series band"}, reading >= contrast.nonText on every surface; slot ${i + 1} of the order that keeps neighbours ${reach.cvd.toFixed(2)} apart under protanopia and deuteranopia and ${reach.distinct.toFixed(2)} under normal vision, in both themes`
            )
          ),
          tint: wash(
            x.tint,
            'Behind a lit chip or row of this series.',
            by(['26'], 'mark at state.tint')
          ),
          fill: color(
            x.fill,
            'This series as a fill that carries words: a disc, a panel, a tab of its own colour.',
            by(
              ['17', '43'],
              `the mark's hue, moved along its lightness until the fill stands apart from every row surface (>= contrast.nonText) and ${lightestOf(s)}, else the ink, reads >= contrast.text on it`
            )
          ),
          on: color(
            x.on,
            'Words on this series fill.',
            by(['43'], `${lightestOf(s)} if it reads >= contrast.text on the fill, else the ink`)
          ),
        },
      ])
    ),
    status: {
      good: {
        mark: color(
          p.status.good.mark,
          'A good state, a rising score, as a mark: with its sign or label, never colour alone.',
          by(
            ['22', '43'],
            "seed.color.good, out of the roles' reserves, nearest lightness reading >= contrast.nonText on every surface"
          )
        ),
        ink: color(
          p.status.good.ink,
          'A good state, a rising score, as text.',
          by(
            ['22', '43'],
            'nearest lightness of good reading >= contrast.text on every ground, tinted grounds included'
          )
        ),
        tint: wash(
          p.status.good.tint,
          'Behind a lit row or chip in a good state.',
          by(['26'], 'mark at state.tint')
        ),
      },
    },
  },
});

/** How a family reads, in figures, for its provenance (§11.6: what the sheet does and does not promise). */
const familyReading = (s: Seed, p: FamilyPalette, f: FamilyInks): string => {
  if (p.theme === 'dark')
    return `by night the family reads in its bright band: ${ratio(contrast(f.bright, p.surface.ground))} on the night ground, ${ratio(
      leastContrast(
        f.bright,
        SURFACES.map((n) => p.surface[n])
      )
    )} on its least surface`;
  const { cell, raised, ground, well } = p.surface;
  const onWell = contrast(f.text, well);
  const large =
    onWell < s.contrast.text ? ' (under contrast.text: large text and marks there)' : '';
  return `reads ${ratio(contrast(f.text, cell))} on paper, ${ratio(contrast(f.text, raised))} on the raised surface, ${ratio(contrast(f.text, ground))} on the ground, ${ratio(onWell)} on the well${large}, ${ratio(contrast(f.text, f.tint))} on its own tint; carries white words at ${ratio(contrast(f.text, '#ffffff'))}`;
};

const bandRule = (f: FamilyInks, band: 'text' | 'bright', set: FamilySet): Provenance =>
  f.derived === band
    ? by(
        [],
        `the ${band === 'text' ? 'bright' : 'text'} band's chroma and hue at seed.series.bands.${band} (${set.bands[band]}), the chroma shrunk by 5% steps until the colour fits sRGB`
      )
    : owned(`seed.series.families.${f.name}.${band}`);

/**
 * Palette mode (§11.6): the owner's families and reference neutrals, and the deprecated series
 * slots as aliases onto the families, so a consumer of `color.series.<n>` keeps rendering until it
 * reads `color.family.*`. Each slot reports how it reads beside the next under a colour-vision
 * deficiency: reported, not gated (a chart where they touch names its marks in words).
 */
const familyColorTree = (s: Seed, set: FamilySet, p: FamilyPalette): Tree => {
  const night = p.theme === 'dark';
  const byName = new Map(p.families.map((f) => [f.name, f]));
  const doesOf = new Map(set.members.map((m) => [m.name, m.does]));
  const next = (i: number) => p.slots[i + 1];
  const apart = (a: Hex, b: Hex) =>
    `${deltaE(a, b).toFixed(2)} under normal vision, ${Math.min(...DEFICIENCIES.map((k) => deltaE(a, b, k))).toFixed(2)} under protanopia or deuteranopia`;
  return {
    color: {
      family: Object.fromEntries(
        p.families.map((f) => [
          f.name,
          {
            text: color(
              f.text,
              `${doesOf.get(f.name) ?? f.name} Words and marks of the family: its text band by day (words on paper, the raised surface and the ground; on the well large text and marks), its bright band by night (words on the night ground; on raised surfaces and tints large text and marks).`,
              night
                ? by([], `= color.family.${f.name}.bright; ${familyReading(s, p, f)}`)
                : { ...bandRule(f, 'text', set), reading: familyReading(s, p, f) }
            ),
            ...(night
              ? {}
              : {
                  bright: color(
                    f.bright,
                    `${doesOf.get(f.name) ?? f.name} On the night panel: the family's bright band.`,
                    bandRule(f, 'bright', set)
                  ),
                }),
            tint: color(
              f.tint,
              `${doesOf.get(f.name) ?? f.name} A ground of the family: a topic's or a chapter's panel. Opaque; promised on paper and white by day, on the night ground by night.`,
              by(
                ['26'],
                `color.family.${f.name}.${night ? 'bright' : 'text'} mixed into ${night ? 'the night ground' : 'paper'} at seed.series.tint (${set.tint}) in OKLab`
              )
            ),
          },
        ])
      ),
      ...(night
        ? {}
        : {
            neutral: Object.fromEntries(
              s.color.neutral.map((n) => [
                n.name,
                color(
                  n.hex,
                  `${n.does} A reference neutral for marks: never a solved ink.`,
                  owned(`seed.color.neutral.${n.name}`)
                ),
              ])
            ),
          }),
      series: Object.fromEntries(
        p.slots.map((x, i) => {
          const band = night ? 'bright' : 'text';
          const after = next(i);
          const neighbour = after
            ? `; beside slot ${after.slot} (${after.family}) it reads ${apart(x.fill, after.fill)} (reported, not gated: a chart where these touch names its marks in words)`
            : '';
          const rule = (k: string) => `= color.family.${x.family}.${k}${neighbour}`;
          const deprecated = `Deprecated: read color.family.${x.family}.* (series slot ${x.slot} answers for the ${x.family} family until its consumers move).`;
          const f = byName.get(x.family) as FamilyInks;
          return [
            String(x.slot),
            {
              mark: alias(
                `color.family.${x.family}.${band}`,
                `${deprecated} ${SERIES_USE}`,
                by(['39', '43'], rule(band))
              ),
              tint: alias(
                `color.family.${x.family}.tint`,
                `${deprecated} Behind a lit chip or row of this series.`,
                by(['26'], rule('tint'))
              ),
              fill: alias(
                `color.family.${x.family}.${band}`,
                `${deprecated} A fill of this series that carries words.`,
                by(['17', '43'], rule(band))
              ),
              on: color(
                x.on,
                `${deprecated} Words on this series fill.`,
                by(
                  ['43'],
                  `${lightestOf(s)} if it reads >= contrast.text on ${f.text}, else the ink: ${ratio(contrast(x.on, f.text))}`
                )
              ),
            },
          ];
        })
      ),
    },
  };
};

const px = (n: number) => dimension(n, 'px');

const shadowTree = (s: Seed, p: Palette): Tree => {
  const ladder = shadowLadder(s);
  const night = p.theme === 'dark';
  return {
    shadow: Object.fromEntries(
      HEIGHTS.map((h, n) => [
        h,
        token(
          'shadow',
          ladder[h].map((layer) => ({
            color: colorValue(p.shadowInk, night ? 0 : layer.alpha),
            offsetX: px(0),
            offsetY: px(layer.y),
            blur: px(layer.blur),
            spread: px(0),
          })),
          `Height ${n} (${h}): an edge layer and a lift layer in the ink's hue.${night ? ' Transparent by night: lightness tells height.' : ''}`,
          by(
            ['00', ...(night ? ['26'] : [])],
            'edge (seed.shadow.edge) + lift: y = lift.y * lift.ratio^n, blur = y * lift.blur, alpha = lift.alpha * lift.fall^n'
          )
        ),
      ])
    ),
  };
};

const spaceTree = (s: Seed): Tree => {
  const steps = Object.fromEntries(
    Array.from({ length: s.space.maxStep }, (_, i) => i + 1).map((n) => [
      String(n),
      token(
        'dimension',
        dimension(s.space.base * n, 'rem'),
        `${n} x the 4 px base.`,
        by(['25'], 'seed.space.base * step')
      ),
    ])
  );
  const roles = Object.entries(s.space.roles).reduce<Tree>((acc, [path, { step, does }]) => {
    const keys = path.split('.');
    const leaf = token(
      'dimension',
      `{space.${step}}`,
      does,
      by(['08', '12', '17', '25'], `space.${step}`)
    );
    const nested = keys.reduceRight<unknown>((inner, key) => ({ [key]: inner }), leaf) as Tree;
    return merge(acc, nested);
  }, {});
  return { space: merge(steps, roles) };
};

/**
 * Holders are concentric with the field they hold (reels 12, 29, 38): a card's radius is the
 * field's plus the card's padding (reel 12: 24 = 8 + 16), a tile's the field's plus its own.
 */
const radiusTree = (s: Seed): Tree => {
  const holder = (role: HolderPad, does: string) =>
    token(
      'dimension',
      dimension(s.radius.field + s.space.base * s.space.roles[role].step, 'rem'),
      does,
      by(['12', '29', '38'], `radius.field + space.${role}: a field inside is concentric`)
    );
  return {
    radius: {
      card: holder('pad.card', 'Cards.'),
      tile: holder('pad.tile', 'Tiles and plates: the outermost holder.'),
    },
  };
};

const typeTree = (s: Seed, levels: readonly TypeLevel[]): Tree => {
  const fluid = (size: FluidSize) => ({
    min: size.min,
    max: size.max,
    from: s.layout.fluidMin,
    to: s.layout.fluidMax,
    unit: 'rem',
  });
  const size = Object.fromEntries(
    levels.map((x) => [
      x.role,
      {
        ...token(
          'dimension',
          dimension(x.size.min, 'rem'),
          `${s.type.anchored ? `Type role ${x.role}` : `Type step ${x.step} (${x.role})`}. CSS is fluid between the endpoints; this value is the narrow endpoint.`,
          by(['17', '35', '41'], x.rule)
        ),
        $extensions: {
          [EXT]: {
            reels: ['17', '35', '41'],
            basis: 'derived',
            derived: x.rule,
            ...(x.step === null ? {} : { step: x.step }),
            ...(s.type.anchored
              ? { px: { narrow: remToPx(x.size.min), wide: remToPx(x.size.max) } }
              : {}),
            fluid: fluid(x.size),
          },
        },
      },
    ])
  );
  const own = (k: 'leading' | 'track', role: string) => s.type[k][role] !== undefined;
  const leading = Object.fromEntries([
    ...levels.map((x) => [
      x.role,
      token(
        'number',
        x.leading,
        `Line height of ${x.role}.`,
        own('leading', x.role)
          ? { reels: [], basis: 'product', derived: `seed.type.leading.${x.role}` }
          : {
              reels: [],
              basis: 'house',
              derived: x.heading
                ? 'leadingHeadingFrom → leadingHeadingTo across the heading steps'
                : 'seed.type.leadingText',
            }
      ),
    ]),
    [
      'control',
      token('number', s.type.leadingControl, 'Line height inside controls.', {
        reels: ['41'],
        basis: 'house',
        derived: 'seed.type.leadingControl',
      }),
    ],
  ]);
  const tracking = Object.fromEntries(
    levels.map((x) => [
      x.role,
      token(
        'number',
        x.tracking,
        `Letter spacing of ${x.role}, in em.`,
        own('track', x.role)
          ? { reels: [], basis: 'product', derived: `seed.type.track.${x.role}` }
          : {
              reels: [],
              basis: 'house',
              derived: x.heading
                ? 'trackingHeadingFrom → trackingHeadingTo across the heading steps'
                : 'reading roles 0',
            }
      ),
    ])
  );
  return {
    type: {
      size,
      leading,
      tracking,
      floor: token('dimension', dimension(s.type.floor, 'rem'), 'No role is set under this.', {
        reels: [],
        basis: 'house',
        derived: 'seed.type.floor',
        source: 'bento-lab type floor',
      }),
    },
  };
};

/**
 * The page's inline edge and content width, where the seed names the page (§11.6): one gutter
 * every section reads, fluid from gutterMin at the narrow endpoint to gutterMax at the wide one,
 * and the content the measure leaves inside the widest gutters.
 */
const pageTree = (s: Seed): Tree => {
  const page = s.layout.page;
  if (!page) return {};
  return {
    layout: {
      page: {
        gutter: {
          ...token(
            'dimension',
            dimension(page.gutterMin, 'rem'),
            'The inline edge of every section: fluid between gutterMin and gutterMax; this value is the narrow endpoint. No section sets a vw gutter of its own.',
            by([], 'layout.page.gutterMin → gutterMax across the fluid viewport')
          ),
          $extensions: {
            [EXT]: {
              reels: [],
              basis: 'derived',
              derived: 'layout.page.gutterMin → gutterMax across the fluid viewport',
              fluid: {
                min: page.gutterMin,
                max: page.gutterMax,
                from: s.layout.fluidMin,
                to: s.layout.fluidMax,
                unit: 'rem',
              },
            },
          },
        },
        content: token(
          'dimension',
          dimension(page.max - 2 * page.gutterMax, 'rem'),
          'The content inside the widest gutters: the page measure less both edges.',
          by([], 'layout.page.max - 2 * layout.page.gutterMax')
        ),
      },
    },
  };
};

const sizeTree = (s: Seed): Tree => ({
  size: {
    tapGap: token(
      'dimension',
      dimension(s.size.tap - s.size.dense, 'rem'),
      'Least gap between dense controls in a row: the total extent a dense control lacks of the tap.',
      by(['42'], 'size.tap - size.control.dense')
    ),
    tapGapEdge: token(
      'dimension',
      dimension((s.size.tap - s.size.dense) / 2, 'rem'),
      'Room a row of dense controls keeps past its end.',
      by(['42'], 'size.tapGap / 2')
    ),
    scrollFade: token(
      'dimension',
      dimension(s.size.tap / 2, 'rem'),
      'Edge fade of a sideways row, on the side with more to see.',
      by(['22'], 'size.tap / 2')
    ),
  },
  layout: {
    measure: {
      name: token(
        'number',
        s.layout.narrow / 2,
        'Least room, in characters, a cut name keeps.',
        by(['23', '41'], 'layout.measure.narrow / 2')
      ),
    },
  },
});

const motionTree = (): Tree => {
  const transition = (dur: string, does: string) =>
    token(
      'transition',
      {
        duration: `{motion.duration.${dur}}`,
        delay: duration(0),
        timingFunction: '{motion.ease.out}',
      },
      does,
      by(['40'], `motion.duration.${dur} on motion.ease.out`)
    );
  return {
    motion: {
      stagger: {
        cap: token(
          'duration',
          '{motion.duration.enter}',
          "Cap on a group item's start delay: min(i * step, cap); the group lands within two enters.",
          by(['40'], '= motion.duration.enter')
        ),
      },
    },
    transition: {
      control: transition('hover', 'Hover and small state changes.'),
      swap: transition('swap', "A control's answer."),
      enter: transition('enter', 'An arrival.'),
      exit: transition('exit', 'A leaving.'),
    },
  };
};

/**
 * Under reduced motion nothing moves: every duration in motion.duration goes to 0 (loops and
 * the spinner hold still; their words carry the wait), the stagger with them, and the press
 * shows by its layer. motion.loader is not movement and stays.
 */
const reducedTree = (authored: Tree): Tree => {
  const off = by(['40'], 'prefers-reduced-motion: movement off');
  const durations = tokensOf(authored)
    .filter(([path]) => path.startsWith('motion.duration.'))
    .map(([path]) => path.slice('motion.duration.'.length));
  return {
    motion: {
      duration: Object.fromEntries(
        durations.map((d) => [
          d,
          token('duration', duration(0), `Reduced motion: no movement (${d}).`, off),
        ])
      ),
      stagger: {
        step: token('duration', duration(0), 'Reduced motion: a group arrives together.', off),
      },
      press: {
        scale: token(
          'number',
          1,
          'Reduced motion: the press shows by motion.press.layer, not by sinking.',
          {
            ...off,
            reels: ['44'],
          }
        ),
      },
    },
  };
};

const header = (description: string): Tree => ({
  $schema: FORMAT_SCHEMA,
  $description: description,
});

const GENERATED =
  'Generated by `pnpm tokens` from uxy/seed.tokens.json. Do not edit: change the seed. Spec: docs/DESIGN_TOKENS.md.';

const resolverTree = (): Tree => ({
  $schema: RESOLVER_SCHEMA,
  version: '2025.10',
  name: 'Uxy house tokens',
  description: GENERATED,
  sets: { base: { sources: [{ $ref: FILES.tokens }] } },
  modifiers: {
    theme: {
      description: 'Light by day; dark: height by lightness (reel 26).',
      contexts: { light: [], dark: [{ $ref: FILES.dark }] },
      default: 'light',
    },
    motion: {
      description: 'Reduced: movement off; the loader delay and hold stay.',
      contexts: { full: [], reduced: [{ $ref: FILES.reduced }] },
      default: 'full',
    },
  },
  resolutionOrder: [
    { $ref: '#/sets/base' },
    { $ref: '#/modifiers/theme' },
    { $ref: '#/modifiers/motion' },
  ],
});

/** A house-mode palette with its series put in slot order. */
const inSlotOrder = (p: SeriesHuePalette, order: readonly number[]): SeriesPalette => ({
  ...p,
  series: order.map((i) => p.seriesByHue[i] as SeriesInks),
});

interface Themes {
  readonly light: Palette;
  readonly dark: Palette;
  readonly series: SeriesOrder | null;
}

/**
 * Both themes. House mode: and the one slot order they share, solved over both themes' marks at
 * once (docs/DESIGN_TOKENS.md §3, "series order"), each theme's series then put in it. Palette mode:
 * the families in the seed's order, no order to solve.
 */
const palettes = (seed: Seed): Result<Themes, readonly string[]> => {
  const light = palette(seed, 'light');
  const dark = palette(seed, 'dark');
  if (!light.ok || !dark.ok)
    return err([...(light.ok ? [] : light.error), ...(dark.ok ? [] : dark.error)]);
  const [l, d] = [light.value, dark.value];
  if (l.kind === 'families' || d.kind === 'families')
    return l.kind === 'families' && d.kind === 'families'
      ? ok({ light: l, dark: d, series: null })
      : err(['the two themes disagree on the palette mode']);
  const order = seriesOrder(
    seed,
    l.seriesByHue.map((x) => x.hue),
    l.seriesByHue.map((x) => x.mark),
    d.seriesByHue.map((x) => x.mark)
  );
  return order.ok
    ? ok({
        light: inSlotOrder(l, order.value.order),
        dark: inSlotOrder(d, order.value.order),
        series: order.value,
      })
    : err([order.error]);
};

/** A theme's colours: what both modes share, then the series and status (house) or the families (palette). */
const themeTrees = (seed: Seed, p: Palette, series: SeriesOrder | null): readonly Tree[] => {
  const night = p.theme === 'dark';
  const set = seed.series.families;
  const [head, tail] = [commonColorTree(seed, p), commonTailTree(seed, p)];
  if (p.kind === 'families' && set)
    return [head, familyColorTree(seed, set, p), tail, familyAliasTree(set, night)];
  return p.kind === 'series' && series
    ? [head, seriesColorTree(seed, p, series), tail, seriesAliasTree()]
    : [head, tail];
};

export const derive = (seedTree: Tree): Result<Derived, readonly string[]> =>
  chain(chain(readSeed(seedTree), distinctRoles), (seed) =>
    chain(palettes(seed), ({ light, dark, series }) => {
      const levels = typeLevels(seed);
      if (!levels.ok) return err([levels.error]);
      const authored = explicitTypes(omit(seedTree, ['seed', '$schema', '$description']));
      const tokens = merge(
        header(`Uxy house tokens: the complete set, light theme, full motion. ${GENERATED}`),
        authored,
        ...themeTrees(seed, light, series),
        shadowTree(seed, light),
        spaceTree(seed),
        radiusTree(seed),
        typeTree(seed, levels.value),
        sizeTree(seed),
        pageTree(seed),
        motionTree()
      );
      return ok({
        seed,
        light,
        dark,
        series,
        type: levels.value,
        files: {
          tokens,
          dark: merge(
            header(`Dark theme overrides. ${GENERATED}`),
            ...themeTrees(seed, dark, series),
            shadowTree(seed, dark)
          ),
          reduced: merge(header(`Reduced-motion overrides. ${GENERATED}`), reducedTree(authored)),
          resolver: resolverTree(),
        },
      });
    })
  );
