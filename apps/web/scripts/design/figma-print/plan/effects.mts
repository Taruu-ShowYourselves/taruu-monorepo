/**
 * Effect styles (docs/FIGMA_PRINT.md §6): a box that draws all its shadows
 * through one shadow token, alike in both prints, takes the token's effect
 * style, so every card with that shadow shares one style. A token whose value
 * differs between the viewports is a style per viewport, as a variable is.
 */
import type { RawPage } from './raw.mts';
import type { EffectSpec, EffectStyleSpec, ViewportName } from './schema.mts';
import { tokenNameOf } from './tokens.mts';

export class EffectStyles {
  private readonly styles = new Map<string, EffectStyleSpec>();
  private readonly byViewport = new Set<string>();

  constructor(pages: readonly RawPage[] = []) {
    const values = new Map<string, Map<ViewportName, string>>();
    for (const page of pages) {
      for (const [name, value] of Object.entries(page.prints.design.tokens)) {
        const seen = values.get(name) ?? new Map<ViewportName, string>();
        seen.set(page.viewport, value.trim());
        values.set(name, seen);
      }
    }
    for (const [name, seen] of values) if (new Set(seen.values()).size > 1) this.byViewport.add(name);
  }

  /** The key of a shadow token's style at a viewport, made from the effects of its first use there. */
  use(token: string, effects: readonly EffectSpec[], viewport: ViewportName): string {
    const split = this.byViewport.has(token);
    const key = split ? `effect:${token}@${viewport}` : `effect:${token}`;
    if (!this.styles.has(key)) this.styles.set(key, { key, name: split ? `${tokenNameOf(token)} · ${viewport}` : tokenNameOf(token), effects });
    return key;
  }

  build(): EffectStyleSpec[] {
    return [...this.styles.values()].sort((a, b) => a.key.localeCompare(b.key));
  }
}
