/**
 * The connection to the diffusion service (docs/ZERO_DOM.md §8): one guide
 * out, its painting back. One request in flight at a time, so the service's
 * latest-wins slot never drops a demanded frame for a speculative one. Every
 * request ends exactly once - painted, or failed (dropped, refused, timed out,
 * lost to a reconnect) - and only its own revision can end it. A refusal names
 * no revision, so it fails the request in flight and holds the channel back on
 * the reconnect backoff before it is free again.
 */

import { packMessage, unpackMessage } from '@sync/civic/living-consensus/frame-protocol';
import { reconnectDelayMs } from '@sync/civic/living-consensus/live';
import type { PrintPalette } from '../tokens';

export interface GuideRequest {
  /** The frame key the guide depicts; echoed as the service's `scene`. */
  readonly scene: string;
  /** The surface style row that paints it. */
  readonly style: string;
  /** The design tokens it prints with (docs/REAL_TIME_DIFFUSION_UI.md §13.3). */
  readonly palette: PrintPalette;
  readonly size: readonly [number, number];
  /** The frame's origin in its document, model px on the latent grid. */
  readonly offset: readonly [number, number];
  readonly phase: number;
  readonly png: Uint8Array;
  /** Unanswered past this, the request is settled as timed out. */
  readonly deadlineMs: number;
}

export interface FrameChannelOptions {
  readonly url: string;
  readonly onFrame: (scene: string, jpeg: Uint8Array) => void;
  readonly onFailed: (scene: string) => void;
  /** The channel is free for another request. */
  readonly onIdle: () => void;
}

/** Any request the service answers with one frame: its header less the revision, its payload. */
export interface ChannelRequest {
  /** What the request depicts; handed back with its answer. */
  readonly scene: string;
  readonly header: Readonly<Record<string, unknown>>;
  readonly payload: Uint8Array;
  readonly deadlineMs: number;
}

export interface FrameChannel {
  /** Open, nothing in flight, not holding back. */
  idle(): boolean;
  send(request: GuideRequest): void;
  /** A request of another kind (a live texture, §13.2a), one in flight as a guide is. */
  ask(request: ChannelRequest): void;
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

  /** Ends the request in flight, if it is `of`; its scene when it was. */
  const end = (of: number): string | null => {
    if (pending?.revision !== of) return null;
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
    ws.onopen = () => {
      onIdle();
    };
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
        console.warn('[rtd] refused:', header.reason);
        fail(pending.revision, true);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (pending) {
        const scene = end(pending.revision);
        if (scene !== null) onFailed(scene);
      }
      setTimeout(connect, reconnectDelayMs(attempt++));
    };
  };
  connect();

  const ask = ({ scene, header, payload, deadlineMs }: ChannelRequest) => {
    if (socket?.readyState !== WebSocket.OPEN || pending || holding) {
      onFailed(scene);
      return;
    }
    revision += 1;
    const of = revision;
    pending = {
      revision: of,
      scene,
      timer: setTimeout(() => {
        fail(of, false);
      }, deadlineMs),
    };
    socket.send(packMessage({ ...header, revision: of }, payload));
  };

  return {
    idle: () => socket?.readyState === WebSocket.OPEN && pending === null && !holding,
    send({ scene, style, palette, size, offset, phase, png, deadlineMs }) {
      ask({
        scene,
        header: { type: 'render', phase, style, palette, scene, size, offset },
        payload: png,
        deadlineMs,
      });
    },
    ask,
  };
}
