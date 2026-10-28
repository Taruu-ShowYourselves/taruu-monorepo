/**
 * The cascade reads of the measure stage (docs/FIGMA_PRINT.md §3.1): from a
 * DevTools matched-styles answer, the authored token chain behind each bound
 * value and the declared keywords the computed style resolves away. Pure, so
 * the rules are tested without a browser.
 */
import { BOUND_PROPS, INHERITED, INITIAL_KEYWORDS, KEYWORD_PROPS, KEYWORDS } from './config.mjs';

/**
 * Each axis's start and end sides by direction, in the horizontal writing
 * mode the site uses throughout (CSS Logical 1 §4): the block axis starts at
 * the top, and the inline axis at the right of a right-to-left box and at the
 * left of a left-to-right one.
 */
const AXES = {
  rtl: { block: ['top', 'bottom'], inline: ['right', 'left'] },
  ltr: { block: ['top', 'bottom'], inline: ['left', 'right'] },
};

/** The physical side of one logical edge (`inline`, `start`) in a box of `direction`. */
const sideOf = (axis, edge, direction) => AXES[direction][axis][edge === 'start' ? 0 : 1];

/** The physical property a logical one maps to: from right to left, `padding-inline-start` is `padding-right`, `inset-inline-start` is `right` and `border-start-end-radius` is `border-top-left-radius`. */
const physicalOf = (name, direction) =>
  name
    .replace(/^inset-(block|inline)-(start|end)$/, (_, axis, edge) => sideOf(axis, edge, direction))
    .replace(/^border-(start|end)-(start|end)-radius$/, (_, block, inline) => `border-${sideOf('block', block, direction)}-${sideOf('inline', inline, direction)}-radius`)
    .replace(/-(block|inline)-(start|end)(?=-|$)/, (_, axis, edge) => `-${sideOf(axis, edge, direction)}`);

/**
 * A logical table of config.mjs keyed by physical property for one direction:
 * each logical name becomes the physical one it maps to, each logical
 * candidate follows the physical longhand it cascades with (CSS Logical 1
 * §4), and every list ends with `all`, which sets any of them to a defaulting
 * keyword (CSS Cascade 5 §3.2).
 */
const physicalTable = (logical, direction) =>
  Object.fromEntries(
    Object.entries(logical).map(([name, candidates]) => [
      physicalOf(name, direction),
      [...candidates.flatMap((candidate) => [...new Set([physicalOf(candidate, direction), candidate])]), 'all'],
    ])
  );

/** The physical tables of both directions, derived once. */
const TABLES = Object.fromEntries(Object.keys(AXES).map((direction) => [direction, { bound: physicalTable(BOUND_PROPS, direction), keywords: physicalTable(KEYWORD_PROPS, direction) }]));

/** The value text of the declaration that wins `candidates` in one CSSStyle list, in cascade order. */
function winnerIn(styleList, candidates) {
  let normal = null;
  let important = null;
  for (const style of styleList) {
    for (const property of style.cssProperties ?? []) {
      if (!candidates.includes(property.name) || property.disabled || property.parsedOk === false) continue;
      if (property.value === '' && !property.text) continue;
      const hit = { name: property.name, value: property.value };
      if (property.important) important = hit;
      else normal = hit;
    }
  }
  return important ?? normal;
}

/** The style lists of one cascade context: presentational attributes, matched author rules, inline. */
const contextsOf = (match) => [
  [match.attributesStyle, ...(match.matchedCSSRules ?? []).filter((rule) => rule.rule.origin !== 'user-agent').map((rule) => rule.rule.style), match.inlineStyle].filter(Boolean),
  ...(match.inherited ?? []).map((entry) =>
    [...(entry.matchedCSSRules ?? []).filter((rule) => rule.rule.origin !== 'user-agent').map((rule) => rule.rule.style), entry.inlineStyle].filter(Boolean)
  ),
];

/** The `var()` names in a value, outermost first. */
const varsIn = (value) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);

/**
 * The explicit defaulting keywords (CSS Cascade 5 §7.3), each with whether it
 * hands a property its parent's value, given whether the property inherits.
 * `inherit` does for any property and `unset` for one that inherits; `initial`
 * and any other `unset` give the initial value, which no token authors.
 * `revert` and `revert-layer` roll the cascade back on the element itself, to
 * the user-agent origin or the layer below, which the matched styles do not
 * order reliably, so they bind nothing rather than read the parent.
 */
const DEFAULTING = new Map([
  ['inherit', () => true],
  ['unset', (inherited) => inherited],
  ['initial', () => false],
  ['revert', () => false],
  ['revert-layer', () => false],
]);

/**
 * Follows one custom property through the contexts it inherits from: the
 * chain of names it aliases, ending at the first declaration with no var().
 * A custom property inherits, so one declared `inherit` or `unset` takes its
 * parent's declaration.
 */
function chainOf(contexts, name, from = 0, seen = new Set()) {
  if (seen.has(name)) return [name];
  seen.add(name);
  for (let index = from; index < contexts.length; index += 1) {
    const hit = winnerIn(contexts[index], [name]);
    if (!hit || DEFAULTING.get(hit.value.trim().toLowerCase())?.(true)) continue;
    const [nextName] = varsIn(hit.value);
    return nextName ? [name, ...chainOf(contexts, nextName, index, seen)] : [name];
  }
  return [name];
}

/** Splits a value at its top-level `separator`s, outside any parentheses: a shorthand at its spaces, a radius at its slash. */
function partsOf(value, separator = ' ') {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const character of value.trim()) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (character === separator && depth === 0) {
      if (current) parts.push(current);
      current = '';
    } else current += character;
  }
  if (current) parts.push(current);
  return parts;
}

/** The shorthands that set the four physical sides, top, right, bottom and left in turn. */
const FOUR_SIDES = new Set(['padding', 'margin', 'inset', 'border-color', 'border-width']);

/** The logical shorthands that set one axis, its start then its end (CSS Logical 1 §4.2 to §4.5.3), capturing the axis. */
const PAIR = /^(?:padding|margin|inset)-(block|inline)$|^border-(block|inline)-(?:color|width)$/;

/** The component of a box shorthand (`padding`, `padding-inline`, `border-radius`, `gap`…) that sets one physical property in a box of `direction`. */
function componentOf(declName, value, physical, direction) {
  const parts = partsOf(declName === 'border-radius' ? (partsOf(value, '/')[0] ?? value) : value);
  const pick = (index) => parts[Math.min(index, parts.length - 1)] ?? value;
  const box4 = (index) => pick([[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][Math.max(0, Math.min(parts.length, 4) - 1)][index]);
  const side = /(?:^|-)(top|right|bottom|left)(?:-|$)/.exec(physical)?.[1];
  const pair = PAIR.exec(declName);
  if (FOUR_SIDES.has(declName)) return box4(['top', 'right', 'bottom', 'left'].indexOf(side));
  if (pair) return pick(AXES[direction][pair[1] ?? pair[2]].indexOf(side));
  if (declName === 'border-radius') return box4(['top-left', 'top-right', 'bottom-right', 'bottom-left'].indexOf(/^border-(.+)-radius$/.exec(physical)?.[1]));
  if (declName === 'gap' || declName === 'grid-gap') return pick(physical === 'row-gap' ? 0 : 1);
  return value;
}

/**
 * The declared value that sets one physical property in a box of
 * `direction`, and the context that declares it: the element's winning
 * declaration, or for an inherited property it leaves undeclared, the nearest
 * ancestor's. A defaulting keyword hands the search to the parent or ends it
 * unbound, as DEFAULTING says, and a colour declared `currentcolor` is
 * `color: inherit` (CSS Color 4 §15.5).
 */
function declaredOf(contexts, physical, candidates, direction) {
  const inherited = INHERITED.has(physical);
  for (let at = 0; at < contexts.length; at += 1) {
    const hit = winnerIn(contexts[at], candidates);
    if (!hit && inherited) continue;
    if (!hit) return null;
    const value = componentOf(hit.name, hit.value, physical, direction).trim();
    const toParent = DEFAULTING.get(physical === 'color' && /^currentcolor$/i.test(value) ? 'inherit' : value.toLowerCase());
    if (!toParent) return { value, at };
    if (!toParent(inherited)) return null;
  }
  return null;
}

/**
 * The authored token chains behind each bound property of one element, its
 * logical sides mapped by its `direction`, each from the value declaredOf
 * finds. A property naming `currentcolor` (a hairline border, a tinted
 * background) takes the element's own colour chains: that keyword resolves
 * against the element's colour even where it is inherited (CSS Color 4 §15.5).
 */
export function bindingsOf(match, direction = 'rtl') {
  const contexts = contextsOf(match);
  const bind = {};
  for (const [physical, candidates] of Object.entries(TABLES[direction].bound)) {
    const declared = declaredOf(contexts, physical, candidates, direction);
    if (!declared) continue;
    const names = varsIn(declared.value);
    const current = physical !== 'color' && /currentcolor/i.test(declared.value) ? (bind.color?.chains ?? []) : [];
    if (names.length === 0 && current.length === 0) continue;
    bind[physical] = { value: declared.value, chains: [...names.map((name) => chainOf(contexts, name, declared.at)), ...current] };
  }
  return bind;
}

/**
 * The declared keywords of one element that its computed style resolves away,
 * by physical property, its logical sides mapped by its `direction`. A
 * property nothing declares, or one reset to its initial value, has that
 * value, so an undeclared inset is `auto`.
 */
export function keywordsOf(match, direction = 'rtl') {
  const contexts = contextsOf(match);
  const keywords = {};
  for (const [physical, candidates] of Object.entries(TABLES[direction].keywords)) {
    const value = declaredOf(contexts, physical, candidates, direction)?.value ?? INITIAL_KEYWORDS[physical];
    if (KEYWORDS.includes(value)) keywords[physical] = value;
  }
  return keywords;
}
