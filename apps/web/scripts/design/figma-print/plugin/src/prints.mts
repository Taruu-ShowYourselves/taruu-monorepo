/**
 * The two prints (docs/FIGMA_PRINT.md §6, §8). The file shows both at once,
 * apart, and nothing switches between them: a route frame or a main is one
 * print, bound to its print's collection only (plan/prints.mts), and a route
 * frame sits in its print's block of the site page.
 */
import { COLLECTION_OF, isPrintName } from '../../plan/prints.mts';
import type { PrintName } from '../../plan/schema.mts';

/** The name of each print's block on the site page; `satisfies` keeps the table in step with `PrintName`. */
export const BLOCK_OF = { design: 'Design', wire: 'Wireframes' } as const satisfies Record<PrintName, string>;

const NAMES: readonly PrintName[] = Object.keys(COLLECTION_OF).filter(isPrintName);

/** The print a collection holds, by the collection's key; `Press`, which both prints reach through their aliases, holds none. */
export const printOfCollection = (key: string): PrintName | null => NAMES.find((name) => COLLECTION_OF[name] === key) ?? null;
