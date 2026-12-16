'use client';

/**
 * The desk's source on the client (docs/HOME_VOTE_DESK.md §5): the
 * deployment's, unless the query flag (`?demo=1` / `?demo=0`) asks for the
 * other. The server and the first paint print the configured source; the
 * flag is read once mounted, so the page keeps its incremental cache.
 */
import { useEffect, useState } from 'react';
import { DESK_QUERY_FLAG, deskSourceOf, type DeskSource } from '@/lib/vote-desk';

export function useDeskSource(configured: DeskSource): DeskSource {
  const [source, setSource] = useState<DeskSource>(configured);

  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get(DESK_QUERY_FLAG) ?? undefined;
    setSource(deskSourceOf(flag, configured, false));
  }, [configured]);

  return source;
}
