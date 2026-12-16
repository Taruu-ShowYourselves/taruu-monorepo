import 'server-only';
/**
 * The desk's edition of one page (docs/HOME_VOTE_DESK.md §5): the
 * deployment's source and the instant the page is printed, read once per
 * request, so every piece that runs the desk's clock - the hero and the
 * desk - prints the same tick and the same counts. The query flag
 * (`?demo=1` / `?demo=0`) is read on the client, so the page keeps its
 * incremental cache.
 */
import { cache } from 'react';
import { deskTickAt } from '@sync/civic/living-consensus/demo-desk';
import { deskSourceOf, type DeskSource } from '@/lib/vote-desk';

export interface DeskEdition {
  /** The deployment's source; the query flag overrides it on the client. */
  readonly source: DeskSource;
  /** The instant the page was printed. */
  readonly printedAt: number;
  /** The demo clock's tick at that instant. */
  readonly startTick: number;
}

export const deskEdition = cache((): DeskEdition => {
  const printedAt = Date.now();
  return {
    source: deskSourceOf(
      undefined,
      process.env.HOME_DESK_SOURCE,
      process.env.NODE_ENV === 'production'
    ),
    printedAt,
    startTick: deskTickAt(printedAt),
  };
});
