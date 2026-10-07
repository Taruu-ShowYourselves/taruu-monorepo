import type { Metadata } from 'next';
import Link from 'next/link';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { SUPPORT_FLOW_COPY, SUPPORT_HERO_COPY } from '@sync/civic/press/Support.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { Plate } from '@/components/press/explain/Plate';
import { navHref, type Locale } from '@/lib/i18n';
import styles from '@/components/press/explain/Explain.module.css';

const META: Record<Locale, Metadata> = {
  he: {
    title: 'תמיכה',
    description:
      'יש שאלה? יש תשובה. כל מה שרציתם לדעת על הצבעה, אימות, כסף ופרטיות, במקום אחד. לא מצאתם? כתבו לנו בוואטסאפ.',
  },
  en: {
    title: 'Support',
    description:
      'Have a question? There is an answer. Everything you wanted to know about voting, verification, money and privacy, in one place. Did not find it? Write to us on WhatsApp.',
  },
};

interface SupportPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: SupportPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/**
 * The support desk (docs/SITE_BENTO.md §5) in one `column`: the desk's head,
 * four shortcuts into the questions, the live WhatsApp line as the screen's
 * one red tile, and the FAQ archive cut into the plate beside them.
 */
export default async function SupportPage({ params }: SupportPageProps) {
  const { locale } = await params;
  const hero = SUPPORT_HERO_COPY[locale];
  const t = SUPPORT_FLOW_COPY[locale];
  const faq = navHref(locale, 'faq');

  return (
    <BentoMain page="support">
      <Sheet composition="column" label={hero.kicker}>
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{hero.kicker}</Kicker>
          <Display>
            {hero.headline} <span className={styles.accent}>{hero.headlineRed}</span>
          </Display>
          <Lede>{hero.standfirst}</Lede>
        </Tile>
        <Tile area="strip" kind="paper" mark={2} as="nav" label={t.topicsKicker}>
          <Kicker>{t.topicsKicker}</Kicker>
          <ul className={`${styles.lozenges} ${styles.quad}`}>
            {t.topics.map((topic, index) => (
              <li key={topic.label}>
                <Link href={faq} className={styles.lozenge}>
                  <span className={styles.stepNo}>{String(index + 1).padStart(2, '0')}</span>
                  <TitleSm as="span">{topic.label}</TitleSm>
                  <span className={styles.stepText}>{topic.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tile>
        <Tile area="foot" kind="spot" mark={3}>
          <Tag dot>{t.waKicker}</Tag>
          <Title>{t.waTitle}</Title>
          <Lede>{t.waText}</Lede>
          <div className={styles.actions}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="secondary" onward>
              {t.waCta}
            </Cta>
          </div>
        </Tile>
        <Tile area="tall" kind="media" mark={4}>
          <Plate plate={explainPlate(locale, 'engraving')} />
          <Notch corner="bottom-start" mark={5} label={t.faqTitle}>
            <div className={`${styles.stack} ${styles.notchCard}`}>
              <Kicker>{t.faqKicker}</Kicker>
              <TitleSm>{t.faqTitle}</TitleSm>
              <Lede>{t.faqText}</Lede>
              <Cta href={faq} tone="secondary" onward>
                {t.faqMore}
              </Cta>
            </div>
          </Notch>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
