import type { Family } from '@sync/design-tokens/uxy/policy';

/**
 * The colours a mark of a hue family draws with: its `text` band (text, and fills that carry
 * words, on light grounds), the `on` that reads on that band (white), its `bright` band (on the
 * dark panel) and its `tint` (an opaque wash on paper and white grounds). A mark no family colours
 * takes the sheet's neutral: the second ink as its band (the board's tone for a topic without a
 * colour), white on it, the stone ground as its wash, the fourth ink on the dark panel.
 */
export type FamilyRole = 'text' | 'on' | 'bright' | 'tint';

const FAMILY_ROLES: readonly FamilyRole[] = ['text', 'on', 'bright', 'tint'];

const FAMILY_NEUTRAL: Readonly<Record<FamilyRole, string>> = {
  text: 'var(--uxy-color-text-secondary)',
  on: 'var(--uxy-color-surface-raised)',
  bright: 'var(--uxy-color-neutral-ink-4)',
  tint: 'var(--uxy-color-surface-ground)',
};

/** A family's colour in one role, or the neutral's where no family colours the mark. */
export const familyInk = (family: Family | null, role: FamilyRole): string =>
  family === null
    ? FAMILY_NEUTRAL[role]
    : role === 'on'
      ? FAMILY_NEUTRAL.on
      : `var(--uxy-color-family-${family}-${role})`;

/**
 * A family's colours as the custom properties a stylesheet draws with: `--family` (the text
 * band), `--family-on`, `--family-bright`, `--family-tint`.
 */
export const familyVars = (family: Family | null): Readonly<Record<string, string>> =>
  Object.fromEntries(
    FAMILY_ROLES.map(
      (role) =>
        [role === 'text' ? '--family' : `--family-${role}`, familyInk(family, role)] as const
    )
  );
