import type { Metadata } from 'next';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { DOWNLOAD_FEATURES_COPY, DOWNLOAD_HERO_COPY } from '@sync/civic/press/Download.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { DISPATCH_COPY } from '@sync/civic/press/WhatIsTaruu.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import type { Locale } from '@/lib/i18n';
import { wordsAt, type LaunchWords } from '@/lib/launch';
import styles from '@/components/press/explain/Explain.module.css';
import { SUBSCRIBE_ID } from './subscribe';
import { SubscribeSheet } from './SubscribeSheet';

const STORES = ['App Store', 'Google Play'] as const;

const META: Record<Locale, LaunchWords<Metadata>> = {
  he: {
    title: 'תַּרְאוּ בכיס שלכם - בקרוב',
    description:
      'האפליקציה של תַּרְאוּ תהיה זמינה ב-App Store וב-Google Play לקראת ההצבעה הראשונה. הצטרפו לקבוצת המייסדים ותהיו הראשונים לדעת כשהיא יוצאת.',
    live: {
      description:
        'האפליקציה של תַּרְאוּ בדרך ל-App Store ול-Google Play. עד שהיא יוצאת מצביעים באתר, ובקבוצת המייסדים תהיו הראשונים לדעת.',
    },
  },
  en: {
    title: 'Taruu in your pocket - coming soon',
    description:
      'The Taruu app will be available on the App Store and Google Play ahead of the first vote. Join the founders’ group and be the first to know when it ships.',
    live: {
      description:
        'The Taruu app is on its way to the App Store and Google Play. Until it ships, you vote on the site, and the founders’ group is the first to know.',
    },
  },
};

interface DownloadPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: DownloadPageProps): Promise<Metadata> {
  const { locale } = await params;
  return wordsAt(META[locale], Date.now());
}

/**
 * The app, coming soon (docs/SITE_BENTO.md §5): a `split` with the notice
 * cut into the plate, the founders' ask, and the two stores marked as not
 * yet open; then a `column` with the four things the app will hold; then a
 * `solo` with the email sign-up (`SubscribeSheet`), the one place the site
 * asks for an address. No store link prints until there is a store page to
 * open.
 */
export default async function DownloadPage({ params }: DownloadPageProps) {
  const { locale } = await params;
  const hero = wordsAt(DOWNLOAD_HERO_COPY[locale], Date.now());
  const features = DOWNLOAD_FEATURES_COPY[locale];
  const dispatch = wordsAt(DISPATCH_COPY[locale], Date.now());

  return (
    <BentoMain page="download">
      <Sheet composition="split" label={hero.storesAria}>
        <PlateTile area="slab" plate={explainPlate(locale, 'local')} mark={1}>
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{hero.kicker}</Tag>
            <Display>
              {hero.headline} <span className={styles.accent}>{hero.headlineRed}</span>
            </Display>
          </Notch>
        </PlateTile>
        <Tile area="a" kind="paper" mark={3}>
          <Kicker>{hero.furnitureLabel}</Kicker>
          <ul className={styles.rows} aria-label={hero.storesAria}>
            {STORES.map((store) => (
              <li key={store} className={styles.rowItem}>
                <span>
                  <span className={styles.meta}>{hero.storePre} </span>
                  <strong>{store}</strong>
                </span>
                <Tag>{hero.storeStamp}</Tag>
              </li>
            ))}
          </ul>
        </Tile>
        <Tile area="text" kind="paper" mark={4}>
          <Lede className={styles.statement}>{hero.body}</Lede>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external onward>
              {hero.foundersCta}
            </Cta>
            <Cta href="#features" tone="secondary">
              {hero.featuresLink}
            </Cta>
          </div>
        </Tile>
        <Tile area="b" kind="ink" mark={5}>
          <Kicker>{hero.datelinePlace}</Kicker>
          <Lede className={styles.push}>{hero.furnitureNote}</Lede>
        </Tile>
      </Sheet>

      <Sheet composition="column" label={features.kicker} id="features">
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{features.kicker}</Kicker>
          <Title>
            {features.heading} <span className={styles.accent}>{features.headingRed}</span>
          </Title>
          <Lede>{features.standfirst}</Lede>
        </Tile>
        <Tile area="strip" kind="paper" mark={2}>
          <ol className={`${styles.lozenges} ${styles.quad}`}>
            {features.features.map((feature, index) => (
              <li key={feature.title} className={styles.lozenge}>
                <span className={styles.stepNo}>{String(index + 1).padStart(2, '0')}</span>
                <TitleSm>{feature.title}</TitleSm>
                <p className={styles.stepText}>{feature.description}</p>
              </li>
            ))}
          </ol>
        </Tile>
        <Tile area="foot" kind="paper" mark={3}>
          <div className={styles.actions}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="spot" onward>
              {hero.foundersCta}
            </Cta>
            <Cta href={`#${SUBSCRIBE_ID}`} tone="secondary">
              {dispatch.emailLink}
            </Cta>
          </div>
        </Tile>
        <PlateTile
          area="tall"
          plate={explainPlate(locale, 'voterSeal')}
          fit="contain"
          mark={4}
          className={styles.mediaMin}
        />
      </Sheet>

      <SubscribeSheet locale={locale} />
    </BentoMain>
  );
}
