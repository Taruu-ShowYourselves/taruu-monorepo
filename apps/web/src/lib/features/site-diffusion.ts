import { parseRestyleUrl } from '@/lib/site-diffusion/policy';

/**
 * Server-side gate for Site Diffusion (docs/SITE_DIFFUSION.md §5): the restyle
 * service's WebSocket URL. Unset or malformed, the site renders with no
 * wrapper, no control and no layer.
 */
export function siteDiffusionUrl(): string | null {
  return parseRestyleUrl(process.env.SITE_DIFFUSION_URL);
}
