/**
 * What the focus stage prints about the ballot in focus
 * (docs/HOME_VOTE_DESK.md "The focus stage"): only what the home does not
 * print yet, from the desk's own ballot and tally and the record's detail.
 * Pure: the stage lays it out, nothing here reads the page.
 */
import { countOf, formatCivicDay, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { VOTE_DETAIL_COPY } from '@sync/civic/press/ActVote.copy';
import { FOCUS_STAGE_COPY } from '@sync/civic/press/FocusStage.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { KnessetContext, VoteDetail } from '@/hooks/useVoteDetail';
import { localePrefix, type Locale } from '@/lib/i18n';
import type { DeskBallot, DeskSource } from '@/lib/vote-desk';
import { inPrintOrder, toneOf, type OptionTone } from './tones';

export interface FocusInput {
  readonly ballot: DeskBallot;
  /** The desk's own tally of the ballot, so the stage never drifts from the ground. */
  readonly tally: Tally;
  /** Whether the visitor has answered: the split stays veiled until then. */
  readonly revealed: boolean;
  readonly source: DeskSource;
  /** The record's detail, null for the demo and until it is read. */
  readonly detail: VoteDetail | null;
  readonly locale: Locale;
  readonly now: number;
}

export interface FocusFact {
  readonly term: string;
  readonly value: string;
}

export interface FocusShare {
  readonly id: string;
  readonly label: string;
  readonly tone: OptionTone;
  /** Whole percents, as the ground prints them. */
  readonly percent: number;
  readonly answers: string;
}

export interface FocusLink {
  readonly href: string;
  readonly label: string;
}

export interface FocusBackground {
  readonly kicker: string;
  /** The official document's automated summary, with the note that it is one. */
  readonly summary: string | null;
  readonly note: string | null;
  readonly facts: readonly FocusFact[];
  readonly document: FocusLink | null;
}

export type FocusOnward =
  | { readonly kind: 'page'; readonly link: FocusLink }
  | { readonly kind: 'demo'; readonly note: string };

export interface FocusView {
  /** The place and the stage it stands at. */
  readonly where: readonly string[];
  readonly title: string;
  readonly about: string | null;
  readonly voters: string;
  /** Each option's share in print order; null while the split is veiled. */
  readonly split: readonly FocusShare[] | null;
  readonly dates: readonly FocusFact[];
  readonly background: FocusBackground | null;
  readonly onward: FocusOnward;
}

const present = <T>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

const fact = (term: string, value: string | null): FocusFact | null =>
  value === null ? null : { term, value };

/** A link the record carries prints only over https: a record's text never picks a scheme. */
export const safeHref = (href: string | null): string | null => {
  if (href === null) return null;
  try {
    return new URL(href).protocol === 'https:' ? href : null;
  } catch {
    return null;
  }
};

/** The Knesset item's plenum background, each fact printed only where the record holds it. */
function backgroundOf(knesset: KnessetContext, locale: Locale): FocusBackground {
  const t = VOTE_DETAIL_COPY[locale];
  const sessionDay = knesset.sessionDate ? formatCivicDay(knesset.sessionDate, locale) : null;
  const session = [
    knesset.sessionNumber !== null ? `${t.sessionNumPrefix}${knesset.sessionNumber}` : null,
    sessionDay,
  ].filter(present);
  const href = safeHref(knesset.docUrl);
  return {
    kicker: knesset.summary ? t.docSummaryKicker : t.factSheetKicker,
    summary: knesset.summary,
    note: knesset.summary ? t.docSummaryNote : null,
    facts: [
      fact(t.factSource, t.factSourceValue),
      fact(
        t.factItemType,
        knesset.itemType
          ? `${knesset.itemType}${knesset.isDiscussion ? t.discussionSuffix : ''}`
          : null
      ),
      fact(
        t.factKnesset,
        knesset.knessetNum !== null ? `${t.knessetNumPrefix}${knesset.knessetNum}` : null
      ),
      fact(t.factSession, session.length > 0 ? session.join(' · ') : null),
      fact(
        t.factOrdinal,
        knesset.ordinal !== null ? `${t.agendaItemPrefix}${knesset.ordinal}` : null
      ),
      fact(t.factDoc, knesset.docGroup),
    ].filter(present),
    document: href ? { href, label: t.docLink } : null,
  };
}

export function focusViewOf({
  ballot,
  tally,
  revealed,
  source,
  detail,
  locale,
  now,
}: FocusInput): FocusView {
  const desk = VOTE_DESK_COPY[locale];
  const copy = FOCUS_STAGE_COPY[locale];
  // A detail read for another ballot never prints under this one.
  const record = detail !== null && detail.id === ballot.id ? detail : null;
  const description = record?.description ?? ballot.brief;
  const day = (iso: string | null | undefined) => (iso ? formatCivicDay(iso, locale) : null);

  return {
    where: [ballot.place, ballot.stage ? desk.stages[ballot.stage] : null].filter(present),
    title: ballot.title,
    about: description && description.trim() !== ballot.title.trim() ? description : null,
    voters: desk.voters(countOf(tally.total, locale)),
    split:
      revealed && tally.total > 0
        ? inPrintOrder(tally.segments).map((segment) => ({
            id: segment.id,
            label: segment.label,
            tone: toneOf(segment.position),
            percent: segment.percent,
            answers: copy.answers(countOf(segment.votes, locale)),
          }))
        : null,
    dates: [
      fact(copy.opened, day(record?.startDate)),
      fact(copy.reopened, day(record?.reopenedAt)),
      fact(
        copy.closes,
        [day(ballot.endDate), formatTimeLeft(ballot.endDate, now, locale)]
          .filter(present)
          .join(' · ') || null
      ),
    ].filter(present),
    background: record?.knesset ? backgroundOf(record.knesset, locale) : null,
    onward:
      source === 'record'
        ? {
            kind: 'page',
            link: {
              href: `${localePrefix(locale)}/votes/${encodeURIComponent(ballot.id)}`,
              label: copy.onward,
            },
          }
        : { kind: 'demo', note: copy.demoNote },
  };
}
