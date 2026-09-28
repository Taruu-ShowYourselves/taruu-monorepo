/**
 * The zero-DOM surface's connection to the diffusion service (docs/ZERO_DOM.md
 * §8): one guide out, its painting back. One request in flight at a time, so
 * the service's latest-wins slot never drops a demanded screen for a
 * speculative one. Every request ends exactly once - painted, or failed
 * (dropped, refused, timed out, lost to a reconnect) - and only its own
 * revision can end it. A refusal names no revision, so it fails the request in
 * flight and holds the channel back on the reconnect backoff before it is free
 * again: a request the service will never paint is not retried in a tight loop.
 */

import { packMessage, unpackMessage } from '@/lib/living-consensus/frame-protocol';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { ZERO_DOM_LIMITS } from '@/lib/zero-dom/limits';

export interface GuideRequest {
  /** The snapshot key the guide depicts; echoed as the service's `scene`. */
  readonly scene: string;
  /** The surface style row that paints it. */
  readonly style: string;
  readonly size: readonly [number, number];
  readonly phase: number;
  readonly png: Uint8Array;
}

export interface FrameChannelOptions {
  readonly url: string;
  readonly onFrame: (scene: string, jpeg: Uint8Array) => void;
  readonly onFailed: (scene: string) => void;
  /** The channel is free for another request. */
  readonly onIdle: () => void;
}

export interface FrameChannel {
  /** Open, nothing in flight, not holding back. */
  idle(): boolean;
  send(request: GuideRequest): void;
}

export function openFrameChannel({
  url,
  onFrame,
  onFailed,
  onIdle,
}: FrameChannelOptions): FrameChannel {
  let socket: WebSocket | null = null;
  let attempt = 0;
  let refusals = 0;
  let holding = false;
  let revision = 0;
  let pending: { revision: number; scene: string; timer: ReturnType<typeof setTimeout> } | null =
    null;

  /** Ends the request in flight, if it is `of`; true when it was. */
  const end = (of: number): string | null => {
    if (!pending || pending.revision !== of) return null;
    clearTimeout(pending.timer);
    const { scene } = pending;
    pending = null;
    return scene;
  };
  const fail = (of: number, backoff: boolean) => {
    const scene = end(of);
    if (scene === null) return;
    onFailed(scene);
    if (!backoff) {
      onIdle();
      return;
    }
    holding = true;
    setTimeout(() => {
      holding = false;
      onIdle();
    }, reconnectDelayMs(refusals++));
  };

  const connect = () => {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    socket = ws;
    ws.onopen = () => onIdle();
    ws.onmessage = (event) => {
      const message = unpackMessage(event.data as ArrayBuffer);
      if (!message || !pending) return;
      const { header } = message;
      if (header.type === 'frame') {
        const scene = end(header.revision);
        if (scene === null) return;
        attempt = 0;
        refusals = 0;
        onFrame(scene, message.payload);
        onIdle();
      } else if (header.type === 'dropped') {
        fail(header.revision, false);
      } else {
        console.warn('[zero] refused:', header.reason);
        fail(pending.revision, true);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (pending) {
        const { revision: of } = pending;
        const scene = end(of);
        if (scene !== null) onFailed(scene);
      }
      setTimeout(connect, reconnectDelayMs(attempt++));
    };
  };
  connect();

  return {
    idle: () => socket?.readyState === WebSocket.OPEN && pending === null && !holding,
    send({ scene, style, size, phase, png }) {
      if (!socket || socket.readyState !== WebSocket.OPEN || pending || holding) {
        onFailed(scene);
        return;
      }
      revision += 1;
      const of = revision;
      const header = {
        type: 'render',
        revision: of,
        phase,
        style,
        scene,
        size,
      };
      pending = {
        revision: of,
        scene,
        timer: setTimeout(() => fail(of, false), ZERO_DOM_LIMITS.model.deadlineMs),
      };
      socket.send(packMessage(header, png));
    },
  };
}
