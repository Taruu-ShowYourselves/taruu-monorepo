import Link from 'next/link';
import type { ButtonHTMLAttributes, ElementType, ReactNode } from 'react';
import { Arrow, OpenArrow } from './parts';
import styles from './Bento.module.css';

/**
 * The kit's type and actions (docs/SITE_BENTO.md §3): what a page sets in a
 * tile. Pages compose these and keep their own CSS to layout inside a tile;
 * colour, face and size live here.
 */

interface TextProps {
  readonly as?: ElementType;
  readonly id?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

function text(name: string, base: string, fallback: ElementType) {
  function Text({ as: Element = fallback, id, className, children }: TextProps) {
    return (
      <Element id={id} className={`${base} ${className ?? ''}`}>
        {children}
      </Element>
    );
  }
  Text.displayName = name;
  return Text;
}

/** A section's small label, above its title. */
export const Kicker = text('Kicker', styles.kicker, 'p');
/** The one display line of a screen: an opening's name. */
export const Display = text('Display', styles.display, 'h1');
/** A tile's title. */
export const Title = text('Title', styles.title, 'h2');
/** A small title: a card's head. */
export const TitleSm = text('TitleSm', styles.titleSm, 'h3');
/** Running text in a tile. */
export const Lede = text('Lede', styles.lede, 'p');
/** A live figure set large. */
export const BigFigure = text('BigFigure', styles.figure, 'p');

/** A label you can see at a glance: a status, a scope, a town. */
export function Tag({ children, dot = false }: { readonly children: ReactNode; readonly dot?: boolean }) {
  return (
    <span className={styles.tag}>
      {dot ? <i className={styles.tagDot} aria-hidden /> : null}
      {children}
    </span>
  );
}

export type CtaTone = 'primary' | 'secondary' | 'spot';

interface CtaProps {
  readonly href: string;
  readonly tone?: CtaTone;
  /**
   * A trailing arrow, for an action that goes somewhere next; not for every
   * button. `'down'` points it down the page, for an action that goes to a
   * place further down this one.
   */
  readonly onward?: boolean | 'down';
  readonly external?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

/** An action that goes somewhere: the kit's link button. */
export function Cta({
  href,
  tone = 'primary',
  onward = false,
  external = false,
  className,
  children,
}: CtaProps) {
  const body = (
    <>
      {children}
      {onward === false ? null : <Arrow className={onward === 'down' ? styles.arrowDown : undefined} />}
    </>
  );
  const classes = className ? `${styles.cta} ${className}` : styles.cta;
  return external ? (
    <a href={href} className={classes} data-tone={tone} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <Link href={href} className={classes} data-tone={tone}>
      {body}
    </Link>
  );
}

interface ActionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly tone?: CtaTone;
  readonly children: ReactNode;
}

/** An action that happens here: the kit's button, printed like `Cta`. */
export function Action({
  tone = 'primary',
  type = 'button',
  className,
  children,
  ...rest
}: ActionProps) {
  return (
    <button
      {...rest}
      type={type}
      className={className ? `${styles.cta} ${className}` : styles.cta}
      data-tone={tone}
    >
      {children}
    </button>
  );
}

/** A round action seated in a notch: one glyph that opens where it goes, its name read aloud. */
export function RoundAction({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Link href={href} className={styles.roundButton} aria-label={label}>
      <OpenArrow className={styles.arrow} />
    </Link>
  );
}

/**
 * A row of actions (the PillarCap primary and secondary): each keeps its own
 * width inside a flex tile, and the row wraps when the tile is narrow.
 */
export function Actions({ children }: { readonly children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

/** The class an existing control takes to print as a kit action; pair it with `data-tone`. */
export const ctaClass = styles.cta;
/** A round control seated in a notch: one glyph, its name read aloud. */
export const roundButtonClass = styles.roundButton;
/** The title's type, for a sheet's headline (`Headline as="h2"`). */
export const titleClass = styles.title;
/** A values card's row of choices, and one choice in it (a link or a button). */
export const pillsClass = styles.pills;
export const pillClass = styles.pill;
export const pillCountClass = styles.pillCount;
/** A search row (a field and its go), and its field. */
export const searchRowClass = styles.searchRow;
export const searchFieldClass = styles.searchField;
/** Editions of one tile stacked in one cell, and one edition (`data-active` on the shown one). */
export const scopesClass = styles.scopes;
export const scopeClass = styles.scope;
