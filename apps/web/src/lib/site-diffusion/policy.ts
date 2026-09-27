/**
 * Where Site Diffusion may run and what it may talk to (docs/SITE_DIFFUSION.md
 * §5). Pure: the gate and the route guard read no globals.
 */

import { i18n } from '@/lib/i18n';

/** Hosts a plain `ws://` service URL is accepted for: this machine only. */
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Route sections whose pixels never leave the device: account, identity,
 * payment and administration screens. The first path segment after the locale.
 */
export const PRIVATE_SECTIONS: ReadonlySet<string> = new Set([
  'admin',
  'dashboard',
  'onboarding',
  'payments',
  'settings',
  'sign-in',
  'sign-up',
  'space-admin',
  'verification',
]);

/**
 * The restyle service URL, or null. A full WebSocket URL: `wss://`, or
 * `ws://` on a loopback host; no credentials, no fragment.
 */
export function parseRestyleUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const secure = url.protocol === 'wss:';
    const local = url.protocol === 'ws:' && LOOPBACK_HOSTS.has(url.hostname);
    if (!(secure || local) || url.hash || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** The route's first section, locale prefix removed. */
const sectionOf = (pathname: string): string => {
  const [first = '', second = ''] = pathname.split('/').filter(Boolean);
  return (i18n.locales as readonly string[]).includes(first) ? second : first;
};

/** Whether a page may be captured and sent to the restyle service. */
export const isRestylePath = (pathname: string): boolean =>
  !PRIVATE_SECTIONS.has(sectionOf(pathname));
