'use client';

import { useCallback, useState, type MouseEvent } from 'react';
import type { DeskEntry } from '../TopicDialog';
import { latestRequest, readLatest, type OpenOutcome } from './latest-request';

/** A plain click - anything else (new tab, new window, download) stays a link. */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.defaultPrevented
  );
}

async function readEntry(voteId: string): Promise<DeskEntry> {
  const response = await fetch(`/api/civic-scene/topic/${encodeURIComponent(voteId)}`);
  if (!response.ok) throw new Error(`civic scene topic ${response.status}`);
  const body = (await response.json()) as { entry: DeskEntry };
  return body.entry;
}

/**
 * Open a scene topic in place, in the desks' own TopicDialog.
 *
 * Every topic row stays a real link to its canonical page. A plain click
 * instead fetches the topic's desk entry and opens the dialog over the field;
 * if that read fails, the click carries on to the page it always pointed at,
 * so the reader is never left with a dead row. A read overtaken by a newer
 * click, or by a close, is dropped without a trace (`latest-request.ts`).
 */
export function useInPlaceTopic() {
  const [entry, setEntry] = useState<DeskEntry | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [requests] = useState(latestRequest);

  /** Fetch a topic's desk entry and open it; says how the read ended. */
  const open = useCallback(
    (voteId: string): Promise<OpenOutcome> => {
      setPendingId(voteId);
      return readLatest(
        requests,
        () => readEntry(voteId),
        setEntry,
        (latest) => {
          if (latest) setPendingId(null);
        }
      );
    },
    [requests]
  );

  /** A row's click: opened in place, or - when that fails - followed as the link it is. */
  const openFromLink = useCallback(
    async (event: MouseEvent<HTMLAnchorElement>, voteId: string) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      const href = event.currentTarget.href;
      if ((await open(voteId)) === 'failed') window.location.assign(href);
    },
    [open]
  );

  /** Close the dialog and drop any read still in flight. */
  const close = useCallback(() => {
    requests.cancel();
    setPendingId(null);
    setEntry(null);
  }, [requests]);

  return { entry, pendingId, open, openFromLink, close };
}
