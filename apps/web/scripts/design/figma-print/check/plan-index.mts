/**
 * The plan as the check reads it (docs/FIGMA_PRINT.md §9): every node the
 * bundle names, flattened, with the unit that prints it and whether it shows
 * in the print the report was taken in.
 */
import type { FrameSpec, InstanceSpec, NodeSpec, PlanBundle, PrintName, PrintSwitch, TextSpec, VariableValue, VariantSpec, Visibility } from '../plan/schema.mts';

/** Shown, hidden, or not knowable from the plan (a binding to a variable it does not resolve). */
export type Shown = boolean | null;

export interface PlanEntry<Node extends NodeSpec = NodeSpec> {
  readonly node: Node;
  /** The unit that prints it: its route's key, or its component's. */
  readonly unit: string;
  /** Whether it shows in the report's print, its ancestors included. */
  readonly shown: Shown;
  /** It sits in a route frame (slot contents included), not in a main component. */
  readonly onRoute: boolean;
}

export interface PlanIndex {
  /** One entry per key, the first the plan names, in plan order. */
  readonly byKey: ReadonlyMap<string, PlanEntry>;
  /** Keys the plan names more than once. */
  readonly repeated: readonly string[];
  /** Route, component and variant keys that are no node's: a report may name them, and need not. */
  readonly structural: ReadonlySet<string>;
  /** Each variant, by its key. */
  readonly variants: ReadonlyMap<string, VariantSpec>;
}

/** Every variable's value: the design value it holds, and both values of the ones the print switch re-points. */
export interface Values {
  readonly held: ReadonlyMap<string, VariableValue>;
  readonly switched: ReadonlyMap<string, PrintSwitch>;
}

export const valuesOf = (bundle: PlanBundle): Values => ({
  held: new Map(bundle.collections.flatMap((collection) => collection.variables.map((variable) => [variable.key, variable.value] as const))),
  switched: new Map(bundle.prints.map((entry) => [entry.variable, entry] as const)),
});

/** A variable's value in one print, through its aliases; null when the chain breaks or loops. */
export function valueIn(values: Values, key: string, print: PrintName, seen: ReadonlySet<string> = new Set()): VariableValue | null {
  const value = seen.has(key) ? undefined : (values.switched.get(key)?.[print] ?? values.held.get(key));
  if (value === undefined) return null;
  return value.kind === 'alias' ? valueIn(values, value.key, print, new Set([...seen, key])) : value;
}

function shownBy(visible: Visibility | undefined, values: Values, print: PrintName): Shown {
  if (visible === undefined) return true;
  if (typeof visible === 'boolean') return visible;
  const value = valueIn(values, visible.variable, print);
  return value?.kind === 'boolean' ? value.value : null;
}

/** Three-valued and: hidden wins, then unknown. */
function and(a: Shown, b: Shown): Shown {
  if (a === false || b === false) return false;
  if (a === null || b === null) return null;
  return true;
}

/** A node's children in the plan: a frame's layers, or the content an instance's slots hold. */
export function childrenOf(node: NodeSpec): readonly NodeSpec[] {
  if (node.type === 'FRAME') return node.children;
  if (node.type === 'INSTANCE') return Object.values(node.slots ?? {}).flat();
  return [];
}

/** A node and everything under it, parents first. */
export const subtreeOf = (node: NodeSpec): readonly NodeSpec[] => [node, ...childrenOf(node).flatMap(subtreeOf)];

export const isTextEntry = (entry: PlanEntry): entry is PlanEntry<TextSpec> => entry.node.type === 'TEXT';
export const isFrameEntry = (entry: PlanEntry): entry is PlanEntry<FrameSpec> => entry.node.type === 'FRAME';
export const isInstanceEntry = (entry: PlanEntry): entry is PlanEntry<InstanceSpec> => entry.node.type === 'INSTANCE';

export function indexPlan(bundle: PlanBundle, print: PrintName): PlanIndex {
  const values = valuesOf(bundle);
  const byKey = new Map<string, PlanEntry>();
  const repeated = new Set<string>();
  const visit = (node: NodeSpec, unit: string, onRoute: boolean, above: Shown): void => {
    const shown = and(above, shownBy(node.visible, values, print));
    if (byKey.has(node.key)) repeated.add(node.key);
    else byKey.set(node.key, { node, unit, shown, onRoute });
    for (const child of childrenOf(node)) visit(child, unit, onRoute, shown);
  };
  for (const route of bundle.routes) visit(route.frame, route.key, true, true);
  for (const component of bundle.components) for (const variant of component.variants) visit(variant.root, component.key, false, true);
  const named = [...bundle.routes.map((route) => route.key), ...bundle.components.flatMap((component) => [component.key, ...component.variants.map((variant) => variant.key)])];
  return {
    byKey,
    repeated: [...repeated],
    structural: new Set(named.filter((key) => !byKey.has(key))),
    variants: new Map(bundle.components.flatMap((component) => component.variants.map((variant) => [variant.key, variant] as const))),
  };
}
