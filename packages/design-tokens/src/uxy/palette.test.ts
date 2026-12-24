/**
 * Palette mode and anchored-type mode (docs/DESIGN_TOKENS.md §11.6): the owner's families taken as
 * given, the bands and tints the sheet's rules derive, the narrow hue leave, the meanings as
 * aliases, the anchored type scale, the page edge, and every seed error said by name. What the
 * Taruu product paints against the sheet itself is the contract test's
 * (taruu-canvas.contract.test.ts).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrast, leastContrast, oklchOf } from './color.ts';
import { derive, type Derived } from './derive.ts';
import { merge, tokensOf, type Token, type Tree } from './dtcg.ts';
import { familyBands, mixOklab, sheetLch, sheetPaint } from './family.ts';
import { hueDistance } from './hue.ts';
import { invariants } from './invariants.ts';
import { SURFACES } from './palette.ts';
import { FAMILIES, SERIES_SLOTS } from './policy.ts';
import { unwrap } from './result.ts';
import { roundDecimal } from './scale.ts';

const pkg = resolve(__dirname, '../..');
const read = (path: string): Tree => JSON.parse(readFileSync(resolve(pkg, path), 'utf8')) as Tree;
const houseSeed = read('uxy/seed.tokens.json');
const taruuSeed = read('uxy/taruu.seed.json');
const taruuTree = merge(houseSeed, taruuSeed);
const taruu = unwrap(derive(taruuTree), 'taruu seed');

/** A palette-mode set: both palettes carry the families. */
const familyMode = (d: Derived) => {
  const { light, dark } = d;
  if (light.kind !== 'families' || dark.kind !== 'families')
    throw new Error('a house-mode set has no families');
  return { ...d, light, dark };
};
const t = familyMode(taruu);

const valueAt = (tree: Tree, path: string): unknown => {
  const found = tokensOf(tree).find(([p]) => p === path);
  if (!found) throw new Error(`${path} missing`);
  return (found[1] as Token).$value;
};
const has = (tree: Tree, path: string): boolean => tokensOf(tree).some(([p]) => p === path);

/** The Taruu seed with `patch` merged over it, derived (the errors when it does not derive). */
const withPatch = (patch: Tree) => derive(merge(taruuTree, { seed: patch }));
const errorsOf = (patch: Tree): string => {
  const r = withPatch(patch);
  return r.ok ? invariants(r.value).join(' | ') : r.error.join(' | ');
};
const srgb = (hex: string) => ({
  $type: 'color',
  $value: {
    colorSpace: 'srgb',
    components: [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255),
    hex,
  },
  $description: 'test seed',
});

describe('the family names are one contract', () => {
  it('the Taruu seed lists exactly FAMILIES, in order', () => {
    const families = (taruuSeed as { seed: { series: { families: Tree } } }).seed.series.families;
    expect(Object.keys(families).filter((k) => !k.startsWith('$'))).toEqual([...FAMILIES]);
  });

  it('derive emits one family per name, in that order, in both themes', () => {
    expect(t.light.families.map((f) => f.name)).toEqual([...FAMILIES]);
    expect(t.dark.families.map((f) => f.name)).toEqual([...FAMILIES]);
  });
});

describe("the sheet's colour rules", () => {
  it('keeps every colour the owner gave exactly, and derives only a missing band', () => {
    const bands = { text: 0.49, bright: 0.68 };
    expect(familyBands({ text: '#c4250f', bright: '#ff5a45' }, bands)).toEqual({
      text: '#c4250f',
      bright: '#ff5a45',
      derived: null,
    });
    const vote = familyBands({ text: null, bright: '#19b07a' }, bands);
    expect(vote.bright).toBe('#19b07a');
    expect(vote.derived).toBe('text');
    expect(sheetLch(vote.text)[0]).toBeCloseTo(0.49, 2);
  });

  it('paints a band in the given colour’s hue, shrinking chroma in 5% steps until it fits sRGB', () => {
    // At L 0.49 and the bright vote's chroma the colour falls outside sRGB: the chroma shrinks.
    const [, c, h] = sheetLch('#19b07a');
    const painted = sheetLch(sheetPaint([0.49, c, h]));
    expect(painted[1]).toBeLessThan(c);
    expect(hueDistance(painted[2], h)).toBeLessThan(1);
    // In gamut it keeps the chroma.
    const [, c2, h2] = sheetLch('#2459b8');
    expect(sheetLch(sheetPaint([0.49, c2, h2]))[1]).toBeCloseTo(c2, 2);
  });

  it('mixes a tint in OKLab, opaque, between the family and its ground', () => {
    const tint = mixOklab('#c4250f', '#fdfdfc', 0.09);
    const [l] = sheetLch(tint);
    expect(l).toBeGreaterThan(sheetLch('#c4250f')[0]);
    expect(l).toBeLessThan(sheetLch('#fdfdfc')[0]);
    expect(mixOklab('#c4250f', '#fdfdfc', 0)).toBe('#fdfdfc');
    expect(mixOklab('#c4250f', '#fdfdfc', 1)).toBe('#c4250f');
  });

  it("rounds sizes as the sheet's generator does: an exact tie to the even digit", () => {
    expect(roundDecimal(12.25, 1)).toBe(12.2);
    expect(roundDecimal(12.75, 1)).toBe(12.8);
    expect(roundDecimal(28.8616, 1)).toBe(28.9);
    expect(roundDecimal(2.5, 0)).toBe(2);
    expect(roundDecimal(3.5, 0)).toBe(4);
  });
});

describe('palette mode holds its rules (F1-F5) and every house rule', () => {
  it('derives and holds every invariant', () => {
    expect(invariants(taruu)).toEqual([]);
  });

  it('F1 a family reads as text on every open surface, and large on the well', () => {
    const open = SURFACES.filter((n) => n !== 'well').map((n) => t.light.surface[n]);
    for (const f of t.light.families) {
      expect(leastContrast(f.text, open)).toBeGreaterThanOrEqual(taruu.seed.contrast.text);
      expect(contrast(f.text, t.light.surface.well)).toBeGreaterThanOrEqual(
        taruu.seed.contrast.large
      );
    }
    // The sheet's red is the one under 4.5:1 on stone: marks and large text there.
    const red = t.light.families.find((f) => f.name === 'red');
    expect(contrast(red?.text ?? '', t.light.surface.well)).toBeLessThan(taruu.seed.contrast.text);
  });

  it('F3 by night a family reads in its bright band, on the night ground', () => {
    for (const f of t.dark.families) {
      expect(f.text).toBe(f.bright);
      expect(contrast(f.bright, t.dark.surface.ground)).toBeGreaterThanOrEqual(
        taruu.seed.contrast.nonText
      );
    }
  });

  it('counts every family tint as a ground the inks are solved on, in both themes', () => {
    for (const p of [t.light, t.dark])
      for (const f of p.families) {
        expect(p.grounds).toContain(f.tint);
        expect(contrast(p.text.secondary, f.tint)).toBeGreaterThanOrEqual(taruu.seed.contrast.text);
      }
  });

  it('F4 refuses a family inside a role reserve without the leave, and a stale leave', () => {
    // Brown moved onto the accent's hue, with no leave.
    expect(errorsOf({ series: { families: { brown: { text: srgb('#c0401a') } } } })).toMatch(
      /family brown sits inside the accent's hue reserve without the owner's leave/
    );
    // Red's leave names danger: it may not sit by the accent on that leave.
    expect(
      errorsOf({
        series: {
          families: {
            red: { $extensions: { 'il.co.taruu.uxy': { shares: 'danger', source: 'test' } } },
          },
        },
      })
    ).toMatch(/family red sits inside the accent's hue reserve/);
    // A leave the family does not use.
    expect(
      errorsOf({
        series: {
          families: {
            blue: { $extensions: { 'il.co.taruu.uxy': { shares: 'accent', source: 'test' } } },
          },
        },
      })
    ).toMatch(/family blue shares the accent's hue but sits outside its reserve/);
  });

  it('keeps the actions apart: danger still moves out of the accent reserve', () => {
    const { accent, danger } = taruu.seed.color;
    expect(hueDistance(accent[2], danger[2])).toBeGreaterThanOrEqual(
      2 * taruu.seed.hue.reserve - 1e-9
    );
  });

  it('F1 refuses a text band that does not read on paper', () => {
    expect(errorsOf({ series: { families: { teal: { text: srgb('#58a99a') } } } })).toMatch(
      /family teal text on the open surfaces \(F1\)/
    );
  });

  it('F3 refuses a bright band that does not read by night, and F5 a slot fill that sinks into it', () => {
    const errors = errorsOf({ series: { families: { blue: { bright: srgb('#2b3a5a') } } } });
    expect(errors).toMatch(/dark family blue on the night ground \(F3\)/);
    expect(errors).toMatch(/dark series slot 2 fill apart from the row surfaces \(F5\)/);
  });
});

describe('the seed says what is wrong with a palette, by name', () => {
  it.each([
    [{ series: { families: { teal: { text: null } } } }, /seed\.series\.families\.teal\.text/],
    [
      {
        series: {
          families: { amber: { $extensions: { 'il.co.taruu.uxy': { shares: 'accent' } } } },
        },
      },
      /amber: shares accent without the owner's source/,
    ],
    [
      {
        series: {
          families: {
            amber: { $extensions: { 'il.co.taruu.uxy': { shares: 'good', source: 'x' } } },
          },
        },
      },
      /amber: shares good is not accent or danger/,
    ],
    [
      {
        series: {
          families: { amber: { slot: { $type: 'number', $value: 1, $description: 'x' } } },
        },
      },
      /slot 1 taken twice/,
    ],
    [
      {
        series: {
          families: { amber: { slot: { $type: 'number', $value: 9, $description: 'x' } } },
        },
      },
      /amber\.slot: 9 is not a series slot/,
    ],
    [{ series: { bands: { text: { $value: 0.7 } } } }, /text 0\.7 is not under bright 0\.68/],
    [
      {
        series: {
          families: {
            $extensions: { 'il.co.taruu.uxy': { meaning: { mid: 'grey' } } },
          },
        },
      },
      /meaning mid must name a family/,
    ],
    [
      {
        series: {
          families: {
            green: {
              text: {
                ...srgb('#286b25'),
                $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#286b25' },
              },
            },
          },
        },
      },
      /green\.text: components do not agree with #286b25/,
    ],
    [{ color: { neutral: { warm: srgb('#c4250f') } } }, /neutral\.warm: #c4250f carries a hue/],
  ])('%#', (patch, message) => {
    expect(errorsOf(patch as Tree)).toMatch(message);
  });

  it('a family with neither band is refused', () => {
    const tree = merge(houseSeed, taruuSeed) as {
      seed: { series: { families: Record<string, Tree> } };
    };
    const families = { ...tree.seed.series.families, grey: { $description: 'no colour' } };
    const r = derive({
      ...tree,
      seed: { ...tree.seed, series: { ...tree.seed.series, families } },
    });
    expect(r.ok ? [] : r.error.join(' ')).toMatch(
      /grey: a family gives its text band, its bright band or both/
    );
  });
});

describe('the emitted palette', () => {
  const light = taruu.files.tokens;
  const dark = taruu.files.dark;

  it('emits every family as text, bright and tint; by night its text and tint', () => {
    for (const name of FAMILIES) {
      for (const k of ['text', 'bright', 'tint'])
        expect(has(light, `color.family.${name}.${k}`)).toBe(true);
      expect(has(dark, `color.family.${name}.text`)).toBe(true);
      expect(has(dark, `color.family.${name}.tint`)).toBe(true);
    }
  });

  it('emits no derived series: each slot is an alias onto a family, in the topic order', () => {
    const topics = ['red', 'blue', 'purple', 'teal', 'amber', 'magenta', 'green', 'brown'];
    for (const slot of SERIES_SLOTS) {
      const family = topics[slot - 1];
      expect(valueAt(light, `color.series.${slot}.mark`)).toBe(`{color.family.${family}.text}`);
      expect(valueAt(light, `color.series.${slot}.tint`)).toBe(`{color.family.${family}.tint}`);
      expect(valueAt(dark, `color.series.${slot}.mark`)).toBe(`{color.family.${family}.bright}`);
      expect(valueAt(light, `color.series.${slot}.on`)).toMatchObject({ hex: '#ffffff' });
    }
    const described = tokensOf(light).find(([p]) => p === 'color.series.1.mark')?.[1] as Token;
    expect(described.$description).toMatch(/^Deprecated: read color\.family\.red\.\*/);
  });

  it('reports how neighbouring slots read under a colour-vision deficiency, not gated', () => {
    const prov = (tokensOf(light).find(([p]) => p === 'color.series.2.mark')?.[1] as Token)
      .$extensions?.['il.co.taruu.uxy'] as { derived: string };
    expect(prov.derived).toMatch(
      /beside slot 3 \(purple\) it reads [\d.]+ under normal vision, [\d.]+ under protanopia or deuteranopia/
    );
  });

  it('aliases the vote and the grades onto their families, redeclared in every theme', () => {
    const cases: ReadonlyArray<readonly [string, string, string]> = [
      ['color.vote.for.ink', '{color.family.vote.text}', '{color.family.vote.text}'],
      ['color.vote.for.mark', '{color.family.vote.text}', '{color.family.vote.bright}'],
      ['color.vote.against.tint', '{color.family.red.tint}', '{color.family.red.tint}'],
      ['color.vote.abstain.mark', '{color.text.quiet}', '{color.text.quiet}'],
      ['color.status.good.ink', '{color.vote.for.ink}', '{color.vote.for.ink}'],
      ['color.status.bad.mark', '{color.vote.against.mark}', '{color.vote.against.mark}'],
      ['color.status.mid.mark', '{color.family.amber.text}', '{color.family.amber.bright}'],
      ['color.status.neutral.ink', '{color.text.secondary}', '{color.text.secondary}'],
    ];
    for (const [path, day, night] of cases) {
      expect(valueAt(light, path)).toBe(day);
      expect(valueAt(dark, path)).toBe(night);
    }
  });

  it('takes the authored grounds, white raised cards and reference neutrals', () => {
    expect(t.light.surface).toMatchObject({
      ground: '#efede8',
      well: '#e4e2dd',
      cell: '#fdfdfc',
      raised: '#ffffff',
    });
    for (const n of ['ink-4', 'line', 'line-strong', 'mist', 'night'])
      expect(has(light, `color.neutral.${n}`)).toBe(true);
    expect(has(dark, 'color.neutral.night')).toBe(false);
  });

  it('focuses in the info hue and solves a link to read on every ground', () => {
    expect(t.light.focus).toBe('#2563eb');
    for (const p of [t.light, t.dark]) {
      expect(p.link).not.toBeNull();
      expect(leastContrast(p.link ?? '', p.grounds)).toBeGreaterThanOrEqual(
        taruu.seed.contrast.text
      );
      expect(hueDistance(oklchOf(p.link ?? '')[2], oklchOf('#2563eb')[2])).toBeLessThan(5);
    }
  });
});

describe('anchored type', () => {
  const at = (role: string) => taruu.type.find((x) => x.role === role);
  const px = (rem: number) => roundDecimal(rem * 16, 1);

  it('sets the anchors as given and fills between them on one ratio, each larger than the one before', () => {
    expect(taruu.type.map((x) => x.role)).toEqual([
      'caption',
      'small',
      'label',
      'body',
      'strong',
      'lead',
      'subhead',
      'heading',
      'figure',
      'title',
      'display',
      'mega',
    ]);
    expect(taruu.type.map((x) => px(x.size.max))).toEqual([
      12, 14, 15, 18, 21, 23.4, 28.9, 35.6, 43.9, 54.2, 66.8, 125.3,
    ]);
    expect(taruu.type.map((x) => px(x.size.min))).toEqual([
      12, 12.4, 13.3, 16, 18.7, 20.8, 25.7, 31.6, 39, 48.2, 59.4, 111.4,
    ]);
  });

  it("takes the owner's leading and tracking where named; the rule sets the rest", () => {
    expect(at('title')).toMatchObject({ leading: 1.05, tracking: -0.04, heading: true });
    expect(at('display')).toMatchObject({ leading: 1, tracking: -0.05, heading: true });
    expect(at('body')).toMatchObject({
      leading: taruu.seed.type.leadingText,
      tracking: 0,
      heading: false,
    });
    expect(at('subhead')?.leading).toBe(taruu.seed.type.leadingHeadingFrom);
    expect(at('mega')?.leading).toBe(taruu.seed.type.leadingHeadingTo);
  });

  it.each([
    [
      { type: { fill: { after: { $type: 'number', $value: 6, $description: 'x' } } } },
      /first and last levels must be anchors/,
    ],
    [
      { type: { fill: { body: { $type: 'number', $value: 0, $description: 'x' } } } },
      /fill: steps must rise in order|an anchor inside the fill/,
    ],
    [
      { type: { anchors: { small: { $value: { value: 20, unit: 'px' } } } } },
      /anchors: sizes must rise in order/,
    ],
    [
      { type: { leading: { hero: { $type: 'number', $value: 1, $description: 'x' } } } },
      /seed\.type\.leading\.hero: no such type role/,
    ],
  ])('refuses a scale that is not one: %#', (patch, message) => {
    expect(errorsOf(patch as Tree)).toMatch(message);
  });

  it('refuses a fill that runs from its upper anchor down', () => {
    const tree = structuredClone(taruuTree) as { seed: { type: { fill: Tree } } };
    const number = (v: number) => ({ $type: 'number', $value: v, $description: 'test' });
    tree.seed.type.fill = { display: number(0), subhead: number(1), lead: number(5) };
    const r = derive(tree as unknown as Tree);
    expect(r.ok ? [] : r.error.join(' ')).toMatch(/upper anchor must be larger than its lower one/);
  });
});

describe('the page edge', () => {
  it('one gutter for every section, fluid from the phone gutter to the widest, and the content inside', () => {
    const gutter = tokensOf(taruu.files.tokens).find(
      ([p]) => p === 'layout.page.gutter'
    )?.[1] as Token;
    const fluid = (gutter.$extensions?.['il.co.taruu.uxy'] as { fluid: Record<string, number> })
      .fluid;
    expect(fluid).toMatchObject({ min: 1.5, max: 5, from: 24.375, to: 90 });
    expect(valueAt(taruu.files.tokens, 'layout.page.content')).toEqual({ value: 80, unit: 'rem' });
  });

  it('the house names no page and gets no gutter', () => {
    const house = unwrap(derive(houseSeed), 'house');
    expect(has(house.files.tokens, 'layout.page.gutter')).toBe(false);
  });
});
