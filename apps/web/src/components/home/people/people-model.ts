/**
 * The people section's model (docs/HOME_CANVAS_BUILD.md §4.5): the roster and the authorities as
 * the rows, factions and seats the board prints. Built on the server from the reads, flat and
 * serialisable, so the client island only filters it. Pure: no React, no I/O.
 *
 * Who sits: a person on the roster holds a seat when one of their current positions is the
 * Knesset seat itself (`mk`). The roster lists every current person, ministers who gave up their
 * seat included, so the chamber and the faction counts come from the seat holders only; the rest
 * are listed apart. A faction is the roster's `factionName`, trimmed, in one fixed order: the
 * largest first. The chamber draws every seat in the sheet's ink (the canvas board); a faction
 * is told apart by its place in that order and by the filter, not by a hue.
 */
import { KNESSET_SEATS } from '@sync/shared';
import type {
  GovOffice,
  GovSource,
  KnessetMember,
  LocalAuthorityKind,
  MunicipalityCivicStats,
} from '@sync/shared/contracts';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { seatOwners } from '@sync/civic/living-consensus/chamber';
import type { PeopleCopy } from '@sync/civic/press/People.copy';
import type { GovernmentCopy } from '@/components/press/government/copy';
import { memberAxesOf, overallBasisOf } from '@/components/press/government/member-axes';
import type { Locale } from '@/lib/i18n';

/** A row the board prints: a person or an authority, already worded. */
export interface PersonRow {
  /** Stable identity: the member's slug, the authority's name. */
  readonly key: string;
  readonly name: string;
  /** Under the name: office and faction, or the authority's kind and size. */
  readonly line: string;
  /** The read's own overall score; null is unmeasured, never zero. */
  readonly score: number | null;
  /** The row's page; null when the site has none. */
  readonly href: string | null;
  /** The seat holder's faction key; null for a person without a seat and for an authority. */
  readonly faction: string | null;
}

export interface Faction {
  /** The faction as the roster names it, trimmed; `NO_FACTION` for a seat holder without one. */
  readonly key: string;
  readonly name: string;
  readonly seats: number;
}

export interface SourceLink {
  readonly name: string;
  readonly url: string;
}

export interface MembersTab {
  /** The term the roster is on; null when the term read has nothing or failed. */
  readonly term: number | null;
  /** The chamber's size. */
  readonly seats: number;
  /** In the chamber's order: the largest first. */
  readonly factions: readonly Faction[];
  /** Per seat, in seat order: the index of its faction in `factions`, or null for a vacant seat. */
  readonly owners: readonly (number | null)[];
  readonly seated: readonly PersonRow[];
  readonly unseated: readonly PersonRow[];
  /** How many on the roster have an overall score that rests on attendance alone. */
  readonly attendanceOnly: number;
  readonly sources: readonly SourceLink[];
  /** The oldest date the roster's rows were true upstream, as printed; null with no rows. */
  readonly asOf: string | null;
}

export interface AuthoritiesTab {
  readonly rows: readonly PersonRow[];
}

/** The key of a seat holder the roster names no faction for. */
export const NO_FACTION = '';

/** A person holds a seat when a current position is the seat itself. */
export const holdsSeat = (member: KnessetMember): boolean =>
  member.positions.some((position) => position.office === 'mk');

export const factionKeyOf = (member: KnessetMember): string =>
  member.factionName?.trim() || NO_FACTION;

/**
 * The factions of the seat holders, largest first, ties by name: the chamber's order from the
 * reading side's start, and the list's. The order is the data's own, so it changes only when the
 * house does.
 */
export function factionsOf(
  holders: readonly KnessetMember[],
  locale: Locale,
  noFaction: string
): readonly Faction[] {
  const seats = new Map<string, number>();
  for (const member of holders) {
    const key = factionKeyOf(member);
    seats.set(key, (seats.get(key) ?? 0) + 1);
  }
  const collator = new Intl.Collator(locale);
  return [...seats.entries()]
    .map(([key, count]) => ({ key, name: key === NO_FACTION ? noFaction : key, seats: count }))
    .sort((a, b) => b.seats - a.seats || collator.compare(a.name, b.name));
}

/**
 * Each seat's faction, in seat order: the blocks laid from the reading side's start in the
 * factions' order (`seatOwners`), cut at the chamber's size; a seat past the tally is vacant.
 */
export function ownersOf(factions: readonly Faction[], seats: number): readonly (number | null)[] {
  const laid = seatOwners(
    factions.map((faction) => faction.seats),
    factions.map((_, index) => index)
  );
  return Array.from({ length: seats }, (_, seat) => laid[seat] ?? null);
}

/** The office a row names: the highest one, with its portfolio when it has one. */
function officeOf(
  member: KnessetMember,
  officeNames: Readonly<Record<GovOffice, string>>,
  copy: PeopleCopy
): string | null {
  if (member.topOffice === 'mk') return null;
  const name = officeNames[member.topOffice];
  const top = member.positions.find((position) => position.office === member.topOffice);
  return top?.portfolio ? copy.officeWithPortfolio(name, top.portfolio) : name;
}

/** The overall score rests on attendance alone: the only measured axis is participation. */
export const restsOnAttendanceOnly = (member: KnessetMember, gov: GovernmentCopy): boolean => {
  const basis = overallBasisOf(memberAxesOf(member.scores, gov));
  return basis.length === 1 && basis[0]?.key === 'participation';
};

/** The roster's sources, once each, and the oldest date its rows were true. */
function provenanceOf(roster: readonly KnessetMember[]): {
  sources: readonly SourceLink[];
  asOf: string | null;
} {
  const sources = new Map<string, SourceLink>();
  for (const { source } of roster) sources.set(source.url, { name: source.name, url: source.url });
  const dates = roster
    .map(({ source }: { source: GovSource }) => source.asOf)
    .filter((day) => Number.isFinite(Date.parse(day)))
    .sort();
  return { sources: [...sources.values()], asOf: dates[0] ?? null };
}

interface MembersContext {
  readonly locale: Locale;
  readonly copy: PeopleCopy;
  readonly gov: GovernmentCopy;
  readonly hrefOf: (slug: string) => string;
}

/** The members tab: the seat holders in the chamber and by faction, the rest apart. */
export function membersTabOf(
  roster: readonly KnessetMember[],
  term: number | null,
  { locale, copy, gov, hrefOf }: MembersContext
): MembersTab {
  const holders = roster.filter(holdsSeat);
  const factions = factionsOf(holders, locale, copy.noFaction);
  const nameOf = new Map(factions.map((faction) => [faction.key, faction.name]));
  const collator = new Intl.Collator(locale);
  const rowOf = (member: KnessetMember): PersonRow => {
    const seated = holdsSeat(member);
    const faction = seated ? factionKeyOf(member) : null;
    const office = officeOf(member, gov.officeNames, copy);
    const parts = [office, faction === null ? null : nameOf.get(faction)].filter(
      (part): part is string => Boolean(part)
    );
    return {
      key: member.slug,
      name: member.fullName,
      line: parts.length > 0 ? copy.lineOf(parts) : '',
      score: member.scores.overallScore,
      href: hrefOf(member.slug),
      faction,
    };
  };
  const rows = [...roster].sort((a, b) => collator.compare(a.fullName, b.fullName)).map(rowOf);
  const { sources, asOf } = provenanceOf(roster);
  return {
    term,
    seats: KNESSET_SEATS,
    factions,
    owners: ownersOf(factions, KNESSET_SEATS),
    seated: rows.filter((row) => row.faction !== null),
    unseated: rows.filter((row) => row.faction === null),
    attendanceOnly: roster.filter((member) => restsOnAttendanceOnly(member, gov)).length,
    sources,
    asOf: asOf === null ? null : dayOf(asOf, locale),
  };
}

/** "10 באוגוסט 2026": a source's calendar day, as the day it names (no zone shift). */
function dayOf(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    Date.parse(iso)
  );
}

interface AuthoritiesContext {
  readonly locale: Locale;
  readonly copy: PeopleCopy;
  readonly hrefOf: (name: string) => string | null;
}

/** The kind most of the read's authorities are: a row of that kind need not say so. */
function usualKindOf(stats: readonly MunicipalityCivicStats[]): LocalAuthorityKind | null {
  const counts = new Map<LocalAuthorityKind, number>();
  for (const { kind } of stats) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * The authorities tab: every authority with its size, and its kind where it is not the usual
 * one, the largest first (a reader looks for their own town, and most live in the large ones),
 * ties and unknown sizes by name.
 */
export function authoritiesTabOf(
  stats: readonly MunicipalityCivicStats[],
  { locale, copy, hrefOf }: AuthoritiesContext
): AuthoritiesTab {
  const collator = new Intl.Collator(locale);
  const usual = usualKindOf(stats);
  const rows = [...stats]
    .sort(
      (a, b) =>
        (b.residents ?? -1) - (a.residents ?? -1) ||
        collator.compare(a.municipality, b.municipality)
    )
    .map(
      (authority): PersonRow => ({
        key: authority.municipality,
        name: authority.municipality,
        line: copy.lineOf(
          [
            authority.kind === usual ? null : copy.authorityKinds[authority.kind],
            authority.residents === null
              ? null
              : copy.residents(countOf(authority.residents, locale)),
          ].filter((part): part is string => part !== null)
        ),
        score: authority.overallScore,
        href: hrefOf(authority.municipality),
        faction: null,
      })
    );
  return { rows };
}
