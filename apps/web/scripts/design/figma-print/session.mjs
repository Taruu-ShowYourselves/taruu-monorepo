/**
 * A reader's browser session against the fixture build (docs/FIGMA_PRINT.md
 * §3.5). Every reader reads in a fresh context that reaches only the build's
 * own origin and its backend's; a member's context also holds what a browser
 * signed in to that build holds.
 *
 * The member's session is minted by the run that drew the build's key
 * (`serve-build.mjs`), with the site's own code, as its sign-in writes it:
 * its mint (`createSessionToken`), the cookies it sets (`setSessionCookies`),
 * and what its client stores from the answer (`setTokens`, and `setUser` with
 * the profile the site builds for the member, `buildUserProfile`), bundled
 * from the build's checkout and run in a short-lived child that takes the
 * site's environment, keys included, on its standard input. Nothing here
 * names the site's cookie or storage key; the
 * child reports what the site's code wrote. Only that comes back, never
 * logged, and the run hands it to the measure in a file of mode 0600 in its
 * run directory of mode 0700, which the run removes on its way out.
 *
 * Every reader's browser reads with its clock fixed at CONFIG.backend.epoch
 * and in CONFIG.backend.timeZone, the instant and zone the fixture is
 * written against, so a date prints the same whenever the run is.
 *
 * The steps are planned as data (`planMint`) and only then performed, so the
 * plan is tested without building or minting anything.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { CONFIG } from './config.mjs';

/** Where each run keeps what it must not leave behind, one directory per run, which the run removes when it ends. */
export const RUNS = CONFIG.paths.runs;
/** A run directory's mode: its owner's alone. */
export const RUN_MODE = 0o700;
/** The mode of every file a run writes into its directory. */
export const FILE_MODE = 0o600;
/** The file in a run's directory the measure reads the member's session from. */
export const SESSION_FILE = 'session.json';
/** The run ids serve-build draws (`crypto.randomUUID`): nothing else names a run directory. */
const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The directory of run `run`, or null for anything that is not a run id, so a stamp served to the measure cannot name another path. */
export const runDirOf = (run) => (typeof run === 'string' && RUN_ID.test(run) ? path.join(RUNS, run) : null);

const messageOf = (error) => (error instanceof Error ? error.message : String(error));
const isText = (value) => typeof value === 'string' && value !== '';

// --- The member, as the fixture database holds them ---

/** The columns of the member's `users` row a session is minted from. */
const MEMBER_COLUMNS = ['id', 'email', 'google_id', 'did', 'session_version'];

/** The PostgREST read of the member's row on the stack at `apiUrl`, as the site's own reads go (`supabaseAdmin`). */
export const memberReadOf = ({ apiUrl, memberId }) => {
  const url = new URL('/rest/v1/users', apiUrl);
  url.searchParams.set('select', MEMBER_COLUMNS.join(','));
  url.searchParams.set('id', `eq.${memberId}`);
  return url.href;
};

/**
 * The session payload the site mints at sign-in (`api/auth/callback`), for
 * the member's row as the fixture holds it, its sign-in methods aside, which
 * the mint takes from the site's own defaults; or why the rows hold no such
 * member: none, more than one, or one without its `session_version`.
 */
export function payloadFrom(rows, member) {
  if (!Array.isArray(rows) || rows.length !== 1) return { ok: false, error: `the fixture holds ${Array.isArray(rows) ? rows.length : 'no list of'} rows for member ${member.id}, not one` };
  const [row] = rows;
  if (row.id !== member.id || row.email !== member.email) return { ok: false, error: `the fixture's member ${row.id} <${row.email}> is not ${member.id} <${member.email}>` };
  if (typeof row.session_version !== 'number' || !Number.isFinite(row.session_version)) return { ok: false, error: `member ${member.id} has no session_version` };
  return { ok: true, payload: { userId: row.id, googleId: row.google_id ?? '', did: row.did ?? '', email: row.email, sv: row.session_version } };
}

/** Reads the member's row from the stack with its service key: the payload, or why there is none. */
export async function readMember({ apiUrl, serviceRoleKey, member, signal }) {
  try {
    const response = await fetch(memberReadOf({ apiUrl, memberId: member.id }), { headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}` }, signal });
    if (!response.ok) return { ok: false, error: `the fixture answered ${response.status} for member ${member.id}` };
    return payloadFrom(await response.json(), member);
  } catch (error) {
    return { ok: false, error: `the fixture's member could not be read: ${messageOf(error)}` };
  }
}

// --- The mint: the site's own code, bundled from the build's checkout ---

/** The site's modules the mint runs, by the alias the site imports them by. */
export const SITE_MINT = {
  /** `createSessionToken` and `setSessionCookies`. */
  session: '@/services/auth/session',
  /** `DEFAULT_LOGIN_AMR` and `DEFAULT_LOGIN_ASR`, what a sign-in mints with. */
  assurance: '@/services/auth/assurance',
  /** `useAuthStore`, whose `setTokens` and `setUser` persist what the browser holds. */
  store: '@/stores/authStore',
  /** `getUserById` and `getSocialProofsByUserId`, the reads the profile is built from. */
  db: '@/lib/supabase/db',
  /** `buildUserProfile`, the user the sign-in answers with. */
  profile: '@/services/user/profile',
};

/** The namespace of the modules the bundle gets from here rather than from the checkout. */
const STUB = 'figma-print';

/**
 * What the mint's modules import but the mint never runs, by module, each
 * replaced by a module of its own: a request's cookie store becomes one that
 * records what the site sets on it.
 */
const STUBS = {
  'next/headers': {
    name: 'cookies',
    contents: [
      'export const jar = [];',
      'const store = {',
      "  set(first, value, options) { jar.push(typeof first === 'object' ? { ...first } : { ...options, name: first, value }); return store; },",
      '  get: () => undefined, getAll: () => [], has: () => false, delete: () => store,',
      '};',
      'export const cookies = async () => store;',
      'export const headers = async () => new Headers();',
    ].join('\n'),
  },
};

/**
 * The child's entry: it takes the site's environment and the payload on its
 * standard input, and writes on descriptor 3 what the site's code wrote: the
 * cookies its sign-in sets, and the entries its client persists from the
 * answer, the profile passed through JSON as the answer passes it.
 */
const ENTRY = [
  `import { jar } from '${STUB}:cookies';`,
  "import { writeSync } from 'node:fs';",
  'const stored = new Map();',
  'const read = async () => { const chunks = []; for await (const chunk of process.stdin) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString("utf8")); };',
  'const main = async () => {',
  '  const { env, payload } = await read();',
  '  Object.assign(process.env, env);',
  // The store persists to the browser's storage, which a Node process lacks: this one keeps what the store writes.
  '  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: {',
  '    getItem: (name) => stored.get(name) ?? null, setItem: (name, value) => { stored.set(name, String(value)); }, removeItem: (name) => { stored.delete(name); },',
  '    clear: () => stored.clear(), key: (at) => [...stored.keys()][at] ?? null, get length() { return stored.size; },',
  '  } });',
  `  const { createSessionToken, setSessionCookies } = await import('${SITE_MINT.session}');`,
  `  const { DEFAULT_LOGIN_AMR, DEFAULT_LOGIN_ASR } = await import('${SITE_MINT.assurance}');`,
  `  const { useAuthStore } = await import('${SITE_MINT.store}');`,
  `  const { getUserById, getSocialProofsByUserId } = await import('${SITE_MINT.db}');`,
  `  const { buildUserProfile } = await import('${SITE_MINT.profile}');`,
  '  const token = await createSessionToken({ ...payload, amr: [...DEFAULT_LOGIN_AMR], asr: DEFAULT_LOGIN_ASR });',
  '  await setSessionCookies(token);',
  '  const user = await getUserById(payload.userId);',
  '  if (!user) throw new Error("the site reads no user row for the member");',
  '  const profile = await buildUserProfile(user, await getSocialProofsByUserId(user.id));',
  '  useAuthStore.getState().setTokens(token);',
  '  useAuthStore.getState().setUser(JSON.parse(JSON.stringify(profile)));',
  '  writeSync(3, JSON.stringify({ cookies: jar, storage: [...stored] }));',
  '};',
  'main().catch((error) => { process.stderr.write(`${error?.message ?? error}\\n`); process.exitCode = 1; });',
].join('\n');

/**
 * The mint as data: the bundle of the site's mint from the app checked out at
 * `app`, by that checkout's own esbuild and tsconfig, written into the run
 * directory `runDir`, and the child that runs it with `node`, with an
 * environment of its own: the production mode `next start` runs the site in,
 * and `env`, the process settings every site process of the run reads (its
 * clock and zone, `clock.mjs`), which carry no key.
 */
export function planMint({ app, runDir, node = process.execPath, env = {} }) {
  const outfile = path.join(runDir, 'mint.cjs');
  return {
    bundle: { from: app, tsconfig: path.join(app, 'tsconfig.json'), outfile, stubs: Object.keys(STUBS) },
    run: { command: node, args: [outfile], cwd: runDir, env: { ...env, NODE_ENV: 'production' } },
  };
}

/** Bundles the mint as `plan` says, with the esbuild the checkout installed. */
export async function bundleMint(plan) {
  const { from, tsconfig, outfile } = plan.bundle;
  const esbuild = createRequire(path.join(from, 'package.json'))('esbuild');
  const stubbed = new Map(Object.entries(STUBS).map(([module, stub]) => [module, stub.name]));
  const byName = new Map(Object.values(STUBS).map((stub) => [stub.name, stub.contents]));
  await esbuild.build({
    stdin: { contents: ENTRY, resolveDir: from, sourcefile: 'figma-print-mint.mjs', loader: 'js' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: `node${process.versions.node.split('.')[0]}`,
    tsconfig,
    outfile,
    logLevel: 'silent',
    legalComments: 'none',
    plugins: [
      {
        name: STUB,
        setup(build) {
          build.onResolve({ filter: /.*/ }, (args) => {
            if (stubbed.has(args.path)) return { path: stubbed.get(args.path), namespace: STUB };
            return args.path.startsWith(`${STUB}:`) ? { path: args.path.slice(STUB.length + 1), namespace: STUB } : undefined;
          });
          build.onLoad({ filter: /.*/, namespace: STUB }, (args) => ({ contents: byName.get(args.path), loader: 'js' }));
        },
      },
    ],
  });
  fs.chmodSync(outfile, FILE_MODE);
}

/** What the mint reported, or null for anything that is not that: the cookies the site set and the entries its store wrote. */
export function mintedFrom(answer) {
  const cookies = Array.isArray(answer?.cookies) ? answer.cookies.filter((cookie) => isText(cookie?.name) && isText(cookie?.value)) : [];
  const storage = Array.isArray(answer?.storage) ? answer.storage.filter((entry) => Array.isArray(entry) && isText(entry[0]) && typeof entry[1] === 'string') : [];
  if (cookies.length === 0 || cookies.length !== answer.cookies.length || storage.length !== answer.storage.length) return null;
  return { cookies, storage };
}

/**
 * Runs the bundled mint for `payload` in the site's environment `env` (the
 * one the build runs in: the stack's URL and keys and the run's key), given
 * on the child's standard input: what the site's code wrote, or why it
 * failed. The child's own output never reaches this terminal; its errors do,
 * trimmed, as they name no key.
 */
export function runMint(plan, { env, payload, signal }) {
  return new Promise((resolve) => {
    const { command, args, cwd } = plan.run;
    const child = spawn(command, args, { cwd, env: plan.run.env, stdio: ['pipe', 'ignore', 'pipe', 'pipe'], signal });
    const answer = [];
    const errors = [];
    child.stdio[3].on('data', (chunk) => answer.push(chunk));
    child.stderr.on('data', (chunk) => errors.push(chunk));
    child.once('error', (error) => resolve({ ok: false, error: `the mint did not run: ${messageOf(error)}` }));
    child.once('close', (code, signalName) => {
      if (code !== 0) return resolve({ ok: false, error: `the mint failed (${signalName ?? `exit ${code}`}): ${Buffer.concat(errors).toString('utf8').trim().split('\n').at(-1) ?? ''}` });
      let parsed = null;
      try {
        parsed = mintedFrom(JSON.parse(Buffer.concat(answer).toString('utf8')));
      } catch {
        parsed = null;
      }
      return resolve(parsed ? { ok: true, minted: parsed } : { ok: false, error: 'the mint reported no cookies and storage' });
    });
    child.stdin.end(JSON.stringify({ env, payload }));
  });
}

// --- The hand-off: the run writes the member's session, the measure reads it ---

/** The latest instant every cookie of a session minted at `mintedAt` (ms) still lives, in ms, or Infinity where none expires. */
const expiryOf = (cookies, mintedAt) => Math.min(...cookies.map((cookie) => (typeof cookie.maxAge === 'number' ? mintedAt + cookie.maxAge * 1000 : Infinity)));

/** The record of a member's session minted at `mintedAt` (ms) for the build of run `run`, served at `origin`. */
export const sessionRecordOf = ({ run, origin, member, minted, mintedAt }) => ({ run, origin, member, mintedAt, expiresAt: expiryOf(minted.cookies, mintedAt), cookies: minted.cookies, storage: minted.storage });

/** How long after it was minted a session is minted again: half its life, so the measure never reads one about to lapse. */
export const renewAfterOf = (record) => (Number.isFinite(record.expiresAt) ? (record.expiresAt - record.mintedAt) / 2 : null);

/** Writes a session record into the run directory, mode 0600, replacing the one there at once, so the measure never reads half of one. */
export function writeSession(runDir, record) {
  const file = path.join(runDir, SESSION_FILE);
  const next = `${file}.${process.pid}.next`;
  fs.writeFileSync(next, JSON.stringify(record), { mode: FILE_MODE, flag: 'wx' });
  fs.renameSync(next, file);
}

/**
 * The member's session the measure may use, from the text of a run's session
 * file, or why it may not: it must be of the run the served stamp names, for
 * the origin the measure reads, and still alive at `now` (ms).
 */
export function sessionFrom(text, { run, origin, now }) {
  let record;
  try {
    record = JSON.parse(text);
  } catch {
    return { ok: false, error: 'the session file is not JSON' };
  }
  if (record?.run !== run) return { ok: false, error: `the session is of run ${record?.run}, the served build of run ${run}` };
  if (record.origin !== origin) return { ok: false, error: `the session is for ${record.origin}, not ${origin}` };
  if (!isText(record.member) || !mintedFrom(record)) return { ok: false, error: 'the session names no member, cookies or storage' };
  // A session no cookie of which expires went through JSON as null.
  const expiresAt = record.expiresAt ?? Infinity;
  if (typeof expiresAt !== 'number' || typeof record.mintedAt !== 'number') return { ok: false, error: 'the session says not when it was minted or lapses' };
  if (expiresAt <= now) return { ok: false, error: `the session lapsed at ${new Date(expiresAt).toISOString()}; serve the build again` };
  return { ok: true, session: { ...record, expiresAt } };
}

/** Reads the member's session of run `run` for `origin`: the session, or why there is none to use. */
export function readSession({ run, origin, now = Date.now() }) {
  const dir = runDirOf(run);
  if (!dir) return { ok: false, error: 'the served build names no run; serve it with serve-build.mjs' };
  let text;
  try {
    text = fs.readFileSync(path.join(dir, SESSION_FILE), 'utf8');
  } catch (error) {
    return { ok: false, error: `no member session for run ${run}: ${messageOf(error)}` };
  }
  return sessionFrom(text, { run, origin, now });
}

/** A Next.js cookie's `sameSite` as the browser takes it. */
const SAME_SITE = { lax: 'Lax', strict: 'Strict', none: 'None', true: 'Strict' };

/**
 * What a browser signed in to the build holds, as Playwright's storage state
 * for a fresh context: each cookie the site set, for the build's host, with
 * the attributes the site gave it and the life it had left when minted, and
 * each entry the site's store wrote, for the build's exact origin. A JSON
 * round trip turns a lifetime with no end into null.
 */
export function storageStateOf(record) {
  const { hostname } = new URL(record.origin);
  return {
    cookies: record.cookies.map((cookie) => ({
      name: cookie.name,
      value: cookie.value,
      domain: hostname,
      path: cookie.path ?? '/',
      expires: typeof cookie.maxAge === 'number' ? Math.floor(record.mintedAt / 1000) + cookie.maxAge : -1,
      httpOnly: cookie.httpOnly === true,
      secure: cookie.secure === true,
      sameSite: SAME_SITE[String(cookie.sameSite).toLowerCase()] ?? SAME_SITE.lax,
    })),
    origins: [{ origin: record.origin, localStorage: record.storage.map(([name, value]) => ({ name, value })) }],
  };
}

// --- Every reader's context: the build and its backend, and nothing else ---

/** The hosts a build served here, and its backend, may be reached at: both run with keys, so both listen on this machine's loopback only. */
export const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether `url` is a URL on this machine's loopback. */
export const isLoopback = (url) => URL.canParse(url) && LOOPBACK.has(new URL(url).hostname);

/**
 * The origins a reader of the build at `base` may reach, by what the build
 * serves (`build`, its stamp as `buildStampFrom` reads it): the build's own
 * and its backend's, both on loopback. Or why there are none to read: a base
 * off this machine, or a build that names no backend on it. The measure asks
 * this before it opens a page, so no read leaves the machine.
 */
export function originsOfBuild({ base, build }) {
  if (!isLoopback(base)) return { ok: false, error: `${base} is not on this machine's loopback; the measure reads only the fixture build serve-build.mjs serves there` };
  if (!isLoopback(build?.api)) return { ok: false, error: `the build at ${base} names no backend on this machine's loopback` };
  return { ok: true, origins: [new URL(base).origin, new URL(build.api).origin] };
}

/** A socket's scheme as the page's origin has it. */
const PAGE_SCHEMES = { 'ws:': 'http:', 'wss:': 'https:' };
/** The port each scheme leaves out of an origin. */
const DEFAULT_PORTS = { 'http:': '80', 'https:': '443' };

/** A URL's origin as the allowlist compares it: a socket's as the page's whose scheme it pairs with. */
export function originOf(url) {
  const parsed = new URL(url);
  return `${PAGE_SCHEMES[parsed.protocol] ?? parsed.protocol}//${parsed.host}`;
}

/** Whether a URL is on one of `origins`, sockets included. */
export const allowsOf = (origins) => {
  const allowed = new Set(origins.map(originOf));
  return (url) => URL.canParse(url) && allowed.has(originOf(url));
};

/**
 * The proxy bypass list that lets exactly `origins` go direct: Chromium sends
 * everything else to the proxy, loopback included (`<-loopback>`), whichever
 * way the request came: a redirect, which no route sees, a socket, or an
 * address the page spelled out.
 */
export const bypassOf = (origins) =>
  [
    '<-loopback>',
    ...origins.map((origin) => {
      const url = new URL(originOf(origin));
      return `${url.hostname}:${url.port || DEFAULT_PORTS[url.protocol]}`;
    }),
  ].join(';');

/**
 * The host a stopped request was for, without its port: a URL's, or the
 * target of a request line the sink kept (`CONNECT host:443 HTTP/1.1`,
 * `GET http://host/path HTTP/1.1`).
 */
export function hostOf(stopped) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(stopped) && URL.canParse(stopped)) return new URL(stopped).hostname;
  const [method, target = ''] = stopped.split(' ');
  if (method === 'CONNECT') return target.replace(/:\d+$/, '');
  return URL.canParse(target) ? new URL(target).hostname : stopped;
}

/** How many of each item, by item in order. */
const tallyOf = (items) => Object.fromEntries([...items.reduce((tally, item) => tally.set(item, (tally.get(item) ?? 0) + 1), new Map())].sort(([a], [b]) => a.localeCompare(b)));

/**
 * What a read was kept from: every request and socket its page tried off the
 * build, whichever guard stopped it, by host, and the connections the sink
 * refused, by host. A redirect hop off the build, which no route sees, is in
 * both: the page's request failed and the sink refused its connection.
 */
export const offBuildOf = (stopped, refused) => ({ count: stopped.length, hosts: tallyOf(stopped.map(hostOf)), refused: refused.count, refusedHosts: tallyOf(refused.lines.map(hostOf)) });

/** A tally of hosts as a summary line shows it. */
export const hostsLine = (hosts) =>
  Object.entries(hosts)
    .map(([host, count]) => `${host} ×${count}`)
    .join(', ');

/**
 * The proxy every reader's context sends what is off the build to, on
 * loopback at a port the system draws: it answers nothing and closes each
 * connection, keeping its first line (the request, or the CONNECT, a page
 * tried), so a read says what it was kept from.
 */
export function egressSink() {
  let refused = [];
  const server = net.createServer((socket) => {
    socket.once('data', (chunk) => {
      refused.push(chunk.toString('latin1').split('\r\n')[0]);
      socket.destroy();
    });
    socket.once('error', () => socket.destroy());
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () =>
      resolve({
        server: `http://127.0.0.1:${server.address().port}`,
        /** What it refused since the last take: how many, and the first line of each. */
        take() {
          const taken = refused;
          refused = [];
          return { count: taken.length, lines: taken };
        },
        close: () => new Promise((done) => server.close(() => done())),
      })
    );
  });
}

/** The clock every reader's page reads: fixed at the fixture's epoch, in the zone its dates print in (CONFIG.backend). */
export const READER_CLOCK = { time: CONFIG.backend.epoch, timeZone: CONFIG.backend.timeZone };

/**
 * A fresh context for one reader of the build: `options` as the page wants
 * them, its clock fixed at READER_CLOCK's instant and zone (the page's own
 * timers still run), service workers blocked so every request is the page's
 * own, the proxy that refuses what is off `origins`, and routes that abort a
 * request or a socket off them before it is sent. With `storageState`, the
 * context holds a signed-in member's cookies and storage. `stopped` collects
 * every request and socket the page tried off `origins`: nothing there
 * answers, so each such request fails, whichever guard stopped it (a route
 * here, a page's own, the sink), and is counted once, when it fails.
 */
export async function readerContext(browser, { options, origins, sink, storageState, stopped }) {
  const context = await browser.newContext({ ...options, timezoneId: READER_CLOCK.timeZone, serviceWorkers: 'block', proxy: { server: sink.server, bypass: bypassOf(origins) }, ...(storageState ? { storageState } : {}) });
  await context.clock.setFixedTime(new Date(READER_CLOCK.time));
  const allows = allowsOf(origins);
  context.on('requestfailed', (request) => {
    if (!allows(request.url())) stopped.push(request.url());
  });
  await context.route(
    (url) => !allows(url.href),
    (route) => route.abort('blockedbyclient')
  );
  await context.routeWebSocket(
    (url) => !allows(url.href),
    (socket) => {
      stopped.push(socket.url());
      return socket.close({ code: 1008, reason: 'off the build' });
    }
  );
  return context;
}

// --- Landed: the member read the member's route, signed in ---

/** The site's own session check, the one its auth provider asks on load: it answers the session the request carries. */
export const SESSION_CHECK = { path: '/api/auth/session', method: 'POST' };

/**
 * Why a member's read did not land where it should, or null where it did:
 * the page stayed on `route` (the member route sends a reader without a
 * session to /sign-in) and the site's session check answered, for the
 * cookies the page holds, the member's session.
 */
export function landedOf({ route, pathname, answer, member }) {
  if (pathname !== route) return `landed on ${pathname}, not ${route}: the member is not signed in`;
  if (answer?.status !== 200 || answer.body?.valid !== true) return `the site holds no session for the page (${answer?.status ?? 'no answer'})`;
  if (answer.body.session?.userId !== member) return `the site holds the session of ${answer.body.session?.userId}, not of member ${member}`;
  return null;
}
