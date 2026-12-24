/**
 * The language glyph: a globe, the door to the site's other edition.
 *
 * Like the social marks (`social-mark.tsx`) it carries no styling of its own:
 * the caller's `svg` rule strokes it, so it sits in whichever control family
 * holds it - the quiet bar's tap square (`.control.controlIcon`) today.
 */

interface LanguageMarkProps {
  readonly className?: string;
}

export function LanguageMark({ className }: LanguageMarkProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="3.75" ry="9" />
      <path d="M3 12h18" />
    </svg>
  );
}
