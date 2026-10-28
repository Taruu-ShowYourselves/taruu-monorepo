/**
 * Keys in the file (docs/FIGMA_PRINT.md §3.3): every node, variable, style,
 * page and section the plugin writes carries its plan key in shared plugin
 * data, so a rebuild finds it again. A node without a key belongs to a
 * person and is never touched.
 */
import { SETTINGS } from './settings.mts';

/** The shared plugin data entries the plugin writes. */
export const ENTRY = {
  /** The plan key: a node's, a variable's, a style's, a section's. */
  key: 'key',
  /** The unit that printed the node: its route's key, or its component's. */
  unit: 'unit',
  /** What a keyed root is (KIND). */
  kind: 'kind',
  /** The kit part a node prints. */
  part: 'part',
  /** A unit root's plan hash, written once the unit printed clean. */
  hash: 'hash',
  /** A unit root's stamp of the components it instantiates, as printed. */
  deps: 'deps',
  /** A page's role, or a section's. */
  role: 'role',
  /** The print the file shows, on the document. */
  print: 'print',
  /** A component's kit export and source file. */
  source: 'source',
} as const;

export type Entry = (typeof ENTRY)[keyof typeof ENTRY];

/** What a keyed root is. */
export const KIND = {
  route: 'route',
  /** A component set, or a component with one variant. */
  component: 'component',
  /** A variant inside a component set. */
  variant: 'variant',
  section: 'section',
} as const;

export type Kind = (typeof KIND)[keyof typeof KIND];

type Holder = Pick<PluginDataMixin, 'getSharedPluginData' | 'setSharedPluginData'>;

export const read = (holder: Holder, entry: Entry): string => holder.getSharedPluginData(SETTINGS.namespace, entry);

export const write = (holder: Holder, entry: Entry, value: string): void => {
  if (holder.getSharedPluginData(SETTINGS.namespace, entry) !== value) holder.setSharedPluginData(SETTINGS.namespace, entry, value);
};

export const keyOf = (holder: Holder): string => read(holder, ENTRY.key);
export const isKeyed = (holder: Holder): boolean => keyOf(holder) !== '';

/** What a keyed node carries; an empty value clears its entry. */
export interface Mark {
  readonly key: string;
  readonly unit?: string;
  /** '' for a node that is no unit root, whatever the main it instantiates carries. */
  readonly kind?: Kind | '';
  readonly part?: string;
  readonly role?: string;
}

export function mark(holder: Holder, { key, unit, kind, part, role }: Mark): void {
  write(holder, ENTRY.key, key);
  if (unit !== undefined) write(holder, ENTRY.unit, unit);
  if (kind !== undefined) write(holder, ENTRY.kind, kind);
  if (part !== undefined) write(holder, ENTRY.part, part);
  if (role !== undefined) write(holder, ENTRY.role, role);
}

/** Every node under a root that carries an entry, at any depth, instance layers included. */
export const carrying = (root: ChildrenMixin, entry: Entry): SceneNode[] =>
  root.findAllWithCriteria({ sharedPluginData: { namespace: SETTINGS.namespace, keys: [entry] } });

/** The nodes under a root, and the root itself, that a unit printed. */
export function printedBy(root: SceneNode & ChildrenMixin, unit: string): readonly SceneNode[] {
  const own = read(root, ENTRY.unit) === unit ? [root] : [];
  return [...own, ...carrying(root, ENTRY.unit).filter((node) => read(node, ENTRY.unit) === unit)];
}
