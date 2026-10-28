/**
 * Variables (docs/FIGMA_PRINT.md §6): the custom properties the measured
 * pages print through, as Figma variables, and the binder that ties each
 * measured value to the variable that holds it in both prints.
 *
 * A value binds to the first custom property in its authored chain whose
 * value on the stage equals the value measured on the element, in that print.
 * A property overridden in context (a spot tile recolouring its children)
 * therefore falls through to the token that really holds the colour there.
 */
import { color, hexOf } from './css.mts';
import type { RawBinding, RawPage } from './raw.mts';
import type { Bound, CollectionSpec, ColorRef, PrintName, PrintSwitch, Rgba, VariableScope, VariableSpec, VariableType, VariableValue, ViewportName } from './schema.mts';

const PRINTS: readonly PrintName[] = ['design', 'wire'];

type Kind = 'color' | 'float';
type Slot = `${PrintName}|${ViewportName}`;

interface Token {
  readonly name: string;
  readonly values: Partial<Record<Slot, string>>;
  /** How often each print's chains name another token right after this one. */
  readonly next: Record<PrintName, Map<string, number>>;
}

interface Use {
  readonly kind: Kind;
  readonly scopes: Set<VariableScope>;
}

/** A token a measured value binds to, and the share of the token's colour it shows. */
interface Resolved {
  readonly name: string;
  readonly tint: number;
}

/** The per-print facts of one bound property on one element. */
export interface Measured {
  readonly kind: Kind;
  readonly computed: Readonly<Record<PrintName, string>>;
  readonly binding: Readonly<Record<PrintName, RawBinding | undefined>>;
  readonly viewport: ViewportName;
  readonly scope: VariableScope;
  /** Names a print delta after the part that needed it. */
  readonly hint: string;
}

/** A custom property's Figma name: its first dash-separated word is the group (`--np-ink` is `np/ink`). */
export const tokenNameOf = (token: string): string => {
  const bare = token.replace(/^--/, '');
  const dash = bare.indexOf('-');
  return dash < 0 ? bare : `${bare.slice(0, dash)}/${bare.slice(dash + 1)}`;
};

const floatOf = (value: string): number | null => {
  if (!/^-?[\d.]+(px)?$/.test(value.trim())) return null;
  return Number.parseFloat(value);
};

const sameColor = (a: string, b: string): boolean => {
  const left = color(a);
  const right = color(b);
  return left !== null && right !== null && hexOf(left) === hexOf(right);
};
/**
 * The share of a token's colour a measured colour shows, when the code mixed
 * the token with transparency (`color-mix(in srgb, var(--ink) 12%, transparent)`):
 * the same colour at a fraction of its alpha. Null for any other colour.
 */
const tintOf = (token: string | undefined, measured: string): number | null => {
  const left = token === undefined ? null : color(token);
  const right = color(measured);
  if (!left || !right || hexOf([...left.slice(0, 3), 1] as unknown as Rgba) !== hexOf([...right.slice(0, 3), 1] as unknown as Rgba)) return null;
  if (right[3] <= 0 || right[3] >= left[3]) return null;
  return Math.round((right[3] / left[3]) * 1000) / 1000;
};

/** The scopes whose paints carry an opacity of their own, so a tinted token binds there. */
const TINTABLE: ReadonlySet<VariableScope> = new Set(['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR', 'TEXT_FILL']);

/** A value's top-level comma-separated arguments. */
function argumentsOf(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const character of value) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (character === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += character;
  }
  return [...parts, current.trim()];
}

/**
 * The share of its colour an authored `color-mix()` of a colour with
 * `transparent` shows: the colour's weight over both weights (an omitted one
 * is what the other leaves of 100%, both omitted are halves), times their sum
 * where it is under 100%. A paint opacity scales the token's own alpha the
 * same way. Any other way to lower the alpha, such as a relative colour with
 * a fixed alpha, does not, so it gives no share.
 */
export function mixShareOf(value: string): number | null {
  const mix = /^color-mix\(\s*in\s+[^,]+,(.*)\)$/is.exec(value.trim());
  if (!mix) return null;
  const parts = argumentsOf(mix[1]!);
  if (parts.length !== 2) return null;
  const split = (part: string): { readonly color: string; readonly weight: number | null } => {
    const weight = /(?:^|\s)(-?[\d.]+)%(?:\s|$)/.exec(part);
    return { color: part.replace(/(?:^|\s)-?[\d.]+%(?:\s|$)/, ' ').trim(), weight: weight ? Number(weight[1]) : null };
  };
  const [first, second] = parts.map(split) as [ReturnType<typeof split>, ReturnType<typeof split>];
  const clear = [first, second].findIndex((part) => /^transparent$/i.test(part.color));
  if (clear < 0 || /^transparent$/i.test([first, second][1 - clear]!.color)) return null;
  const weights = [first.weight, second.weight];
  const [a, b] = weights[0] === null && weights[1] === null ? [50, 50] : [weights[0] ?? 100 - weights[1]!, weights[1] ?? 100 - weights[0]!];
  const sum = a + b;
  if (!(sum > 0) || a < 0 || b < 0) return null;
  const own = clear === 0 ? b : a;
  return Math.round((own / sum) * Math.min(1, sum / 100) * 1000) / 1000;
}

const sameFloat = (a: string, b: string): boolean => {
  const left = floatOf(a);
  const right = floatOf(b);
  return left !== null && right !== null && Math.abs(left - right) < 0.01;
};

export class Variables {
  private readonly tokens = new Map<string, Token>();
  private readonly uses = new Map<string, Use>();
  private readonly deltas = new Map<string, { readonly key: string; readonly name: string; readonly kind: Kind; readonly design: VariableValue; readonly wire: VariableValue; readonly scopes: Set<VariableScope> }>();
  private readonly deltaNames = new Set<string>();

  /** Reads every page's stage tokens and the chains its elements authored. */
  constructor(pages: readonly RawPage[]) {
    for (const page of pages) {
      for (const print of PRINTS) {
        for (const [name, value] of Object.entries(page.prints[print].tokens)) {
          const token = this.token(name);
          token.values[`${print}|${page.viewport}`] ??= value;
        }
        const chains = (bind: Readonly<Record<string, RawBinding>> | undefined): void => {
          for (const binding of Object.values(bind ?? {})) {
            for (const chain of binding.chains) {
              for (let at = 0; at + 1 < chain.length; at += 1) {
                const next = this.token(chain[at]!).next[print];
                next.set(chain[at + 1]!, (next.get(chain[at + 1]!) ?? 0) + 1);
              }
            }
          }
        };
        for (const node of Object.values(page.prints[print].nodes)) chains(node.bind);
        for (const list of Object.values(page.prints[print].pseudo)) for (const pseudo of list) chains(pseudo.bind);
      }
    }
  }

  private token(name: string): Token {
    let token = this.tokens.get(name);
    if (!token) {
      token = { name, values: {}, next: { design: new Map(), wire: new Map() } };
      this.tokens.set(name, token);
    }
    return token;
  }

  private value(name: string, print: PrintName, viewport: ViewportName): string | undefined {
    return this.tokens.get(name)?.values[`${print}|${viewport}`];
  }

  /** True when the token holds different values at the two viewports, in either print. */
  private byViewport(name: string): boolean {
    return PRINTS.some((print) => {
      const wide = this.value(name, print, 'wide');
      const narrow = this.value(name, print, 'narrow');
      return wide !== undefined && narrow !== undefined && wide.trim() !== narrow.trim();
    });
  }

  /** The variable key that holds `name` at a viewport. */
  private keyOf(name: string, viewport: ViewportName): string {
    return this.byViewport(name) ? `${name}@${viewport}` : name;
  }

  private use(key: string, kind: Kind, scope: VariableScope): void {
    let use = this.uses.get(key);
    if (!use) {
      use = { kind, scopes: new Set() };
      this.uses.set(key, use);
    }
    use.scopes.add(scope);
  }

  /**
   * The token of a chain that holds the measured value in one print, and the
   * share of it the value shows: 1, or less where the code mixed the token
   * with transparency and the paint can carry that as its opacity.
   */
  private resolve(measured: Measured, print: PrintName): Resolved | null {
    const binding = measured.binding[print];
    const computed = measured.computed[print];
    if (!binding) return null;
    const same = measured.kind === 'color' ? sameColor : sameFloat;
    for (const chain of binding.chains) {
      for (const name of chain) {
        const value = this.value(name, print, measured.viewport);
        if (value !== undefined && same(value, computed)) return { name, tint: 1 };
      }
    }
    // A tint only where the code mixed the token with transparency, at the share the mix gives.
    const share = measured.kind === 'color' && TINTABLE.has(measured.scope) ? mixShareOf(binding.value) : null;
    if (share === null) return null;
    for (const chain of binding.chains) {
      for (const name of chain) {
        const tint = tintOf(this.value(name, print, measured.viewport), computed);
        if (tint !== null && Math.abs(tint - share) <= 0.01) return { name, tint };
      }
    }
    return null;
  }

  private literal(kind: Kind, value: string): VariableValue {
    return kind === 'color' ? { kind: 'color', rgba: color(value) ?? [0, 0, 0, 0] } : { kind: 'float', value: floatOf(value) ?? 0 };
  }

  /** The variable a measured value binds to and the share of it the value shows, or none when the code wrote a literal. */
  private bindKey(measured: Measured): Resolved | undefined {
    const design = this.resolve(measured, 'design');
    const wire = this.resolve(measured, 'wire');
    const same = measured.kind === 'color' ? sameColor : sameFloat;
    const printsAgree = same(measured.computed.design, measured.computed.wire);
    if (design && wire && design.name === wire.name && design.tint === wire.tint) {
      const key = this.keyOf(design.name, measured.viewport);
      this.use(key, measured.kind, measured.scope);
      return { name: key, tint: design.tint };
    }
    if (!design && !wire && printsAgree) return undefined;
    // A print switch aliases each print's token whole; a tinted one prints its value.
    const valueIn = (print: PrintName, token: Resolved | null): VariableValue => {
      if (!token || token.tint !== 1) return this.literal(measured.kind, measured.computed[print]);
      const key = this.keyOf(token.name, measured.viewport);
      this.use(key, measured.kind, measured.scope);
      return { kind: 'alias', key };
    };
    const left = valueIn('design', design);
    const right = valueIn('wire', wire);
    const id = `print:${JSON.stringify([left, right])}`;
    let delta = this.deltas.get(id);
    if (!delta) {
      let name = `print/${measured.hint}`;
      for (let suffix = 2; this.deltaNames.has(name); suffix += 1) name = `print/${measured.hint}-${suffix}`;
      this.deltaNames.add(name);
      delta = { key: id, name, kind: measured.kind, design: left, wire: right, scopes: new Set() };
      this.deltas.set(id, delta);
    }
    delta.scopes.add(measured.scope);
    return { name: delta.key, tint: 1 };
  }

  color(measured: Measured): ColorRef {
    const rgba: Rgba = color(measured.computed.design) ?? [0, 0, 0, 0];
    const bound = this.bindKey(measured);
    if (!bound) return { rgba };
    return bound.tint < 1 ? { rgba, variable: bound.name, tint: bound.tint } : { rgba, variable: bound.name };
  }

  float(measured: Measured): Bound {
    const value = floatOf(measured.computed.design) ?? 0;
    const bound = measured.binding.design || measured.binding.wire ? this.bindKey(measured) : undefined;
    return bound ? { value, variable: bound.name } : { value };
  }

  /** A print's own BOOLEAN or FLOAT: shown in one print, hidden in the other. */
  shownIn(print: PrintName, type: 'BOOLEAN' | 'FLOAT'): string {
    return `print:shown:${print}:${type}`;
  }

  /** The library: every used token and its alias targets, the print deltas, and the switch table. */
  build(): { readonly collections: CollectionSpec[]; readonly prints: PrintSwitch[] } {
    const wanted = new Map<string, { readonly name: string; readonly viewport: ViewportName | null }>();
    const parse = (key: string): { readonly name: string; readonly viewport: ViewportName | null } => {
      const [name, viewport] = key.split('@') as [string, ViewportName | undefined];
      return { name, viewport: viewport ?? null };
    };
    const queue = [...this.uses.keys()];
    const aliasOf = new Map<string, Partial<Record<PrintName, string>>>();
    while (queue.length > 0) {
      const key = queue.pop()!;
      if (wanted.has(key)) continue;
      const parsed = parse(key);
      wanted.set(key, parsed);
      const viewport = parsed.viewport ?? 'wide';
      const targets: Partial<Record<PrintName, string>> = {};
      for (const print of PRINTS) {
        const next = [...(this.tokens.get(parsed.name)?.next[print] ?? new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (!next) continue;
        const kind = this.uses.get(key)?.kind ?? 'color';
        const same = kind === 'color' ? sameColor : sameFloat;
        const mine = this.value(parsed.name, print, viewport);
        const theirs = this.value(next, print, viewport);
        if (mine !== undefined && theirs !== undefined && same(mine, theirs)) {
          const targetKey = this.keyOf(next, viewport);
          targets[print] = targetKey;
          if (!this.uses.has(targetKey)) this.uses.set(targetKey, { kind, scopes: new Set() });
          queue.push(targetKey);
        }
      }
      aliasOf.set(key, targets);
    }

    const press: VariableSpec[] = [];
    const bento: VariableSpec[] = [];
    const prints: PrintSwitch[] = [];
    for (const [key, { name, viewport }] of [...wanted.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const use = this.uses.get(key)!;
      const at = viewport ?? 'wide';
      const valueIn = (print: PrintName): VariableValue => {
        const target = aliasOf.get(key)?.[print];
        if (target) return { kind: 'alias', key: target };
        return this.literal(use.kind, this.value(name, print, at) ?? '');
      };
      const design = valueIn('design');
      const wire = valueIn('wire');
      const switches = JSON.stringify(design) !== JSON.stringify(wire);
      const spec: VariableSpec = {
        key,
        name: `${tokenNameOf(name)}${viewport ? `/${viewport}` : ''}`,
        type: use.kind === 'color' ? 'COLOR' : 'FLOAT',
        value: design,
        scopes: use.scopes.size > 0 ? [...use.scopes] : [],
        css: `var(${name})`,
      };
      if (switches) prints.push({ variable: key, design, wire });
      (design.kind === 'alias' || switches || use.scopes.size > 0 ? bento : press).push(spec);
    }
    for (const delta of this.deltas.values()) {
      bento.push({
        key: delta.key,
        name: delta.name,
        type: delta.kind === 'color' ? 'COLOR' : 'FLOAT',
        value: delta.design,
        scopes: [...delta.scopes],
        description: 'Takes a different token in each print.',
      });
      prints.push({ variable: delta.key, design: delta.design, wire: delta.wire });
    }
    const shown: VariableSpec[] = [];
    for (const print of PRINTS) {
      for (const type of ['BOOLEAN', 'FLOAT'] as const) {
        const key = this.shownIn(print, type);
        const on: VariableValue = type === 'BOOLEAN' ? { kind: 'boolean', value: true } : { kind: 'float', value: 1 };
        const off: VariableValue = type === 'BOOLEAN' ? { kind: 'boolean', value: false } : { kind: 'float', value: 0 };
        shown.push({
          key,
          name: `print/shown-in-${print}${type === 'FLOAT' ? '-opacity' : ''}`,
          type: type as VariableType,
          value: print === 'design' ? on : off,
          scopes: type === 'FLOAT' ? ['OPACITY'] : [],
          description: `A layer only the ${print} print shows.`,
        });
        prints.push({ variable: key, design: print === 'design' ? on : off, wire: print === 'wire' ? on : off });
      }
    }
    return {
      collections: [
        { key: 'press', name: 'Press', variables: press },
        { key: 'bento', name: 'Bento', variables: [...bento, ...shown] },
      ],
      prints,
    };
  }
}
