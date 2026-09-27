/**
 * The diffusion service's wire format (services/diffusion-renderer/protocol.py):
 * one binary WebSocket message per frame, both ways -
 *
 *     [u32 big-endian header length][UTF-8 JSON header][image bytes]
 */

export interface RenderHeader {
  readonly type: 'render';
  readonly revision: number;
  readonly control: number;
  /** Position on the noise loop, in turns: the frame's texture drifts with it. */
  readonly phase: number;
}

/** Site Diffusion: a captured page frame to restyle (docs/SITE_DIFFUSION.md). */
export interface RestyleHeader {
  readonly type: 'restyle';
  readonly revision: number;
  /** A style id from the service's `/styles` catalogue. */
  readonly style: string;
  readonly phase: number;
}

export type ServiceHeader =
  | {
      readonly type: 'frame';
      readonly revision: number;
      readonly latencyMs: number;
    }
  /** A waiting request the service replaced with a newer one. */
  | { readonly type: 'dropped'; readonly revision: number }
  | { readonly type: 'error'; readonly reason: string };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function packMessage(header: object, payload: Uint8Array): Uint8Array {
  const json = encoder.encode(JSON.stringify(header));
  const out = new Uint8Array(4 + json.length + payload.length);
  new DataView(out.buffer).setUint32(0, json.length);
  out.set(json, 4);
  out.set(payload, 4 + json.length);
  return out;
}

export function unpackMessage(
  buffer: ArrayBuffer
): { header: ServiceHeader; payload: Uint8Array } | null {
  if (buffer.byteLength < 4) return null;
  const length = new DataView(buffer).getUint32(0);
  if (4 + length > buffer.byteLength) return null;
  try {
    const header = JSON.parse(decoder.decode(new Uint8Array(buffer, 4, length))) as ServiceHeader;
    if (!['frame', 'dropped', 'error'].includes(header?.type)) return null;
    return { header, payload: new Uint8Array(buffer, 4 + length) };
  } catch {
    return null;
  }
}
