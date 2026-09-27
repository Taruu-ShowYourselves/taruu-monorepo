/**
 * R12, measured unattended (docs/SITE_DIFFUSION.md §3a): the real site, the
 * real tab capture and every style the catalogue prints on this device, with
 * Chrome's auto-accept switch standing in for the tab-share click.
 *
 * Runs against a live diffusion service (SITE_DIFFUSION_URL) on a GPU; it
 * skips where either is missing, since a software rasteriser or an absent
 * service measures the environment, not the print.
 */

import { test, expect, type Page } from '@playwright/test';
import { parseStyles, stylesUrlOf, type RestyleStyle } from '../../src/lib/site-diffusion/frame';
import { SITE_DIFFUSION } from '../../src/lib/site-diffusion/params';

const SERVICE = process.env.SITE_DIFFUSION_URL ?? '';
/** Before sampling: the tab share, the first texture and the rate windows filling. */
const WARMUP_MS = 4000;
/** Sampled per style. */
const WINDOW_MS = 12_000;
/** A page load, and the style control rendering after it. */
const NAVIGATION_MS = 30_000;
const CONTROL_MS = 10_000;
/** One sampling step: a pointer move, maybe a wheel, a pause and a read. */
const STEP_MS = 100;

test.skip(!SERVICE, 'SITE_DIFFUSION_URL is not set');

// Stable Chrome, as residents run it (isolated profile, new headless).
test.use({
  channel: 'chrome',
  viewport: { width: 1600, height: 900 },
  launchOptions: {
    args: ['--auto-accept-this-tab-capture', '--enable-gpu', '--ignore-gpu-blocklist'],
  },
});

interface Sample {
  readonly displayFps: number;
  readonly captureFps: number;
  readonly latencyMs: number | null;
  readonly textureFps: number | null;
  readonly textureLagMs: number | null;
}

const median = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

/** The numbers `?print-debug` publishes; null until its first report. No auto-wait. */
async function sample(page: Page): Promise<Sample | null> {
  const data = await page.evaluate(() => {
    const output = document.querySelector<HTMLOutputElement>('output[data-display-fps]');
    return output ? { ...output.dataset } : null;
  });
  if (!data) return null;
  const numberOr = (value: string | undefined) => (value ? Number(value) : null);
  return {
    displayFps: Number(data.displayFps),
    captureFps: Number(data.captureFps),
    latencyMs: numberOr(data.latencyMs),
    textureFps: numberOr(data.textureFps),
    textureLagMs: numberOr(data.textureLagMs),
  };
}

let printed: RestyleStyle[] = [];

// The catalogue before any browser starts: nothing to launch when nothing prints.
test.beforeAll(async () => {
  const response = await fetch(stylesUrlOf(SERVICE) as string).catch(() => null);
  test.skip(!response?.ok, 'the diffusion service is not up');
  printed = parseStyles(await response?.json()).filter((entry) => entry.print !== undefined);
  test.skip(printed.length === 0, 'the catalogue has no style printed on this device');
});

test('every printed style holds R12 while the page is used', async ({ page }) => {
  test.setTimeout(NAVIGATION_MS + printed.length * (CONTROL_MS + WARMUP_MS + WINDOW_MS + STEP_MS));
  await page.goto(`/?${SITE_DIFFUSION.printDebugParam}`, {
    waitUntil: 'load',
    timeout: NAVIGATION_MS,
  });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  });
  test.skip(!renderer || /swiftshader|llvmpipe/i.test(renderer), `no GPU (${renderer || 'no WebGL2'})`);

  // The chips' group names its toggle (aria-controls); both found by structure, not by copy.
  const group = page.locator('[role="group"]:has([data-style-id])');
  const rendered = await group
    .waitFor({ state: 'attached', timeout: CONTROL_MS })
    .then(() => true)
    .catch(() => false);
  test.skip(!rendered, 'the style control never rendered');
  const toggle = page.locator(`button[aria-controls="${await group.getAttribute('id')}"]`);

  const results: Record<string, unknown>[] = [];
  for (const style of printed) {
    await test.step(style.id, async () => {
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
      await page.locator(`[data-style-id="${style.id}"]`).click();

      // Use the page the way a resident does - pointer and scroll - while sampling.
      const samples: Sample[] = [];
      const started = Date.now();
      for (let step = 0; Date.now() - started < WARMUP_MS + WINDOW_MS; step++) {
        await page.mouse.move(200 + ((step * 37) % 1200), 150 + ((step * 23) % 600));
        if (step % 25 === 0) await page.mouse.wheel(0, 300);
        await page.waitForTimeout(STEP_MS);
        const current = Date.now() - started > WARMUP_MS ? await sample(page) : null;
        if (current) samples.push(current);
      }
      const some = (pick: (s: Sample) => number | null) =>
        median(samples.flatMap((s) => (pick(s) === null ? [] : [pick(s) as number])));
      const result = {
        style: style.id,
        kind: style.print?.kind,
        renderer,
        samples: samples.length,
        displayFps: some((s) => s.displayFps),
        captureFps: some((s) => s.captureFps),
        latencyMs: some((s) => s.latencyMs),
        textureFps: some((s) => s.textureFps),
        textureLagMs: some((s) => s.textureLagMs),
      };
      results.push(result);
      test.info().annotations.push({ type: 'R12', description: JSON.stringify(result) });

      expect.soft(samples.length, style.id).toBeGreaterThan(0);
      expect.soft(result.displayFps, style.id).toBeGreaterThanOrEqual(
        SITE_DIFFUSION.printRateFloorFps
      );
      expect.soft(result.captureFps, style.id).toBeGreaterThanOrEqual(
        SITE_DIFFUSION.printRateFloorFps
      );
      expect.soft(Number.isFinite(result.latencyMs), style.id).toBe(true);
      if (style.print?.texture) {
        // The model's material is in the print, and an input never waits for it.
        expect.soft(result.textureFps, style.id).toBeGreaterThan(0);
        expect.soft(result.latencyMs, style.id).toBeLessThan(result.textureLagMs);
      }
    });
  }
  // The unattended run's record, in the reporter's output.
  console.log(`R12 ${JSON.stringify(results)}`);
});
