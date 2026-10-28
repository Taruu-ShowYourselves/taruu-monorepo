/**
 * The print switch (docs/FIGMA_PRINT.md §6, F8): a print re-points every
 * print-dependent variable at what it aliases or holds in that print. Each
 * print is a pure function of the plan, never of the print before it, so a
 * round trip ending on a print restores every alias it holds.
 */
import type { PrintName, PrintSwitch } from '../../plan/schema.mts';
import type { Run } from './context.mts';
import type { UnitStatus } from './journal.mts';
import { ENTRY, write } from './keys.mts';
import { sameValue, setValue, wantedValue, type VariablesContext } from './variables.mts';

/** A print's round trip: every other print first, ending on the one asked for. */
export const roundTripOf = (prints: readonly PrintName[], print: PrintName): readonly PrintName[] => [...prints.filter((one) => one !== print), print];

/** The collection of a variable, by the collection id it carries. */
const collectionOf = (variable: Variable, context: VariablesContext): VariableCollection | undefined =>
  [...context.file.collections.values()].find((collection) => collection.id === variable.variableCollectionId);

interface Switched {
  readonly entry: PrintSwitch;
  readonly variable: Variable;
  readonly collection: VariableCollection;
}

/** Every switch entry with its variable and collection; one the file lacks is reported against its variable. */
function switchedIn(run: Run, context: VariablesContext): readonly Switched[] {
  return run.bundle.prints.flatMap((entry) => {
    const variable = run.library.variables.get(entry.variable);
    const collection = variable ? collectionOf(variable, context) : undefined;
    if (!variable || !collection) {
      run.journal.error(entry.variable, 'the print switch names this variable, and the file does not hold it');
      return [];
    }
    return [{ entry, variable, collection }];
  });
}

/** Puts the file on one print: every switch variable, the mode name of their collections, and the print the document records. */
export function applyPrint(print: PrintName, run: Run, context: VariablesContext): UnitStatus {
  const switched = switchedIn(run, context);
  let failed = run.bundle.prints.length - switched.length;
  for (const { entry, variable, collection } of switched) {
    const value = wantedValue(entry.variable, entry[print], context);
    if (value === null) failed += 1;
    else setValue(variable, collection.defaultModeId, value);
  }
  for (const collection of new Set(switched.map((one) => one.collection))) {
    const mode = collection.modes.find((one) => one.modeId === collection.defaultModeId);
    if (mode && mode.name !== print) collection.renameMode(collection.defaultModeId, print);
  }
  write(figma.root, ENTRY.print, print);
  return failed > 0 ? 'failed' : 'built';
}

/** Proves the file holds a print exactly: each variable it re-points, against the plan. Each one that differs is reported. */
export function verifyPrint(print: PrintName, run: Run, context: VariablesContext): number {
  let differ = 0;
  for (const { entry, variable, collection } of switchedIn(run, context)) {
    const wanted = wantedValue(entry.variable, entry[print], context);
    if (wanted !== null && sameValue(variable.valuesByMode[collection.defaultModeId], wanted)) continue;
    differ += 1;
    run.journal.error(entry.variable, `after the round trip it does not hold its ${print} value`);
  }
  return differ;
}
