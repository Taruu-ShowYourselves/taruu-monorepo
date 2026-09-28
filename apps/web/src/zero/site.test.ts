import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FRONT_PAGE_CHAPTERS } from '@/components/press/CinematicIntro/thesisBeats';
import { chapterDoor, CHAPTER_DOORS } from '@/components/press/sections/ChapterCta.copy';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import { LOCALITY_DESK_COPY } from '@/components/press/GeoGate/LocalityDesk.copy';
import { KNESSET_DESK_COPY } from '@/components/press/sections/KnessetDesk.copy';
import { KNESSET_SCOPE } from '@sync/shared';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { composeRecord } from '@/lib/living-consensus/closed';
import { ANSWER_SYMBOLS, VERSIONS } from '@/lib/zero-dom/limits';
import { SURFACE_WORDS } from './day';
import { LAUNCH_AT } from '@/lib/launch';
import { isTown, quickPicksFor } from '@/lib/locality';
import { composeSite, type Locality, type National, type SiteInput } from './site';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');

const open = (id: string, hours: number, heat = 10, title = `נושא ${id}`): CivicBallot => ({
  vote: {
    id,
    title,
    municipality: 'רעננה',
    category: 'traffic',
    heat,
    participants: 0,
    endDate: new Date(NOW + hours * 3_600_000).toISOString(),
  },
  openedAt: null,
  summary: null,
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
  ],
  source: null,
});

/** Knesset agenda items as the sync writes them: citations, hottest last. */
const bills = (count: number): National => ({
  open: Array.from({ length: count }, (_, index) =>
    open(`k${index}`, 50, index, `הצעת חוק נושא ${index} (תיקון מס' ${index + 1}), התשפ"ו-2026`)
  ).map((ballot) => ({ ...ballot, vote: { ...ballot.vote, municipality: KNESSET_SCOPE } })),
  unavailable: false,
  record: null,
});

const nowhere: Locality = { home: null, detected: null, failed: null };

const input = (count = 5, national = bills(3), locality = nowhere): SiteInput => ({
  national,
  locality,
  civic: {
    municipality: 'רעננה',
    open: Array.from({ length: count }, (_, index) => open(`q${index}`, 10 + index * 30)),
    unavailable: false,
    record: null,
  },
  locale: 'he',
  copy: CIVIC_VOTES_COPY.he,
  words: SURFACE_WORDS.he,
  titleScale: 1.5,
  now: NOW,
});

/** The app router's locale segment: a page the site leaves for must exist in it. */
const PAGES = path.resolve(__dirname, '../app/[locale]');

/** The app router serves `page`: each segment its own directory, or a dynamic one. */
const serves = (page: string): boolean => {
  let dir = PAGES;
  for (const segment of page.split('/')) {
    const exact = path.join(dir, decodeURIComponent(segment));
    const dynamic = readdirSync(dir).find((name) => name.startsWith('['));
    if (existsSync(exact)) dir = exact;
    else if (dynamic) dir = path.join(dir, dynamic);
    else return false;
  }
  return existsSync(path.join(dir, 'page.tsx'));
};

const variants = [...new Set(VERSIONS.map(({ variant }) => variant))];

describe('composeSite', () => {
  it.each(variants)(
    '%s: the site runs opening, day, national, locality, join, argument, colophon',
    (variant) => {
      const site = composeSite(variant, input());
      const run = site.filter(({ steps }) => !steps).map(({ id }) => id);
      expect(run[0]).toBe('opening');
      expect(run.at(-1)).toBe('colophon');
      const join = run.indexOf('join');
      expect(run.slice(join - 2, join)).toEqual(['knesset', 'locality']);
      expect(run.slice(join + 1, -1)).toEqual(FRONT_PAGE_CHAPTERS.map((index) => `claim-${index}`));
      expect(site[0].content.answers).toBeUndefined();
      expect(site[0].content.titleScale).toBe(1.5);
    }
  );

  it.each(variants)('%s: every choice and step leads somewhere that exists', (variant) => {
    const site = composeSite(variant, input());
    const ids = new Set(site.map(({ id }) => id));
    expect(ids.size).toBe(site.length);
    for (const screen of site) {
      for (const target of Object.values(screen.opens)) expect(ids.has(target)).toBe(true);
      for (const page of Object.values(screen.leaves ?? {})) {
        expect(serves(page), page).toBe(true);
      }
      if (screen.steps) {
        expect(ids.has(screen.steps.forward)).toBe(true);
        expect(ids.has(screen.steps.back)).toBe(true);
      }
      const answers = new Set(screen.content.answers?.map(({ id }) => id));
      for (const choice of [
        ...Object.keys(screen.opens),
        ...Object.keys(screen.leaves ?? {}),
        ...Object.keys(screen.acts ?? {}),
      ]) {
        expect(answers.has(choice)).toBe(true);
      }
    }
  });

  it('opens each route off the run: back to the ask, on to the argument, out to its page', () => {
    const site = composeSite('next', input());
    for (const route of HOW_TO_JOIN_COPY.he.routes) {
      const screen = site.find(({ id }) => id === `route-${route.index}`);
      expect(screen?.steps).toEqual({ forward: `claim-${FRONT_PAGE_CHAPTERS[0]}`, back: 'join' });
      expect(screen?.leaves).toEqual({ go: route.href });
      expect(site.find(({ id }) => id === 'join')?.opens[route.index]).toBe(screen?.id);
    }
  });

  describe('the national desk', () => {
    const desk = (national: National) =>
      composeSite('next', input(5, national)).filter(
        ({ id, steps }) => id === 'knesset' || steps?.back === 'knesset'
      );

    it('offers its print run hottest first, the subject of each citation as the choice', () => {
      const [front] = desk(bills(3));
      expect(front.content.answers?.map(({ id }) => id)).toEqual(['k2', 'k1', 'k0']);
      expect(front.content.answers?.[0].label).toBe('נושא 2');
      expect(front.content.body).toEqual([KNESSET_DESK_COPY.he.standfirst]);
    });

    it('holds no more choices than there are marks', () => {
      const [front] = desk(bills(ANSWER_SYMBOLS.length + 4));
      expect(front.content.answers).toHaveLength(ANSWER_SYMBOLS.length);
    });

    it('asks each bill off the run: on through the run, back to the desk, then on to join', () => {
      const [, ...asked] = desk(bills(3));
      expect(asked.map(({ id, steps }) => [id, steps])).toEqual([
        ['k2', { forward: 'k1', back: 'knesset' }],
        ['k1', { forward: 'k0', back: 'knesset' }],
        ['k0', { forward: 'locality', back: 'knesset' }],
      ]);
      expect(asked[0].content.title).toBe('נושא 2');
      expect(asked[0].content.header.startsWith('הצעת חוק')).toBe(true);
      expect(asked[0].content.body).toEqual(['תיקון 3']);
      expect(asked[0].content.answers).toEqual(asked[0].ballot?.options);
    });

    it("follows the desk with what the Knesset decided, which opens the desk's first question", () => {
      const decided = composeRecord([
        {
          id: 'kc1',
          title: 'נסגר בכנסת',
          scope: KNESSET_SCOPE,
          category: null,
          openedAt: null,
          closedAt: new Date(NOW - 3_600_000).toISOString(),
          participants: 3,
          results: [
            { id: 'kc1-a', label: 'בעד', votes: 2 },
            { id: 'kc1-b', label: 'נגד', votes: 1 },
          ],
        },
      ]);
      const site = composeSite('next', input(5, { ...bills(2), record: decided }));
      const run = site.filter(({ steps }) => !steps).map(({ id }) => id);
      expect(run.slice(run.indexOf('knesset'), run.indexOf('locality'))).toEqual([
        'knesset',
        'knesset-record',
        'd-kc1',
      ]);
      const summary = site.find(({ id }) => id === 'knesset-record');
      expect(summary?.content.header).toContain(CIVIC_VOTES_COPY.he.recordKnesset);
      expect(summary?.opens['to-open']).toBe('k1');
      expect(site.find(({ id }) => id === 'k0')?.steps?.forward).toBe('knesset-record');
    });

    it('tells an agenda item nothing residents did not do: its clause, or no line', () => {
      const plain = {
        ...bills(1),
        open: bills(1).open.map((ballot) => ({
          ...ballot,
          vote: { ...ballot.vote, title: 'הצעת חוק הגנת הצרכן' },
        })),
      };
      const [, asked] = desk(plain);
      expect(asked.content.title).toBe('הגנת הצרכן');
      expect(asked.content.body).toEqual([]);
    });

    it('tells two amendments to one law apart by their clauses', () => {
      const same = {
        ...bills(2),
        open: bills(2).open.map((ballot, index) => ({
          ...ballot,
          vote: {
            ...ballot.vote,
            title: `הצעת חוק הגנת הצרכן (תיקון מס' ${index + 7}), התשפ"ו-2026`,
          },
        })),
      };
      const labels = desk(same)[0].content.answers?.map(({ label }) => label) ?? [];
      expect(new Set(labels).size).toBe(2);
      expect(labels.every((label) => label.startsWith('הגנת הצרכן'))).toBe(true);
    });

    it('says why it is empty, and leaves for its page', () => {
      const [empty] = desk({ open: [], unavailable: false, record: null });
      expect(empty.content.body).toEqual([
        KNESSET_DESK_COPY.he.emptyLede,
        KNESSET_DESK_COPY.he.emptyNote,
      ]);
      expect(empty.leaves).toEqual({ about: 'knesset' });
      const [failed] = desk({ open: [], unavailable: true, record: null });
      expect(failed.content.body).toEqual([CIVIC_VOTES_COPY.he.unavailable]);
    });
  });

  describe('the locality desk', () => {
    const desk = (locality: Locality) =>
      composeSite('next', input(5, bills(3), locality)).filter(({ id }) =>
        id.startsWith('locality')
      );
    const words = LOCALITY_DESK_COPY.he;

    it('asks for the town, offering the device and the largest towns', () => {
      const [ask] = desk(nowhere);
      expect(ask.content.title).toBe(words.askHeadline);
      expect(ask.content.body).toEqual([words.askLede, words.privacy]);
      expect(ask.acts?.locate).toEqual({ kind: 'locate' });
      expect(Object.values(ask.acts ?? {}).filter(({ kind }) => kind === 'town')).toEqual(
        quickPicksFor(null).map(({ name }) => ({ kind: 'town', town: name }))
      );
    });

    it("names the reader's town once chosen, and leaves it out of the picks", () => {
      const home = quickPicksFor(null)[0].name;
      const [settled] = desk({ ...nowhere, home });
      expect(settled.content.title).toBe(`${words.settledLede} ${home}`);
      const towns = Object.values(settled.acts ?? {}).flatMap((act) =>
        act.kind === 'town' ? [act.town] : []
      );
      expect(towns).not.toContain(home);
    });

    it('asks before a position counts: yes reads that town, no returns to the desk', () => {
      const [, confirm] = desk({ ...nowhere, detected: 'רעננה' });
      expect(confirm.content.title).toBe(`${words.confirmLede} רעננה`);
      expect(confirm.acts?.yes).toEqual({ kind: 'town', town: 'רעננה' });
      expect(confirm.opens.no).toBe('locality');
      expect(confirm.steps).toEqual({ forward: 'join', back: 'locality' });
    });

    it('offers only towns a reader can stand in', () => {
      for (const { name } of quickPicksFor(null)) expect(isTown(name)).toBe(true);
      expect(isTown(KNESSET_SCOPE)).toBe(false);
      expect(isTown('<script>')).toBe(false);
    });

    it('says why the device found no town', () => {
      for (const [failed, line] of [
        ['unsupported', words.errNoGeoSupport],
        ['nearby', words.errNoMatchNearby],
        ['permission', words.errNoPermission],
      ] as const) {
        const [ask] = desk({ ...nowhere, failed });
        expect(ask.content.body[0]).toBe(line);
      }
    });
  });

  describe('the argument', () => {
    it('prints the claims the front page prints, each with its door', () => {
      const claims = composeSite('next', input()).filter(({ id }) => id.startsWith('claim-'));
      expect(claims.map(({ id }) => id)).toEqual(FRONT_PAGE_CHAPTERS.map((i) => `claim-${i}`));
      claims.forEach((claim, at) => {
        const door = chapterDoor(CHAPTER_DOORS[FRONT_PAGE_CHAPTERS[at]], null, 'he');
        expect(claim.leaves).toEqual({ door: door.path });
        expect(claim.content.answers?.[0].label).toBe(door.label);
      });
    });

    it("opens the reader's own town where they chose one", () => {
      const home = quickPicksFor(null)[0].name;
      const site = composeSite('next', input(5, bills(3), { ...nowhere, home }));
      const [claim] = site.filter(({ id }) => id.startsWith('claim-'));
      const door = chapterDoor(CHAPTER_DOORS[FRONT_PAGE_CHAPTERS[0]], home, 'he');
      expect(claim.leaves).toEqual({ door: door.path });
      expect(serves(door.path)).toBe(true);
    });
  });

  it.each(variants)(
    '%s: neutral - how many answered, and how closed ballots split, change no id or order',
    (variant) => {
      const withCounts = (participants: number): SiteInput => {
        const base = input();
        return {
          ...base,
          civic: {
            ...base.civic,
            open: base.civic.open.map((ballot, index) => ({
              ...ballot,
              vote: { ...ballot.vote, participants: participants * (index + 1) },
            })),
          },
          national: {
            ...base.national,
            open: base.national.open.map((ballot) => ({
              ...ballot,
              vote: { ...ballot.vote, participants },
            })),
          },
        };
      };
      const order = (site: ReturnType<typeof composeSite>) =>
        site.map(({ id, content }) => [id, content.answers?.map(({ id: answer }) => answer)]);
      expect(order(composeSite(variant, withCounts(900)))).toEqual(
        order(composeSite(variant, withCounts(0)))
      );
    }
  );

  it('prints the copy without its emphasis marks', () => {
    for (const screen of composeSite('next', input())) {
      expect(screen.content.title ?? '').not.toContain('*');
      for (const line of screen.content.body) expect(line).not.toContain('*');
    }
  });

  it('asks residents not to miss the first vote before the launch, the next after it', () => {
    const title = (now: number) =>
      composeSite('next', { ...input(), now }).find(({ id }) => id === 'colophon')?.content.title;
    const words = COLOPHON_COPY.he;
    expect(title(LAUNCH_AT)).toBe(`${words.subHead} ${words.subHeadRedLive}`);
    expect(title(LAUNCH_AT - 1)).toBe(`${words.subHead} ${words.subHeadRed}`);
  });

  it('places every screen of the site on one rail', () => {
    const site = composeSite('duel', input());
    const run = site.filter(({ steps }) => !steps);
    run.forEach(({ content }, at) =>
      expect(content.progress).toEqual({ at: at + 1, of: run.length })
    );
  });
});
