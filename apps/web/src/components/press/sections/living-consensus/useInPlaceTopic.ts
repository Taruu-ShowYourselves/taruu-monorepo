'use client';

import { useCallback, useRef, useState, type MouseEvent } from 'react';
import type { DeskEntry } from '../TopicDialog';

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

/**
 * Open a scene topic in place, in the desks' own TopicDialog.
 *
 * Every topic row stays a real link to its canonical page. A plain click
 * instead fetches the topic's desk entry and opens the dialog over the field;
 * if that read fails, the click carries on to the page it always pointed at,
 * so the reader is never left with a dead row.
 */
export function useInPlaceTopic() {
  const [entry, setEntry] = useState<DeskEntry | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const request = useRef(0);

  /**
   * Fetch a topic's desk entry and open it. Resolves true once it is open;
   * false when the read failed or a newer request overtook it.
   */
  const open = useCallback(async (voteId: string): Promise<boolean> => {
    const ticket = ++request.current;
    setPendingId(voteId);
    try {
      const response = await fetch(`/api/civic-scene/topic/${encodeURIComponent(voteId)}`);
      if (!response.ok) throw new Error(`civic scene topic ${response.status}`);
      const body = (await response.json()) as { entry: DeskEntry };
      if (ticket !== request.current) return false;
      setEntry(body.entry);
      return true;
    } catch {
      return false;
    } finally {
      if (ticket === request.current) setPendingId(null);
    }
  }, []);

  /** A row's click: opened in place, or - when that fails - followed as the link it is. */
  const openFromLink = useCallback(
    async (event: MouseEvent<HTMLAnchorElement>, voteId: string) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      const href = event.currentTarget.href;
      const ticket = request.current + 1;
      const opened = await open(voteId);
      if (!opened && ticket === request.current) window.location.assign(href);
    },
    [open]
  );

  /** Close the dialog and drop any read still in flight. */
  const close = useCallback(() => {
    request.current += 1;
    setPendingId(null);
    setEntry(null);
  }, []);

  return { entry, pendingId, open, openFromLink, close };
}
