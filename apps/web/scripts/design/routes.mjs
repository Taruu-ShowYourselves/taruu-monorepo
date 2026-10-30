/**
 * The pages a design print covers, in the groups docs/SITE_BENTO.md §5 gives
 * them: the wireframes (`capture-wires.mjs`) and the Figma print
 * (`figma-print/`) both read this one list. Dynamic routes are printed from
 * their lists, so none appears here.
 *
 * Each group says who reads its routes (docs/FIGMA_PRINT.md §3.5): a
 * `visitor`, with no session, unless the group names a `member`, the one
 * member of the print backend's fixture. A reader is a browser session
 * against the one build, never a build of its own.
 */

/** Who reads a route: no one in particular, or the fixture's member. */
export const READERS = /** @type {const} */ (['visitor', 'member']);

/** The reader of a group that names none. */
const DEFAULT_READER = 'visitor';

export const ROUTE_GROUPS = /** @type {const} */ ([
  { group: 'Home', routes: ['/'] },
  {
    group: 'Explain',
    routes: ['/how-it-works', '/what-is-taruu', '/about', '/faq', '/pricing', '/support', '/download', '/economics'],
  },
  { group: 'Civic', routes: ['/explore', '/feed', '/knesset', '/government', '/mandate', '/votes', '/votes/archive'] },
  { group: 'Act', routes: ['/sign-in', '/sign-up'] },
  { group: 'Money & legal', routes: ['/coin', '/treasury', '/store', '/store/cart', '/privacy', '/terms', '/refund'] },
  // A visitor without a session is sent to /sign-in from here.
  { group: 'Member', reader: 'member', routes: ['/dashboard'] },
]);

/** Every route, in group order. */
export const ROUTES = ROUTE_GROUPS.flatMap((entry) => entry.routes);

/** @type {ReadonlyMap<string, (typeof READERS)[number]>} */
const READER_OF = new Map(ROUTE_GROUPS.flatMap((entry) => entry.routes.map((route) => [route, 'reader' in entry ? entry.reader : DEFAULT_READER])));

/**
 * Who reads `route`: its group's reader, or `visitor` for a route the table
 * does not hold, which a script then reads as no one in particular.
 * @param {string} route
 * @returns {(typeof READERS)[number]}
 */
export const readerOf = (route) => READER_OF.get(route) ?? DEFAULT_READER;

/** A route's file stem: `home` for the root, the path with `_` for `/` otherwise. */
export const stemOf = (route) => (route === '/' ? 'home' : route.slice(1).replaceAll('/', '_'));
