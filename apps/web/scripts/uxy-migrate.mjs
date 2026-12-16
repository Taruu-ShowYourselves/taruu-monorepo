#!/usr/bin/env node
/**
 * The Uxy codemod (docs/DESIGN_TOKENS.md §11.3): moves a stylesheet onto the
 * Uxy set where the move is certain and reports the rest.
 *
 *   node scripts/uxy-migrate.mjs <files...> [--suggest] [--dry]
 *
 * Writes:
 * - a legacy reference named in uxy-map.json, by the family of its property;
 * - a space length equal to a Uxy space step: `--space-N`, and a raw N x 4px
 *   or N x 0.25rem in a spacing property, as `--uxy-space-N`; a whole multiple
 *   of the largest step as `calc(var(--uxy-space-16) * k)`;
 * - a rule's line-height, legacy or bare, as the leading of the type role its
 *   font-size names (`--uxy-type-size-R` gives `--uxy-type-leading-R`).
 * Refuses the rest: every violation the guard (scripts/uxy-baseline.mjs) still
 * reads in the result, with its reason. `--suggest` adds the two nearest tokens
 * of the property's family, never written: value alone cannot choose a role.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import {
  Color,
  PATHS,
  createGuard,
  definitionsOf,
  fromRepoPath,
  inspectValue,
  parseValue,
  readRepoFile,
  toRepoPath,
} from './uxy-baseline.mjs';

/**
 * @typedef {import('./uxy-baseline.mjs').Finding} Finding
 * @typedef {import('./uxy-baseline.mjs').Violation} Violation
 * @typedef {import('./uxy-baseline.mjs').ValueNode} ValueNode
 * @typedef {{ start: number, end: number, text: string }} Rewrite
 * @typedef {{ token: string, shown: string, distance: number }} Suggestion
 */

/** CSS pixels per rem at the root size the set is authored against (16 px, the UA default). */
const PX_PER_REM = 16;
const FAMILIES = new Set(['color', 'background', 'border', 'any']);
const SPACING = /^(margin|padding|inset)(-.+)?$|^(gap|row-gap|column-gap|top|right|bottom|left)$/;
const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)$/i;

// ---- the sets ---------------------------------------------------------------

const firstOf = (/** @type {Map<string, string[]>} */ definitions) =>
  new Map([...definitions].map(([name, values]) => [name, values[0]]));
const legacy = firstOf(definitionsOf([PATHS.legacy]));
const uxy = firstOf(definitionsOf([PATHS.uxy]));
const guard = createGuard();
const tree = firstOf(guard.definitions);

/** @type {Map<string, Record<string, string>>} */
const roleMap = new Map(
  Object.entries(
    JSON.parse(readFileSync(new URL('./uxy-map.json', import.meta.url), 'utf8'))
  ).filter(([name]) => name.startsWith('--'))
);

/** The map is a review of names that exist: a stale entry stops the codemod, never writes. */
const mapProblems = [...roleMap].flatMap(([name, roles]) => [
  ...(legacy.has(name) ? [] : [`${name} is not defined in ${PATHS.legacy}`]),
  ...Object.entries(roles).flatMap(([family, target]) => [
    ...(FAMILIES.has(family)
      ? []
      : [`${name}: "${family}" is not a family (${[...FAMILIES].join(', ')})`]),
    ...(uxy.has(target) ? [] : [`${name}: ${target} is not in ${PATHS.uxy}`]),
  ]),
]);
if (mapProblems.length > 0) throw new Error(`uxy-map.json:\n  ${mapProblems.join('\n  ')}`);

/** @param {string} word @returns {number | null} rem */
const remOf = (word) => {
  const match = NUMBER.exec(word.trim());
  if (!match) return null;
  const unit = match[2].toLowerCase();
  return unit === 'rem' ? Number(match[1]) : unit === 'px' ? Number(match[1]) / PX_PER_REM : null;
};

/** The space steps, by value: N for every `--uxy-space-N` the set defines. */
const steps = new Map(
  [...uxy]
    .map(([name, value]) => [Number(/^--uxy-space-(\d+)$/.exec(name)?.[1]), remOf(value)])
    .filter(([step, rem]) => Number.isInteger(step) && rem !== null)
    .map(([step, rem]) => [/** @type {number} */ (rem), /** @type {number} */ (step)])
);
const largestStep = Math.max(...steps.values());
const largestRem = Math.max(...steps.keys());

/** @param {number} rem @returns {string | null} */
const spaceExpression = (rem) => {
  const size = Math.abs(rem);
  const sign = rem < 0 ? ' * -1' : '';
  if (steps.has(size))
    return sign
      ? `calc(var(--uxy-space-${steps.get(size)})${sign})`
      : `var(--uxy-space-${steps.get(size)})`;
  const times = size / largestRem;
  return times > 1 && Number.isInteger(times)
    ? `calc(var(--uxy-space-${largestStep}) * ${rem < 0 ? -times : times})`
    : null;
};

/** @param {string} property */
const familyOf = (property) =>
  /^(color|fill|stroke)$/.test(property)
    ? 'color'
    : property.startsWith('background')
      ? 'background'
      : /^(border|outline)/.test(property)
        ? 'border'
        : 'any';

// ---- writing ----------------------------------------------------------------

/**
 * What is certain for one legacy reference.
 * @param {string} property
 * @param {Finding} finding
 * @returns {Rewrite | null}
 */
const rewriteReference = (property, finding) => {
  const name = /** @type {string} */ (finding.name);
  const at = {
    start: /** @type {number} */ (finding.nameStart),
    end: /** @type {number} */ (finding.nameEnd),
  };
  const roles = roleMap.get(name);
  const target = roles && (roles[familyOf(property)] ?? roles.any);
  if (target) return { ...at, text: target };
  if (!name.startsWith('--space-') || !legacy.has(name)) return null;
  const rem = remOf(/** @type {string} */ (legacy.get(name)));
  const expression = rem === null ? null : spaceExpression(rem);
  if (!expression) return null;
  if (expression.startsWith('var(')) return { ...at, text: expression.slice(4, -1) };
  return finding.fallback ? null : { start: finding.start, end: finding.end, text: expression };
};

/**
 * @param {string} property
 * @param {Finding} finding
 * @returns {Rewrite | null}
 */
const rewriteFinding = (property, finding) => {
  if (finding.kind === 'legacy') return rewriteReference(property, finding);
  if (finding.kind !== 'length' || !SPACING.test(property)) return null;
  const rem = remOf(finding.value);
  const expression = rem === null ? null : spaceExpression(rem);
  return expression ? { start: finding.start, end: finding.end, text: expression } : null;
};

/** @param {string} value @param {Rewrite[]} rewrites */
const splice = (value, rewrites) =>
  [...rewrites]
    .sort((a, b) => b.start - a.start)
    .reduce(
      (text, { start, end, text: put }) => text.slice(0, start) + put + text.slice(end),
      value
    );

const propertyOf = (/** @type {string} */ prop) =>
  prop.startsWith('--') ? prop : prop.toLowerCase();
/** A reference the codemod may move: legacy to the guard, or named by the map. */
const movable = (/** @type {string} */ name) => guard.isLegacy(name) || roleMap.has(name);

/**
 * A rule's line-height follows the type role its font-size names.
 * @param {import('postcss').Container} container
 * @returns {number} lines written
 */
const deriveLeading = (container) => {
  const decls = /** @type {import('postcss').Declaration[]} */ (
    container.nodes.filter((node) => node.type === 'decl')
  );
  const size = decls.filter((decl) => decl.prop.toLowerCase() === 'font-size').at(-1);
  const role = size && /^var\(\s*--uxy-type-size-([a-z]+)\s*\)$/.exec(size.value.trim())?.[1];
  const leading = role && `--uxy-type-leading-${role}`;
  if (!leading || !uxy.has(leading)) return 0;
  return decls
    .filter((decl) => decl.prop.toLowerCase() === 'line-height')
    .filter((decl) => {
      const findings = guard.inspect('line-height', decl.value);
      const [only] = findings;
      const whole =
        findings.length === 1 && only.start === 0 && only.end === decl.value.trim().length;
      const certain =
        whole &&
        (only.kind === 'number' || (only.kind === 'legacy' && only.name?.startsWith('--leading-')));
      if (certain) decl.value = `var(${leading})`;
      return certain;
    }).length;
};

/**
 * @param {string} file repository path
 * @param {string} css
 */
function migrateCss(file, css) {
  const root = postcss.parse(css, { from: file });
  let written = 0;
  root.walkDecls((decl) => {
    const property = propertyOf(decl.prop);
    const rewrites = inspectValue(property, decl.value, movable)
      .map((finding) => rewriteFinding(property, finding))
      .filter((rewrite) => rewrite !== null);
    if (rewrites.length === 0) return;
    decl.value = splice(decl.value, rewrites);
    written += rewrites.length;
  });
  /** @type {Set<import('postcss').Container>} */
  const containers = new Set();
  root.walkDecls((decl) => {
    if (decl.parent) containers.add(decl.parent);
  });
  written += [...containers].reduce((sum, container) => sum + deriveLeading(container), 0);
  const output = root.toString();
  return { output, written, remaining: guard.scanCss(file, output) };
}

// ---- refusing, and suggesting -------------------------------------------------

/** @param {Violation} violation */
const reasonOf = (violation) => {
  const { kind, property } = violation;
  if (kind === 'legacy') {
    const name = /** @type {string} */ (violation.name);
    const roles = roleMap.get(name);
    if (roles) return `uxy-map.json has no ${familyOf(property)} role for it`;
    if (name.startsWith('--leading-')) return 'no single font-size role in the rule to lead by';
    if (name.startsWith('--space-')) {
      const rem = remOf(legacy.get(name) ?? '');
      if (rem !== null && rem > largestRem)
        return `not a whole multiple of --uxy-space-${largestStep}`;
      return rem === null ? 'no length to step' : 'no Uxy space step equals it';
    }
    return 'not in uxy-map.json';
  }
  if (kind === 'length') return SPACING.test(property) ? 'not a Uxy space step' : 'a raw length';
  if (kind === 'number') return `a bare ${property}`;
  return `a raw ${kind}`;
};

/** A value with every reference replaced by its first definition, legacy, tree or Uxy. */
const substitute = (/** @type {string} */ value, depth = 0) => {
  if (depth > 8) return value;
  /** @type {ValueNode[]} */
  const vars = [];
  /** @param {ValueNode[]} nodes */
  const collect = (nodes) =>
    nodes.forEach((node) => {
      if (node.type !== 'function') return;
      if (node.value.toLowerCase() === 'var') vars.push(node);
      else collect(node.nodes ?? []);
    });
  collect(parseValue(value));
  return vars.reverse().reduce((text, node) => {
    const [reference, ...rest] = (node.nodes ?? []).filter((child) => child.type !== 'space');
    const fallback =
      rest[0]?.value === ',' ? value.slice(rest[1]?.start ?? node.end, node.end - 1) : null;
    const resolved =
      legacy.get(reference?.value ?? '') ??
      tree.get(reference?.value ?? '') ??
      uxy.get(reference?.value ?? '') ??
      fallback;
    return resolved === null || resolved === undefined
      ? text
      : text.slice(0, node.start) + substitute(resolved, depth + 1) + text.slice(node.end);
  }, value);
};

/** @param {number[]} points @returns {(x: number) => number} */
const bezier = ([x1, y1, x2, y2]) => {
  const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    let low = 0;
    let high = 1;
    for (let step = 0; step < 40; step += 1) {
      const mid = (low + high) / 2;
      if (at(x1, x2, mid) < x) low = mid;
      else high = mid;
    }
    return at(y1, y2, (low + high) / 2);
  };
};
const SAMPLES = Array.from({ length: 101 }, (_, index) => index / 100);
/** Largest gap in progress between two curves over the whole of time. */
const curveDistance = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
  const [f, g] = [bezier(a), bezier(b)];
  return Math.max(...SAMPLES.map((x) => Math.abs(f(x) - g(x))));
};

/**
 * A literal read as one quantity: a length or a type range (px), a time (ms), a
 * number, a curve, a colour, a shadow (its largest blur) or a font stack.
 * @param {string} text
 * @returns {{ type: string, amount?: number, low?: number, high?: number, points?: number[], colour?: any, families?: string[] }}
 */
const quantityOf = (text) => {
  const nodes = parseValue(text.trim()).filter(
    (node) => node.type !== 'space' && node.type !== 'comment'
  );
  const [node] = nodes;
  if (nodes.length === 1 && node.type === 'word') {
    const match = NUMBER.exec(node.value);
    const unit = match?.[2].toLowerCase();
    if (match && (unit === 'px' || unit === 'rem'))
      return {
        type: 'length',
        amount: Math.abs(/** @type {number} */ (remOf(node.value))) * PX_PER_REM,
      };
    if (match && (unit === 'ms' || unit === 's'))
      return { type: 'time', amount: Number(match[1]) * (unit === 's' ? 1000 : 1) };
    if (match && (unit === '' || unit === 'em'))
      return { type: 'number', amount: Number(match[1]) };
  }
  if (nodes.length === 1 && node.type === 'function') {
    const name = node.value.toLowerCase();
    const words = (node.nodes ?? []).filter((child) => child.type === 'word');
    if (name === 'cubic-bezier' && words.length === 4)
      return { type: 'ease', points: words.map((word) => Number(word.value)) };
    const ends = /** @type {number[]} */ (
      words.map((word) => remOf(word.value)).filter((rem) => rem !== null)
    );
    if (name === 'clamp' && ends.length >= 2)
      return {
        type: 'range',
        low: Math.min(...ends) * PX_PER_REM,
        high: Math.max(...ends) * PX_PER_REM,
      };
  }
  try {
    return { type: 'colour', colour: new Color(text.trim()) };
  } catch {
    const layers = text.split(/,(?![^(]*\))/);
    // A shadow layer's third length is its blur; a stack of names is a font.
    const blurs = layers.map(
      (layer) =>
        parseValue(layer)
          .filter((part) => part.type === 'word' && NUMBER.test(part.value))
          .map((part) => (remOf(part.value) ?? 0) * PX_PER_REM)[2] ?? 0
    );
    if (blurs.some((blur) => blur > 0)) return { type: 'shadow', amount: Math.max(...blurs) };
    return {
      type: 'font',
      families: layers.map((layer) =>
        layer
          .trim()
          .replace(/^['"]|['"]$/g, '')
          .toLowerCase()
      ),
    };
  }
};

/** @param {RegExp} pattern */
const tokensMatching = (pattern) =>
  [...uxy.keys()]
    .filter((name) => pattern.test(name))
    .map((name) => ({
      name,
      quantity: quantityOf(substitute(/** @type {string} */ (uxy.get(name)))),
    }));

/**
 * The family a quantity in this property is chosen from, and the distance in it.
 * @param {string} property
 * @param {ReturnType<typeof quantityOf>} quantity
 * @returns {{ pattern: RegExp, distance: (candidate: ReturnType<typeof quantityOf>) => number | null, unit: string } | null}
 */
const familyFor = (property, quantity) => {
  /** @param {RegExp} pattern @param {(candidate: any) => number | null} distance @param {string} unit */
  const family = (pattern, distance, unit) => ({ pattern, distance, unit });
  const amount = quantity.amount ?? 0;
  /** @param {any} candidate */
  const apart = (candidate) =>
    candidate.type === quantity.type ? Math.abs((candidate.amount ?? 0) - amount) : null;
  switch (quantity.type) {
    case 'colour':
      // OKLab distance with alpha as a fourth axis: a veil is not its ink.
      return family(
        /^--uxy-color-/,
        (candidate) =>
          candidate.type === 'colour'
            ? Math.hypot(
                quantity.colour.deltaE(candidate.colour, 'OK'),
                quantity.colour.alpha - candidate.colour.alpha
              )
            : null,
        'ΔEok'
      );
    case 'ease':
      return family(
        /^--uxy-motion-ease-/,
        (candidate) =>
          candidate.type === 'ease'
            ? curveDistance(/** @type {number[]} */ (quantity.points), candidate.points)
            : null,
        'Δy'
      );
    case 'time':
      return family(/^--uxy-motion-duration-/, apart, 'ms');
    case 'shadow':
      return family(/^--uxy-shadow-/, apart, 'px blur');
    case 'font':
      if (property !== 'font-family' && property !== 'font') return null;
      return family(
        /^--uxy-font-family-/,
        (candidate) => {
          const at = (candidate.families ?? []).indexOf(quantity.families?.[0]);
          return candidate.type === 'font' && at >= 0 ? at : null;
        },
        ''
      );
    case 'number':
      if (property === 'line-height') return family(/^--uxy-type-leading-/, apart, '');
      if (property === 'font-weight') return family(/^--uxy-font-weight-/, apart, '');
      if (property === 'z-index') return family(/^--uxy-z-/, apart, '');
      return property === 'letter-spacing' ? family(/^--uxy-type-tracking-/, apart, 'em') : null;
    case 'length':
      if (property === 'font-size') {
        return family(
          /^--uxy-type-size-/,
          (candidate) => {
            const [low, high] =
              candidate.type === 'range'
                ? [candidate.low, candidate.high]
                : [candidate.amount, candidate.amount];
            if (low === undefined) return null;
            return amount >= low && amount <= high
              ? 0
              : Math.min(Math.abs(Math.log(amount / low)), Math.abs(Math.log(amount / high)));
          },
          'log'
        );
      }
      if (property.includes('radius')) return family(/^--uxy-radius-/, apart, 'px');
      return family(
        SPACING.test(property) ? /^--uxy-space-\d+$/ : /^--uxy-(space-\d+|size-)/,
        apart,
        'px'
      );
    default:
      return null;
  }
};

/** @param {Violation} violation @returns {Suggestion[]} */
const suggest = (violation) => {
  const literal =
    violation.kind === 'legacy' ? substitute(`var(${violation.name})`) : violation.value;
  const family = familyFor(violation.property, quantityOf(literal));
  if (!family) return [];
  return tokensMatching(family.pattern)
    .map(({ name, quantity }) => ({ token: name, distance: family.distance(quantity) }))
    .filter((entry) => entry.distance !== null && Number.isFinite(entry.distance))
    .map((entry) => ({ token: entry.token, distance: /** @type {number} */ (entry.distance) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
    .map((entry) => ({
      ...entry,
      shown: `${entry.token} (Δ ${Number(entry.distance.toFixed(3))}${family.unit ? ` ${family.unit}` : ''})`,
    }));
};

// ---- the run ------------------------------------------------------------------

/** @param {string[]} args */
function main(args) {
  const flags = new Set(args.filter((arg) => arg.startsWith('--')));
  const files = args
    .filter((arg) => !arg.startsWith('--'))
    .map((arg) => toRepoPath(resolve(process.cwd(), arg)));
  if (files.length === 0) {
    console.error('usage: node scripts/uxy-migrate.mjs <files...> [--suggest] [--dry]');
    return 2;
  }
  const dry = flags.has('--dry');
  for (const file of files) {
    const source = readRepoFile(file);
    const result = file.endsWith('.css')
      ? migrateCss(file, source)
      : { output: source, written: 0, remaining: guard.scanTsx(file, source) };
    if (!dry && result.output !== source) writeFileSync(fromRepoPath(file), result.output);
    console.log(
      `${file}: written ${result.written}, refused ${result.remaining.length}${dry ? ' (dry run)' : ''}`
    );
    for (const violation of result.remaining) {
      const nearest = flags.has('--suggest') ? suggest(violation).map((entry) => entry.shown) : [];
      console.log(
        `  ${violation.id}  [${reasonOf(violation)}]${nearest.length > 0 ? `  ~ ${nearest.join(', ')}` : ''}`
      );
    }
  }
  return 0;
}

process.exitCode = main(process.argv.slice(2));
