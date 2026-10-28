/**
 * The pages a design print covers, in the groups docs/SITE_BENTO.md §5 gives
 * them: the wireframes (`capture-wires.mjs`) and the Figma print
 * (`figma-print/`) both read this one list. Dynamic routes are printed from
 * their lists, so none appears here.
 */
export const ROUTE_GROUPS = /** @type {const} */ ([
  { group: 'Home', routes: ['/'] },
  {
    group: 'Explain',
    routes: ['/how-it-works', '/what-is-taruu', '/about', '/faq', '/pricing', '/support', '/download', '/economics'],
  },
  { group: 'Civic', routes: ['/explore', '/feed', '/knesset', '/government', '/mandate', '/votes', '/votes/archive'] },
  { group: 'Act', routes: ['/sign-in', '/sign-up'] },
  { group: 'Money & legal', routes: ['/coin', '/treasury', '/store', '/store/cart', '/privacy', '/terms', '/refund'] },
]);

/** Every route, in group order. */
export const ROUTES = ROUTE_GROUPS.flatMap((entry) => entry.routes);

/** A route's file stem: `home` for the root, the path with `_` for `/` otherwise. */
export const stemOf = (route) => (route === '/' ? 'home' : route.slice(1).replaceAll('/', '_'));
