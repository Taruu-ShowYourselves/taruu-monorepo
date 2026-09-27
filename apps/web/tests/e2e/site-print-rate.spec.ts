/**
 * R12, measured unattended (docs/SITE_DIFFUSION.md §3a): the real site, the
 * real tab capture and the riso print, with Chrome's auto-accept switch
 * standing in for the tab-share click.
 *
 * Runs against a live diffusion service (SITE_DIFFUSION_URL) on a GPU; it
 * skips where either is missing, since a software rasteriser or an absent
 * service measures the environment, not the print.
 */

import { test, expect, type Page } from '@playwright/test';
import { parseStyles, stylesUrlOf } from '../../src/lib/site-diffusion/frame';
import { SITE_DIFFUSION } from '../../src/lib/site-diffusion/params';

const SERVICE = process.env.SITE_DIFFUSION_URL ?? '';
const WARMUP_MS = 4000;
const WINDOW_MS = 12_000;

// Stable Chrome, as residents run it (isolated profile, new headless).
test.use({
  channel: 'chrome',
  viewport: { width: 1600, height: 900 },
  launchOptions: { args: ['--auto-accept-this-tab-capture', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

interface Sample {
  readonly displayFps: number;
  readonly captureFps: number;
  readonly latencyMs: number | null;
  readonly textureFps: number | null;
}

const median = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

async function sample(page: Page): Promise<Sample | null> {
  const data = await page.locator('output[data-display-fps]').evaluate((node) => ({
    ...(node as HTMLElement).dataset,
  })).catch(() => null);
  if (!data) return null;
  const numberOr = (value: string | undefined) => (value ? Number(value) : null);
  return {
    displayFps: Number(data.displayFps),
    captureFps: Number(data.captureFps),
    latencyMs: numberOr(data.latencyMs),
    textureFps: numberOr(data.textureFps),
  };
}

test('the riso print holds R12 while the page is used', async ({ page, request }) => {
  const styles = stylesUrlOf(SERVICE);
  test.skip(!styles, 'SITE_DIFFUSION_URL is not set');
  const response = await request.get(styles as string).catch(() => null);
  test.skip(!response?.ok(), 'the diffusion service is not up');
  const printed = parseStyles(await response?.json()).find((entry) => entry.print);
  test.skip(!printed, 'the catalogue has no printed style');

  await page.goto(`/?${SITE_DIFFUSION.printDebugParam}`, { waitUntil: 'networkidle' });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  });
  test.skip(!renderer || /swiftshader|llvmpipe/i.test(renderer), `no GPU (${renderer || 'no WebGL2'})`);

  const toggle = page.locator('[aria-controls="site-diffusion-styles"]');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.getByRole('button', { name: printed?.label.he, exact: true }).click();

  // Use the page the way a resident does - pointer and scroll - while sampling.
  const samples: Sample[] = [];
  const started = Date.now();
  for (let step = 0; Date.now() - started < WARMUP_MS + WINDOW_MS; step++) {
    await page.mouse.move(200 + ((step * 37) % 1200), 150 + ((step * 23) % 600));
    if (step % 25 === 0) await page.mouse.wheel(0, 300);
    await page.waitForTimeout(100);
    const current = Date.now() - started > WARMUP_MS ? await sample(page) : null;
    if (current) samples.push(current);
  }

  const result = {
    renderer,
    displayFps: median(samples.map((s) => s.displayFps)),
    captureFps: median(samples.map((s) => s.captureFps)),
    latencyMs: median(samples.flatMap((s) => (s.latencyMs === null ? [] : [s.latencyMs]))),
    textureFps: median(samples.flatMap((s) => (s.textureFps === null ? [] : [s.textureFps]))),
  };
  test.info().annotations.push({ type: 'R12', description: JSON.stringify(result) });

  expect(samples.length).toBeGreaterThan(0);
  expect(result.displayFps).toBeGreaterThanOrEqual(SITE_DIFFUSION.printRateFloorFps);
  expect(result.captureFps).toBeGreaterThanOrEqual(SITE_DIFFUSION.printRateFloorFps);
  expect(Number.isFinite(result.latencyMs)).toBe(true);
});
