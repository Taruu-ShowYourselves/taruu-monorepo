/** Raw little-endian bytes from the golden fixtures (base64). */
export const bytesOf = (b64: string): Uint8Array => new Uint8Array(Buffer.from(b64, 'base64'));

export const float32Of = (b64: string): Float32Array => {
  const bytes = bytesOf(b64);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
};
