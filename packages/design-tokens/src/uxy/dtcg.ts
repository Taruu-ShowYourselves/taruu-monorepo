/**
 * W3C DTCG 2025.10 shapes, the builders derive writes with, and typed reads from a seed.
 * https://www.designtokens.org/tr/2025.10/format/
 */
import { componentsOf, paintedAlpha, type Hex, type Oklch } from './color.ts';
import { EXT } from './constants.ts';
import { err, ok, type Result } from './result.ts';

export { EXT };

export const FORMAT_SCHEMA = 'https://www.designtokens.org/schemas/2025.10/format.json';
export const RESOLVER_SCHEMA = 'https://www.designtokens.org/schemas/2025.10/resolver.json';

/** reel: a reel states it; standard: WCAG or a platform; house: a calibration the house chose; derived: computed by a rule from those. */
export type Basis = 'reel' | 'standard' | 'house' | 'derived';

export interface Provenance {
  readonly reels: readonly string[];
  readonly basis?: Basis;
  /** The rule that computes the value (docs/DESIGN_TOKENS.md §3). */
  readonly derived?: string;
  /** Where a house value comes from, when no reel states it. */
  readonly source?: string;
  readonly [key: string]: unknown;
}

export interface Token {
  readonly $type: string;
  readonly $value: unknown;
  readonly $description: string;
  readonly $extensions?: Readonly<Record<string, unknown>>;
}

export interface Tree {
  readonly [key: string]: unknown;
}

export type Unit = 'px' | 'rem';
export interface Dimension {
  readonly value: number;
  readonly unit: Unit;
}

const round = (n: number, places = 4): number => Math.round(n * 10 ** places) / 10 ** places;

export const token = (
  $type: string,
  $value: unknown,
  $description: string,
  provenance: Provenance
): Token => ({ $type, $value, $description, $extensions: { [EXT]: provenance } });

export const dimension = (value: number, unit: Unit): Dimension => ({ value: round(value), unit });
export const duration = (ms: number): { value: number; unit: 'ms' } => ({
  value: round(ms, 2),
  unit: 'ms',
});

export const colorValue = (hex: Hex, alpha = 1): Tree => ({
  colorSpace: 'srgb',
  components: componentsOf(hex),
  ...(alpha < 1 ? { alpha: round(paintedAlpha(alpha)) } : {}),
  hex,
});

export const isToken = (node: unknown): node is Token =>
  typeof node === 'object' && node !== null && '$value' in node;

const isTree = (node: unknown): node is Tree =>
  typeof node === 'object' && node !== null && !Array.isArray(node);

/** Later trees win; a token is replaced whole, never merged into (DTCG $extends semantics). */
export const merge = (...trees: readonly Tree[]): Tree =>
  trees.reduce<Tree>((acc, next) => {
    const out: Record<string, unknown> = { ...acc };
    for (const [key, value] of Object.entries(next)) {
      const prev = out[key];
      out[key] =
        isTree(prev) && isTree(value) && !isToken(prev) && !isToken(value)
          ? merge(prev, value)
          : value;
    }
    return out;
  }, {});

/**
 * Every token carries its $type, pushed down from the nearest group that declares one
 * (DTCG inheritance made explicit, so stricter tools read the same types).
 */
export const explicitTypes = (tree: Tree, inherited?: string): Tree =>
  Object.fromEntries(
    Object.entries(tree).map(([key, node]) => {
      if (key.startsWith('$') || !isTree(node)) return [key, node];
      if (isToken(node)) {
        return [
          key,
          node.$type || !inherited ? node : { $type: inherited, ...(node as Omit<Token, '$type'>) },
        ];
      }
      const own = typeof node.$type === 'string' ? node.$type : inherited;
      return [key, explicitTypes(node, own)];
    })
  );

/** The tree without the named top-level groups. */
export const omit = (tree: Tree, keys: readonly string[]): Tree =>
  Object.fromEntries(Object.entries(tree).filter(([k]) => !keys.includes(k)));

const nodeAt = (tree: Tree, path: string): Result<unknown> => {
  const node = path.split('.').reduce<unknown>((n, key) => (isTree(n) ? n[key] : undefined), tree);
  return node === undefined ? err(`${path}: missing`) : ok(node);
};

/** Whether `path` names anything: an optional input that is absent takes its default. */
export const hasPath = (tree: Tree, path: string): boolean => nodeAt(tree, path).ok;

const valueAt = (tree: Tree, path: string): Result<unknown> => {
  const node = nodeAt(tree, path);
  if (!node.ok) return node;
  return isToken(node.value) ? ok(node.value.$value) : err(`${path}: not a token`);
};

export const readNumber = (tree: Tree, path: string): Result<number> => {
  const v = valueAt(tree, path);
  if (!v.ok) return v;
  return typeof v.value === 'number' && Number.isFinite(v.value)
    ? ok(v.value)
    : err(`${path}: not a number`);
};

export const readDimension = (tree: Tree, path: string, unit: Unit): Result<number> => {
  const v = valueAt(tree, path);
  if (!v.ok) return v;
  const d = v.value as Partial<Dimension> | null;
  if (typeof d?.value !== 'number') return err(`${path}: not a dimension`);
  return d.unit === unit ? ok(d.value) : err(`${path}: expected ${unit}, found ${String(d.unit)}`);
};

export const readOklch = (tree: Tree, path: string): Result<Oklch> => {
  const v = valueAt(tree, path);
  if (!v.ok) return v;
  const c = v.value as { colorSpace?: unknown; components?: unknown } | null;
  const comps = c?.components;
  if (c?.colorSpace !== 'oklch' || !Array.isArray(comps) || comps.length !== 3) {
    return err(`${path}: seed colours are oklch with three components`);
  }
  return comps.every((n) => typeof n === 'number')
    ? ok([comps[0], comps[1], comps[2]] as unknown as Oklch)
    : err(`${path}: components must be numbers`);
};

/** Every token in a tree with its dotted path. */
export const tokensOf = (tree: Tree, prefix = ''): ReadonlyArray<readonly [string, Token]> =>
  Object.entries(tree).flatMap(([key, node]) => {
    if (key.startsWith('$')) return [];
    const path = prefix ? `${prefix}.${key}` : key;
    if (isToken(node)) return [[path, node] as const];
    return isTree(node) ? tokensOf(node, path) : [];
  });

export interface NumberEntry {
  readonly path: string;
  readonly value: number;
  readonly description: string;
}

/** Every number token under a group, in document order, with its path inside the group. */
export const readNumberGroup = (tree: Tree, path: string): Result<readonly NumberEntry[]> => {
  const node = nodeAt(tree, path);
  if (!node.ok) return node;
  if (!isTree(node.value) || isToken(node.value)) return err(`${path}: not a group`);
  const entries = tokensOf(node.value).map(([p, t]) => ({
    path: p,
    value: t.$value,
    description: t.$description,
  }));
  const bad = entries.filter((e) => typeof e.value !== 'number').map((e) => e.path);
  return bad.length > 0
    ? err(`${path}: ${bad.join(', ')} must be numbers`)
    : ok(entries as readonly NumberEntry[]);
};
