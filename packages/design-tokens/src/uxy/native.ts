/**
 * Terrazzo plugin: the resolved set as plain values for React Native, require()-able, one
 * complete set per resolver permutation (`light.full`, `dark.reduced`, …). Dimensions in px at
 * CSS_PX_PER_REM (dp on device; NativeWind's own rem is 14, so values never pass through it),
 * durations in ms, colours as #rrggbb(aa), shadows as RN 0.76+ boxShadow strings. A unit or a
 * colour it cannot convert stops the build.
 */
import type { Plugin, TokenNormalized } from '@terrazzo/parser';
import Color from 'colorjs.io';

import { paintedAlpha } from './color.ts';
import { CSS_PX_PER_REM } from './constants.ts';

type Native = number | string | readonly unknown[] | { readonly [k: string]: Native };

interface Dim {
  readonly value: number;
  readonly unit: string;
}

interface Col {
  readonly colorSpace?: string;
  readonly components?: ReadonlyArray<number | 'none'>;
  readonly alpha?: number;
  readonly hex?: string;
}

const fail = (id: string, why: string): never => {
  throw new Error(`uxy-native: ${id}: ${why}`);
};

const px = (id: string, d: Dim): number =>
  d.unit === 'rem'
    ? d.value * CSS_PX_PER_REM
    : d.unit === 'px'
      ? d.value
      : fail(id, `unit ${d.unit}`);

const ms = (id: string, d: Dim): number =>
  d.unit === 'ms' ? d.value : d.unit === 's' ? d.value * 1000 : fail(id, `unit ${d.unit}`);

/** DTCG colour space names that colorjs.io spells differently. */
const SPACES: Readonly<Record<string, string>> = { 'display-p3': 'p3' };

const hexOf = (id: string, c: Col): string => {
  const base =
    c.hex ??
    (c.colorSpace && c.components
      ? new Color(
          SPACES[c.colorSpace] ?? c.colorSpace,
          c.components.map((n) => (n === 'none' ? 0 : n)) as [number, number, number]
        )
          .toGamut({ space: 'srgb', method: 'css' })
          .to('srgb')
          .toString({ format: 'hex', collapse: false })
      : fail(id, 'a colour without hex or components'));
  const a = paintedAlpha(c.alpha ?? 1);
  return a >= 1
    ? base
    : `${base}${Math.round(a * 255)
        .toString(16)
        .padStart(2, '0')}`;
};

interface Layer {
  readonly color: Col;
  readonly offsetX: Dim;
  readonly offsetY: Dim;
  readonly blur: Dim;
  readonly spread: Dim;
}

const nativeOf = (t: TokenNormalized): Native => {
  const v = t.$value as unknown;
  switch (t.$type) {
    case 'dimension':
      return px(t.id, v as Dim);
    case 'duration':
      return ms(t.id, v as Dim);
    case 'color':
      return hexOf(t.id, v as Col);
    case 'shadow':
      return (v as readonly Layer[])
        .map((l) =>
          [l.offsetX, l.offsetY, l.blur, l.spread]
            .map((d) => `${px(t.id, d)}px`)
            .concat(hexOf(t.id, l.color))
            .join(' ')
        )
        .join(', ');
    case 'transition': {
      const tr = v as { duration: Dim; delay: Dim; timingFunction: readonly number[] };
      return {
        duration: ms(t.id, tr.duration),
        delay: ms(t.id, tr.delay),
        easing: tr.timingFunction,
      };
    }
    case 'number':
    case 'fontWeight':
    case 'fontFamily':
    case 'cubicBezier':
      return v as Native;
    default:
      return fail(t.id, `type ${t.$type}`);
  }
};

const nestInto = (root: Record<string, unknown>, path: readonly string[], value: unknown): void => {
  const leaf = path[path.length - 1] as string;
  const parent = path.slice(0, -1).reduce<Record<string, unknown>>((node, k) => {
    node[k] ??= {};
    return node[k] as Record<string, unknown>;
  }, root);
  parent[leaf] = value;
};

const nest = (tokens: Record<string, TokenNormalized>): Record<string, Native> => {
  const root: Record<string, unknown> = {};
  for (const [id, t] of Object.entries(tokens).sort(([a], [b]) => a.localeCompare(b))) {
    nestInto(root, id.split('.'), nativeOf(t));
  }
  return root as Record<string, Native>;
};

const IDENT = /^[A-Za-z_$][\w$]*$/;
const keyOf = (k: string): string => (IDENT.test(k) ? k : JSON.stringify(k));

const typeOf = (n: unknown, depth: number, named?: (v: unknown) => string | undefined): string => {
  const name = named?.(n);
  if (name) return name;
  if (typeof n === 'number') return 'number';
  if (typeof n === 'string') return 'string';
  if (Array.isArray(n)) return `readonly ${n.length > 0 ? typeOf(n[0], depth) : 'unknown'}[]`;
  const pad = '  '.repeat(depth);
  const body = Object.entries(n as Record<string, unknown>)
    .map(([k, v]) => `${pad}readonly ${keyOf(k)}: ${typeOf(v, depth + 1, named)};`)
    .join('\n');
  return `{\n${body}\n${'  '.repeat(depth - 1)}}`;
};

export interface NativeOptions {
  readonly filename?: string;
  /** Output path (dot-separated, e.g. `dark.reduced`) → resolver input. */
  readonly permutations: Readonly<Record<string, Record<string, string>>>;
}

export function nativePlugin({ filename = 'uxy.native.cjs', permutations }: NativeOptions): Plugin {
  return {
    name: 'uxy-native',
    build({ resolver, outputFile }) {
      const sets: Record<string, unknown> = {};
      const leaves = new Set<unknown>();
      for (const [path, input] of Object.entries(permutations)) {
        const set = nest(resolver.apply(input));
        leaves.add(set);
        nestInto(sets, path.split('.'), set);
      }
      const banner =
        '// Generated by `pnpm tokens` (Terrazzo, uxy-native). Do not edit. Spec: docs/DESIGN_TOKENS.md.\n';
      outputFile(
        filename,
        `${banner}'use strict';\nmodule.exports = ${JSON.stringify(sets, null, 2)};\n`
      );
      const first = [...leaves][0] ?? {};
      const outer = typeOf(sets, 1, (v) => (leaves.has(v) ? 'UxyNativeTokens' : undefined));
      outputFile(
        filename.replace(/\.cjs$/, '.d.cts'),
        `${banner}export interface UxyNativeTokens ${typeOf(first, 1)}\ndeclare const tokens: ${outer};\nexport = tokens;\n`
      );
    },
  };
}
