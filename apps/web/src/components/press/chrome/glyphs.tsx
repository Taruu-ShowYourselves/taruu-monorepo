/**
 * The chrome's glyphs (docs/HOME_CANVAS_BUILD.md §4.0, §4.7, §4.8): the
 * phone every app call carries, the member's bell, and the account's caret.
 * Like the language mark they carry no styling of their own: the holder's
 * `svg` rule sizes and strokes them in its own ink.
 */

interface GlyphProps {
  readonly className?: string;
}

/** A phone: the app. */
export function PhoneGlyph({ className }: GlyphProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

/** A bell: the member's notifications. */
export function BellGlyph({ className }: GlyphProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  );
}

/** A caret: the account opens a menu. */
export function CaretGlyph({ className }: GlyphProps) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" focusable="false">
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}
