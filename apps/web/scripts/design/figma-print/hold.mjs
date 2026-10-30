/**
 * The data hold of measure.mjs (docs/FIGMA_PRINT.md §3.1). Both prints must
 * read one state of the data, and a live page polls its ledger, re-reads its
 * record from Supabase, refreshes its server components and takes pushes over
 * Supabase Realtime: an answer landing between the two reads would move boxes
 * the print never moved.
 *
 * The hold goes on the page before it loads, so it sees every request. From
 * the freeze on, each new data read stays pending and is never continued, and
 * each Realtime frame stays undelivered but the socket's keepalive and what
 * the channel joins the page sent before the freeze still await: the reply,
 * and the frames that bring a channel up after it. What was already in
 * flight lands, counted, and the measure's settle waits for none.
 * Only reads are held: a write is left to the page, so no hold sits on one or
 * lets one through later, and the measure itself opens pages with GET only.
 * The hold takes only what is on the origins the reader may reach: a read or
 * socket off them falls through to the reader's context, which aborts it
 * (`readerContext`, session.mjs), as a page's route would otherwise answer
 * it before the context's could.
 */
import { allowsOf } from './session.mjs';

/** The methods a hold may hold. */
const READS = new Set(['GET', 'HEAD']);

/** The data reads a frozen page holds, by name: each tests a request's URL and headers against the site's origin. */
export const HOLDS = [
  { name: 'site API', test: ({ url, site }) => url.origin === site && url.pathname.startsWith('/api/') },
  // A refresh, a prefetch and a navigation fetch the route's server components: `?_rsc=` on the URL, `RSC: 1` in the headers.
  { name: 'server components', test: ({ url, site, headers }) => url.origin === site && (url.searchParams.has('_rsc') || headers.rsc === '1') },
  // PostgREST answers under /rest/v1/ on the Supabase origin, hosted or local.
  { name: 'Supabase REST', test: ({ url }) => url.pathname.startsWith('/rest/v1/') },
];

/** The sockets a frozen page holds: Supabase Realtime. */
export const isHeldSocket = (url) => url.pathname.startsWith('/realtime/v1/');

/**
 * The hold a request falls under, by name, or null: `request` is its URL, its
 * method and its headers (lower-cased names), `site` the site's origin.
 */
export function holdOf({ url, method, headers }, site) {
  if (!READS.has(method)) return null;
  return HOLDS.find((hold) => hold.test({ url, site, headers }))?.name ?? null;
}

/** The URLs that may need a hold, as a route predicate: what holdOf can match by URL alone. */
export const mayHold = (url, site) => url.origin === site || url.pathname.startsWith('/rest/v1/');

/**
 * A Realtime frame's topic, event, ref and payload, or null for a frame that
 * is not one: protocol 1.0.0 sends an object, 2.0.0 the array `[join_ref,
 * ref, topic, event, payload]`, and binary frames carry broadcast payloads.
 */
export function frameOf(message) {
  if (typeof message !== 'string') return null;
  let parsed;
  try {
    parsed = JSON.parse(message);
  } catch {
    return null;
  }
  if (Array.isArray(parsed)) return { topic: parsed[2], event: parsed[3], ref: parsed[1] ?? null, payload: parsed[4] ?? null };
  return parsed && typeof parsed === 'object' ? { topic: parsed.topic, event: parsed.event, ref: parsed.ref ?? null, payload: parsed.payload ?? null } : null;
}

/** A heartbeat or its reply: Realtime closes a socket whose heartbeat goes unanswered and the page reconnects. */
const keepsAlive = (frame) => frame?.topic === 'phoenix';

/**
 * The server frames a channel join awaits, by the config it joined with: its
 * reply; with Postgres Changes, the `system` frame that says the server
 * subscribed in Postgres, which a stream waits on to go live; with Presence,
 * the `presence_state` that gives the channel its first state.
 */
function owedOf(join) {
  const config = join.payload?.config ?? {};
  return new Set(['reply', ...((config.postgres_changes ?? []).length > 0 ? ['postgres_changes'] : []), ...(config.presence?.enabled ? ['presence_state'] : [])]);
}

/** Which of a join's owed frames a server frame on its topic is, or null: the reply carries the join's ref. */
function answerOf(frame, ref) {
  if (frame.event === 'phx_reply') return frame.ref === ref ? 'reply' : null;
  if (frame.event === 'system' && frame.payload?.extension === 'postgres_changes') return 'postgres_changes';
  return frame.event === 'presence_state' ? 'presence_state' : null;
}

/**
 * One Realtime socket's hold: which frames cross it each way, given whether
 * the page is frozen, and how many channel joins from before the freeze
 * still await a frame. A join is always answered, where a push may not be (a
 * broadcast without `ack`), and a refused one awaits nothing more. A channel
 * that joins again supersedes its earlier join and one that leaves ends it,
 * so the joins are kept by topic.
 */
export function socketHold() {
  const joining = new Map();
  return {
    fromPage(message, frozen) {
      const frame = frameOf(message);
      if (frozen) return keepsAlive(frame);
      if (frame?.event === 'phx_join') joining.set(frame.topic, { ref: frame.ref, owed: owedOf(frame) });
      if (frame?.event === 'phx_leave') joining.delete(frame.topic);
      return true;
    },
    fromServer(message, frozen) {
      const frame = frameOf(message);
      const join = frame ? joining.get(frame.topic) : undefined;
      const answer = join ? answerOf(frame, join.ref) : null;
      const answers = answer !== null && join.owed.delete(answer);
      if (answers && answer === 'reply' && frame.payload?.status !== 'ok') join.owed.clear();
      if (answers && join.owed.size === 0) joining.delete(frame.topic);
      return !frozen || answers || keepsAlive(frame);
    },
    inFlight: () => joining.size,
  };
}

/** A Playwright request as holdOf reads it. */
const requestOf = (request) => ({ url: new URL(request.url()), method: request.method(), headers: request.headers() });

/**
 * A page's data hold against the site at `site`, for a reader who may reach
 * `origins` (the site's among them): `attach` it to the page before the page
 * loads, `freeze` it before the first read, and `inFlight` counts the data
 * reads still to land and the Realtime joins still awaiting a frame.
 */
export function dataHold(site, origins = [site]) {
  const allows = allowsOf(origins);
  const inFlight = new Set();
  const held = new Set();
  const sockets = new Set();
  let frozen = false;
  let page = null;
  const isData = (request) => allows(request.url()) && holdOf(requestOf(request), site) !== null;
  const landed = (request) => inFlight.delete(request);
  return {
    async attach(target) {
      page = target;
      page.on('request', (request) => {
        if (isData(request)) inFlight.add(request);
      });
      page.on('requestfinished', landed);
      page.on('requestfailed', landed);
      await page.routeWebSocket((url) => isHeldSocket(url) && allows(url.href), (socket) => {
        const hold = socketHold();
        sockets.add(hold);
        const server = socket.connectToServer();
        socket.onMessage((message) => hold.fromPage(message, frozen) && server.send(message));
        server.onMessage((message) => hold.fromServer(message, frozen) && socket.send(message));
        // Nothing lands on a closed socket: the page rejoins on a new one, which its own hold counts.
        socket.onClose((code, reason) => {
          sockets.delete(hold);
          server.close({ code, reason });
        });
        // A server that drops a frozen socket leaves the page holding it open, as it last saw it, and what it owed unsettled.
        server.onClose((code, reason) => {
          if (frozen) return;
          sockets.delete(hold);
          socket.close({ code, reason });
        });
      });
    },
    async freeze() {
      frozen = true;
      await page.route(
        (url) => mayHold(url, site) && allows(url.href),
        (route) => {
          const request = route.request();
          if (!isData(request)) return route.fallback();
          // Never answered: the page keeps what it shows.
          held.add(request);
          return undefined;
        }
      );
    },
    inFlight: () => [...inFlight].filter((request) => !held.has(request)).length + [...sockets].reduce((sum, hold) => sum + hold.inFlight(), 0),
  };
}
