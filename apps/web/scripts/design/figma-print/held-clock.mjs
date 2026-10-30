/**
 * Preloaded into every site process of a fixture run (`--import`, set by
 * `clockEnvOf` in clock.mjs): the process reads the run's clock, the epoch
 * moved on by the time since the run began, wherever it asks for the time
 * (`Date.now()`, `new Date()`, `Date()`). A date it is given keeps its
 * value. The process refuses to start without the run's clock. Child
 * processes inherit the preload with the environment; a worker thread does
 * not, and the site's build and server render in processes, not threads.
 */
import { CLOCK_ENV, heldNowOf } from './clock.mjs';

const epoch = Date.parse(process.env[CLOCK_ENV.epoch] ?? '');
const at = Number(process.env[CLOCK_ENV.at]);
if (!Number.isFinite(epoch) || !Number.isFinite(at)) throw new Error(`held-clock: ${CLOCK_ENV.epoch} and ${CLOCK_ENV.at} must give the run's clock`);

const WallDate = globalThis.Date;
const wallNow = WallDate.now;
const now = () => heldNowOf({ epoch, at }, wallNow.call(WallDate));

const HeldDate = new Proxy(WallDate, {
  apply: () => new WallDate(now()).toString(),
  construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget),
  get: (target, key, receiver) => (key === 'now' ? now : Reflect.get(target, key, receiver)),
});
WallDate.prototype.constructor = HeldDate;
globalThis.Date = HeldDate;
