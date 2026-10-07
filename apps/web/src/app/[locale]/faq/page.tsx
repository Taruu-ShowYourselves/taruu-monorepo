import type { Metadata } from 'next';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { FAQ_HERO_COPY, FAQ_LIST_COPY } from '@sync/civic/press/Faq.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, TitleSm } from '@/components/press/bento/type';
import { Plate } from '@/components/press/explain/Plate';
import type { Locale } from '@/lib/i18n';
import { FaqDesk } from './components/FaqDesk';
import { faqData, faqDataEn } from './data/faqData';
import styles from '@/components/press/explain/Explain.module.css';

interface FAQMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, FAQMetaCopy> = {
  he: {
    title: 'שאלות נפוצות',
    description:
      'תשובות לשאלות נפוצות על תַּרְאוּ - פלטפורמה להצבעות מקומיות שקופות.',
  },
  en: {
    title: 'FAQ',
    description:
      'Answers to frequently asked questions about Taruu - a platform for transparent local votes.',
  },
};

interface FAQPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: FAQPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

function FAQJsonLd({ locale }: { locale: Locale }) {
  const items = locale === 'en' ? faqDataEn : faqData;
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
    />
  );
}

/**
 * The product's own questions (docs/SITE_BENTO.md §5) in one `column`: the
 * head, the search and topic filter, the questions, and beside them a plate
 * with the human way out, the WhatsApp line. The JSON-LD prints the same
 * questions for search engines.
 */
export default async function FAQPage({ params }: FAQPageProps) {
  const { locale } = await params;
  const hero = FAQ_HERO_COPY[locale];
  const list = FAQ_LIST_COPY[locale];

  return (
    <BentoMain page="faq">
      <FAQJsonLd locale={locale} />
      <Sheet composition="column" label={hero.kicker}>
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{hero.kicker}</Kicker>
          <Display>
            {hero.headlineStart} <span className={styles.accent}>{hero.headlineAccent}</span>
          </Display>
          <Lede>{hero.standfirst}</Lede>
        </Tile>
        <FaqDesk locale={locale} />
        <Tile area="tall" kind="media" mark={4}>
          <Plate plate={explainPlate(locale, 'local')} />
          <Notch corner="bottom-start" mark={5} label={list.escalateKicker}>
            <div className={`${styles.stack} ${styles.notchCard}`}>
              <Kicker>{list.escalateKicker}</Kicker>
              <TitleSm>
                {list.escalateTitleStart} <span className={styles.accent}>{list.escalateTitleAccent}</span>
              </TitleSm>
              <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="spot" onward>
                {list.ctaLabel}
              </Cta>
            </div>
          </Notch>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
