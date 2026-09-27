/**
 * The options a municipal topic is published with when its source proposes
 * none. The single definition: the ingest authors ballots from it, and every
 * surface that orders a ballot's options without a tally orders them by it.
 * Order is authoring order - it says nothing about which option leads.
 */
export const DEFAULT_BALLOT_OPTIONS = ['בעד', 'נגד', 'נמנע'] as const;
