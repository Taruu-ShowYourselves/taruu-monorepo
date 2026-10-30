/**
 * A reader's session against the fixture build (docs/FIGMA_PRINT.md §3.5):
 * the member read from the fixture, the mint run from the site's own code,
 * the hand-off through the run directory, the storage state a member's
 * context starts from, the allowlist every reader's context keeps, and the
 * check that a member landed signed in. No docker and no browser: the mint
 * runs the site's code from this checkout with a key drawn here, and the
 * sink takes a connection made here, on loopback.
 *
 *   node --test apps/web/scripts/design/figma-print/session.test.mjs
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Every path a run writes under goes to a directory of the test's own.
const out = await mkdtemp(path.join(os.tmpdir(), 'figma-print-session-'));
process.env.FIGMA_PRINT_OUT = out;
const { APP } = await import('./config.mjs');
const session = await import('./session.mjs');
const { allowsOf, bypassOf, bundleMint, egressSink, FILE_MODE, hostOf, hostsLine, isLoopback, landedOf, memberReadOf, mintedFrom, offBuildOf, originOf, originsOfBuild, payloadFrom, planMint, READER_CLOCK, readerContext, readSession, renewAfterOf, RUNS, runDirOf, runMint, SESSION_CHECK, SESSION_FILE, sessionFrom, sessionRecordOf, SITE_MINT, storageStateOf, writeSession } = session;
const { CONFIG } = await import('./config.mjs');
const { dataHold } = await import('./hold.mjs');

after(() => rm(out, { recursive: true, force: true }));

const member = { id: 'f19a0000-0000-4000-8000-000000000001', email: 'reader@figma-print.test' };
const run = '0b6e4b4e-5d7f-4c42-9a51-2f0d5c1a7e33';
const origin = 'http://localhost:3610';
const minted = {
  cookies: [{ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 3600, name: 'sync-session', value: 'header.payload.signature' }],
  storage: [['sync-auth-storage', '{"state":{"accessToken":"header.payload.signature"},"version":0}']],
};
const mintedAt = Date.parse('2026-11-01T08:00:00.000Z');
const record = sessionRecordOf({ run, origin, member: member.id, minted, mintedAt });

describe('a run directory', () => {
  it('is named by the run id alone, under the runs of this output', () => {
    assert.equal(RUNS, path.join(out, 'runs'));
    assert.equal(runDirOf(run), path.join(out, 'runs', run));
    assert.equal(runDirOf(randomUUID()).startsWith(RUNS), true);
  });

  it('is no path for anything a served stamp could say that is not a run id', () => {
    for (const bad of ['../../etc', `${run}/..`, run.toUpperCase(), '', null, undefined, 7]) assert.equal(runDirOf(bad), null, String(bad));
  });
});

describe('the member, as the fixture holds them', () => {
  it('is read by id from the stack’s REST API, as the site reads a user', () => {
    const url = new URL(memberReadOf({ apiUrl: 'http://127.0.0.1:55460', memberId: member.id }));
    assert.equal(url.origin, 'http://127.0.0.1:55460');
    assert.equal(url.pathname, '/rest/v1/users');
    assert.equal(url.searchParams.get('id'), `eq.${member.id}`);
    assert.deepEqual(url.searchParams.get('select').split(','), ['id', 'email', 'google_id', 'did', 'session_version']);
  });

  it('gives the payload a sign-in mints, with the session_version the row holds', () => {
    const row = { id: member.id, email: member.email, google_id: 'google-sub', did: 'did:taruu:1', session_version: 4 };
    assert.deepEqual(payloadFrom([row], member), { ok: true, payload: { userId: member.id, googleId: 'google-sub', did: 'did:taruu:1', email: member.email, sv: 4 } });
    assert.deepEqual(payloadFrom([{ ...row, google_id: null, did: null }], member).payload, { userId: member.id, googleId: '', did: '', email: member.email, sv: 4 });
  });

  it('is no payload where the fixture holds no such member, two, another, or one without a session_version', () => {
    const row = { id: member.id, email: member.email, google_id: null, did: null, session_version: 1 };
    assert.match(payloadFrom([], member).error, /0 rows/);
    assert.match(payloadFrom([row, row], member).error, /2 rows/);
    assert.match(payloadFrom({ message: 'denied' }, member).error, /no list of rows/);
    assert.match(payloadFrom([{ ...row, email: 'other@figma-print.test' }], member).error, /is not/);
    assert.match(payloadFrom([{ ...row, session_version: null }], member).error, /no session_version/);
  });
});

describe('the mint, planned', () => {
  it('bundles the site’s mint from the checkout with its own tsconfig, into the run directory, and runs it in production mode with nothing else in its environment', () => {
    const runDir = path.join(RUNS, run);
    assert.deepEqual(planMint({ app: '/scratch/build-head/apps/web', runDir, node: '/usr/local/bin/node' }), {
      bundle: { from: '/scratch/build-head/apps/web', tsconfig: '/scratch/build-head/apps/web/tsconfig.json', outfile: path.join(runDir, 'mint.cjs'), stubs: ['next/headers'] },
      run: { command: '/usr/local/bin/node', args: [path.join(runDir, 'mint.cjs')], cwd: runDir, env: { NODE_ENV: 'production' } },
    });
  });

  it('runs it in the clock and zone every site process of the run reads, still in production mode', () => {
    const runDir = path.join(RUNS, run);
    const clock = { TZ: 'Asia/Jerusalem', FIGMA_PRINT_EPOCH: '2026-10-26T07:00:00.000Z', FIGMA_PRINT_EPOCH_AT: '1', NODE_OPTIONS: '--import=file:///held-clock.mjs', NODE_ENV: 'development' };
    assert.deepEqual(planMint({ app: '/scratch/build-head/apps/web', runDir, node: '/usr/local/bin/node', env: clock }).run.env, { ...clock, NODE_ENV: 'production' });
  });

  it('runs the site’s own modules, each of which the site holds', () => {
    for (const specifier of Object.values(SITE_MINT)) {
      const file = path.join(APP, 'src', `${specifier.slice('@/'.length)}.ts`);
      assert.equal(fs.existsSync(file), true, file);
    }
  });

  it('takes from the child only cookies with a name and value, and storage entries of text', () => {
    assert.deepEqual(mintedFrom(minted), minted);
    for (const bad of [null, {}, { cookies: [], storage: [] }, { ...minted, cookies: [{ name: 'a' }] }, { ...minted, storage: [['a', 1]] }, { ...minted, storage: 'x' }]) assert.equal(mintedFrom(bad), null, JSON.stringify(bad));
  });
});

/**
 * A stand-in for the stack's REST API on loopback: the member's row, no
 * proofs, and every request it was asked with the key it was asked with.
 */
async function restStub(row) {
  const asked = [];
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://stub');
    asked.push({ pathname, apikey: request.headers.apikey });
    response.setHeader('content-type', 'application/json');
    if (pathname === '/rest/v1/users') return response.end(JSON.stringify(String(request.headers.accept).includes('vnd.pgrst.object') ? row : [row]));
    if (pathname === '/rest/v1/social_proofs') return response.end('[]');
    response.statusCode = 404;
    return response.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, asked, close: () => new Promise((done) => server.close(() => done())) };
}

describe('the mint, run on the site’s own code', () => {
  const row = { id: member.id, email: member.email, google_id: null, did: null, session_version: 3, first_name: 'קורא', verification_status: 'verified', created_at: '2026-10-01T07:00:00+00:00', updated_at: '2026-10-01T07:00:00+00:00' };
  let runDir;
  let plan;
  let rest;
  const envOf = (key) => ({ AUTH_MASTER_KEY: key, NEXT_PUBLIC_SUPABASE_URL: rest.url, SUPABASE_SERVICE_ROLE_KEY: 'service-key' });

  before(async () => {
    runDir = path.join(RUNS, randomUUID());
    fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
    plan = planMint({ app: APP, runDir });
    rest = await restStub(row);
    await bundleMint(plan);
  });

  after(() => rest.close());

  it('writes a bundle only its owner may read', () => {
    assert.equal(fs.statSync(plan.bundle.outfile).mode & 0o777, FILE_MODE);
  });

  it('reports the cookie the site sets at sign-in and the entry its store persists, both holding the session it minted', async () => {
    const payload = { userId: member.id, googleId: '', did: '', email: member.email, sv: 3 };
    const result = await runMint(plan, { env: envOf(randomBytes(32).toString('base64url')), payload });
    assert.equal(result.ok, true, result.error);
    const [cookie] = result.minted.cookies;
    assert.equal(result.minted.cookies.length, 1);
    // What the site gives the cookie, as `next start` runs it.
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite, cookie.path, typeof cookie.maxAge], [true, true, 'lax', '/', 'number']);
    const claims = JSON.parse(Buffer.from(cookie.value.split('.')[1], 'base64url').toString('utf8'));
    assert.deepEqual([claims.typ, claims.userId, claims.email, claims.sv, claims.amr, claims.asr], ['session.v1', member.id, member.email, 3, ['google'], 'sf']);
    assert.equal(claims.exp - claims.iat, cookie.maxAge);
    assert.equal(result.minted.storage.length, 1);
    assert.equal(result.minted.storage[0][1].includes(cookie.value), true);
  });

  it('stores the member signed in, with the profile the site builds from the stack it is given, as a sign-in’s answer does', async () => {
    rest.asked.length = 0;
    const result = await runMint(plan, { env: envOf(randomBytes(32).toString('base64url')), payload: { userId: member.id, googleId: '', did: '', email: member.email, sv: 3 } });
    assert.equal(result.ok, true, result.error);
    const { state } = JSON.parse(result.minted.storage[0][1]);
    assert.equal(state.isAuthenticated, true);
    assert.deepEqual([state.user.id, state.user.email, state.user.firstName, state.user.createdAt], [member.id, member.email, 'קורא', row.created_at]);
    assert.deepEqual(
      [...new Set(rest.asked.map((one) => one.pathname))].sort(),
      ['/rest/v1/social_proofs', '/rest/v1/users']
    );
    assert.equal(
      rest.asked.every((one) => one.apikey === 'service-key'),
      true
    );
  });

  it('fails without saying the key, where the site refuses it', async () => {
    const result = await runMint(plan, { env: envOf('k3y'), payload: { userId: member.id, googleId: '', did: '', email: member.email, sv: 1 } });
    assert.equal(result.ok, false);
    assert.match(result.error, /AUTH_MASTER_KEY/);
    assert.equal(result.error.includes('k3y'), false);
  });
});

describe('the member’s session, handed to the measure', () => {
  it('lapses with its shortest-lived cookie, and is minted again at half its life', () => {
    assert.equal(record.expiresAt, mintedAt + 3600_000);
    assert.equal(renewAfterOf(record), 1800_000);
    const forever = sessionRecordOf({ run, origin, member: member.id, minted: { ...minted, cookies: [{ name: 'a', value: 'b' }] }, mintedAt });
    assert.equal(forever.expiresAt, Infinity);
    assert.equal(renewAfterOf(forever), null);
  });

  it('is written once, whole, only its owner may read it, and the measure reads it back for its run', () => {
    const runDir = runDirOf(randomUUID());
    fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
    writeSession(runDir, record);
    writeSession(runDir, { ...record, mintedAt: mintedAt + 1 });
    assert.deepEqual(fs.readdirSync(runDir), [SESSION_FILE]);
    assert.equal(fs.statSync(path.join(runDir, SESSION_FILE)).mode & 0o777, 0o600);
    const read = sessionFrom(fs.readFileSync(path.join(runDir, SESSION_FILE), 'utf8'), { run, origin, now: mintedAt });
    assert.equal(read.ok, true);
    assert.equal(read.session.mintedAt, mintedAt + 1);
  });

  it('is refused for another run, another origin, once lapsed, or with no member', () => {
    const text = JSON.stringify(record);
    assert.match(sessionFrom(text, { run: randomUUID(), origin, now: mintedAt }).error, /of run/);
    assert.match(sessionFrom(text, { run, origin: 'http://localhost:3602', now: mintedAt }).error, /not http:\/\/localhost:3602/);
    assert.match(sessionFrom(text, { run, origin, now: record.expiresAt }).error, /lapsed/);
    assert.match(sessionFrom(JSON.stringify({ ...record, member: '' }), { run, origin, now: mintedAt }).error, /no member/);
    assert.match(sessionFrom('{', { run, origin, now: mintedAt }).error, /not JSON/);
  });

  it('is none where the served build names no run, or its run minted none', () => {
    assert.match(readSession({ run: undefined, origin }).error, /names no run/);
    assert.match(readSession({ run: randomUUID(), origin }).error, /no member session for run/);
  });

  it('starts a member’s context with each cookie for the build’s host and each entry for its exact origin', () => {
    assert.deepEqual(storageStateOf(record), {
      cookies: [{ name: 'sync-session', value: 'header.payload.signature', domain: 'localhost', path: '/', expires: mintedAt / 1000 + 3600, httpOnly: true, secure: true, sameSite: 'Lax' }],
      origins: [{ origin, localStorage: [{ name: 'sync-auth-storage', value: minted.storage[0][1] }] }],
    });
    const bare = storageStateOf({ ...record, cookies: [{ name: 'a', value: 'b', sameSite: true }] });
    assert.deepEqual(bare.cookies[0], { name: 'a', value: 'b', domain: 'localhost', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Strict' });
  });
});

describe('the build a reader reads', () => {
  const build = { commit: 'c0ffee', site: 's', run, api: 'http://127.0.0.1:55460' };

  it('is on this machine, its backend too: the reader reaches those two origins', () => {
    assert.deepEqual(originsOfBuild({ base: `${origin}/`, build }), { ok: true, origins: [origin, 'http://127.0.0.1:55460'] });
    for (const url of ['http://localhost:3610', 'http://127.0.0.1:3610', 'http://[::1]:3610']) assert.equal(isLoopback(url), true, url);
  });

  it('is none off this machine, or with no backend on it, so no page opens and no read leaves the machine', () => {
    assert.match(originsOfBuild({ base: 'https://taruu.co.il', build }).error, /not on this machine's loopback/);
    assert.match(originsOfBuild({ base: 'http://192.168.1.20:3610', build }).error, /not on this machine's loopback/);
    assert.match(originsOfBuild({ base: origin, build: { ...build, api: 'https://abc.supabase.co' } }).error, /names no backend on this machine's loopback/);
    assert.match(originsOfBuild({ base: origin, build: { ...build, api: undefined } }).error, /names no backend/);
    assert.match(originsOfBuild({ base: origin, build: null }).error, /names no backend/);
    for (const url of ['http://localhost.example.test', 'http://127.0.0.2.example.test', 'not a url', undefined]) assert.equal(isLoopback(url), false, String(url));
  });
});

describe('every reader’s context', () => {
  const origins = [origin, 'http://127.0.0.1:55460'];
  const allows = allowsOf(origins);

  it('reaches the build and its backend, their sockets included', () => {
    for (const url of [`${origin}/dashboard`, `${origin}/_next/static/a.js`, 'http://127.0.0.1:55460/rest/v1/votes', 'ws://127.0.0.1:55460/realtime/v1/websocket', 'ws://localhost:3610/_next/webpack-hmr']) assert.equal(allows(url), true, url);
  });

  it('reaches nothing else: another port, another spelling of the host, another scheme, the site in production, or what is no URL', () => {
    for (const url of ['http://localhost:3602/', 'http://127.0.0.1:3610/', 'https://localhost:3610/', 'wss://127.0.0.1:55460/realtime/v1/websocket', 'https://taruu.co.il/images/certificates/a.png', 'https://abc.supabase.co/rest/v1/users', 'not a url']) assert.equal(allows(url), false, url);
  });

  it('compares a socket by the page origin it pairs with', () => {
    assert.equal(originOf('ws://127.0.0.1:55460/realtime/v1'), 'http://127.0.0.1:55460');
    assert.equal(originOf('wss://example.test/x'), 'https://example.test');
    assert.equal(originOf('http://[::1]:3610/a'), 'http://[::1]:3610');
  });

  it('sends everything but the two origins to the sink, loopback included, at the port each origin names', () => {
    assert.equal(bypassOf(origins), '<-loopback>;localhost:3610;127.0.0.1:55460');
    assert.equal(bypassOf(['http://[::1]:3610', 'https://example.test']), '<-loopback>;[::1]:3610;example.test:443');
  });

  it('says what a read was kept from, by host: what the page tried off the build, and apart, what the sink refused', () => {
    const lines = ['CONNECT b.test:443 HTTP/1.1', 'GET http://c.test/a HTTP/1.1', 'CONNECT b.test:443 HTTP/1.1'];
    assert.deepEqual(offBuildOf(['https://a.test/1', 'https://clever.convex.site/beacon.js', 'https://a.test/2', 'wss://a.test/socket'], { count: 3, lines }), {
      count: 4,
      hosts: { 'a.test': 3, 'clever.convex.site': 1 },
      refused: 3,
      refusedHosts: { 'b.test': 2, 'c.test': 1 },
    });
    assert.deepEqual(offBuildOf([], { count: 0, lines: [] }), { count: 0, hosts: {}, refused: 0, refusedHosts: {} });
    assert.equal(hostsLine({ 'a.test': 3, 'b.test': 1 }), 'a.test ×3, b.test ×1');
  });

  it('names the host of a stopped URL or of a request line the sink kept, without its port', () => {
    assert.equal(hostOf('https://taruu.co.il:8443/images/a.png'), 'taruu.co.il');
    assert.equal(hostOf('CONNECT [::1]:443 HTTP/1.1'), '[::1]');
    assert.equal(hostOf('GET http://127.0.0.1:3602/ HTTP/1.1'), '127.0.0.1');
    assert.equal(hostOf('garbled'), 'garbled');
  });

  it('has a sink that answers nothing, closes the connection, and keeps what was asked of it', async () => {
    const sink = await egressSink();
    try {
      const { port, hostname } = new URL(sink.server);
      assert.equal(hostname, '127.0.0.1');
      const closed = await new Promise((resolve, reject) => {
        const socket = net.connect({ host: hostname, port: Number(port) }, () => socket.write('CONNECT taruu.co.il:443 HTTP/1.1\r\nHost: taruu.co.il:443\r\n\r\n'));
        const answer = [];
        socket.on('data', (chunk) => answer.push(chunk));
        socket.once('close', () => resolve(Buffer.concat(answer).length));
        socket.once('error', reject);
      });
      assert.equal(closed, 0);
      assert.deepEqual(sink.take(), { count: 1, lines: ['CONNECT taruu.co.il:443 HTTP/1.1'] });
      assert.deepEqual(sink.take(), { count: 0, lines: [] });
    } finally {
      await sink.close();
    }
  });
});

describe('a reader’s page, in a browser', () => {
  const { chromium } = createRequire(path.join(APP, 'package.json'))('@playwright/test');
  /** A build of the test's own on loopback, its page opening a Realtime socket on another loopback port. */
  const PAGE = (other) => `<!doctype html><title>reader</title><script>new WebSocket('ws://127.0.0.1:${other}/realtime/v1/websocket?vsn=1.0.0');</script>`;
  let browser;
  let build;
  let elsewhere;
  let sink;
  const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
  const asked = [];

  before(async () => {
    elsewhere = http.createServer((request, response) => {
      asked.push(request.url);
      response.end();
    });
    const other = new URL(await listen(elsewhere)).port;
    build = http.createServer((request, response) => {
      response.setHeader('content-type', 'text/html');
      response.end(PAGE(other));
    });
    await listen(build);
    sink = await egressSink();
    browser = await chromium.launch();
  });

  after(async () => {
    await browser?.close();
    await sink?.close();
    await new Promise((resolve) => build.close(resolve));
    await new Promise((resolve) => elsewhere.close(resolve));
  });

  const open = async (stopped) => {
    const base = `http://127.0.0.1:${build.address().port}`;
    const context = await readerContext(browser, { options: {}, origins: [base], sink, stopped });
    const page = await context.newPage();
    return { base, context, page };
  };

  it('reads the clock fixed at the fixture’s epoch, in the fixture’s zone', async () => {
    const { base, context, page } = await open([]);
    try {
      await page.goto(base);
      const read = await page.evaluate(() => [Date.now(), new Date().toISOString(), Intl.DateTimeFormat().resolvedOptions().timeZone]);
      await page.waitForTimeout(50);
      const later = await page.evaluate(() => Date.now());
      assert.deepEqual(read, [Date.parse(CONFIG.backend.epoch), new Date(CONFIG.backend.epoch).toISOString(), CONFIG.backend.timeZone]);
      assert.equal(later, read[0], 'the clock stands still');
      assert.deepEqual(READER_CLOCK, { time: CONFIG.backend.epoch, timeZone: CONFIG.backend.timeZone });
    } finally {
      await context.close();
    }
  });

  it('stops a Realtime socket off the build at the context, the data hold’s route notwithstanding, and counts it', async () => {
    const stopped = [];
    const base = `http://127.0.0.1:${build.address().port}`;
    const context = await readerContext(browser, { options: {}, origins: [base], sink, stopped });
    try {
      const page = await context.newPage();
      await dataHold(base, [base]).attach(page);
      await page.goto(base);
      await page.waitForTimeout(500);
      assert.deepEqual(stopped.map((url) => new URL(url).pathname), ['/realtime/v1/websocket']);
      assert.deepEqual(asked, [], 'nothing off the build was asked');
    } finally {
      await context.close();
    }
  });
});

describe('a member’s read', () => {
  const signedIn = { status: 200, body: { valid: true, session: { userId: member.id } } };

  it('stands on its route, signed in as the member', () => {
    assert.equal(landedOf({ route: '/dashboard', pathname: '/dashboard', answer: signedIn, member: member.id }), null);
  });

  it('is refused where the page went to sign in, holds no session, or holds another’s', () => {
    assert.match(landedOf({ route: '/dashboard', pathname: '/sign-in', answer: signedIn, member: member.id }), /landed on \/sign-in/);
    assert.match(landedOf({ route: '/dashboard', pathname: '/dashboard', answer: { status: 401, body: { code: 'INVALID_SESSION' } }, member: member.id }), /no session .*401/);
    assert.match(landedOf({ route: '/dashboard', pathname: '/dashboard', answer: null, member: member.id }), /no answer/);
    assert.match(landedOf({ route: '/dashboard', pathname: '/dashboard', answer: { status: 200, body: { valid: true, session: { userId: 'someone' } } }, member: member.id }), /of someone/);
  });

  it('is checked by the site’s own session check, which the site serves', () => {
    const route = fs.readFileSync(path.join(APP, 'src', 'app', ...SESSION_CHECK.path.split('/').filter(Boolean), 'route.ts'), 'utf8');
    assert.match(route, new RegExp(`export async function ${SESSION_CHECK.method}\\b`));
  });
});
