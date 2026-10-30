/**
 * The clock every site process of a fixture run reads (docs/FIGMA_PRINT.md
 * §3.5): the build, its server and the mint. The fixture's dates are fixed
 * offsets from CONFIG.backend.epoch, so the site must read its time from
 * there too, or an open ballot closes, a window slides and a day count falls
 * as the wall clock moves on. A run's clock stands at the epoch when the run
 * begins and runs on from it at the wall clock's pace, the same for every
 * process of the run, so a session minted in one process lives its life in
 * another and a rate window still passes. Each process reads it in the zone
 * the fixture's dates print in.
 *
 * `serve-build.mjs` writes the clock into each site process's environment
 * (`clockEnvOf`) and the process preloads `held-clock.mjs`, which sets it.
 * Every reader's browser reads the epoch itself, fixed (`session.mjs`).
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The variables a site process reads its clock from: the epoch, and the instant on this machine's clock (ms) at which the run's clock stood at it. */
export const CLOCK_ENV = { epoch: 'FIGMA_PRINT_EPOCH', at: 'FIGMA_PRINT_EPOCH_AT' };

/** The module each site process preloads to read the run's clock. */
export const HELD_CLOCK = path.join(import.meta.dirname, 'held-clock.mjs');

/** What a run's clock reads (ms) when this machine's reads `real` (ms): the epoch, moved on by the time since the run's clock stood there. */
export const heldNowOf = ({ epoch, at }, real) => epoch + (real - at);

/**
 * The clock of a run that begins at `at` (ms on this machine's clock), as
 * data, or why there is none: `epoch` an ISO instant, `timeZone` a zone this
 * runtime knows.
 */
export function clockOf({ epoch, at, timeZone }) {
  if (typeof epoch !== 'string' || !Number.isFinite(Date.parse(epoch))) return { ok: false, error: `the epoch ${epoch} is not an instant` };
  if (!Number.isFinite(at)) return { ok: false, error: `the run begins at ${at}, which is no instant` };
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    return { ok: false, error: `${timeZone} is not a time zone` };
  }
  return { ok: true, clock: { epoch, at, timeZone } };
}

/** The environment that sets a site process's clock: its zone, the run's clock, and the preload that reads it, ahead of `nodeOptions`. */
export const clockEnvOf = ({ epoch, at, timeZone }, nodeOptions = []) => ({
  TZ: timeZone,
  [CLOCK_ENV.epoch]: epoch,
  [CLOCK_ENV.at]: String(at),
  NODE_OPTIONS: [`--import=${pathToFileURL(HELD_CLOCK).href}`, ...nodeOptions].join(' '),
});
