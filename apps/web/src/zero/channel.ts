/**
 * The zero-DOM surface's connection to the diffusion service (docs/ZERO_DOM.md
 * §8): one guide out, its painting back. One request in flight at a time, so
 * the service's latest-wins slot never drops a demanded screen for a
 * speculative one; a request dropped, refused, timed out or lost to a
 * reconnect is settled, and the caller asks again.
 */

import { packMessage, unpackMessage } from '@/lib/living-consensus/frame-protocol';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { ZERO_DOM_LIMITS } from '@/lib/zero-dom/limits';

export interface GuideRequest {
  /** The snapshot key the guide depicts; echoed as the service's `scene`. */
  readonly scene: string;
  readonly size: readonly [number, number];
  readonly phase: number;
  readonly png: Uint8Array;
}

export interface FrameChannelOptions {
  readonly url: string;
  readonly onFrame: (scene: string, jpeg: Uint8Array) => void;
  /** The channel is free for another request: opened, answered or given up. */
  readonly onIdle: () => void;
}

export interface FrameChannel {
  /** Open with nothing in flight. */
  idle(): boolean;
  send(request: GuideRequest): void;
}

export function openFrameChannel({ url, onFrame, onIdle }: FrameChannelOptions): FrameChannel {
  let socket: WebSocket | null = null;
  let attempt = 0;
  let revision = 0;
  let pending: { revision: number; scene: string; timer: ReturnType<typeof setTimeout> } | null =
    null;

  const settle = () => {
    if (pending) clearTimeout(pending.timer);
    pending = null;
    onIdle();
  };

  const connect = () => {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      settle();
    };
    ws.onmessage = (event) => {
      const message = unpackMessage(event.data as ArrayBuffer);
      if (!message || !pending) return;
      const { header } = message;
      if (header.type === 'frame' && header.revision === pending.revision) {
        const scene = pending.scene;
        settle();
        onFrame(scene, message.payload);
      } else if (header.type !== 'frame') {
        if (header.type === 'error') console.warn('[zero] refused:', header.reason);
        settle();
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (pending) clearTimeout(pending.timer);
      pending = null;
      setTimeout(connect, reconnectDelayMs(attempt++));
    };
  };
  connect();

  return {
    idle: () => socket?.readyState === WebSocket.OPEN && pending === null,
    send({ scene, size, phase, png }) {
      if (!socket || socket.readyState !== WebSocket.OPEN || pending) return;
      revision += 1;
      const header = {
        type: 'render',
        revision,
        phase,
        style: ZERO_DOM_LIMITS.model.style,
        scene,
        size,
      };
      pending = { revision, scene, timer: setTimeout(settle, ZERO_DOM_LIMITS.model.deadlineMs) };
      socket.send(packMessage(header, png));
    },
  };
}
