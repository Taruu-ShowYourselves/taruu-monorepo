/**
 * The lock screen beside the join section's words (docs/HOME_CANVAS_BUILD.md
 * §4.6, §4.9), pure: the phone it is drawn in, the reader's own day and
 * time on it, and how its notifications arrive. No React, no DOM.
 */

import type { CSSProperties } from 'react';
import type { Locale } from '@/lib/i18n';

/**
 * The phone, as the design canvas draws it (board `Join`, 340 x 690, an 11
 * bezel, a 54 corner, a 96 x 28 island, a 76 clock, 30 icons on notifications
 * cornered 20, a 120 home bar): every measure a share of the phone's width,
 * so one width - the column's, up to the drawn phone's - scales all of them
 * together. A notification is glass: white at `glass` over the screen.
 */
export const PHONE = {
  /** Width over height. */
  aspect: 340 / 690,
  bezel: 11 / 340,
  corner: 54 / 340,
  islandWidth: 96 / 340,
  islandHeight: 28 / 340,
  clock: 76 / 340,
  icon: 30 / 340,
  noteCorner: 20 / 340,
  homeBar: 120 / 340,
  glass: 0.13,
} as const;

export type PhoneDrawing = typeof PHONE;

/** The drawing as the custom properties the stylesheet composes with the phone's width. */
export const phoneStyle = (phone: PhoneDrawing): CSSProperties => ({
  ['--phone-aspect' as string]: phone.aspect,
  ['--phone-bezel' as string]: phone.bezel,
  ['--phone-corner' as string]: phone.corner,
  ['--phone-island-width' as string]: phone.islandWidth,
  ['--phone-island-height' as string]: phone.islandHeight,
  ['--phone-clock' as string]: phone.clock,
  ['--phone-icon' as string]: phone.icon,
  ['--phone-note-corner' as string]: phone.noteCorner,
  ['--phone-home-bar' as string]: phone.homeBar,
  ['--phone-glass' as string]: phone.glass,
});

/** The screen's corner, concentric with the phone's across its bezel. */
export const screenCorner = (phone: PhoneDrawing): number => phone.corner - phone.bezel;

const MINUTE_MS = 60_000;

/** The minute a moment falls in, as the epoch ms it starts at: what the clock prints. */
export const minuteOf = (at: number): number => Math.floor(at / MINUTE_MS) * MINUTE_MS;

/** How long until the clock turns to its next minute. */
export const untilNextMinute = (at: number): number => minuteOf(at) + MINUTE_MS - at;

/** The lock screen's day, in the reader's own zone: "יום חמישי, 24 בדצמבר". */
export const lockDayOf = (at: number, locale: Locale): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(at);

/** The lock screen's time, in the reader's own zone, on a 24-hour clock: "10:53". */
export const lockTimeOf = (at: number, locale: Locale): string =>
  new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    at
  );

/**
 * How the notifications stand: `still` all present (the server's print, the
 * reduced-motion state, a section in view at first sight); `waiting` held
 * out of sight before the section is seen; `arrived` come in, once.
 */
export type Arrival = 'still' | 'waiting' | 'arrived';

/**
 * The next state after a sighting of the section. Out of view at first
 * sight, the notifications wait; in view while they wait, they arrive. A
 * section already in view stays still, and an arrival happens once.
 */
export function arrivalAfter(arrival: Arrival, inView: boolean, first: boolean): Arrival {
  if (arrival === 'waiting') return inView ? 'arrived' : 'waiting';
  if (arrival === 'still' && first && !inView) return 'waiting';
  return arrival;
}
