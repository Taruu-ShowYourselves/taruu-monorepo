/**
 * The texture clock's connection (docs/SITE_DIFFUSION.md §3a, phase B): a
 * model-width frame out, the model's RGB back as a lossless PNG. Self-paced
 * and latest-wins, like the service path: at most `textureMaxInFlight`
 * requests are being encoded or awaited at once, the service keeps only the
 * newest waiting one, and a request not answered in time is given up for good
 * - if its texture lands later, it is not handed on. An error naming no
 * request means the service refuses the request's shape: the channel closes
 * and the print goes on with the page's own lightness.
 */

import { packMessage, unpackMessage } from '@/lib/living-consensus/frame-protocol';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { textureEventOf, textureRequestOf } from '@/lib/site-diffusion/frame';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';

export interface TextureChannelOptions {
  readonly url: string;
  readonly style: string;
  /** A requested texture landed in time: the PNG as the service sent it. */
  readonly onTexture: (
    revision: number,
    png: Uint8Array,
    latencyMs: number,
    tone: readonly [number, number, number] | null
  ) => void;
}

export interface TextureChannel {
  /** Open, with room for another request. */
  canSend(): boolean;
  /**
   * Requests `revision`'s texture. Revisions rise; `encode` makes the frame
   * (null skips it) and counts as in flight while it runs.
   */
  request(revision: number, phase: number, encode: () => Promise<Uint8Array | null>): void;
  close(): void;
}

export function openTextureChannel({
  url,
  style,
  onTexture,
}: TextureChannelOptions): TextureChannel {
  let socket: WebSocket | null = null;
  let generation = 0;
  let closed = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let encoding = 0;
  const pending = new Map<number, ReturnType<typeof setTimeout>>();

  const live = (ws: WebSocket, of: number) =>
    !closed && socket === ws && generation === of && ws.readyState === WebSocket.OPEN;
  const canSend = () =>
    socket !== null &&
    live(socket, generation) &&
    encoding + pending.size < SITE_DIFFUSION.textureMaxInFlight;

  /** Answered or given up: true when it was still awaited. */
  const settle = (revision: number): boolean => {
    const timer = pending.get(revision);
    if (timer === undefined) return false;
    clearTimeout(timer);
    pending.delete(revision);
    return true;
  };
  const settleAll = () => {
    pending.forEach((timer) => clearTimeout(timer));
    pending.clear();
    encoding = 0;
  };

  const close = () => {
    closed = true;
    if (retry) clearTimeout(retry);
    retry = null;
    settleAll();
    socket?.close();
    socket = null;
  };

  const connect = () => {
    if (closed) return;
    generation += 1;
    const of = generation;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      close();
      return;
    }
    ws.binaryType = 'arraybuffer';
    socket = ws;
    ws.onopen = () => {
      if (!live(ws, of)) return;
      attempt = 0;
      settleAll();
    };
    ws.onmessage = (event) => {
      if (!live(ws, of)) return;
      const message = unpackMessage(event.data as ArrayBuffer);
      if (!message) return;
      const answer = textureEventOf(message.header);
      if (answer.kind === 'refused') {
        close();
      } else if (answer.kind === 'settled') {
        settle(answer.revision);
      } else if (answer.kind === 'texture' && settle(answer.revision)) {
        onTexture(answer.revision, message.payload, answer.latencyMs, answer.tone);
      }
    };
    ws.onclose = () => {
      if (closed || socket !== ws) return;
      socket = null;
      generation += 1;
      settleAll();
      retry = setTimeout(
        () => {
          retry = null;
          attempt += 1;
          connect();
        },
        reconnectDelayMs(attempt, {
          baseMs: SITE_DIFFUSION.reconnectBaseMs,
          maxMs: SITE_DIFFUSION.reconnectMaxMs,
        })
      );
    };
  };

  const request = async (
    revision: number,
    phase: number,
    encode: () => Promise<Uint8Array | null>
  ) => {
    const ws = socket;
    const of = generation;
    if (!ws || !canSend()) return;
    encoding += 1;
    try {
      const jpeg = await encode();
      if (!jpeg || !live(ws, of)) return;
      ws.send(packMessage(textureRequestOf(revision, style, phase), jpeg));
      pending.set(
        revision,
        setTimeout(() => settle(revision), SITE_DIFFUSION.frameTimeoutMs)
      );
    } catch {
      /* An encode or send that fails is skipped; the next frame follows. */
    } finally {
      if (generation === of) encoding = Math.max(0, encoding - 1);
    }
  };

  connect();
  return {
    canSend,
    request: (revision, phase, encode) => void request(revision, phase, encode),
    close,
  };
}
