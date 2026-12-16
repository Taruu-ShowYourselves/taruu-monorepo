/**
 * The app tile's geometry and target (docs/HOME_VOTE_DESK.md §2), pure: the
 * store badges as their owners ship them, measured, and the one rule both
 * stores give for setting them; the code's quiet zone; the absolute URL
 * the code carries. No React.
 */

import type { AppStoreName } from '@sync/civic/press/AppJoin.copy';
import { navHref, type Locale } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';

/** A store's badge file as its owner ships it: printed whole, never recoloured, cropped or redrawn. */
export interface BadgeArt {
  /** Public path of the file. */
  readonly src: string;
  /** The file's own size, in its units: an SVG's viewBox, a PNG's pixels. */
  readonly width: number;
  readonly height: number;
  /** The clear space the file carries round the visible badge, on each side, in the same units. */
  readonly inset: number;
}

/**
 * The badges in lineup order, per edition. Apple asks for the App Store
 * badge first wherever other stores' badges appear (App Store marketing
 * guidelines). The insets are measured off the files: Apple's Hebrew SVG
 * draws its badge one unit inside its viewBox, its English one edge to
 * edge; Google's PNGs carry 41 px of padding round a 168 px badge.
 */
export const STORE_BADGES: Readonly<
  Record<Locale, readonly (BadgeArt & { readonly store: AppStoreName })[]>
> = {
  he: [
    { store: 'appStore', src: '/badges/app-store-he.svg', width: 121.664, height: 42, inset: 1 },
    { store: 'googlePlay', src: '/badges/google-play-he.png', width: 646, height: 250, inset: 41 },
  ],
  en: [
    { store: 'appStore', src: '/badges/app-store-en.svg', width: 119.66407, height: 40, inset: 0 },
    { store: 'googlePlay', src: '/badges/google-play-en.png', width: 646, height: 250, inset: 41 },
  ],
};

/**
 * The clear space both stores ask for round a badge, in badge heights:
 * a quarter (Apple's App Store and Google Play's badge guidelines).
 */
export const BADGE_CLEAR_SPACE = 0.25;

/** How a badge file is set so every visible badge is one height, its clear space whole. */
export interface BadgeFit {
  /** The file's block size, in visible-badge heights. */
  readonly scale: number;
  /** The clear space the file lacks on each side, in visible-badge heights: none when it carries enough. */
  readonly pad: number;
}

export const fitOf = ({ height, inset }: BadgeArt): BadgeFit => {
  const visible = height - 2 * inset;
  return { scale: height / visible, pad: Math.max(0, BADGE_CLEAR_SPACE - inset / visible) };
};

/** The quiet zone round a QR code, in modules (ISO/IEC 18004): the code carries its own. */
export const QR_QUIET_ZONE = 4;

/**
 * A page of the site in `locale` as an absolute URL, for the code a phone
 * reads: the real site, whatever host printed it.
 */
export const absoluteHref = (locale: Locale, href: string): string =>
  `${SITE_URL}${navHref(locale, href)}`;
