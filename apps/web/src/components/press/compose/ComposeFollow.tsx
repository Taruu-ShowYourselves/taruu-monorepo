'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  composeChannel,
  ORDER_PARAM,
  parseMessage,
  parseOrder,
  serializeOrder,
  SESSION_PARAM,
  type ComposeMessage,
} from '@sync/civic/press/home-running-order';
import type { Locale } from '@/lib/i18n';

interface ComposeFollowProps {
  readonly locale: Locale;
  readonly session: string;
  /** The order this page printed, serialized. */
  readonly order: string;
}

/**
 * The preview's half of the composer session (docs/HOME_COMPOSER.md §2): it
 * asks for the order on load, then follows every order the composer posts by
 * replacing its query, so the server prints the new order. An order it
 * already prints, or one it has already asked for, is let go; with no
 * composer to answer, the page keeps the order its URL carries.
 */
export function ComposeFollow({ locale, session, order }: ComposeFollowProps) {
  const router = useRouter();
  const pathname = usePathname();
  const printed = useRef(order);

  useEffect(() => {
    printed.current = order;
  }, [order]);

  useEffect(() => {
    const channel = new BroadcastChannel(composeChannel(session, locale));
    channel.onmessage = (event: MessageEvent) => {
      const message = parseMessage(event.data);
      if (message?.kind !== 'order') return;
      const next = serializeOrder(parseOrder(message.order));
      if (next === printed.current) return;
      printed.current = next;
      const query = new URLSearchParams({ [ORDER_PARAM]: next, [SESSION_PARAM]: session });
      router.replace(`${pathname}?${query}`, { scroll: false });
    };
    const ask: ComposeMessage = { kind: 'ask' };
    channel.postMessage(ask);
    return () => channel.close();
  }, [locale, session, pathname, router]);

  return null;
}
