'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { usePortalContainer } from '@/components/site-diffusion/SiteDiffusionContext';
import { localeDirections, localePrefix, navHref, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';

/**
 * The site's navigation behaviour, shared by every chrome that prints it
 * (the Masthead, the bento bar): the secondary-nav dropdown and the account
 * cluster. Each chrome styles them through its own class map.
 */

/** The member's initials, for an account without a photo: first and last name's first letters, or a mark. */
export const initialsOf = (firstName?: string | null, lastName?: string | null): string =>
  `${firstName?.trim()[0] ?? ''}${lastName?.trim()[0] ?? ''}` || '●';

/** The account's own pages, in the order every account menu lists them. */
export const accountRowsOf = (locale: Locale): readonly { label: string; href: string }[] => {
  const t = MASTHEAD_COPY[locale];
  const prefix = localePrefix(locale);
  return [
    { label: t.accountRows.dashboard, href: `${prefix}/dashboard` },
    { label: t.accountRows.profile, href: `${prefix}/settings/profile` },
    { label: t.accountRows.socialConnections, href: `${prefix}/settings/social-connections` },
  ];
};

export interface MoreMenuClasses {
  readonly trigger: string;
  readonly caret: string;
  readonly content: string;
  readonly separator: string;
  readonly item: string;
}

interface MoreMenuProps {
  readonly locale: Locale;
  readonly classes: MoreMenuClasses;
  /** The trigger's face; the masthead's "more" by default. */
  readonly label?: string;
  /** Primary entries to list above the rest, for a chrome that collapses them too. */
  readonly lead?: readonly { readonly label: string; readonly href: string }[];
}

/**
 * Secondary nav collapsed into a dropdown: the lead, a hairline, the rest -
 * no headings. Radix DropdownMenu does the hard part (positioning, viewport
 * collision, focus, keyboard, direction).
 */
export function MoreMenu({ locale, classes, label, lead = [] }: MoreMenuProps) {
  const portalContainer = usePortalContainer();
  const t = MASTHEAD_COPY[locale];
  /* Radix wires trigger and content together with useId, and under streaming
     SSR the server's id and the client's disagree (the id path crosses a
     suspended sibling), so every page logged a hydration mismatch. The menu
     cannot open without JS anyway, so the server prints a lookalike button
     and Radix mounts client-side only - same box, no shift, matching ids. */
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const triggerFace = (
    <>
      {label ?? t.more}
      <span aria-hidden className={classes.caret}>
        ▾
      </span>
    </>
  );

  if (!mounted) {
    return (
      <button type="button" className={classes.trigger} aria-haspopup="menu" aria-expanded={false}>
        {triggerFace}
      </button>
    );
  }

  return (
    <DropdownMenu.Root dir={localeDirections[locale]} modal={false}>
      <DropdownMenu.Trigger className={classes.trigger}>{triggerFace}</DropdownMenu.Trigger>
      <DropdownMenu.Portal container={portalContainer}>
        <DropdownMenu.Content
          className={classes.content}
          align="start"
          sideOffset={6}
          collisionPadding={16}
          loop
        >
          {(
            [
              ['lead', lead],
              ['rest', t.navMore],
            ] as const
          )
            .filter(([, items]) => items.length > 0)
            .map(([name, items], i) => (
              <DropdownMenu.Group key={name}>
                {i > 0 ? <DropdownMenu.Separator className={classes.separator} /> : null}
                {items.map((n) => (
                  <DropdownMenu.Item key={n.href} asChild>
                    <Link href={navHref(locale, n.href)} className={classes.item}>
                      {n.label}
                    </Link>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export interface AccountClasses {
  readonly root: string;
  readonly cityChip: string;
  readonly cityGlyph: string;
  readonly avatarBtn: string;
  readonly avatarImg: string;
  readonly avatarInitials: string;
  readonly menu: string;
  readonly menuHeader: string;
  readonly menuRow: string;
  readonly menuRule: string;
}

interface AccountClusterProps {
  readonly locale: Locale;
  readonly classes: AccountClasses;
}

/** The signed-in reader's town and account menu: dashboard, profile, connections, sign-out. */
export function AccountCluster({ locale, classes }: AccountClusterProps) {
  const t = MASTHEAD_COPY[locale];
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on outside click + Escape.
  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const cityLabel = user?.city || user?.municipality || '';
  const initials = initialsOf(user?.firstName, user?.lastName);
  const closeMenu = () => setOpen(false);

  const navRows = accountRowsOf(locale);

  return (
    <div className={classes.root} ref={rootRef}>
      {cityLabel ? (
        <span className={classes.cityChip}>
          <span className={classes.cityGlyph} aria-hidden>
            ●
          </span>
          <MunicipalityLink name={cityLabel} locale={locale} />
        </span>
      ) : null}

      <button
        type="button"
        className={classes.avatarBtn}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.accountMenuAriaLabel}
      >
        {user?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={classes.avatarImg} src={user.avatarUrl} alt="" width={36} height={36} />
        ) : (
          <span className={classes.avatarInitials} aria-hidden>
            {initials}
          </span>
        )}
      </button>

      {open ? (
        <div className={classes.menu} role="menu">
          {cityLabel ? (
            <div className={classes.menuHeader} role="presentation">
              <span className={classes.cityGlyph} aria-hidden>
                ●
              </span>
              {cityLabel}
            </div>
          ) : null}

          {navRows.map((row) => (
            <Link key={row.href} href={row.href} role="menuitem" className={classes.menuRow} onClick={closeMenu}>
              {row.label}
            </Link>
          ))}

          <div className={classes.menuRule} />

          <button
            type="button"
            role="menuitem"
            className={classes.menuRow}
            onClick={() => {
              closeMenu();
              void signOut();
            }}
          >
            {t.signOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}
