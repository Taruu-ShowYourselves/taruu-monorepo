/**
 * Seed → the generated token set: the complete light file, the dark and reduced-motion
 * overrides, and the DTCG resolver that joins them. Pure: same seed, same files.
 */
import type { Hex } from './color.ts';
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
import {
  palette,
  ROLES,
  SURFACES,
  type Palette,
  type Role,
  type Surface,
  type Wash,
} from './palette.ts';
import { chain, err, map, ok, type Result } from './result.ts';
import { fluidSize, isHeading, leadingOf, trackingOf } from './scale.ts';
import { distinctRoles } from './hue.ts';
import { readSeed, type HolderPad, type Seed } from './seed.ts';

export const FILES = {
  tokens: 'uxy.tokens.json',
  dark: 'uxy.dark.tokens.json',
  reduced: 'uxy.reduced.tokens.json',
  resolver: 'uxy.resolver.json',
} as const;

export interface Derived {
  readonly seed: Seed;
  readonly light: Palette;
  readonly dark: Palette;
  readonly files: Readonly<Record<keyof typeof FILES, Tree>>;
}

const by = (reels: readonly string[], derived: string): Provenance => ({
  reels,
  basis: 'derived',
  derived,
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

const colorTree = (p: Palette): Tree => {
  const night = p.theme === 'dark';
  const ladder = night
    ? `night ladder: ground at seed.night.groundL in the ink's hue; each height one equal OKLCH-lightness step (${(p.step ?? 0).toFixed(4)}) up, the least step at which every adjacent pair reads >= contrast.well`
    : 'day: ground = seed.color.ground; cell = raised = float = top = seed.color.paper (height told by shadow)';
  const surface = Object.fromEntries(
    SURFACES.map((name) => [
      name,
      color(
        p.surface[name],
        SURFACE_USE[name],
        by(['00', '26'], name === 'well' ? 'one contrast.well step under the ground' : ladder)
      ),
    ])
  );
  const role = (r: Role): Tree => {
    const inks = p.action[r];
    return {
      mark: color(
        inks.mark,
        `${ROLE_USE[r]} As a mark: charts, dots, rings.`,
        by(
          ['39', '43'],
          'nearest lightness of the seed reading >= contrast.nonText on every surface'
        )
      ),
      fill: color(
        inks.fill,
        `${ROLE_USE[r]} As a fill that carries words.`,
        by(
          ['17', '43'],
          'the seed, moved along its lightness until paper reads >= contrast.text on it; else the ink'
        )
      ),
      on: color(
        inks.on,
        'Words on the fill.',
        by(['43'], 'paper if it reads >= contrast.text on the fill, else the ink')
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
  return {
    color: {
      surface,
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
      action: Object.fromEntries(ROLES.map((r) => [r, role(r)])),
      focus: color(p.focus, 'The focus ring: >= contrast.nonText on every surface (WCAG 2.4.13).', {
        reels: [],
        basis: 'standard',
        derived: '= color.action.primary.ink',
      }),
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
          { reels: [], basis: 'house', source: 'Beneath surface-depth.md, imagery outline' }
        ),
      },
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

const typeTree = (s: Seed): Tree => {
  const size = Object.fromEntries(
    s.type.roles.map(([role, step]) => {
      const f = fluidSize(s, step);
      return [
        role,
        {
          ...token(
            'dimension',
            dimension(f.min, 'rem'),
            `Type step ${step} (${role}). CSS is fluid between the endpoints; this value is the narrow endpoint.`,
            by(
              ['17', '35', '41'],
              'base * ratio^step at each endpoint, never under seed.type.floor'
            )
          ),
          $extensions: {
            [EXT]: {
              reels: ['17', '35', '41'],
              basis: 'derived',
              derived: 'base * ratio^step at each endpoint, never under seed.type.floor',
              step,
              fluid: {
                min: f.min,
                max: f.max,
                from: s.layout.fluidMin,
                to: s.layout.fluidMax,
                unit: 'rem',
              },
            },
          },
        },
      ];
    })
  );
  const leading = Object.fromEntries([
    ...s.type.roles.map(([role, step]) => [
      role,
      token('number', leadingOf(s, step), `Line height of ${role}.`, {
        reels: [],
        basis: 'house',
        derived: !isHeading(s, step)
          ? 'seed.type.leadingText'
          : 'leadingHeadingFrom → leadingHeadingTo across the heading steps',
      }),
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
    s.type.roles.map(([role, step]) => [
      role,
      token('number', trackingOf(s, step), `Letter spacing of ${role}, in em.`, {
        reels: [],
        basis: 'house',
        derived: !isHeading(s, step)
          ? 'reading roles 0'
          : 'trackingHeadingFrom → trackingHeadingTo across the heading steps',
      }),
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

/** The seed tree (default seed merged with a product seed) → the generated set. */
const palettes = (seed: Seed): Result<{ light: Palette; dark: Palette }, readonly string[]> => {
  const light = palette(seed, 'light');
  const dark = palette(seed, 'dark');
  return light.ok && dark.ok
    ? ok({ light: light.value, dark: dark.value })
    : err([...(light.ok ? [] : light.error), ...(dark.ok ? [] : dark.error)]);
};

export const derive = (seedTree: Tree): Result<Derived, readonly string[]> =>
  chain(map(readSeed(seedTree), distinctRoles), (seed) =>
    map(palettes(seed), ({ light, dark }) => {
      const authored = explicitTypes(omit(seedTree, ['seed', '$schema', '$description']));
      const tokens = merge(
        header(`Uxy house tokens: the complete set, light theme, full motion. ${GENERATED}`),
        authored,
        colorTree(light),
        shadowTree(seed, light),
        spaceTree(seed),
        radiusTree(seed),
        typeTree(seed),
        sizeTree(seed),
        motionTree()
      );
      return {
        seed,
        light,
        dark,
        files: {
          tokens,
          dark: merge(
            header(`Dark theme overrides. ${GENERATED}`),
            colorTree(dark),
            shadowTree(seed, dark)
          ),
          reduced: merge(header(`Reduced-motion overrides. ${GENERATED}`), reducedTree(authored)),
          resolver: resolverTree(),
        },
      };
    })
  );
