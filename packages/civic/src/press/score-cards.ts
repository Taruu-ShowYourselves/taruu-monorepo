/**
 * The score chapter's cards - the government's three axes and the busiest
 * authorities on the signed −100..+100 track - shared by the readable stage
 * (BeatStages) and the diffusion canvas. Pure: no React, no reads.
 *
 * Where the ledger has no reading yet, a fixed demonstration stands in,
 * stamped on the face of the card (the same contract as the demo mandate:
 * fixed, plausible, never written anywhere). A measured score always wins
 * over its demo.
 */
import { scoreBand, type Band } from '../living-consensus/score';
import type { StageCopy } from './BeatStages.copy';
import { DEMO_AUTHORITIES, DEMO_GOV } from './field';

/** The government's reading, as the cards need it. */
export interface GovernmentScores {
  readonly knessetNum: number | null;
  readonly overallScore: number | null;
  readonly representationScore: number | null;
  readonly engagementScore: number | null;
}

/** One authority's reading: its open topics rank it, its score is its card. */
export interface AuthorityScores {
  readonly municipality: string;
  readonly openTopics: number;
  readonly overallScore: number | null;
}

export interface ScoreSource {
  readonly gov: GovernmentScores | null;
  readonly authorities: readonly AuthorityScores[];
}

/** A ledger with nothing read yet: every card a demonstration. */
export const NO_SCORES: ScoreSource = { gov: null, authorities: [] };

export interface ScoreCard {
  readonly key: string;
  readonly label: string;
  readonly sub: string;
  readonly score: number | null;
  /** True where the printed score is a demonstration, not a measurement. */
  readonly demo: boolean;
}

/** How many authorities hang beside the government's three axes. */
export const SHOWN_AUTHORITIES = 3;

/** The kicker's own word for the authorities, before its transliteration. */
const KICKER_SEPARATOR = ' · ';

/** The band's arrow (`.scoreBandGlyph`). */
export const bandGlyph = (band: Band): string =>
  band === 'up' ? '▲' : band === 'down' ? '▼' : '•';

/** The busiest authorities first; the demonstration's towns where none is read. */
function shownAuthorities(
  authorities: readonly AuthorityScores[]
): readonly (AuthorityScores & { readonly demoScore: number })[] {
  const busiest = [...authorities]
    .sort((a, b) => b.openTopics - a.openTopics)
    .slice(0, SHOWN_AUTHORITIES);
  if (busiest.length > 0) {
    return busiest.map((authority, index) => ({
      ...authority,
      demoScore: (DEMO_AUTHORITIES[index % DEMO_AUTHORITIES.length] ?? DEMO_AUTHORITIES[0]).score,
    }));
  }
  return DEMO_AUTHORITIES.map((authority) => ({
    municipality: authority.municipality,
    openTopics: authority.openTopics,
    overallScore: null,
    demoScore: authority.score,
  }));
}

/**
 * The cards in the order the field prints them: the government's overall,
 * representation and engagement scores, then the authorities. `scope` names
 * the national reading where no term number does.
 */
export function scoreCards(source: ScoreSource, copy: StageCopy, scope: string): ScoreCard[] {
  const { gov } = source;
  const authorityLabel = copy.authoritiesKicker.split(KICKER_SEPARATOR)[0] ?? '';
  const axis = (
    key: string,
    label: string,
    sub: string,
    measured: number | null,
    demo: number
  ) => ({
    key,
    label,
    sub,
    score: measured ?? demo,
    demo: measured === null,
  });
  return [
    axis(
      'gov-overall',
      copy.scoreGovernment,
      gov?.knessetNum ? `${copy.knessetTerm} ${gov.knessetNum}` : scope,
      gov?.overallScore ?? null,
      DEMO_GOV.overall
    ),
    axis(
      'gov-representation',
      copy.scoreRepresentation,
      scope,
      gov?.representationScore ?? null,
      DEMO_GOV.representation
    ),
    axis(
      'gov-engagement',
      copy.scoreEngagement,
      scope,
      gov?.engagementScore ?? null,
      DEMO_GOV.engagement
    ),
    ...shownAuthorities(source.authorities).map((authority) =>
      axis(
        `muni-${authority.municipality}`,
        authority.municipality,
        `${authority.openTopics}${KICKER_SEPARATOR}${authorityLabel}`,
        authority.overallScore,
        authority.demoScore
      )
    ),
  ];
}

/** The direction a card reads in. */
export const cardBand = (card: ScoreCard): Band => scoreBand(card.score);
