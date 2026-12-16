/**
 * The runtime entry (`@sync/design-tokens/uxy`) stays light: it never pulls the colour maths
 * or the build tooling into an app bundle.
 */
import { resolve } from 'node:path';

import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

describe('runtime entry', () => {
  it('imports neither colorjs.io nor Terrazzo', async () => {
    const result = await build({
      entryPoints: [resolve(__dirname, 'index.ts')],
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      platform: 'neutral',
      logLevel: 'silent',
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.filter((f) => /colorjs|@terrazzo|terrazzo/.test(f))).toEqual([]);
  });
});
