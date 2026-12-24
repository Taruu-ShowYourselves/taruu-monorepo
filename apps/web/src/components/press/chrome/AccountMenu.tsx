'use client';

import { useState } from 'react';
import Link from 'next/link';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import type { UserProfile } from '@sync/shared';
import { usePortalContainer } from '@/components/site-diffusion/SiteDiffusionContext';
import { lengthOf, SPACE_LENGTH } from '@/lib/css-length';
import { localeDirections, navHref, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';
import styles from '@/components/press/bento/Chrome.module.css';
import { CaretGlyph } from './glyphs';
import { accountRowsOf, initialsOf } from '@/components/press/Masthead/navParts';

interface AccountMenuProps {
  readonly locale: Locale;
  readonly user: UserProfile;
}

/**
 * The member's account (docs/HOME_CANVAS_BUILD.md §4.0): the Google photo,
 * or the initials when the profile has none, and its caret - one shape for
 * every member, so the bar never moves when the session lands - opening the
 * member's name over the account's rows: the notifications (the bell's own
 * door, which a narrow bar folds in here), the dashboard, the profile, the
 * connections, and the way out. Radix places the menu and keeps its focus
 * and keys.
 */
export function AccountMenu({ locale, user }: AccountMenuProps) {
  const m = MASTHEAD_COPY[locale];
  const c = CHROME_COPY[locale];
  const { signOut } = useAuth();
  const portal = usePortalContainer();
  const firstName = user.firstName?.trim() ?? '';
  const rows = [
    { label: c.notifications, href: navHref(locale, c.notificationsHref) },
    ...accountRowsOf(locale),
  ];
  // The sheet's offset and its distance from the screen's edge, read from the space tokens as the
  // page resolves them, when it opens (the menu takes them in pixels).
  const [place, setPlace] = useState<{ readonly side: number; readonly edge: number } | null>(null);
  const placeFrom = (element: Element) =>
    setPlace({
      side: lengthOf(element, SPACE_LENGTH.near),
      edge: lengthOf(element, SPACE_LENGTH.edge),
    });

  return (
    <DropdownMenu.Root dir={localeDirections[locale]} modal={false}>
      <DropdownMenu.Trigger
        className={styles.account}
        aria-label={c.account(firstName)}
        onPointerDown={(event) => placeFrom(event.currentTarget)}
        onKeyDown={(event) => placeFrom(event.currentTarget)}
      >
        <span className={styles.avatar} aria-hidden="true">
          {user.avatarUrl ? (
            // A Google photo, not a page asset: next/image would proxy a third party's file.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={styles.avatarImg}
              src={user.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              decoding="async"
            />
          ) : (
            <span className={styles.avatarInitials}>
              {initialsOf(user.firstName, user.lastName)}
            </span>
          )}
        </span>
        <CaretGlyph className={`${styles.accountCaret} ${styles.barWide}`} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal container={portal}>
        <DropdownMenu.Content
          className={styles.menuSheet}
          aria-label={m.accountMenuAriaLabel}
          align="end"
          sideOffset={place?.side}
          collisionPadding={place?.edge}
          loop
        >
          {firstName ? (
            <DropdownMenu.Label className={styles.menuHead}>{firstName}</DropdownMenu.Label>
          ) : null}
          {rows.map((row) => (
            <DropdownMenu.Item key={row.href} asChild>
              <Link href={row.href} className={styles.menuItem}>
                {row.label}
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className={styles.menuRule} />
          <DropdownMenu.Item className={styles.menuItem} onSelect={() => void signOut()}>
            {m.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
