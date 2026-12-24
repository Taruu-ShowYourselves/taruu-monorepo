/**
 * The Taruu product reproduces the owner's canvas token sheet (docs/DESIGN_TOKENS.md §11.6).
 * The sheet is committed as `uxy/taruu.canvas.css` and `.json` (provenance: `uxy/taruu.canvas.md`);
 * the product is what the web and the app read: `products/taruu/`. Every sheet token is mapped by
 * the spec's Names table, or named here as unmapped with the reason; a token the sheet adds fails
 * until it is classified. Authored colours and alias targets hold exactly; a derived colour to its
 * painted hex; a solved ink may depart from the sheet only where the sheet's hex would break the
 * ink's own gate; sizes to the sheet's 0.1 px at 1440 px and at 390 px, read from the CSS clamp.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrast, leastContrast, type Hex } from './color.ts';
import { CSS_PX_PER_REM } from './constants.ts';
import { derive } from './derive.ts';
import { merge, tokensOf, type Token, type Tree } from './dtcg.ts';
import type { Palette } from './palette.ts';
import { unwrap } from './result.ts';
import { roundDecimal } from './scale.ts';

const pkg = resolve(__dirname, '../..');
const text = (path: string): string => readFileSync(resolve(pkg, path), 'utf8');
const json = (path: string): Tree => JSON.parse(text(path)) as Tree;

// ---- the sheet ------------------------------------------------------------------------------

/** `--tr-<name>: <expr>;` of one CSS block, in order. */
const declarations = (block: string): ReadonlyMap<string, string> =>
  new Map(
    [...block.matchAll(/--tr-([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', m[2] ?? ''])
  );

const sheetCss = text('uxy/taruu.canvas.css');
const [baseBlock = '', phoneBlock = ''] = sheetCss.split(/\n\/\* The phone/);
const sheetExpr = declarations(baseBlock);
const sheetPhone = declarations(phoneBlock);

interface SheetToken {
  readonly name: string;
  readonly value: string;
}
const sheetJson = json('uxy/taruu.canvas.json') as {
  color: { tokens: readonly SheetToken[] };
  type: { tokens: readonly SheetToken[]; devices: readonly (SheetToken & { device: string })[] };
};
const strip = (name: string): string => name.replace(/^tr-/, '');
/** Each sheet token's resolved value (the sheet's own JSON): colours as hex, sizes in px at 1440. */
const sheetValue = new Map(
  [...sheetJson.color.tokens, ...sheetJson.type.tokens].map((t) => [strip(t.name), t.value])
);
const sheetPhoneValue = new Map(
  sheetJson.type.devices.filter((d) => d.device === 'mobile').map((t) => [strip(t.name), t.value])
);
const aliasOf = (expr: string): string | null =>
  /^var\(--tr-([a-z0-9-]+)\)$/.exec(expr)?.[1] ?? null;

// ---- the product ----------------------------------------------------------------------------

type Theme = 'light' | 'dark';
const files: Readonly<Record<Theme, Tree>> = {
  light: json('products/taruu/uxy.tokens.json'),
  dark: json('products/taruu/uxy.dark.tokens.json'),
};
const index = (tree: Tree) => new Map(tokensOf(tree).map(([p, t]) => [p, t as Token]));
const tokens = { light: index(files.light), dark: index(files.dark) };
/** A token as a theme reads it: the dark file over the complete light one. */
const tokenAt = (theme: Theme, path: string): Token | undefined =>
  (theme === 'dark' ? tokens.dark.get(path) : undefined) ?? tokens.light.get(path);
const targetOf = (t: Token): string | null =>
  typeof t.$value === 'string' && t.$value.startsWith('{') ? t.$value.slice(1, -1) : null;
const hexAt = (theme: Theme, path: string): Hex => {
  const t = tokenAt(theme, path);
  if (!t) throw new Error(`${theme} ${path}: no such token`);
  const to = targetOf(t);
  return to ? hexAt(theme, to) : ((t.$value as { hex: Hex }).hex ?? '');
};

const productCss = text('products/taruu/uxy.css');
const rootBlock = productCss.slice(productCss.indexOf(':root {'), productCss.indexOf('}'));
/** A length custom property of the light root, in px at a viewport width: a clamp() evaluated there. */
const pxAt = (variable: string, width: number): number => {
  const value = new RegExp(`${variable}: ([^;]+);`).exec(rootBlock)?.[1] ?? '';
  const rem = (s: string) => Number(s.replace('rem', '')) * CSS_PX_PER_REM;
  const fluid = /^clamp\(([\d.]+rem), ([-\d.]+rem) \+ ([-\d.]+)vw, ([\d.]+rem)\)$/.exec(value);
  if (!fluid) return rem(value);
  const [, lo = '', at = '', vw = '', hi = ''] = fluid;
  return Math.min(rem(hi), Math.max(rem(lo), rem(at) + (Number(vw) * width) / 100));
};

/** Both palettes as derive solves them: the grounds a solved ink's gate reads on. */
const taruu = unwrap(
  derive(merge(json('uxy/seed.tokens.json'), json('uxy/taruu.seed.json'))),
  'Taruu seed'
);
const palettes: Readonly<Record<Theme, Palette>> = { light: taruu.light, dark: taruu.dark };

// ---- the map (docs/DESIGN_TOKENS.md §11.6, Names) -------------------------------------------

/** Whether a colour holds a solved ink's own gate in a theme. */
type Gate = (hex: Hex, p: Palette) => boolean;
const c = taruu.seed.contrast;
const surfaces = (p: Palette) => Object.values(p.surface);
const rows = (p: Palette) => [p.surface.cell, p.surface.raised, p.surface.float, p.surface.top];
const GATES = {
  text: (hex, p) => leastContrast(hex, p.grounds) >= c.text,
  large: (hex, p) => leastContrast(hex, p.grounds) >= c.large,
  mark: (hex, p) => leastContrast(hex, surfaces(p)) >= c.nonText,
  line: (hex, p) => leastContrast(hex, rows(p)) >= c.line,
  fill: (hex, p) =>
    (contrast(hex, p.surface.raised) >= c.text || contrast(hex, p.text.primary) >= c.text) &&
    leastContrast(hex, rows(p)) >= c.nonText,
  words: (hex, p) => contrast(hex, p.action.primary.fill) >= c.text,
} satisfies Readonly<Record<string, Gate>>;

type Target =
  /**
   * The product token holds the sheet's colour exactly. Where the sheet aliases, the product
   * aliases too, to a token the sheet's target maps to (or is that token): never a frozen hex.
   */
  | { readonly kind: 'colour'; readonly theme: Theme; readonly path: string }
  /**
   * A solved ink: the sheet's colour exactly, unless the sheet's colour breaks the ink's gate;
   * then the departure is recorded here (`departsTo`) and reviewed when it moves.
   */
  | {
      readonly kind: 'solved';
      readonly theme: Theme;
      readonly path: string;
      readonly gate: keyof typeof GATES;
      readonly departsTo?: Hex;
    }
  /** A recorded departure from the sheet's alias: the product aliases exactly `to`. */
  | { readonly kind: 'pinned'; readonly theme: Theme; readonly path: string; readonly to: string }
  /** A length, to 0.1 px at 1440 px (the sheet's base) and at 390 px (its phone). */
  | { readonly kind: 'size'; readonly path: string }
  | { readonly kind: 'number'; readonly path: string };

interface Entry {
  readonly targets: readonly Target[];
  /** Why the sheet token has no product token of its own, or where the product departs from it. */
  readonly unmapped?: string;
}

const colour = (path: string, theme: Theme = 'light'): Target => ({ kind: 'colour', theme, path });
const solved = (
  path: string,
  gate: keyof typeof GATES,
  theme: Theme = 'light',
  departsTo?: Hex
): Target => ({ kind: 'solved', theme, path, gate, ...(departsTo ? { departsTo } : {}) });
const FAMILY_NAMES = [
  'red',
  'amber',
  'brown',
  'green',
  'vote',
  'teal',
  'blue',
  'purple',
  'magenta',
];
const TOPICS = [
  'security',
  'infra',
  'governance',
  'sanitation',
  'transport',
  'education',
  'greenery',
  'housing',
];
const SIZES: Readonly<Record<string, string>> = {
  micro: 'caption',
  small: 'small',
  label: 'label',
  body: 'body',
  strong: 'strong',
  lead: 'lead',
  title: 'subhead',
  subhead: 'heading',
  figure: 'figure',
  headline: 'title',
  display: 'display',
  mega: 'mega',
};
const CIVIC =
  "a civic table names the family (@sync/civic: chapter → family), not a token; its value is a product colour's";

const MAP: ReadonlyMap<string, Entry> = new Map<string, Entry>([
  ['ink', { targets: [colour('color.text.primary')] }],
  ['night', { targets: [colour('color.surface.ground', 'dark'), colour('color.neutral.night')] }],
  ['ink-2', { targets: [solved('color.text.secondary', 'text')] }],
  ['ink-3', { targets: [solved('color.text.quiet', 'large')] }],
  ['ink-4', { targets: [colour('color.neutral.ink-4')] }],
  ['line-strong', { targets: [colour('color.neutral.line-strong')] }],
  ['line', { targets: [colour('color.neutral.line')] }],
  ['stone', { targets: [colour('color.surface.well')] }],
  ['stone-2', { targets: [colour('color.surface.ground')] }],
  ['mist', { targets: [colour('color.neutral.mist'), colour('color.text.primary', 'dark')] }],
  ['paper', { targets: [colour('color.surface.cell')] }],
  ['white', { targets: [colour('color.surface.raised')] }],
  [
    'brand',
    {
      targets: [
        solved('color.action.primary.mark', 'mark'),
        solved('color.action.primary.fill', 'fill'),
      ],
    },
  ],
  [
    'info',
    {
      targets: [solved('color.focus', 'mark'), solved('color.link', 'text', 'light', '#114dd4')],
      unmapped: "a link is words: the sheet's info reads under 4.5:1 on the ground and the well",
    },
  ],
  ...FAMILY_NAMES.flatMap((f): [string, Entry][] => [
    [f, { targets: [colour(`color.family.${f}.text`)] }],
    [
      `${f}-bright`,
      { targets: [colour(`color.family.${f}.bright`), colour(`color.family.${f}.text`, 'dark')] },
    ],
  ]),
  ['for', { targets: [colour('color.vote.for.ink'), colour('color.vote.for.mark')] }],
  ['for-bright', { targets: [colour('color.vote.for.mark', 'dark')] }],
  ['against', { targets: [colour('color.vote.against.ink'), colour('color.vote.against.mark')] }],
  ['against-bright', { targets: [colour('color.vote.against.mark', 'dark')] }],
  ['abstain', { targets: [colour('color.vote.abstain.mark')] }],
  [
    'abstain-bright',
    {
      targets: [
        { kind: 'pinned', theme: 'dark', path: 'color.vote.abstain.mark', to: 'color.text.quiet' },
      ],
      unmapped:
        "by night an abstention's mark is the night's solved quiet ink (color.vote.abstain.mark → color.text.quiet, >= contrast.large on every dark ground), not the reference ink-4",
    },
  ],
  ['good', { targets: [colour('color.status.good.ink'), colour('color.status.good.mark')] }],
  ['bad', { targets: [colour('color.status.bad.ink'), colour('color.status.bad.mark')] }],
  ['mid', { targets: [colour('color.status.mid.ink'), colour('color.status.mid.mark')] }],
  ['brand-bright', { targets: [colour('color.family.red.bright')] }],
  ['on-brand', { targets: [solved('color.action.primary.on', 'words')] }],
  [
    'night-line',
    {
      targets: [solved('color.line.subtle', 'line', 'dark', '#4e4d4a')],
      unmapped: "the night's divider is solved to contrast.line on every night row surface",
    },
  ],
  ...TOPICS.flatMap((topic, i): [string, Entry][] => [
    [`topic-${topic}`, { targets: [colour(`color.series.${i + 1}.mark`)] }],
    [`topic-${topic}-tint`, { targets: [colour(`color.series.${i + 1}.tint`)] }],
  ]),
  ...[...sheetExpr.keys()]
    .filter((n) => n.startsWith('chapter-'))
    .map((n): [string, Entry] => [n, { targets: [], unmapped: CIVIC }]),
  ...Object.entries(SIZES).map(([sheet, role]): [string, Entry] => [
    `size-${sheet}`,
    { targets: [{ kind: 'size', path: `type.size.${role}` }] },
  ]),
  ['track-display', { targets: [{ kind: 'number', path: 'type.tracking.display' }] }],
  ['track-headline', { targets: [{ kind: 'number', path: 'type.tracking.title' }] }],
  ['leading-display', { targets: [{ kind: 'number', path: 'type.leading.display' }] }],
  ['leading-headline', { targets: [{ kind: 'number', path: 'type.leading.title' }] }],
  ['weight-heavy', { targets: [{ kind: 'number', path: 'font.weight.display' }] }],
  ['gutter', { targets: [{ kind: 'size', path: 'layout.page.gutter' }] }],
  [
    'content-max',
    {
      targets: [{ kind: 'number', path: 'layout.page.content' }],
      unmapped: "on a phone the sheet's 100%: the content fills the viewport inside the gutters",
    },
  ],
]);

/** The product paths a sheet token maps to: an alias to that sheet token must name one of them. */
const pathsOf = (name: string): readonly string[] =>
  (MAP.get(name)?.targets ?? []).flatMap((t) =>
    t.kind === 'colour' || t.kind === 'solved' ? [t.path] : []
  );

// ---- the contract ---------------------------------------------------------------------------

describe('the sheet reference', () => {
  it('its CSS and JSON name the same tokens', () => {
    expect([...sheetExpr.keys()].sort()).toEqual([...sheetValue.keys()].sort());
    expect([...sheetPhone.keys()].filter((n) => n !== 'content-max').sort()).toEqual(
      [...sheetPhoneValue.keys()].sort()
    );
  });

  it('every sheet token is mapped, or named unmapped with its reason', () => {
    const unknown = [...sheetExpr.keys(), ...sheetPhone.keys()].filter((n) => !MAP.has(n));
    expect(unknown).toEqual([]);
  });
});

type ColourTarget = Extract<Target, { theme: Theme }>;
const colourCases = [...MAP].flatMap(([name, entry]) =>
  entry.targets
    .filter((t): t is ColourTarget => 'theme' in t)
    .map((t) => [`${name} → ${t.theme} ${t.path}`, name, t] as const)
);
/** Whether a sheet token's own entry solves it: its value then is that entry's to hold. */
const isSolved = (name: string): boolean =>
  (MAP.get(name)?.targets ?? []).some((t) => t.kind === 'solved');

describe('colours', () => {
  it.each(colourCases)('%s', (_, name, target) => {
    const sheet = (sheetValue.get(name) ?? '').toLowerCase();
    const token = tokenAt(target.theme, target.path);
    expect(token, `${target.path} is missing`).toBeDefined();
    const productTarget = token ? targetOf(token) : null;
    if (target.kind === 'pinned') {
      expect(productTarget).toBe(target.to);
      return;
    }
    const painted = hexAt(target.theme, target.path);
    const sheetTarget = aliasOf(sheetExpr.get(name) ?? '');
    if (target.kind === 'colour') {
      if (sheetTarget) {
        // The sheet aliases: so does the product, to a token the sheet's target maps to.
        expect(pathsOf(sheetTarget)).toContain(productTarget ?? target.path);
        if (isSolved(sheetTarget)) return;
      }
      expect(painted).toBe(sheet);
      return;
    }
    const p = palettes[target.theme];
    expect(GATES[target.gate](painted, p), `${painted} breaks the ${target.gate} gate`).toBe(true);
    if (!target.departsTo) {
      expect(painted).toBe(sheet);
      return;
    }
    // A recorded departure: the sheet's colour breaks the gate, and the product lands where recorded.
    expect(GATES[target.gate](sheet, p), `${sheet} holds the gate: no departure`).toBe(false);
    expect(painted).toBe(target.departsTo);
  });

  it.each([...MAP].filter(([, e]) => e.unmapped === CIVIC).map(([name]) => name))(
    '%s: a chapter colour is a product colour',
    (name) => {
      const sheet = (sheetValue.get(name) ?? '').toLowerCase();
      const painted = new Set(
        [...tokens.light.keys()]
          .filter((p) => p.startsWith('color.') && tokens.light.get(p)?.$type === 'color')
          .map((p) => hexAt('light', p))
      );
      expect(painted.has(sheet), `${sheet} is no product colour`).toBe(true);
    }
  );
});

describe('type and layout', () => {
  const px = (v: string) => Number(v.replace('px', ''));
  const sizeCases = [...MAP].flatMap(([name, entry]) =>
    entry.targets.filter((t) => t.kind === 'size').map((t) => [name, t.path] as const)
  );

  it.each(sizeCases)('%s → %s at 1440 and at 390, to 0.1 px', (name, path) => {
    const variable = `--uxy-${path
      .replace(/\./g, '-')
      .replace(/([a-z])([A-Z])/g, '$1-$2')
      .toLowerCase()}`;
    expect(roundDecimal(pxAt(variable, 1440), 1)).toBe(px(sheetValue.get(name) ?? ''));
    expect(roundDecimal(pxAt(variable, 390), 1)).toBe(px(sheetPhoneValue.get(name) ?? ''));
  });

  it.each(
    [...MAP].flatMap(([name, entry]) =>
      entry.targets.filter((t) => t.kind === 'number').map((t) => [name, t.path] as const)
    )
  )('%s → %s', (name, path) => {
    const value = tokenAt('light', path)?.$value as number | { value: number; unit: string };
    const product =
      typeof value === 'number'
        ? value
        : value.unit === 'rem'
          ? value.value * CSS_PX_PER_REM
          : value.value;
    expect(product).toBe(Number.parseFloat(sheetValue.get(name) ?? ''));
  });
});

describe('letter spacing in CSS', () => {
  // The sheet writes tracking as em; the set carries a share, and CSS must read it as a length,
  // or `letter-spacing: var(...)` is dropped by the browser.
  const declared = (name: string): string | undefined =>
    new RegExp(`--uxy-type-tracking-${name}:\\s*([^;]+);`).exec(productCss)?.[1]?.trim();

  it("declares the sheet's headline and display tracking as em lengths", () => {
    expect(declared('title')).toBe(sheetExpr.get('track-headline'));
    expect(declared('display')).toBe(sheetExpr.get('track-display'));
  });

  it('declares an untracked role as a bare zero, and no role as a unitless share', () => {
    expect(declared('body')).toBe('0');
    const unitless = [...productCss.matchAll(/--uxy-type-tracking-[a-z]+:\s*(-?\d*\.?\d+);/g)]
      .map((m) => m[1])
      .filter((v) => v !== '0');
    expect(unitless).toEqual([]);
  });
});
