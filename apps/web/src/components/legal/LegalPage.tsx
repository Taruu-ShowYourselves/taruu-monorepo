import Link from 'next/link';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Kicker, Lede, Title } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import { LegalContent } from './LegalContent';
import styles from './LegalPage.module.css';

export interface LegalSection {
  heading: string;
  /** Paragraphs of body text */
  paragraphs?: string[];
  /** Optional bullet list rendered after the paragraphs */
  bullets?: string[];
}

/** The legal documents, each one route: the page's own and its siblings in the foot. */
export type LegalRoute = 'privacy' | 'terms' | 'refund';

const LEGAL_ROUTES: readonly LegalRoute[] = ['privacy', 'terms', 'refund'];

interface LegalPageProps {
  locale: Locale;
  /** Which document this is: names the page and marks it among its siblings. */
  route: LegalRoute;
  title: string;
  /** Short lead paragraph under the title */
  intro?: string;
  /** "Last updated" label + date, already localized */
  updated?: string;
  sections: LegalSection[];
}

/**
 * The legal documents in the bento print (docs/SITE_BENTO.md §5): one
 * `column` band. The head carries the title and the standfirst, the strip the
 * document itself, the tall rail its index and its date (sticky on wide
 * screens), the foot the other legal documents. Every word of a document is
 * its page's; this shell only lays it out.
 */
export function LegalPage({ locale, route, title, intro, updated, sections }: LegalPageProps) {
  const t = MONEY_COPY[locale].legal;
  const colophon = COLOPHON_COPY[locale];

  return (
    <BentoMain page={route}>
      <Sheet composition="column" label={title}>
        <Tile area="head" kind="paper" mark={1} className={styles.head}>
          <Kicker>{t.kicker}</Kicker>
          <Title as="h1">{title}</Title>
          {intro ? <Lede className={styles.intro}>{intro}</Lede> : null}
        </Tile>

        <LegalContent
          sections={sections}
          updated={updated}
          tocLabel={t.tocLabel}
          tocAria={t.tocAria}
          railMark={2}
          documentMark={3}
        />

        <Tile area="foot" kind="paper" mark={4} as="nav" label={colophon.legalHead} className={styles.foot}>
          <Kicker as="h2">{colophon.legalHead}</Kicker>
          <ul className={styles.siblings}>
            {LEGAL_ROUTES.map((sibling) => (
              <li key={sibling}>
                <Link
                  href={navHref(locale, sibling)}
                  className={styles.sibling}
                  aria-current={sibling === route ? 'page' : undefined}
                >
                  {colophon[sibling]}
                </Link>
              </li>
            ))}
          </ul>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
