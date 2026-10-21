import type { Metadata } from 'next';
import { COMPOSE_COPY } from '@sync/civic/press/Compose.copy';
import {
  appearancesOf,
  COMPOSE_SOURCES,
  composerCatalogue,
  ORDER_PARAM,
  PAGE_PATHS,
  parseOrder,
  SESSION_PARAM,
  sessionOf,
} from '@sync/civic/press/home-running-order';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Kicker, Lede, Title } from '@/components/press/bento/type';
import { ComposeFrame } from '@/components/press/compose/ComposeFrame';
import { ComposeProvider } from '@/components/press/compose/ComposeProvider';
import { ComposeStrip } from '@/components/press/compose/ComposeStrip';
import styles from '@/components/press/compose/Compose.module.css';
import { HomePiece } from '@/components/press/home/RunningOrder';
import { localePath, type Locale } from '@/lib/i18n';

// An editor's tool; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

interface ComposePageProps {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * /compose - the home composer (docs/HOME_COMPOSER.md): every piece the
 * compared pages print, each once and live, grouped by the pages that print
 * it, then every piece no page prints yet; a selection in order, docked
 * under them; and the preview window that prints the selection as a page.
 */
export default async function ComposePage({ params, searchParams }: ComposePageProps) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const t = COMPOSE_COPY[locale];
  const path = localePath(locale, '/compose');

  return (
    <BentoMain page="compose">
      <ComposeProvider
        locale={locale}
        session={sessionOf(query[SESSION_PARAM]) ?? crypto.randomUUID()}
        initial={parseOrder(query[ORDER_PARAM])}
      >
        <header className={styles.intro}>
          <Kicker>{t.kicker}</Kicker>
          <Title as="h1">{t.title}</Title>
          <Lede>{t.lede}</Lede>
        </header>

        {composerCatalogue(COMPOSE_SOURCES).map((group) => (
          <div
            key={group.pages.join(' ')}
            className={styles.group}
            data-pages={group.pages.join(' ')}
          >
            <div className={styles.groupHead}>
              {group.pages.length === 0 ? (
                <Kicker>{t.unplaced}</Kicker>
              ) : (
                <>
                  <Kicker>{t.printedBy}</Kicker>
                  <ul className={styles.chips}>
                    {group.pages.map((page) => (
                      <li key={page} className={styles.chip}>
                        <bdi>{PAGE_PATHS[page]}</bdi>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {group.pieces.map((piece) => (
              <ComposeFrame
                key={piece}
                piece={piece}
                appearances={appearancesOf(piece, COMPOSE_SOURCES).map(({ page, position }) => ({
                  path: PAGE_PATHS[page],
                  position,
                }))}
              >
                <HomePiece piece={piece} locale={locale} path={path} />
              </ComposeFrame>
            ))}
          </div>
        ))}

        <ComposeStrip />
      </ComposeProvider>
    </BentoMain>
  );
}
