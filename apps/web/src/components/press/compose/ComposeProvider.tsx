'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { COMPOSE_COPY, type ComposeCopy } from '@sync/civic/press/Compose.copy';
import {
  composeChannel,
  ORDER_PARAM,
  parseMessage,
  previewWindowName,
  serializeOrder,
  SESSION_PARAM,
  type ComposeMessage,
  type HomePiece,
} from '@sync/civic/press/home-running-order';
import { useHydrated } from '@/hooks/useHydrated';
import { localePath, type Locale } from '@/lib/i18n';
import styles from './Compose.module.css';

export type ComposeView = 'full' | 'overview';

interface Compose {
  readonly t: ComposeCopy;
  /** False until the composer answers; the strip prints it as `aria-busy`. */
  readonly ready: boolean;
  readonly order: readonly HomePiece[];
  readonly view: ComposeView;
  readonly toggle: (piece: HomePiece) => void;
  readonly move: (piece: HomePiece, by: -1 | 1) => void;
  readonly remove: (piece: HomePiece) => void;
  readonly clear: () => void;
  /** A drag in progress: the strip follows it, the URL and the preview wait for the drop. */
  readonly drag: (order: readonly HomePiece[]) => void;
  readonly hold: () => void;
  readonly drop: () => void;
  readonly setView: (view: ComposeView) => void;
  readonly openPreview: () => void;
}

const ComposeContext = createContext<Compose | null>(null);

export function useCompose(): Compose {
  const compose = useContext(ComposeContext);
  if (!compose) throw new Error('useCompose is read inside ComposeProvider only');
  return compose;
}

const moved = (order: readonly HomePiece[], piece: HomePiece, by: -1 | 1): readonly HomePiece[] => {
  const from = order.indexOf(piece);
  const to = from + by;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, piece);
  return next;
};

interface ComposeProviderProps {
  readonly locale: Locale;
  /** The composer session: names the channel and the preview window it shares. */
  readonly session: string;
  /** The selection the page was opened with (its `?s=`), parsed on the server. */
  readonly initial: readonly HomePiece[];
  readonly children: ReactNode;
}

/**
 * The composer's state (docs/HOME_COMPOSER.md §2): the selection in order and
 * the view. Every settled change is written to the page's URL, so a reload or
 * a sent link keeps it, and posted on the session's channel, which the
 * preview follows; the preview asks on load and is answered with the order
 * as it stands.
 */
export function ComposeProvider({ locale, session, initial, children }: ComposeProviderProps) {
  const [order, setOrder] = useState<readonly HomePiece[]>(initial);
  const [view, setView] = useState<ComposeView>('full');
  const ready = useHydrated();
  const held = useRef(false);
  const latest = useRef(order);
  const channel = useRef<BroadcastChannel | null>(null);

  const previewHref = useCallback(
    (pieces: readonly HomePiece[]) =>
      `${localePath(locale, '/compose/preview')}?${new URLSearchParams({
        [ORDER_PARAM]: serializeOrder(pieces),
        [SESSION_PARAM]: session,
      })}`,
    [locale, session]
  );

  const publish = useCallback(
    (pieces: readonly HomePiece[]) => {
      const url = new URL(window.location.href);
      url.searchParams.set(ORDER_PARAM, serializeOrder(pieces));
      url.searchParams.set(SESSION_PARAM, session);
      window.history.replaceState(null, '', url);
      const message: ComposeMessage = { kind: 'order', order: serializeOrder(pieces) };
      channel.current?.postMessage(message);
    },
    [session]
  );

  useEffect(() => {
    const opened = new BroadcastChannel(composeChannel(session, locale));
    opened.onmessage = (event: MessageEvent) => {
      if (parseMessage(event.data)?.kind !== 'ask') return;
      const message: ComposeMessage = { kind: 'order', order: serializeOrder(latest.current) };
      opened.postMessage(message);
    };
    channel.current = opened;
    return () => {
      channel.current = null;
      opened.close();
    };
  }, [session, locale]);

  useEffect(() => {
    latest.current = order;
    if (!held.current) publish(order);
  }, [order, publish]);

  const compose = useMemo<Compose>(
    () => ({
      t: COMPOSE_COPY[locale],
      ready,
      order,
      view,
      toggle: (piece) =>
        setOrder((current) =>
          current.includes(piece) ? current.filter((p) => p !== piece) : [...current, piece]
        ),
      move: (piece, by) => setOrder((current) => moved(current, piece, by)),
      remove: (piece) => setOrder((current) => current.filter((p) => p !== piece)),
      clear: () => setOrder([]),
      drag: (next) => setOrder(next),
      hold: () => {
        held.current = true;
      },
      drop: () => {
        held.current = false;
        publish(latest.current);
      },
      setView,
      openPreview: () => {
        window.open(
          previewHref(latest.current),
          previewWindowName(session, locale),
          `popup,width=${window.outerWidth},height=${window.outerHeight}`
        );
      },
    }),
    [locale, ready, order, view, publish, previewHref, session]
  );

  return (
    <ComposeContext.Provider value={compose}>
      <div className={styles.composer} data-view={view}>
        {children}
      </div>
    </ComposeContext.Provider>
  );
}
