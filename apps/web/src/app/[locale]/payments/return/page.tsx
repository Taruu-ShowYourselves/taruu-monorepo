'use client';

import { useParams, useRouter } from 'next/navigation';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { PAYMENT_RETURN_COPY } from '@sync/civic/press/ActVote.copy';
import { NewsButton } from '@/components/press';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import { localePrefix, type Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

/**
 * Green Invoice returns the buyer here after checkout.
 *
 * This page is a plain acknowledgement and knows nothing about proposals.
 * Raising a proposal is free and no longer passes through a checkout at all
 * (issue #75): the ₪50 creation fee is an obligation created when a space admin
 * approves, so there is no draft to finalise on the way back, no state to hold
 * and no effect to run. What still lands here is a participation purchase.
 *
 * Known gap, deliberately left alone: Green Invoice appends `?status=failed` to
 * its failure URL and this page has never read it, so a declined participation
 * payment sees the acknowledgement below. Fixing that is a real improvement to
 * the participation flow and belongs with it, not here.
 *
 * Printed as a short `split` (docs/SITE_BENTO.md §5): the acknowledgement and
 * the way on in the slab, the plate beside it, where the reader came from and
 * the refund policy below.
 */
export default function PaymentReturnPage() {
  const router = useRouter();
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const t = PAYMENT_RETURN_COPY[locale];
  const bento = BENTO_COPY[locale];

  return (
    <BentoMain page="payments-return">
      <Sheet composition="split" label={t.kicker}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <Tag dot>{t.kicker}</Tag>
          <Title as="h1" className={styles.title}>
            {t.titleLead} <span className={act.red}>{t.titleRed}</span>
          </Title>
          <Lede className={styles.standfirst}>{t.standfirst}</Lede>

          <div className={act.actions}>
            <NewsButton variant="red" size="lg" onClick={() => router.push('/dashboard')}>
              {t.boardCta}
            </NewsButton>
          </div>
        </Tile>

        <PlateTile area="a" plate={bento.rail} mark={2} className={act.plate} />

        <Tile area="text" kind="paper" mark={3} className={styles.where}>
          <Kicker>{t.whereKicker}</Kicker>
          <Lede>{t.whereBody}</Lede>
          <Cta href={`${localePrefix(locale)}/${bento.primaryCta.href}`} tone="secondary" onward>
            {bento.primaryCta.label}
          </Cta>
        </Tile>

        <Tile area="b" kind="ink" mark={4} className={styles.refund}>
          <Kicker>{t.refundKicker}</Kicker>
          <Cta href={`${localePrefix(locale)}/refund`} tone="secondary" onward>
            {t.refundCta}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
