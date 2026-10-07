import type { Metadata } from 'next';
import { CREATE_VOTE_COST, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { PRICING_COPY } from '@sync/civic/press/Pricing.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { Plate } from '@/components/press/explain/Plate';
import type { Locale } from '@/lib/i18n';
import styles from '@/components/press/explain/Explain.module.css';

interface PricingMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, PricingMetaCopy> = {
  he: {
    title: 'תמחור',
    description:
      'פשוט, שקוף, בלי הפתעות. ההצבעה חינם; ₪50 ליצירת הצבעה חדשה. אין מנוי, אין דמי חבר, אין אותיות קטנות.',
  },
  en: {
    title: 'Pricing',
    description:
      'Simple, transparent, no surprises. Voting is free; ₪50 (ILS) to create a new vote. No subscription, no membership fees, no fine print.',
  },
};

interface PricingPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: PricingPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/**
 * The rate card (docs/SITE_BENTO.md §5) as one `split`: the claim cut into
 * the plate, the two rates in the rail (taking part is free, opening a vote
 * costs CREATE_VOTE_COST), and the no-fine-print line with the founders'
 * ask under the plate.
 */
export default async function PricingPage({ params }: PricingPageProps) {
  const { locale } = await params;
  const t = PRICING_COPY[locale];

  return (
    <BentoMain page="pricing">
      <Sheet composition="split" label={t.kicker}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={explainPlate(locale, 'vote')} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.kicker}</Tag>
            <Display>
              {t.title} <span className={styles.accent}>{t.titleRed}</span>
            </Display>
          </Notch>
        </Tile>
        <Tile area="a" kind="paper" mark={3} as="section" label={t.participationTag}>
          <Kicker>{`01 · ${t.participationTag}`}</Kicker>
          <div className={styles.price}>
            <BigFigure as="span">{t.participationPrice}</BigFigure>
            <span className={styles.priceUnit}>{t.priceUnit}</span>
          </div>
          <ul className={styles.checks}>
            {t.participationSpec.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={`${styles.meta} ${styles.push}`}>{t.participationNote}</p>
        </Tile>
        <Tile area="text" kind="paper" mark={4}>
          <Lede className={styles.statement}>
            {t.standfirstBefore}
            {CREATE_VOTE_COST}
            {t.standfirstAfter}
          </Lede>
          <Kicker>{t.trustHead}</Kicker>
          <ul className={styles.checks}>
            {t.trustItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <TitleSm>{t.ctaTitle}</TitleSm>
          <Lede>{t.ctaBody}</Lede>
          <div className={styles.actions}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="spot" onward>
              {t.ctaButton}
            </Cta>
          </div>
        </Tile>
        <Tile area="b" kind="ink" mark={5} as="section" label={t.createTag}>
          <Kicker>{`02 · ${t.createTag}`}</Kicker>
          <div className={styles.price}>
            <BigFigure as="span">₪{CREATE_VOTE_COST}</BigFigure>
            <span className={styles.priceUnit}>{t.priceUnit}</span>
          </div>
          <ul className={styles.checks}>
            {t.createSpec.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={`${styles.meta} ${styles.push}`}>{t.createNote}</p>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
