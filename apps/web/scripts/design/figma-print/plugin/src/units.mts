/**
 * A unit of the print (docs/FIGMA_PRINT.md §3.3.2): timed, isolated so its
 * throw fails it alone, recorded, and committed as its own undo step.
 */
import { attempt } from './failure.mts';
import type { Journal, UnitKind, UnitStatus } from './journal.mts';

/** Told after every unit, for the panel's progress. */
export type Progress = (label: string) => void;

export interface Units {
  run(kind: UnitKind, key: string, work: () => UnitStatus | Promise<UnitStatus>): Promise<UnitStatus>;
}

export function createUnits(journal: Journal, progress: Progress): Units {
  return {
    async run(kind, key, work) {
      const started = Date.now();
      const status = await attempt(work).match(
        (done) => done,
        (message): UnitStatus => {
          journal.error(key, message);
          return 'failed';
        },
      );
      journal.unit({ kind, key, status, ms: Date.now() - started });
      figma.commitUndo();
      progress(`${kind} ${key}`);
      return status;
    },
  };
}
