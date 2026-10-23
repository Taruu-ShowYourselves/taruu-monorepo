import Link from 'next/link';
import type { ReactNode } from 'react';
import type { BentoPlate } from '@sync/civic/press/Bento.copy';
import {
  SETTINGS_SHELF_COPY,
  shelfPages,
  type SettingsPage,
} from '@sync/civic/press/ActSettings.copy';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Display, Kicker, Lede, Tag } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './Settings.module.css';

/**
 * The settings pages' shared print (docs/SITE_BENTO.md §5): every settings
 * page opens on one `notch` band. The form sets the band's height in the
 * slab; the rail reads what the setting holds now, the page's plate (which
 * takes whatever height is left), and the shelf of sibling settings pages.
 * `notch` rather than `split`: split's rows stand 3:2, so the tile under a
 * tall form would stand two thirds of its height with a few lines in it.
 * Presentation only: each page keeps its own hooks, fetches and bounce, and
 * passes its functional subtrees in as children.
 */

interface SettingsDeskProps {
  readonly page: SettingsPage;
  readonly locale: Locale;
  /** The band's accessible name. */
  readonly label: string;
  readonly plate: BentoPlate;
  /** The rail's head: what this setting holds now, and the way back. */
  readonly context: ReactNode;
  /** The form or the flow, in the slab. */
  readonly children: ReactNode;
}

export function SettingsDesk({ page, locale, label, plate, context, children }: SettingsDeskProps) {
  return (
    <Sheet composition="notch" label={label}>
      <Tile area="slab" kind="paper" mark={1} className={styles.slab}>
        {children}
      </Tile>
      <Tile area="a" kind="paper" mark={2} className={styles.context}>
        {context}
      </Tile>
      <PlateTile area="b" plate={plate} mark={3} className={act.plate}>
        <Notch corner="bottom-start" mark={4}>
          <Tag dot>{plate.name}</Tag>
        </Notch>
      </PlateTile>
      <SettingsShelf page={page} locale={locale} mark={5} />
    </Sheet>
  );
}

/** The rail's shelf: the settings pages it lists (`shelfPages`), the current one marked. */
export function SettingsShelf({
  page,
  locale,
  mark,
}: {
  readonly page: SettingsPage;
  readonly locale: Locale;
  readonly mark: number;
}) {
  const t = SETTINGS_SHELF_COPY[locale];
  return (
    <Tile area="c" kind="ink" mark={mark} as="nav" label={t.label} className={styles.shelf}>
      <Kicker>{t.kicker}</Kicker>
      <ul className={`${act.rows} ${styles.shelfRows}`}>
        {shelfPages().map((entry) => (
          <li key={entry}>
            <Link
              href={navHref(locale, `settings/${entry}`)}
              className={styles.shelfLink}
              aria-current={entry === page ? 'page' : undefined}
            >
              <i className={entry === page ? act.dot : styles.shelfDot} aria-hidden />
              {t.pages[entry]}
            </Link>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

/** The slab's head: kicker, the page's one display line, its standfirst. */
export function SettingsHead({
  kicker,
  title,
  standfirst,
}: {
  readonly kicker: string;
  readonly title: ReactNode;
  readonly standfirst?: ReactNode;
}) {
  return (
    <header className={styles.head}>
      <Tag dot>{kicker}</Tag>
      <Display className={styles.title}>{title}</Display>
      {standfirst ? <Lede className={styles.standfirst}>{standfirst}</Lede> : null}
    </header>
  );
}

/** A saved or failed request, dismissible: success as a status, failure as an alert. */
export function SettingsMessage({
  tone,
  text,
  dismissLabel,
  onDismiss,
}: {
  readonly tone: 'ok' | 'error';
  readonly text: string;
  readonly dismissLabel: string;
  readonly onDismiss: () => void;
}) {
  return (
    <div
      className={tone === 'error' ? `${act.alert} ${styles.message}` : `${styles.message} ${styles.ok}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <span aria-hidden className={styles.messageGlyph}>
        {tone === 'error' ? '✕' : '✓'}
      </span>
      <p className={styles.messageText}>{text}</p>
      <button type="button" className={styles.dismiss} onClick={onDismiss} aria-label={dismissLabel}>
        ✕
      </button>
    </div>
  );
}
