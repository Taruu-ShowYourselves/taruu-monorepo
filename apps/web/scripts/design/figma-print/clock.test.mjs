/**
 * The clock every site process of a fixture run reads (docs/FIGMA_PRINT.md
 * §3.5): the clock as data, and a Node process that preloads it as the
 * build, its server and the mint do.
 *
 *   node --test apps/web/scripts/design/figma-print/clock.test.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { CLOCK_ENV, clockEnvOf, clockOf, heldNowOf } from './clock.mjs';
import { CONFIG } from './config.mjs';

const epoch = CONFIG.backend.epoch;

/** What a Node process with the run's clock, begun `ago` ms back, reads of the time, run with only `env` and the clock's environment. */
const readIn = (ago, script) =>
  JSON.parse(
    execFileSync(process.execPath, ['-e', script], {
      env: { PATH: process.env.PATH, ...clockEnvOf({ epoch, at: Date.now() - ago, timeZone: CONFIG.backend.timeZone }) },
      encoding: 'utf8',
    })
  );

describe('the run’s clock', () => {
  it('reads the epoch when the run begins, and runs on from it at the wall clock’s pace', () => {
    const at = Date.parse('2026-11-01T08:00:00.000Z');
    const start = Date.parse(epoch);
    assert.equal(heldNowOf({ epoch: start, at }, at), start);
    assert.equal(heldNowOf({ epoch: start, at }, at + 90_000), start + 90_000);
  });

  it('is an instant, a beginning and a zone, or why not', () => {
    assert.deepEqual(clockOf({ epoch, at: 1, timeZone: 'Asia/Jerusalem' }), { ok: true, clock: { epoch, at: 1, timeZone: 'Asia/Jerusalem' } });
    assert.equal(clockOf({ epoch: 'soon', at: 1, timeZone: 'Asia/Jerusalem' }).ok, false);
    assert.equal(clockOf({ epoch, at: Number.NaN, timeZone: 'Asia/Jerusalem' }).ok, false);
    assert.equal(clockOf({ epoch, at: 1, timeZone: 'Mars/Olympus' }).ok, false);
  });

  it('is set in a process by its zone, its epoch and beginning, and the preload, ahead of any other option', () => {
    const env = clockEnvOf({ epoch, at: 7, timeZone: 'Asia/Jerusalem' }, ['--max-old-space-size=8192']);
    assert.deepEqual(Object.keys(env), ['TZ', CLOCK_ENV.epoch, CLOCK_ENV.at, 'NODE_OPTIONS']);
    assert.match(env.NODE_OPTIONS, /^--import=file:\/\/\S+\/held-clock\.mjs --max-old-space-size=8192$/);
  });
});

describe('a site process of the run', () => {
  it('reads the run’s clock wherever it asks the time, and the fixture’s zone, and keeps every date it is given', () => {
    const read = readIn(
      60_000,
      'class Later extends Date {}; console.log(JSON.stringify({ now: Date.now(), made: new Date().getTime(), called: Date(), sub: new Later().getTime(), given: new Date(0).toISOString(), parsed: Date.parse("2020-01-01T00:00:00Z"), utc: Date.UTC(2020, 0, 1), isDate: new Date() instanceof Date, ctor: new Date().constructor === Date, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }))'
    );
    const start = Date.parse(epoch);
    for (const key of ['now', 'made', 'sub']) assert.ok(read[key] >= start + 60_000 && read[key] < start + 120_000, `${key} ${new Date(read[key]).toISOString()}`);
    // `Date()` gives the time to the second, in the process's zone.
    assert.ok(Date.parse(read.called) >= start + 59_000 && Date.parse(read.called) < start + 120_000, read.called);
    assert.deepEqual([read.given, read.parsed, read.utc, read.isDate, read.ctor, read.zone], ['1970-01-01T00:00:00.000Z', 1577836800000, 1577836800000, true, true, CONFIG.backend.timeZone]);
  });

  it('passes the clock to the processes it starts', () => {
    const read = readIn(0, 'console.log(require("node:child_process").execFileSync(process.execPath, ["-e", "console.log(JSON.stringify(Date.now()))"], { encoding: "utf8" }))');
    assert.ok(read >= Date.parse(epoch) && read < Date.parse(epoch) + 60_000, new Date(read).toISOString());
  });

  it('will not start without the run’s clock', () => {
    assert.throws(() => execFileSync(process.execPath, ['-e', '0'], { env: { PATH: process.env.PATH, NODE_OPTIONS: clockEnvOf({ epoch, at: 0, timeZone: 'UTC' }).NODE_OPTIONS }, stdio: 'pipe' }), /must give the run's clock/);
  });
});
