/** Line-break opportunities by UAX #14, through `linebreak`. */

import LineBreaker from 'linebreak';

export interface BreakOpportunity {
  /** The index the next line would start at. */
  readonly at: number;
  /** A hard break (a newline), not a choice. */
  readonly required: boolean;
}

export function breakOpportunities(text: string): readonly BreakOpportunity[] {
  const breaker = new LineBreaker(text);
  const opportunities: BreakOpportunity[] = [];
  for (let next = breaker.nextBreak(); next; next = breaker.nextBreak()) {
    opportunities.push({ at: next.position, required: next.required });
  }
  return opportunities;
}

/** Whitespace a line does not carry at its end (UAX #14 breaks after spaces). */
export const trimEnd = (text: string): string => text.replace(/[ \t\n\r ]+$/u, '');
