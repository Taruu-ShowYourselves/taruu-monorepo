import { describe, expect, it } from 'vitest';
import { KNESSET_SEATS } from '@sync/shared';
import type { GovPosition, KnessetMember, MunicipalityCivicStats } from '@sync/shared/contracts';
import { PEOPLE_COPY } from '@sync/civic/press/People.copy';
import { GOV_COPY } from '@/components/press/government/copy';
import {
  authoritiesTabOf,
  factionsOf,
  holdsSeat,
  membersTabOf,
  NO_FACTION,
  ownersOf,
  restsOnAttendanceOnly,
} from './people-model';

const copy = PEOPLE_COPY.he;
const gov = GOV_COPY.he;

const position = (office: GovPosition['office'], portfolio: string | null = null): GovPosition => ({
  office,
  title: office,
  portfolio,
  factionName: null,
  knessetNum: 25,
  startDate: null,
  endDate: null,
});

let id = 0;
const member = (
  name: string,
  faction: string | null,
  {
    seated = true,
    offices = [] as GovPosition[],
    overall = -10 as number | null,
    participation = -10 as number | null,
    alignment = null as number | null,
    trust = null as number | null,
    asOf = '2026-08-10',
  } = {}
): KnessetMember => {
  id += 1;
  const positions = [...offices, ...(seated ? [position('mk')] : [])];
  return {
    personId: id,
    slug: `slug-${id}`,
    fullName: name,
    firstName: name.split(' ')[0] ?? name,
    lastName: name.split(' ')[1] ?? name,
    factionName: faction,
    positions,
    topOffice: offices[0]?.office ?? 'mk',
    knessetNum: 25,
    source: { name: 'הכנסת', url: 'https://knesset.gov.il/odata', asOf },
    scores: {
      alignmentScore: alignment,
      participationScore: participation,
      trustScore: trust,
      overallScore: overall,
      matchedVotes: alignment === null ? 0 : 3,
      rollCalls: participation === null ? 0 : 78,
      recordedVotes: 40,
      reviewCount: trust === null ? 0 : 2,
      ratingAverage: trust === null ? null : 3,
    },
  };
};

/** `count` seat holders of one faction. */
const bloc = (faction: string, count: number): KnessetMember[] =>
  Array.from({ length: count }, (_, k) => member(`${faction} ${k}`, faction));

const context = {
  locale: 'he' as const,
  copy,
  gov,
  hrefOf: (slug: string) => `/government/${slug}`,
};

describe('who sits', () => {
  it('holds a seat only with the seat itself among the current positions', () => {
    expect(holdsSeat(member('א ב', 'הליכוד'))).toBe(true);
    expect(holdsSeat(member('ג ד', null, { seated: false, offices: [position('minister')] }))).toBe(
      false
    );
  });
});

describe('the factions', () => {
  it('orders by seats, ties by name', () => {
    const holders = [
      ...bloc('ג', 3),
      ...bloc('א', 5),
      ...bloc('ב', 3),
      ...['ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י'].flatMap((name) => bloc(name, 1)),
    ];
    const factions = factionsOf(holders, 'he', copy.noFaction);
    expect(factions.map((f) => [f.name, f.seats])).toEqual([
      ['א', 5],
      ['ב', 3],
      ['ג', 3],
      ['ד', 1],
      ['ה', 1],
      ['ו', 1],
      ['ז', 1],
      ['ח', 1],
      ['ט', 1],
      ['י', 1],
    ]);
  });

  it('trims the roster’s names, so one faction is one key', () => {
    const factions = factionsOf([member('א', 'הליכוד '), member('ב', 'הליכוד')], 'he', '-');
    expect(factions).toEqual([{ key: 'הליכוד', name: 'הליכוד', seats: 2 }]);
  });

  it('names a seat holder without a faction, apart from every faction', () => {
    const [none] = factionsOf([member('א', null)], 'he', copy.noFaction);
    expect(none).toMatchObject({ key: NO_FACTION, name: copy.noFaction, seats: 1 });
  });
});

describe('the seats', () => {
  it('lays each faction’s block in the factions’ order, a seat past the tally vacant', () => {
    const factions = factionsOf([...bloc('א', 2), ...bloc('ב', 1)], 'he', '-');
    expect(ownersOf(factions, 5)).toEqual([0, 0, 1, null, null]);
  });

  it('never seats more than the chamber holds', () => {
    const factions = factionsOf(bloc('א', 4), 'he', '-');
    expect(ownersOf(factions, 3)).toEqual([0, 0, 0]);
  });
});

describe('the members tab', () => {
  const roster = [
    ...bloc('הליכוד', 3),
    member('יואב קיש', null, { seated: false, offices: [position('minister', 'משרד החינוך')] }),
    member('אורית א', 'יש עתיד', { offices: [position('faction_chair')], asOf: '2026-07-01' }),
  ];
  const tab = membersTabOf(roster, 25, context);

  it('counts the chamber from the seat holders only, and lists the rest apart', () => {
    expect(tab.seats).toBe(KNESSET_SEATS);
    expect(tab.seated).toHaveLength(4);
    expect(tab.unseated.map((row) => row.name)).toEqual(['יואב קיש']);
    expect(tab.factions.reduce((sum, f) => sum + f.seats, 0)).toBe(tab.seated.length);
    expect(tab.owners.filter((owner) => owner !== null)).toHaveLength(4);
  });

  it('keeps every row’s faction agreeing with the faction it is counted in', () => {
    for (const faction of tab.factions) {
      expect(tab.seated.filter((row) => row.faction === faction.key)).toHaveLength(faction.seats);
    }
  });

  it('words a row as its office and its faction, and links it to its page', () => {
    const chair = tab.seated.find((row) => row.name === 'אורית א');
    expect(chair).toMatchObject({
      line: `${gov.officeNames.faction_chair}, יש עתיד`,
      href: `/government/${chair?.key}`,
      faction: 'יש עתיד',
    });
    expect(tab.unseated[0]?.line).toBe(`${gov.officeNames.minister}, משרד החינוך`);
  });

  it('carries the read’s score as it is, null unmeasured', () => {
    const unread = membersTabOf(
      [member('א', 'ב', { overall: null, participation: null })],
      25,
      context
    );
    expect(unread.seated[0]?.score).toBeNull();
    expect(membersTabOf([member('א', 'ב', { overall: 0 })], 25, context).seated[0]?.score).toBe(0);
  });

  it('names its sources once and the oldest day the rows were true', () => {
    expect(tab.sources).toEqual([{ name: 'הכנסת', url: 'https://knesset.gov.il/odata' }]);
    expect(tab.asOf).toBe('1 ביולי 2026');
  });

  it('counts the scores that rest on attendance alone', () => {
    expect(tab.attendanceOnly).toBe(roster.length);
    expect(restsOnAttendanceOnly(member('א', 'ב', { trust: 20 }), gov)).toBe(false);
    expect(restsOnAttendanceOnly(member('א', 'ב', { participation: null }), gov)).toBe(false);
  });

  it('prints an empty roster as empty, not as a failure', () => {
    const empty = membersTabOf([], null, context);
    expect(empty).toMatchObject({ seated: [], unseated: [], factions: [], asOf: null });
    expect(empty.owners.every((owner) => owner === null)).toBe(true);
  });
});

describe('the authorities tab', () => {
  const authority = (
    municipality: string,
    residents: number | null,
    kind: MunicipalityCivicStats['kind'] = 'municipality'
  ): MunicipalityCivicStats => ({
    municipality,
    kind,
    residents,
    platformUsers: 0,
    activeParticipants: 0,
    openTopics: 0,
    engagementScore: null,
    cooperationScore: null,
    satisfactionScore: null,
    overallScore: null,
  });

  it('lists the largest first, unknown sizes last, each with its size', () => {
    const { rows } = authoritiesTabOf(
      [
        authority('חולון', 197_000),
        authority('אבו גוש', null),
        authority('ירושלים', 1_000_000),
        authority('מטה יהודה', 60_000, 'regional_council'),
      ],
      { locale: 'he', copy, hrefOf: (name) => `/municipality/${name}` }
    );
    expect(rows.map((row) => row.name)).toEqual(['ירושלים', 'חולון', 'מטה יהודה', 'אבו גוש']);
    expect(rows[0]?.line).toBe('1,000,000 תושבים');
    expect(rows[3]?.line).toBe('');
    expect(rows.every((row) => row.score === null && row.faction === null)).toBe(true);
  });

  it('names the kind only where it is not the usual one', () => {
    const { rows } = authoritiesTabOf(
      [
        authority('חולון', 197_000),
        authority('בת ים', 128_000),
        authority('מטה יהודה', 60_000, 'regional_council'),
      ],
      { locale: 'he', copy, hrefOf: () => null }
    );
    expect(rows.map((row) => row.line)).toEqual([
      '197,000 תושבים',
      '128,000 תושבים',
      'מועצה אזורית, 60,000 תושבים',
    ]);
    expect(rows.every((row) => row.href === null)).toBe(true);
  });
});
