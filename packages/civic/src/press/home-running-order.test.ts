import { describe, expect, it } from 'vitest';
import { DESK_TABS, SECTION_NAMES } from './home-sections';
import {
  appearancesOf,
  catalogueOf,
  COMPOSE_SOURCES,
  composeChannel,
  composerCatalogue,
  HOME_DESKS,
  HOME_PIECES,
  isComposePath,
  orderLine,
  parseMessage,
  parseOrder,
  previewWindowName,
  RUNNING_ORDERS,
  SECTIONS_OF,
  sectionsOf,
  serializeOrder,
  sessionOf,
  unplacedOf,
} from './home-running-order';

const PAGES = Object.keys(RUNNING_ORDERS) as (keyof typeof RUNNING_ORDERS)[];

describe("the home's running orders", () => {
  it('names every desk by its census section, which the desk marks first', () => {
    for (const desk of HOME_DESKS) {
      expect(SECTION_NAMES).toContain(desk);
      expect(SECTIONS_OF[desk][0]).toBe(desk);
    }
  });

  it("marks each page's census in its running order, the tabbed desk with its national panel", () => {
    // Of the claims only the score marks a census section: `claim`, as the score sheet does;
    // the account's ask beside the app is the home's `join`.
    expect(sectionsOf(RUNNING_ORDERS.home)).toEqual(['opening', 'claim', 'join']);
    expect(SECTIONS_OF['app-join']).toEqual(['join']);
    expect(SECTIONS_OF['claim-score']).toEqual(['claim']);
    expect(SECTIONS_OF['claim-listen']).toEqual([]);
    expect(SECTIONS_OF['claim-majority']).toEqual([]);
    expect(SECTIONS_OF.thesis).toEqual([]);
    expect(sectionsOf(RUNNING_ORDERS['bento-notch'])).toEqual([
      'opening',
      DESK_TABS.block,
      DESK_TABS.panels.national,
      'locality-desk',
      'join',
      'claim',
      'map-desk',
    ]);
    for (const page of PAGES) {
      const census = sectionsOf(RUNNING_ORDERS[page]);
      expect(new Set(census).size).toBe(census.length);
    }
  });

  it('prints only known pieces, each once per page', () => {
    for (const order of Object.values(RUNNING_ORDERS)) {
      for (const piece of order) expect(HOME_PIECES).toContain(piece);
      expect(new Set(order).size).toBe(order.length);
    }
  });

  it('finds where each page prints a piece, counted from 1', () => {
    expect(appearancesOf('claim', COMPOSE_SOURCES)).toEqual([{ page: 'bento-notch', position: 5 }]);
    expect(appearancesOf('claim-score', COMPOSE_SOURCES)).toEqual([{ page: 'home', position: 4 }]);
    expect(appearancesOf('people', COMPOSE_SOURCES)).toEqual([{ page: 'home', position: 5 }]);
    expect(appearancesOf('claim-majority', COMPOSE_SOURCES)).toEqual([]);
    expect(appearancesOf('consensus-desk', COMPOSE_SOURCES)).toEqual([
      { page: 'bento-notch', position: 2 },
    ]);
    expect(appearancesOf('film', COMPOSE_SOURCES)).toEqual([]);
  });

  it('opens the home on the hero over the vote desk and keeps the booth in the bento study', () => {
    expect(RUNNING_ORDERS.home.slice(0, 2)).toEqual(['opening-hero', 'opening-desk']);
    expect(appearancesOf('opening-hero', PAGES)).toEqual([{ page: 'home', position: 1 }]);
    expect(appearancesOf('opening-desk', PAGES)).toEqual([{ page: 'home', position: 2 }]);
    expect(appearancesOf('opening-notch', PAGES)).toEqual([{ page: 'bento-notch', position: 1 }]);
  });

  it("marks the home's opening once, at the vote desk: the hero over it is no census section", () => {
    expect(SECTIONS_OF['opening-hero']).toEqual([]);
    expect(SECTIONS_OF['opening-desk']).toEqual(['opening']);
    expect(sectionsOf(['opening-hero', 'opening-desk'])).toEqual(['opening']);
  });

  it('prints the canvas page under the desk: we listen, the score, the people behind it', () => {
    expect(RUNNING_ORDERS.home.slice(2, 5)).toEqual(['claim-listen', 'claim-score', 'people']);
    expect(SECTIONS_OF.people).toEqual([]);
    // The live map and the score sheet print on the bento study, not on the home.
    expect(appearancesOf('map-desk', ['home'])).toEqual([]);
    expect(appearancesOf('claim', ['home'])).toEqual([]);
    expect(appearancesOf('map-desk', COMPOSE_SOURCES)).toEqual([
      { page: 'bento-notch', position: 6 },
    ]);
    expect(appearancesOf('thesis', PAGES)).toEqual([]);
  });

  it('closes the home on the account and the app, just before the colophon', () => {
    expect(RUNNING_ORDERS.home).toEqual([
      'opening-hero',
      'opening-desk',
      'claim-listen',
      'claim-score',
      'people',
      'app-join',
    ]);
    expect(RUNNING_ORDERS.home.at(-1)).toBe('app-join');
    expect(SECTIONS_OF['app-join']).toEqual(['join']);
    expect(appearancesOf('app-join', PAGES)).toEqual([{ page: 'home', position: 6 }]);
  });

  it('catalogues each piece once, grouped by the pages that print it', () => {
    expect(catalogueOf(COMPOSE_SOURCES)).toEqual([
      {
        pages: ['home'],
        pieces: [
          'opening-hero',
          'opening-desk',
          'claim-listen',
          'claim-score',
          'people',
          'app-join',
        ],
      },
      {
        pages: ['bento-notch'],
        pieces: ['opening-notch', 'consensus-desk', 'locality-desk', 'join', 'claim', 'map-desk'],
      },
    ]);
  });

  it('holds the pieces no compared page prints as unplaced, and only those', () => {
    expect(unplacedOf(COMPOSE_SOURCES)).toEqual([
      'opening-spotlight',
      'opening-triptych',
      'film',
      'claim-majority',
      'thesis',
      'national-board',
    ]);
    const printed: ReadonlySet<string> = new Set(PAGES.flatMap((page) => RUNNING_ORDERS[page]));
    expect(unplacedOf(PAGES)).toEqual(HOME_PIECES.filter((piece) => !printed.has(piece)));
  });

  it("ends the composer's catalogue with the unplaced, so it offers every piece once", () => {
    expect(composerCatalogue(COMPOSE_SOURCES)).toEqual([
      ...catalogueOf(COMPOSE_SOURCES),
      {
        pages: [],
        pieces: [
          'opening-spotlight',
          'opening-triptych',
          'film',
          'claim-majority',
          'thesis',
          'national-board',
        ],
      },
    ]);
    const offered = composerCatalogue(COMPOSE_SOURCES).flatMap((group) => group.pieces);
    expect([...offered].sort()).toEqual([...HOME_PIECES].sort());
    expect(composerCatalogue(PAGES).at(-1)?.pages).toEqual([]);
  });

  it('catalogues every piece of every page it is given', () => {
    const pieces = catalogueOf(PAGES).flatMap((group) => group.pieces);
    expect(new Set(pieces)).toEqual(new Set(PAGES.flatMap((page) => RUNNING_ORDERS[page])));
    expect(new Set(pieces).size).toBe(pieces.length);
  });
});

describe("the composer's query", () => {
  it('round-trips an order', () => {
    const order = ['opening-notch', 'claim', 'join'] as const;
    expect(parseOrder(serializeOrder(order))).toEqual(order);
  });

  it('drops unknown pieces and repeats, and reads a repeated parameter as one list', () => {
    expect(parseOrder('film, nope,film,join')).toEqual(['film', 'join']);
    expect(parseOrder(['claim', 'join,claim'])).toEqual(['claim', 'join']);
    expect(parseOrder(undefined)).toEqual([]);
    expect(parseOrder('')).toEqual([]);
  });

  it("prints an order as the table's line", () => {
    expect(orderLine('home', ['opening-notch', 'join'])).toBe("'home': ['opening-notch', 'join'],");
  });

  it('accepts a session key only in its own alphabet', () => {
    expect(sessionOf('a1b2-c3')).toBe('a1b2-c3');
    expect(sessionOf(['x9', 'y8'])).toBe('x9');
    expect(sessionOf('a b')).toBeNull();
    expect(sessionOf(undefined)).toBeNull();
  });

  it('scopes the channel and the window by edition and session', () => {
    expect(composeChannel('k1', 'he')).not.toBe(composeChannel('k1', 'en'));
    expect(composeChannel('k1', 'he')).not.toBe(composeChannel('k2', 'he'));
    expect(previewWindowName('k1', 'he')).not.toBe(previewWindowName('k2', 'he'));
  });

  it('reads only the two messages it knows', () => {
    expect(parseMessage({ kind: 'ask' })).toEqual({ kind: 'ask' });
    expect(parseMessage({ kind: 'order', order: 'film' })).toEqual({
      kind: 'order',
      order: 'film',
    });
    expect(parseMessage({ kind: 'order', order: 3 })).toBeNull();
    expect(parseMessage('ask')).toBeNull();
    expect(parseMessage(null)).toBeNull();
  });

  it("knows the composer's routes in either edition", () => {
    expect(isComposePath('/compose')).toBe(true);
    expect(isComposePath('/en/compose/preview')).toBe(true);
    expect(isComposePath('/composer')).toBe(false);
    expect(isComposePath('/')).toBe(false);
  });
});
