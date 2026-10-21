import type { Metadata } from 'next';
import { COMPOSE_COPY } from '@sync/civic/press/Compose.copy';
import {
  ORDER_PARAM,
  parseOrder,
  serializeOrder,
  SESSION_PARAM,
  sessionOf,
} from '@sync/civic/press/home-running-order';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Lede, Title } from '@/components/press/bento/type';
import { ComposeFollow } from '@/components/press/compose/ComposeFollow';
import styles from '@/components/press/compose/Compose.module.css';
import { RunningOrder } from '@/components/press/home/RunningOrder';
import { localePath, type Locale } from '@/lib/i18n';

// An editor's tool; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

interface ComposePreviewProps {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * /compose/preview?s=...&k=... - the composer's selection printed as a page
 * (docs/HOME_COMPOSER.md §2): the same renderer the home prints through,
 * inside the site's chrome, so it is what a page with this order would ship.
 * It follows its composer session while one is open.
 */
export default async function ComposePreviewPage({ params, searchParams }: ComposePreviewProps) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const t = COMPOSE_COPY[locale];
  const order = parseOrder(query[ORDER_PARAM]);
  const session = sessionOf(query[SESSION_PARAM]);

  return (
    <BentoMain page="compose-preview">
      {session ? (
        <ComposeFollow locale={locale} session={session} order={serializeOrder(order)} />
      ) : null}
      {order.length === 0 ? (
        <div className={styles.empty}>
          <Title>{t.previewEmptyTitle}</Title>
          <Lede>{t.previewEmptyLede}</Lede>
        </div>
      ) : (
        <RunningOrder
          pieces={order}
          locale={locale}
          path={localePath(locale, '/compose/preview')}
        />
      )}
    </BentoMain>
  );
}
