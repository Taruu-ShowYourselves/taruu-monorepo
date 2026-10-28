/**
 * What `measure.mjs` writes (docs/FIGMA_PRINT.md §3.1): one raw tree per
 * route and viewport, the structure both prints share plus each print's
 * computed styles, authored tokens and pseudo-elements.
 */
import type { Box, PrintName, ViewportName } from './schema.mts';

export interface RawText {
  readonly text: string;
  readonly at: number;
  /** Chrome's glyph rects of the text, one per line and direction run. */
  readonly lines: readonly Box[];
  /** How far the text's line box starts above its glyph rects, measured on a probe line of its face. */
  readonly lead?: number;
}

export interface RawElement {
  readonly id: string;
  readonly parent: string | null;
  readonly index: number;
  readonly at: number;
  readonly tag: string;
  readonly cls: readonly string[];
  readonly data: Readonly<Record<string, string>>;
  readonly attrs: Readonly<Record<string, string>>;
  readonly box: Box;
  /** Rendered in neither print. */
  readonly none?: true;
  readonly kids?: readonly RawKid[];
  readonly img?: { readonly src: string; readonly natural: readonly [number, number] };
  readonly canvas?: { readonly size: readonly [number, number] };
  readonly field?: { readonly value: string; readonly placeholder: string };
}

export type RawKid = RawElement | RawText;

export const isText = (kid: RawKid): kid is RawText => 'text' in kid;

export interface RawBinding {
  /** The declared value (or its shorthand component) that sets the property. */
  readonly value: string;
  /** For each var() in it, the chain of custom properties it aliases. */
  readonly chains: readonly (readonly string[])[];
}

export interface RawPrintNode {
  /** Index into the print's style table. */
  readonly s: number;
  readonly none?: true;
  readonly svg?: string;
  readonly placeholder?: Readonly<Record<string, string>>;
  readonly bind?: Readonly<Record<string, RawBinding>>;
  /** Declared keywords the computed style resolves away (an `auto` margin, a positioned box's `auto` inset), by physical property. */
  readonly keywords?: Readonly<Record<string, string>>;
  /** The platform face Chrome drew the element's text with. */
  readonly face?: string;
}

export interface RawPseudo {
  readonly kind: 'before' | 'after';
  readonly box: Box;
  readonly style: Readonly<Record<string, string>>;
  readonly bind: Readonly<Record<string, RawBinding>>;
  /** As on an element: the declared keywords its computed style resolves away. */
  readonly keywords?: Readonly<Record<string, string>>;
}

export interface RawPrint {
  readonly styles: readonly Readonly<Record<string, string>>[];
  /** Every custom property's computed value on the stage. */
  readonly tokens: Readonly<Record<string, string>>;
  readonly nodes: Readonly<Record<string, RawPrintNode>>;
  readonly pseudo: Readonly<Record<string, readonly RawPseudo[]>>;
}

export interface RawFace {
  readonly family: string;
  readonly weight: string;
  readonly style: string;
}

export interface RawPage {
  readonly route: string;
  readonly viewport: ViewportName;
  readonly size: readonly [number, number];
  readonly stamp: {
    readonly commit: string;
    /** The site source paths that differ from the commit, which the HEAD build cannot contain. */
    readonly dirty: readonly string[];
    /** Content digests of the site source and the measure's own code as the working tree held them (`inputs.mjs`); the planner refuses a tree without them. */
    readonly inputs?: { readonly site: string; readonly measure: string };
    readonly base: string;
    readonly buildId: string | null;
    readonly measuredAt: string;
  };
  readonly lang: string;
  readonly dir: 'rtl' | 'ltr';
  readonly page: readonly [number, number];
  readonly fonts: readonly RawFace[];
  readonly tree: RawElement;
  readonly prints: Readonly<Record<PrintName, RawPrint>>;
}
