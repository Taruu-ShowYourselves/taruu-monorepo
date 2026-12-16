#!/usr/bin/env node
/**
 * The Uxy guard (docs/DESIGN_TOKENS.md §11.5): what a violation is, read over
 * the tree, and the writer of the ratchet's baseline.
 *
 *   pnpm --filter @sync/web uxy:baseline           rewrite uxy-baseline.json; refuses to add
 *   pnpm --filter @sync/web uxy:baseline --init    write it from the tree as it stands
 *
 * The reading is exported: src/styles/uxy-guard.test.ts holds the tree to the
 * baseline with it, and scripts/uxy-migrate.mjs (the codemod, §11.3) writes
 * what it flags and reports the rest. One reading, three callers.
 *
 * A violation is a reference to a legacy family, a raw length, time or colour,
 * or a bare number where the family is tokened. Its identity is
 * `selector | property | value`, the value being the offending piece of the
 * declaration, so a codemod that fixes part of a declaration only lowers the
 * baseline.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import ts from 'typescript';

/**
 * @typedef {'legacy' | 'length' | 'time' | 'colour' | 'number'} FindingKind
 * @typedef {{
 *   kind: FindingKind,
 *   value: string,
 *   start: number,
 *   end: number,
 *   name?: string,
 *   nameStart?: number,
 *   nameEnd?: number,
 *   fallback?: boolean,
 * }} Finding
 * @typedef {Finding & { file: string, selector: string, property: string, id: string }} Violation
 * @typedef {{ type: 'word' | 'string' | 'space' | 'div' | 'comment' | 'function', value: string, start: number, end: number, nodes?: ValueNode[] }} ValueNode
 * @typedef {Record<string, string[]>} Baseline
 * @typedef {{ enforced: boolean, include: string[], exempt: Record<string, string> }} ScopeData
 */

// ---- places ---------------------------------------------------------------

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(WEB_ROOT, '..', '..');
const SOURCE_ROOT = join(WEB_ROOT, 'src');
const requireFromWeb = createRequire(join(WEB_ROOT, 'package.json'));

/** A path as the baseline spells it: repository-relative, forward slashes. */
export const toRepoPath = (/** @type {string} */ absolute) =>
  relative(REPO_ROOT, absolute).split(sep).join('/');
export const fromRepoPath = (/** @type {string} */ repoPath) =>
  join(REPO_ROOT, ...repoPath.split('/'));
export const readRepoFile = (/** @type {string} */ repoPath) =>
  readFileSync(fromRepoPath(repoPath), 'utf8');

export const PATHS = Object.freeze({
  baseline: 'apps/web/src/styles/uxy-baseline.json',
  scope: 'apps/web/src/styles/uxy-scope.json',
  /** The legacy source: read for its definitions, never held to the guard. */
  legacy: 'apps/web/src/styles/tokens.css',
  /** The set globals.css imports, resolved through the same specifier. */
  uxy: toRepoPath(requireFromWeb.resolve('@sync/design-tokens/taruu/uxy.css')),
});

/** colorjs.io, from the design-tokens package that builds the set with it. */
const requireFromTokens = createRequire(requireFromWeb.resolve('@sync/design-tokens'));
/** @type {new (input: string) => { alpha: number, to(space: string): { coords: (number | null)[] }, deltaE(other: unknown, method: string): number, toString(options?: object): string }} */
export const Color = requireFromTokens('colorjs.io').default;

const sourceFiles = (/** @type {string} */ extension) =>
  readdirSync(SOURCE_ROOT, { recursive: true })
    .map(String)
    .filter((path) => path.endsWith(extension))
    .map((path) => toRepoPath(join(SOURCE_ROOT, path)))
    .sort();

/** Every stylesheet under apps/web/src but the legacy source. */
export const stylesheets = () => sourceFiles('.css').filter((path) => path !== PATHS.legacy);

// ---- the rules (data) -----------------------------------------------------

const UXY = '--uxy-';
/** Legacy families: a reference to one is a violation wherever it stands. */
const LEGACY_PREFIXES = Object.freeze([
  '--text-',
  '--space-',
  '--radius-',
  '--np-',
  '--font-',
  '--leading-',
  '--tracking-',
  '--shadow-',
  '--color-',
  '--ease-',
  '--duration-',
]);
/** The kit's family: legacy where a definition resolves to a length or a colour (§11.4). */
const ALIAS_PREFIX = '--bento-';
const ALIAS_KINDS = new Set(['length', 'colour']);

const LENGTH_UNITS = new Set(['px', 'rem', 'pt', 'pc', 'in', 'cm', 'mm', 'q']);
const TIME_UNITS = new Set(['ms', 's']);
/** Proportional, viewport and container units: never a raw length. */
const FREE_UNITS = new Set(
  ['%', 'fr', 'vmin', 'vmax', 'cqmin', 'cqmax'].concat(
    ['', 's', 'l', 'd'].flatMap((size) => ['w', 'h', 'i', 'b'].map((axis) => `${size}v${axis}`)),
    ['w', 'h', 'i', 'b'].map((axis) => `cq${axis}`),
    ['s', 'l', 'd'].flatMap((size) => [`${size}vmin`, `${size}vmax`])
  )
);
/** Families with a token for the bare number (font shorthand carries weight and leading). */
const NUMBER_FAMILIES = new Set([
  'font-weight',
  'line-height',
  'letter-spacing',
  'z-index',
  'font',
]);
/** A 1px hairline is a line, not a length. */
const HAIRLINE = /^(border|outline|box-shadow)/;
const OPACITY = /opacity$/;
/** Properties whose identifiers are names (fonts, animations, areas), never colours. */
const NAME_PROPERTIES =
  /^(font|font-family|animation|animation-name|transition|transition-property|will-change|grid-area|grid-template-areas|grid-template|grid-row|grid-column|grid-row-start|grid-row-end|grid-column-start|grid-column-end|view-transition-name|view-transition-class|container|container-name|counter-reset|counter-increment|counter-set|list-style|list-style-type|content|quotes|font-feature-settings|font-variation-settings|anchor-name|position-anchor)$/;
const COLOUR_KEYWORDS = new Set(['transparent', 'currentcolor', 'inherit']);
const COLOUR_FUNCTIONS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
]);
const CALC_FUNCTIONS = new Set([
  'calc',
  '-webkit-calc',
  'min',
  'max',
  'clamp',
  'round',
  'mod',
  'rem',
  'abs',
  'sign',
]);
/** Functions whose arguments are not values of the property (curves, steps, sources). */
const OPAQUE_FUNCTIONS = new Set([
  'url',
  'cubic-bezier',
  'steps',
  'linear',
  'attr',
  'format',
  'local',
  'counter',
  'counters',
  'image-set',
  'src',
]);
/** At-rules that only condition a rule; the selector names the rule itself. */
const CONDITIONAL_AT_RULES = new Set(['media', 'supports', 'container', 'layer']);

/** SVG presentation props held in the migrated scope's TSX. */
const PRESENTATION_PROPS = new Set(['fill', 'stroke', 'strokeWidth', 'fontSize', 'r']);
/** React keeps a number unitless on these; everywhere else a number is a length. */
const UNITLESS_PROPERTIES =
  /^(opacity|.+-opacity|z-index|font-weight|line-height|flex|flex-grow|flex-shrink|order|zoom|scale|aspect-ratio|column-count|grid-.+|tab-size|widows|orphans|animation-iteration-count|stroke-miterlimit)$/;

const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z%]*)$/i;
const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

// ---- values ---------------------------------------------------------------

const DELIMITER = /[\s,/()'"*]/;

/**
 * A CSS value as a tree of words, strings, dividers and functions, each with
 * its offsets in the text, so a reader can judge it and a writer can splice it.
 * @param {string} text
 * @returns {ValueNode[]}
 */
export function parseValue(text) {
  let at = 0;
  /** @returns {ValueNode} */
  const readString = () => {
    const start = at;
    const quote = text[at];
    at += 1;
    while (at < text.length && text[at] !== quote) at += text[at] === '\\' ? 2 : 1;
    at = Math.min(at + 1, text.length);
    return { type: 'string', value: text.slice(start, at), start, end: at };
  };
  const readUrlBody = () => {
    let quote = '';
    while (at < text.length && (quote || text[at] !== ')')) {
      if (quote && text[at] === quote) quote = '';
      else if (!quote && (text[at] === '"' || text[at] === "'")) quote = text[at];
      at += text[at] === '\\' ? 2 : 1;
    }
  };
  /** @param {boolean} nested @returns {ValueNode[]} */
  const readList = (nested) => {
    /** @type {ValueNode[]} */
    const nodes = [];
    while (at < text.length) {
      const start = at;
      const char = text[at];
      if (char === ')' && nested) return nodes;
      if (/\s/.test(char)) {
        while (at < text.length && /\s/.test(text[at])) at += 1;
        nodes.push({ type: 'space', value: text.slice(start, at), start, end: at });
      } else if (char === '/' && text[at + 1] === '*') {
        const close = text.indexOf('*/', at + 2);
        at = close < 0 ? text.length : close + 2;
        nodes.push({ type: 'comment', value: text.slice(start, at), start, end: at });
      } else if (char === '"' || char === "'") {
        nodes.push(readString());
      } else if (char === ',' || char === '/') {
        at += 1;
        nodes.push({ type: 'div', value: char, start, end: at });
      } else if (char === '*' || char === ')') {
        at += 1;
        nodes.push({ type: 'word', value: char, start, end: at });
      } else {
        while (at < text.length && !DELIMITER.test(text[at])) at += text[at] === '\\' ? 2 : 1;
        const word = text.slice(start, at);
        if (text[at] !== '(') {
          nodes.push({ type: 'word', value: word, start, end: at });
          continue;
        }
        at += 1;
        const inner = word.toLowerCase() === 'url' ? (readUrlBody(), []) : readList(true);
        at = Math.min(at + 1, text.length);
        nodes.push({ type: 'function', value: word, start, end: at, nodes: inner });
      }
    }
    return nodes;
  };
  return readList(false);
}

/** The text of a value with its whitespace and separators settled. */
export const normaliseValue = (/** @type {string} */ text) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s*,\s*/g, ', ')
    .trim();

/** @param {ValueNode[]} nodes */
const splitFallback = (nodes) => {
  const comma = nodes.findIndex((node) => node.type === 'div' && node.value === ',');
  return comma < 0
    ? { head: nodes, fallback: [] }
    : { head: nodes.slice(0, comma), fallback: nodes.slice(comma + 1) };
};

/** @param {ValueNode} node @returns {boolean} */
const holdsVar = (node) =>
  (node.nodes ?? []).some(
    (child) => (child.type === 'function' && child.value.toLowerCase() === 'var') || holdsVar(child)
  );

/** A `1<unit>` beside `*` in a calculation converts a number to a unit; it is no value of its own. */
const besideMultiply = (/** @type {ValueNode[]} */ nodes, /** @type {number} */ index) => {
  const neighbour = (/** @type {number} */ step) => {
    for (let at = index + step; at >= 0 && at < nodes.length; at += step) {
      if (nodes[at].type !== 'space' && nodes[at].type !== 'comment') return nodes[at];
    }
    return undefined;
  };
  return [neighbour(-1), neighbour(1)].some((node) => node?.type === 'word' && node.value === '*');
};

const namedColours = new Map();
/** A CSS named colour (CSS Color 4 §6.1), as colorjs.io parses it. */
export const isNamedColour = (/** @type {string} */ word) => {
  const name = word.toLowerCase();
  if (COLOUR_KEYWORDS.has(name) || !/^[a-z]+$/.test(name)) return false;
  if (!namedColours.has(name)) {
    try {
      namedColours.set(name, Boolean(new Color(name)));
    } catch {
      namedColours.set(name, false);
    }
  }
  return namedColours.get(name);
};

/** @param {string} property */
const contextOf = (property) => {
  const custom = property.startsWith('--');
  return {
    numberFamily: !custom && NUMBER_FAMILIES.has(property),
    hairline: !custom && HAIRLINE.test(property),
    opacity: !custom && OPACITY.test(property),
    names: !custom && NAME_PROPERTIES.test(property),
  };
};

/**
 * @param {string} word
 * @param {ReturnType<typeof contextOf>} context
 * @param {boolean} unitCarrier
 * @returns {FindingKind | null}
 */
const wordKind = (word, context, unitCarrier) => {
  if (HEX.test(word)) return 'colour';
  const number = NUMBER.exec(word);
  if (!number) return !context.names && isNamedColour(word) ? 'colour' : null;
  const amount = Math.abs(Number(number[1]));
  const unit = number[2].toLowerCase();
  if (amount === 0 || FREE_UNITS.has(unit) || context.opacity) return null;
  if (amount === 1 && (unit === '' || unitCarrier)) return null;
  const kind = TIME_UNITS.has(unit) ? 'time' : LENGTH_UNITS.has(unit) ? 'length' : null;
  if (context.numberFamily) return kind ?? (unit === '' ? 'number' : 'length');
  if (kind === 'length' && context.hairline && unit === 'px' && amount === 1) return null;
  return kind;
};

/**
 * The violations in one declaration's value.
 * @param {string} property  lower-case, or a custom property as written
 * @param {string} value
 * @param {(name: string) => boolean} isLegacy
 * @returns {Finding[]}
 */
export function inspectValue(property, value, isLegacy) {
  const context = contextOf(property);
  /** @type {Finding[]} */
  const findings = [];
  /** @param {ValueNode} node @param {FindingKind} kind */
  const literal = (node, kind) => {
    const text = normaliseValue(value.slice(node.start, node.end));
    findings.push({
      kind,
      value: kind === 'colour' ? text.toLowerCase() : text,
      start: node.start,
      end: node.end,
    });
  };
  /** @param {ValueNode[]} nodes @param {boolean} inCalc */
  const visit = (nodes, inCalc) =>
    nodes.forEach((node, index) => {
      if (node.type === 'function') visitFunction(node, inCalc);
      if (node.type !== 'word') return;
      const kind = wordKind(node.value, context, inCalc && besideMultiply(nodes, index));
      if (kind) literal(node, kind);
    });
  /** @param {ValueNode} node @param {boolean} inCalc */
  const visitFunction = (node, inCalc) => {
    const name = node.value.toLowerCase();
    const nodes = node.nodes ?? [];
    if (name === 'var') {
      const { head, fallback } = splitFallback(nodes);
      const reference = head.find((child) => child.type === 'word');
      if (reference && isLegacy(reference.value)) {
        findings.push({
          kind: 'legacy',
          value: reference.value,
          start: node.start,
          end: node.end,
          name: reference.value,
          nameStart: reference.start,
          nameEnd: reference.end,
          fallback: fallback.length > 0,
        });
      }
      visit(fallback, inCalc);
    } else if (COLOUR_FUNCTIONS.has(name) && !holdsVar(node)) {
      literal(node, 'colour');
    } else if (!OPAQUE_FUNCTIONS.has(name)) {
      visit(nodes, CALC_FUNCTIONS.has(name) || (name === '' && inCalc));
    }
  };
  visit(parseValue(value), false);
  return findings;
}

/** Every custom property a value names, fallbacks included. */
const referencesOf = (/** @type {string} */ value) => {
  /** @type {string[]} */
  const names = [];
  /** @param {ValueNode[]} nodes */
  const visit = (nodes) =>
    nodes.forEach((node) => {
      if (node.type !== 'function') return;
      const reference =
        node.value.toLowerCase() === 'var' && node.nodes?.find((child) => child.type === 'word');
      if (reference && reference.value.startsWith('--')) names.push(reference.value);
      visit(node.nodes ?? []);
    });
  visit(parseValue(value));
  return names;
};

// ---- the tree's definitions -------------------------------------------------

/**
 * Every custom property defined in these stylesheets, with each value it takes.
 * @param {string[]} files repository paths
 * @returns {Map<string, string[]>}
 */
export function definitionsOf(files) {
  /** @type {Map<string, string[]>} */
  const definitions = new Map();
  for (const file of files) {
    postcss.parse(readRepoFile(file), { from: file }).walkDecls((decl) => {
      if (decl.prop.startsWith('--'))
        definitions.set(decl.prop, [...(definitions.get(decl.prop) ?? []), decl.value]);
    });
  }
  return definitions;
}

/** The face variables next/font writes on <html> (§11.2): bindings, not legacy tokens. */
const fontFaceVariables = () =>
  new Set(
    sourceFiles('.tsx')
      .map(readRepoFile)
      .filter((source) => source.includes("'next/font/") || source.includes('"next/font/'))
      .flatMap((source) =>
        [...source.matchAll(/variable:\s*['"](--[\w-]+)['"]/g)].map((match) => match[1])
      )
  );

/**
 * Whether a name belongs to a legacy family. The kit's `--bento-*` names are
 * judged by what they resolve to: a length or a colour that does not come
 * from the Uxy set keeps the alias legacy.
 * @param {Map<string, string[]>} definitions
 * @param {Set<string>} faces
 */
function legacyPredicate(definitions, faces) {
  const never = () => false;
  /** @type {Map<string, Set<FindingKind>>} */
  const kinds = new Map();
  /** @param {string} name @param {Set<string>} seen @returns {Set<FindingKind>} */
  const kindsOf = (name, seen) => {
    if (name.startsWith(UXY) || seen.has(name)) return new Set();
    if (kinds.has(name)) return /** @type {Set<FindingKind>} */ (kinds.get(name));
    const within = new Set([...seen, name]);
    const values = definitions.get(name) ?? [];
    const found = new Set(
      values.flatMap((value) => [
        ...inspectValue('--', value, never).map((finding) => finding.kind),
        ...referencesOf(value).flatMap((reference) => [...kindsOf(reference, within)]),
      ])
    );
    kinds.set(name, found);
    return found;
  };
  return (/** @type {string} */ name) => {
    if (name.startsWith(UXY) || faces.has(name)) return false;
    if (LEGACY_PREFIXES.some((prefix) => name.startsWith(prefix))) return true;
    return (
      name.startsWith(ALIAS_PREFIX) &&
      [...kindsOf(name, new Set())].some((kind) => ALIAS_KINDS.has(kind))
    );
  };
}

// ---- reading a file ---------------------------------------------------------

const settle = (/** @type {string} */ text) => normaliseValue(text).replace(/\s*>\s*/g, ' > ');

/** The rule a declaration stands in, through its nesting; conditions are not part of it. */
const selectorOf = (/** @type {import('postcss').Declaration} */ decl) => {
  /** @type {string[]} */
  const parts = [];
  for (let node = decl.parent; node && node.type !== 'root'; node = node.parent) {
    if (node.type === 'rule')
      parts.unshift(settle(/** @type {import('postcss').Rule} */ (node).selector));
    if (node.type === 'atrule') {
      const rule = /** @type {import('postcss').AtRule} */ (node);
      if (!CONDITIONAL_AT_RULES.has(rule.name))
        parts.unshift(settle(`@${rule.name} ${rule.params}`));
    }
  }
  return parts.join(' ') || '(root)';
};

export const violationId = (
  /** @type {string} */ selector,
  /** @type {string} */ property,
  /** @type {string} */ value
) => `${selector} | ${property} | ${value}`;

const propertyOf = (/** @type {string} */ prop) =>
  prop.startsWith('--') ? prop : prop.toLowerCase();
const kebab = (/** @type {string} */ name) =>
  name.startsWith('--')
    ? name
    : name
        .replace(/^(Webkit|Moz|ms)(?=[A-Z])/, '-$1')
        .replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
        .toLowerCase();

/** @param {ts.Expression} expression @returns {ts.Expression} */
const unwrap = (expression) =>
  ts.isParenthesizedExpression(expression) ||
  ts.isAsExpression(expression) ||
  ts.isSatisfiesExpression(expression) ||
  ts.isNonNullExpression(expression) ||
  ts.isTypeAssertionExpression(expression)
    ? unwrap(expression.expression)
    : expression;

/**
 * The literal leaves of an attribute or style value; a data-driven expression has none.
 * @param {ts.Node | undefined} node
 * @returns {{ text: string, numeric: boolean }[]}
 */
const literalsOf = (node) => {
  if (!node) return [];
  if (ts.isJsxExpression(node)) return literalsOf(node.expression);
  const expression = ts.isExpression(node) ? unwrap(node) : node;
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return [{ text: expression.text, numeric: false }];
  }
  if (ts.isNumericLiteral(expression)) return [{ text: expression.text, numeric: true }];
  if (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expression.operand)
  ) {
    return [{ text: `-${expression.operand.text}`, numeric: true }];
  }
  if (ts.isConditionalExpression(expression))
    return [...literalsOf(expression.whenTrue), ...literalsOf(expression.whenFalse)];
  if (
    ts.isBinaryExpression(expression) &&
    [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(
      expression.operatorToken.kind
    )
  ) {
    return literalsOf(expression.right);
  }
  return [];
};

/** The guard over the tree's definitions: its legacy predicate and its readers of CSS and TSX. */
export function createGuard() {
  const definitions = definitionsOf([PATHS.legacy, ...stylesheets()]);
  const isLegacy = legacyPredicate(definitions, fontFaceVariables());
  const inspect = (/** @type {string} */ property, /** @type {string} */ value) =>
    inspectValue(property, value, isLegacy);

  /**
   * @param {string} file
   * @param {string} selector
   * @param {string} property
   * @param {Finding[]} findings
   * @returns {Violation[]}
   */
  const placed = (file, selector, property, findings) =>
    findings.map((finding) => ({
      ...finding,
      file,
      selector,
      property,
      id: violationId(selector, property, finding.value),
    }));

  /** @param {string} file @param {string} css @returns {Violation[]} */
  const scanCss = (file, css) => {
    /** @type {Violation[]} */
    const violations = [];
    postcss.parse(css, { from: file }).walkDecls((decl) => {
      const property = propertyOf(decl.prop);
      violations.push(...placed(file, selectorOf(decl), property, inspect(property, decl.value)));
    });
    return violations;
  };

  /**
   * A literal in a style object or a presentation prop. A number is a length
   * (React adds px; SVG reads user units) unless the property is unitless.
   * @param {string} property
   * @param {{ text: string, numeric: boolean }} literal
   * @returns {Finding[]}
   */
  const inspectLiteral = (property, literal) => {
    if (!literal.numeric || UNITLESS_PROPERTIES.test(property))
      return inspect(property, literal.text);
    const amount = Math.abs(Number(literal.text));
    return amount === 0 || amount === 1
      ? []
      : [{ kind: 'length', value: literal.text, start: 0, end: literal.text.length }];
  };

  /** @param {string} file @param {string} source @returns {Violation[]} */
  const scanTsx = (file, source) => {
    const sourceFile = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    /** @type {Violation[]} */
    const violations = [];
    /** @param {ts.JsxAttribute} attribute */
    const check = (attribute) => {
      const name = attribute.name.getText(sourceFile);
      const element = attribute.parent.parent;
      const selector = `<${element.tagName.getText(sourceFile)}>`;
      if (name === 'style') {
        const expression =
          attribute.initializer &&
          ts.isJsxExpression(attribute.initializer) &&
          attribute.initializer.expression;
        const object = expression && unwrap(expression);
        if (!object || !ts.isObjectLiteralExpression(object)) return;
        for (const member of object.properties) {
          if (!ts.isPropertyAssignment(member) || ts.isComputedPropertyName(member.name)) continue;
          const key =
            ts.isIdentifier(member.name) || ts.isStringLiteral(member.name) ? member.name.text : '';
          if (!key || key.startsWith('--')) continue;
          const property = kebab(key);
          for (const literal of literalsOf(member.initializer)) {
            violations.push(...placed(file, selector, property, inspectLiteral(property, literal)));
          }
        }
      } else if (PRESENTATION_PROPS.has(name)) {
        const property = kebab(name);
        for (const literal of literalsOf(attribute.initializer)) {
          violations.push(...placed(file, selector, property, inspectLiteral(property, literal)));
        }
      }
    };
    /** @param {ts.Node} node */
    const visit = (node) => {
      if (ts.isJsxAttribute(node)) check(node);
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    return violations;
  };

  return { definitions, isLegacy, inspect, scanCss, scanTsx };
}

// ---- scope and tree ---------------------------------------------------------

const globToRegExp = (/** @type {string} */ glob) =>
  new RegExp(
    `^${glob
      .split('**')
      .map((part) =>
        part
          .split('*')
          .map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
          .join('[^/]*')
      )
      .join('.*')}$`
  );

/** The migrated scope (uxy-scope.json): globs in, exempt files out by name. */
export function readScope() {
  /** @type {ScopeData} */
  const data = JSON.parse(readRepoFile(PATHS.scope));
  const patterns = data.include.map(globToRegExp);
  const exempt = new Set(Object.keys(data.exempt));
  return {
    enforced: data.enforced === true,
    includes: (/** @type {string} */ file) =>
      !exempt.has(file) && patterns.some((pattern) => pattern.test(file)),
  };
}

/**
 * The guard's reading of the tree: every stylesheet under src, and the
 * migrated scope's TSX, each with its violations.
 */
export function readUxyTree() {
  const guard = createGuard();
  const scope = readScope();
  const tsx = sourceFiles('.tsx').filter(scope.includes);
  /** @type {Map<string, Violation[]>} */
  const files = new Map([
    ...stylesheets().map(
      (file) => /** @type {const} */ ([file, guard.scanCss(file, readRepoFile(file))])
    ),
    ...tsx.map((file) => /** @type {const} */ ([file, guard.scanTsx(file, readRepoFile(file))])),
  ]);
  const scopeFiles = [...files.keys()].filter(scope.includes);
  return { guard, files, scope, scopeFiles };
}

// ---- the baseline -----------------------------------------------------------

/** @param {Map<string, Violation[]>} files @returns {Baseline} */
export const baselineOf = (files) =>
  Object.fromEntries(
    [...files.entries()]
      .filter(([, violations]) => violations.length > 0)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([file, violations]) => [file, violations.map((violation) => violation.id).sort()])
  );

/** @returns {Baseline} */
export const readBaseline = () => JSON.parse(readRepoFile(PATHS.baseline));

/** @param {Baseline} baseline */
export const formatBaseline = (baseline) => `${JSON.stringify(baseline, null, 2)}\n`;

/**
 * Identity, counted: what the tree holds that the baseline does not, and the
 * reverse. A duplicate id is a second violation.
 * @param {string[]} actual
 * @param {string[]} expected
 */
export function compareIds(actual, expected) {
  /** @param {string[]} ids */
  const tally = (ids) =>
    ids.reduce((counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1), new Map());
  /** @param {string[]} from @param {string[]} less */
  const minus = (from, less) => {
    const remaining = tally(less);
    return from.filter((id) => {
      const left = remaining.get(id) ?? 0;
      remaining.set(id, left - 1);
      return left <= 0;
    });
  };
  return { added: minus(actual, expected), gone: minus(expected, actual) };
}

const committedBaseline = () => {
  try {
    const text = execFileSync('git', ['show', `HEAD:${PATHS.baseline}`], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return /** @type {Baseline} */ (JSON.parse(text));
  } catch {
    return null;
  }
};

const count = (/** @type {Baseline} */ baseline) =>
  Object.values(baseline).reduce((sum, ids) => sum + ids.length, 0);

/** @param {string[]} args */
function main(args) {
  const init = args.includes('--init');
  const tree = readUxyTree();
  const current = baselineOf(tree.files);
  const committed = committedBaseline();
  if (!init) {
    if (!committed) {
      console.error(
        `uxy:baseline: no ${PATHS.baseline} at HEAD to hold additions against; pass --init to write the first one.`
      );
      return 1;
    }
    const additions = Object.entries(current).flatMap(([file, ids]) =>
      compareIds(ids, committed[file] ?? []).added.map((id) => `  ${file}: ${id}`)
    );
    if (additions.length > 0) {
      console.error(
        `uxy:baseline refuses ${additions.length} entr${additions.length === 1 ? 'y' : 'ies'} not in the committed baseline (the baseline only falls):\n${additions.join('\n')}\nUse a --uxy-* token (node scripts/uxy-migrate.mjs --suggest <file>).`
      );
      return 1;
    }
  }
  writeFileSync(fromRepoPath(PATHS.baseline), formatBaseline(current));
  const inScope = tree.scopeFiles.reduce((sum, file) => sum + (current[file]?.length ?? 0), 0);
  const before = committed ? ` (HEAD: ${count(committed)})` : '';
  console.log(
    `uxy:baseline wrote ${count(current)} entries in ${Object.keys(current).length} files${before}; the migrated scope holds ${inScope}.`
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
