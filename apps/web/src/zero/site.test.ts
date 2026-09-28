import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { THESIS_BEATS } from '@/components/press/CinematicIntro/thesisBeats';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import { KNESSET_DESK_COPY } from '@/components/press/sections/KnessetDesk.copy';
import { KNESSET_SCOPE } from '@sync/shared';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { composeRecord } from '@/lib/living-consensus/closed';
import { ANSWER_SYMBOLS, VERSIONS } from '@/lib/zero-dom/limits';
import { SURFACE_WORDS } from './day';
import { composeSite, type National, type SiteInput } from './site';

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

const input = (count = 5, national = bills(3)): SiteInput => ({
  national,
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

const variants = [...new Set(VERSIONS.map(({ variant }) => variant))];

describe('composeSite', () => {
  it.each(variants)(
    '%s: the site runs opening, day, the national desk, join, argument, colophon',
    (variant) => {
      const site = composeSite(variant, input());
      const run = site.filter(({ steps }) => !steps).map(({ id }) => id);
      expect(run[0]).toBe('opening');
      expect(run.at(-1)).toBe('colophon');
      const join = run.indexOf('join');
      expect(run[join - 1]).toBe('knesset');
      expect(run.slice(join + 1, -1)).toEqual(THESIS_BEATS.he.map((_, index) => `claim-${index}`));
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
        expect(existsSync(path.join(PAGES, page, 'page.tsx')), page).toBe(true);
      }
      if (screen.steps) {
        expect(ids.has(screen.steps.forward)).toBe(true);
        expect(ids.has(screen.steps.back)).toBe(true);
      }
      const answers = new Set(screen.content.answers?.map(({ id }) => id));
      for (const choice of [...Object.keys(screen.opens), ...Object.keys(screen.leaves ?? {})]) {
        expect(answers.has(choice)).toBe(true);
      }
    }
  });

  it('opens each route off the run: back to the ask, on to the argument, out to its page', () => {
    const site = composeSite('next', input());
    for (const route of HOW_TO_JOIN_COPY.he.routes) {
      const screen = site.find(({ id }) => id === `route-${route.index}`);
      expect(screen?.steps).toEqual({ forward: 'claim-0', back: 'join' });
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
        ['k0', { forward: 'join', back: 'knesset' }],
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
      expect(run.slice(run.indexOf('knesset'), run.indexOf('join'))).toEqual([
        'knesset',
        'knesset-record',
        'd-kc1',
      ]);
      const summary = site.find(({ id }) => id === 'knesset-record');
      expect(summary?.content.header).toContain(CIVIC_VOTES_COPY.he.recordKnesset);
      expect(summary?.opens['to-open']).toBe('k1');
      expect(site.find(({ id }) => id === 'k0')?.steps?.forward).toBe('knesset-record');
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

  it('prints the copy without its emphasis marks', () => {
    for (const screen of composeSite('next', input())) {
      expect(screen.content.title ?? '').not.toContain('*');
      for (const line of screen.content.body) expect(line).not.toContain('*');
    }
  });

  it('asks residents not to miss the next vote while one is open, the first otherwise', () => {
    const title = (count: number) =>
      composeSite('next', input(count)).find(({ id }) => id === 'colophon')?.content.title;
    const words = COLOPHON_COPY.he;
    expect(title(3)).toBe(`${words.subHead} ${words.subHeadRedLive}`);
    expect(title(0)).toBe(`${words.subHead} ${words.subHeadRed}`);
  });

  it('places every screen of the site on one rail', () => {
    const site = composeSite('duel', input());
    const run = site.filter(({ steps }) => !steps);
    run.forEach(({ content }, at) =>
      expect(content.progress).toEqual({ at: at + 1, of: run.length })
    );
  });
});
