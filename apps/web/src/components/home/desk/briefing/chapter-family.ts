/**
 * The chapters' colours: the canvas token sheet's chapter table
 * (Palette.dc.html, `--tr-chapter-*`), each chapter in a hue family of its
 * own (`color.family.*`), the in-brief chapter in the opening's own colours.
 * A closed tab is its family's text band with white words; the open tab and
 * its folder are the family's tint, with words, glyphs and marks in the text
 * band (the sheet's `deep`). The full report has no family: it is the ink
 * (DeskBriefing.module.css).
 */
import type { Family } from '@sync/design-tokens/uxy/policy';
import { familyInk, type FamilyRole } from '../../family-ink';
import type { ChapterKind } from './chapters';

/** The opening's own colours: a night tab, a stone panel, ink words. */
export type ChapterFamily = Family | 'opening';

/** The family each chapter wears, as the sheet's chapter table names it. */
export const CHAPTER_FAMILY = {
  brief: 'opening',
  history: 'amber',
  impact: 'red',
  proposers: 'purple',
  gap: 'blue',
  live: 'magenta',
  map: 'teal',
} as const satisfies Readonly<Record<ChapterKind, ChapterFamily>>;

/** The roles a chapter draws with: `fill` and `on` (a closed tab), `tint` (the open tab and folder), `mark` (its words, glyphs and marks there). */
export type ChapterRole = 'fill' | 'on' | 'tint' | 'mark';

const OPENING: Readonly<Record<ChapterRole, string>> = {
  fill: 'var(--uxy-color-neutral-night)',
  on: 'var(--uxy-color-surface-raised)',
  tint: 'var(--uxy-color-surface-well)',
  mark: 'var(--uxy-color-text-primary)',
};

/** A chapter role as the family role it draws with (`familyInk`): the fill and the marks are its text band. */
const FAMILY_ROLE: Readonly<Record<ChapterRole, FamilyRole>> = {
  fill: 'text',
  on: 'on',
  tint: 'tint',
  mark: 'text',
};

/** A chapter's colour in one role: the opening's own, or its family's. */
export const chapterInk = (family: ChapterFamily, role: ChapterRole): string =>
  family === 'opening' ? OPENING[role] : familyInk(family, FAMILY_ROLE[role]);

const ROLES: readonly ChapterRole[] = ['fill', 'on', 'tint', 'mark'];

/** A chapter's colours as the custom properties its stylesheets draw with (`--fill`, `--on`, `--tint`, `--mark`). */
export const chapterVars = (kind: ChapterKind): Readonly<Record<string, string>> =>
  Object.fromEntries(ROLES.map((role) => [`--${role}`, chapterInk(CHAPTER_FAMILY[kind], role)]));
