/**
 * The home's running orders as data (docs/HOME_COMPOSER.md §2): every piece
 * a home page can print, each page's order of them, and what follows from
 * the orders - where each page prints a piece, the catalogue the composer
 * shows, and the composer's query and channel. The pages render through this
 * table, so changing the home's order is one line here, and nothing about a
 * piece's provenance is written down twice. Pure: no React, no DOM.
 */

import { DESK_TABS, type HomeSection } from './home-sections';

/**
 * The desks the bento studies print under their openings, by their census
 * names (`HomeSection`), in order. The evidence comes first: the tabbed
 * desk of what is open and what closed. The locality desk asks the reader's town in
 * the page's own flow, which also stands the site's GeoGate down. The ask
 * sits right behind the evidence, since "how do I take part" is the next
 * question rather than the page's goodbye. One claim stays on the front page,
 * the score, because the desks cannot make it themselves: all of this adds up
 * to a number the authority carries into the next election. The live map
 * closes, every open municipal topic pinned to its town.
 */
export const HOME_DESKS = [
  'consensus-desk',
  'locality-desk',
  'join',
  'claim',
  'map-desk',
] as const satisfies readonly HomeSection[];

/**
 * Every piece a home page can print: the openings (the hero over the vote
 * desk and the vote desk itself, docs/HOME_VOTE_DESK.md; the spotlight on the
 * open votes, docs/HOME_SPOTLIGHT.md, and the bento studies' two), the
 * film, the desks, the claims, each a band of its own (`claim-listen`,
 * `claim-majority`, `claim-score`: docs/HOME_VOTE_DESK.md "The claims"), the
 * four claims as standing chapters (`thesis`, each claim in front of its
 * evidence), the national status board
 * (docs/HOME_SHEETS.md §3.6), and the account and app sheet that closes the
 * home before the colophon (docs/HOME_VOTE_DESK.md §2). A piece no page
 * prints stays here, so the composer still offers it.
 */
export const HOME_PIECES = [
  'opening-hero',
  'opening-desk',
  'opening-spotlight',
  'opening-triptych',
  'opening-notch',
  'film',
  ...HOME_DESKS,
  'claim-listen',
  'claim-majority',
  'claim-score',
  'people',
  'thesis',
  'national-board',
  'app-join',
] as const;
export type HomePiece = (typeof HOME_PIECES)[number];

export const isHomePiece = (name: string): name is HomePiece =>
  (HOME_PIECES as readonly string[]).includes(name);

/**
 * The census sections each piece marks, in reading order: an opening is
 * its page's `opening`, and on the home that is the vote desk, the hero
 * over it marking none; the tabbed desk is its block and, inside it, its
 * national panel (`DESK_TABS`); the score is `claim`, as the score sheet or
 * as the home's score claim; the film, the other claims, the standing
 * chapters and the account and app sheet are not census sections.
 */
export const SECTIONS_OF: Readonly<Record<HomePiece, readonly HomeSection[]>> = {
  'opening-hero': [],
  'opening-desk': ['opening'],
  'opening-spotlight': ['opening'],
  'opening-triptych': ['opening'],
  'opening-notch': ['opening'],
  film: [],
  'consensus-desk': [DESK_TABS.block, DESK_TABS.panels.national],
  'locality-desk': ['locality-desk'],
  join: ['join'],
  claim: ['claim'],
  'map-desk': ['map-desk'],
  'claim-listen': [],
  'claim-majority': [],
  'claim-score': ['claim'],
  people: [],
  thesis: [],
  'national-board': ['national-board'],
  'app-join': ['join'],
};

/** The census a running order marks: its pieces' sections, in reading order. */
export const sectionsOf = (pieces: readonly HomePiece[]): readonly HomeSection[] =>
  pieces.flatMap((piece) => SECTIONS_OF[piece]);

/**
 * Each page that prints the home, and its order. The home opens on the
 * hero (docs/HOME_VOTE_DESK.md §2, owner direction 2026-12-16): the paper's
 * reminder beside the two leading open ballots, seated live in their
 * chambers. Under it the vote desk (owner direction 2026-12-15): one open
 * Knesset or municipal ballot answered in one tap, its population picture
 * as its background; under the desk the page the design canvas draws
 * (owner direction 2026-12-23, docs/HOME_CANVAS_BUILD.md): we listen, the
 * score, the people behind every score, then, just before the colophon,
 * the account's ask beside the app. The civic majority stays a piece the
 * composer offers. Each bento study prints its own opening
 * over the desks.
 */
export const RUNNING_ORDERS = {
  home: ['opening-hero', 'opening-desk', 'claim-listen', 'claim-score', 'people', 'app-join'],
  'bento-triptych': ['opening-triptych', ...HOME_DESKS],
  'bento-notch': ['opening-notch', ...HOME_DESKS],
} as const satisfies Record<string, readonly HomePiece[]>;
export type RunningOrderPage = keyof typeof RUNNING_ORDERS;

/** Where each page lives, without its locale prefix. */
export const PAGE_PATHS: Readonly<Record<RunningOrderPage, string>> = {
  home: '/',
  'bento-triptych': '/bento/triptych',
  'bento-notch': '/bento/notch',
};

const orderOf = (page: RunningOrderPage): readonly HomePiece[] => RUNNING_ORDERS[page];

/** The pages the composer compares. */
export const COMPOSE_SOURCES = [
  'home',
  'bento-notch',
] as const satisfies readonly RunningOrderPage[];

/** One page printing a piece, at a position counted from 1. */
export interface Appearance {
  readonly page: RunningOrderPage;
  readonly position: number;
}

/** Where each of `pages` prints `piece`. */
export const appearancesOf = (
  piece: HomePiece,
  pages: readonly RunningOrderPage[]
): readonly Appearance[] =>
  pages.flatMap((page) => {
    const index = orderOf(page).indexOf(piece);
    return index < 0 ? [] : [{ page, position: index + 1 }];
  });

/** A run of the catalogue: the pieces printed by exactly the same pages. */
export interface CatalogueGroup {
  readonly pages: readonly RunningOrderPage[];
  readonly pieces: readonly HomePiece[];
}

/**
 * Every piece `pages` print, each once, grouped by the set of pages that
 * print it; pieces and groups both keep the order they first appear in.
 */
export const catalogueOf = (pages: readonly RunningOrderPage[]): readonly CatalogueGroup[] => {
  const pieces = [...new Set(pages.flatMap(orderOf))];
  const printers = (piece: HomePiece) => pages.filter((page) => orderOf(page).includes(piece));
  return pieces.reduce<readonly CatalogueGroup[]>((groups, piece) => {
    const by = printers(piece);
    const key = by.join(' ');
    const at = groups.findIndex((group) => group.pages.join(' ') === key);
    return at < 0
      ? [...groups, { pages: by, pieces: [piece] }]
      : groups.map((group, index) =>
          index === at ? { ...group, pieces: [...group.pieces, piece] } : group
        );
  }, []);
};

/**
 * The pieces none of `pages` prints, in the table's order: a sheet built
 * before its place on a page is chosen. The composer catalogues them last,
 * so a new piece is placed from there.
 */
export const unplacedOf = (pages: readonly RunningOrderPage[]): readonly HomePiece[] =>
  HOME_PIECES.filter((piece) => pages.every((page) => !orderOf(page).includes(piece)));

/**
 * The composer's catalogue: what `pages` print, grouped as `catalogueOf`
 * groups it, then the pieces none of them prints as one group printed by
 * no page, so every piece of the table can be chosen.
 */
export const composerCatalogue = (
  pages: readonly RunningOrderPage[]
): readonly CatalogueGroup[] => {
  const unplaced = unplacedOf(pages);
  return unplaced.length === 0
    ? catalogueOf(pages)
    : [...catalogueOf(pages), { pages: [], pieces: unplaced }];
};

/* ---- the composer's query and channel ---------------------------------- */

/** The query parameter holding a selection in order, and the composer session's. */
export const ORDER_PARAM = 's';
export const SESSION_PARAM = 'k';

/**
 * A selection from its query value: known pieces only, each once, in order.
 * A repeated parameter reads as one list; an absent one is an empty order.
 */
export const parseOrder = (raw: string | readonly string[] | undefined): readonly HomePiece[] => {
  const text = typeof raw === 'string' ? raw : (raw ?? []).join(',');
  return [
    ...new Set(
      text
        .split(',')
        .map((part) => part.trim())
        .filter(isHomePiece)
    ),
  ];
};

export const serializeOrder = (pieces: readonly HomePiece[]): string => pieces.join(',');

/** The order as the table's line for `page`, so a chosen order lands here in one paste. */
export const orderLine = (page: RunningOrderPage, pieces: readonly HomePiece[]): string =>
  `'${page}': [${pieces.map((piece) => `'${piece}'`).join(', ')}],`;

const SESSION = /^[a-z0-9-]{1,36}$/i;

/** A composer session's key from its query value, or null when it is not one. */
export const sessionOf = (raw: string | readonly string[] | undefined): string | null => {
  const value = typeof raw === 'string' ? raw : raw?.[0];
  return value !== undefined && SESSION.test(value) ? value : null;
};

/** The channel a composer session and its preview share, per edition. */
export const composeChannel = (session: string, locale: string): string =>
  `taruu:compose:${locale}:${session}`;

/** The name of the window a composer session opens and reuses for its preview. */
export const previewWindowName = (session: string, locale: string): string =>
  `taruu-compose-${locale}-${session}`;

/** What the composer and its preview say to each other. */
export type ComposeMessage =
  | { readonly kind: 'order'; readonly order: string }
  | { readonly kind: 'ask' };

export const parseMessage = (data: unknown): ComposeMessage | null => {
  if (typeof data !== 'object' || data === null) return null;
  const { kind, order } = data as { kind?: unknown; order?: unknown };
  if (kind === 'ask') return { kind };
  if (kind === 'order' && typeof order === 'string') return { kind, order };
  return null;
};

/** The composer's routes, in any edition: editorial, never readership. */
const COMPOSE_PATH = /^\/(?:[a-z]{2}\/)?compose(?:\/|$)/;
export const isComposePath = (pathname: string): boolean => COMPOSE_PATH.test(pathname);
