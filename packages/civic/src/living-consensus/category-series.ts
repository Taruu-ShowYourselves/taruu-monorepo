/**
 * Which hue family each heard-topic category wears (docs/HOME_CANVAS_BUILD.md §3; the canvas token
 * sheet's topic table, `ds/taruu/tokens.css` `--tr-topic-*`; the families themselves are Uxy's,
 * docs/DESIGN_TOKENS.md §11.6). A composition both surfaces print, kept beside the taxonomy it
 * keys (`CIVIC_CATEGORIES`) and the family list it names (`FAMILIES`), so neither package owns the
 * other's rule.
 *
 * Keyed by category: eight categories wear a family of their own; budget, culture and other wear
 * none and print in the neutral. A table that gives two categories one family, names a category
 * outside the taxonomy or a family Uxy does not have fails at load, so no consumer builds.
 */
import { CIVIC_CATEGORIES, type CivicCategory } from '@sync/shared';
import { FAMILIES, type Family } from '@sync/design-tokens/uxy/policy';

export const CATEGORY_FAMILY = {
  safety: 'red',
  infrastructure: 'blue',
  governance: 'purple',
  sanitation: 'teal',
  traffic: 'amber',
  education: 'magenta',
  green_space: 'green',
  housing: 'brown',
} as const satisfies Readonly<Partial<Record<CivicCategory, Family>>>;

/** The rules the type cannot state: one category a family, known categories, known families. */
export const familyBreaks = (
  table: Readonly<Partial<Record<string, string>>> = CATEGORY_FAMILY
): readonly string[] => {
  const rows = Object.entries(table).flatMap(([category, family]) =>
    family === undefined ? [] : [[category, family] as const]
  );
  const families = rows.map(([, family]) => family);
  const twice = [...new Set(families.filter((f, i) => families.indexOf(f) !== i))];
  const unknown = rows.filter(([c]) => !(CIVIC_CATEGORIES as readonly string[]).includes(c));
  const unnamed = rows.filter(([, f]) => !(FAMILIES as readonly string[]).includes(f));
  return [
    ...twice.map((f) => `family ${f} is worn by more than one category`),
    ...unknown.map(([c]) => `category ${c} is not in CIVIC_CATEGORIES`),
    ...unnamed.map(([c, f]) => `category ${c} wears ${f}, which is not in FAMILIES`),
  ];
};

// A table that breaks the rule fails every consumer at load, so it never builds or ships.
const broken = familyBreaks();
if (broken.length > 0) throw new Error(`CATEGORY_FAMILY: ${broken.join('; ')}`);

const FAMILY_OF: ReadonlyMap<CivicCategory, Family> = new Map(
  Object.entries(CATEGORY_FAMILY) as [CivicCategory, Family][]
);

/** A category's hue family, or null: it prints in the neutral. */
export const familyOf = (category: CivicCategory): Family | null => FAMILY_OF.get(category) ?? null;
