import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { THESIS_BEATS } from '@/components/press/CinematicIntro/thesisBeats';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { VERSIONS } from '@/lib/zero-dom/limits';
import { SURFACE_WORDS, type DayInput } from './day';
import { composeSite } from './site';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');

const open = (id: string, hours: number): CivicBallot => ({
  vote: {
    id,
    title: `נושא ${id}`,
    municipality: 'רעננה',
    category: 'traffic',
    heat: 10,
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

const input = (count = 5): DayInput => ({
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
  it.each(variants)('%s: the site runs opening, day, join, argument, colophon', (variant) => {
    const site = composeSite(variant, input());
    const run = site.filter(({ steps }) => !steps).map(({ id }) => id);
    expect(run[0]).toBe('opening');
    expect(run.at(-1)).toBe('colophon');
    const join = run.indexOf('join');
    expect(run.slice(join + 1, -1)).toEqual(THESIS_BEATS.he.map((_, index) => `claim-${index}`));
    expect(site[0].content.answers).toBeUndefined();
    expect(site[0].content.titleScale).toBe(1.5);
  });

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
