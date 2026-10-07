import type { Metadata } from 'next';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import {
  DISPATCH_COPY,
  PARTICIPATE_COPY,
  PILLARS_COPY,
} from '@sync/civic/press/WhatIsTaruu.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { CaseSheet } from '@/components/press/explain/CaseSheet';
import { DeclarationSheet } from '@/components/press/explain/DeclarationSheet';
import { Plate } from '@/components/press/explain/Plate';
import { LiveVoteWidget } from '@/components/press/VoteWidget';
import { navHref, type Locale } from '@/lib/i18n';
import styles from '@/components/press/explain/Explain.module.css';

interface WhatIsTaruuMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, WhatIsTaruuMetaCopy> = {
  he: {
    title: 'מהי תַּרְאוּ?',
    description:
      'שלוש רשויות מאזנות אחת את השנייה, ותַּרְאוּ מזכירה למי הן עובדות: המנגנון האזרחי מסייע ההחלטה, עמודי התווך שלו, כלי ההשתתפות והפתיחה הארצית ב-04.08.26.',
  },
  en: {
    title: 'What is Taruu?',
    description:
      'Three branches balance one another, and Taruu reminds them who they work for: the civic decision-support mechanism, its pillars, the participation tools, and the national launch on 04.08.26.',
  },
};

interface WhatIsTaruuPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: WhatIsTaruuPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/**
 * The case for the mechanism, on its own page (docs/SITE_BENTO.md §5).
 *
 * The homepage opens on what is actually up for a vote, so the argument
 * lives here: the three branches and the diagnosis, who the branches work
 * for, and the declaration - the same beats the investor edition opens with.
 * Then the answer to "so what do I do": the pillars, the live ballot itself,
 * and the launch. /how-it-works keeps the mechanism's four chapters on their
 * evidence; this page keeps the case.
 *
 * Running order: `column` (the case) · `triptych` (the declaration) ·
 * `notch` (the pillars) · `ribbon` (the booth) · `mosaic` (the launch).
 */
export default async function WhatIsTaruuPage({ params }: WhatIsTaruuPageProps) {
  const { locale } = await params;
  const pillars = PILLARS_COPY[locale];
  const booth = PARTICIPATE_COPY[locale];
  const dispatch = DISPATCH_COPY[locale];
  const bento = BENTO_COPY[locale];

  return (
    <BentoMain page="what-is-taruu">
      <CaseSheet locale={locale} id="what-is-taruu" />

      <DeclarationSheet locale={locale} />

      <Sheet composition="notch" label={pillars.kicker}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={explainPlate(locale, 'local')} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{pillars.kicker}</Tag>
            <Title>
              {pillars.headline} <span className={styles.accent}>{pillars.headlineRed}</span>
            </Title>
          </Notch>
        </Tile>
        {pillars.pillars.map((pillar, index) => (
          <Tile key={pillar.no} area={['a', 'b', 'c'][index] ?? 'c'} kind="paper" mark={index + 3}>
            <span className={styles.ordinal}>{pillar.no}</span>
            <TitleSm>{pillar.kicker}</TitleSm>
            <Lede>{pillar.body}</Lede>
          </Tile>
        ))}
      </Sheet>

      <Sheet composition="ribbon" label={booth.kicker} id="participate">
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{booth.kicker}</Kicker>
          <Title>
            {booth.headline} <span className={styles.accent}>{booth.headlineRed}</span>
          </Title>
        </Tile>
        <Tile area="media" kind="media" mark={2} className={styles.mediaMin}>
          <Plate plate={explainPlate(locale, 'vote')} />
        </Tile>
        <Tile area="ctrl" kind="paper" mark={3}>
          <TitleSm>{booth.fig1Title}</TitleSm>
          <Lede>{booth.fig1Note}</Lede>
        </Tile>
        <Tile area="note" kind="paper" mark={4}>
          <Lede>{bento.promoLead}</Lede>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={navHref(locale, bento.primaryCta.href)} tone="secondary" onward>
              {bento.primaryCta.label}
            </Cta>
          </div>
        </Tile>
        <Tile area="wide" kind="bare" mark={5}>
          <LiveVoteWidget issueNo="04" locale={locale} />
        </Tile>
      </Sheet>

      <Sheet composition="mosaic" label={dispatch.kicker}>
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{dispatch.kicker}</Kicker>
          <Title>
            {dispatch.headlineLine1} {dispatch.headlineLine2}{' '}
            <span className={styles.accent}>{dispatch.headlineRed}</span>
          </Title>
        </Tile>
        <Tile area="a" kind="paper" mark={2}>
          <Lede>{dispatch.body}</Lede>
        </Tile>
        <Tile area="b" kind="paper" mark={3}>
          <Kicker>{dispatch.factLabel}</Kicker>
          <TitleSm>{dispatch.fact1}</TitleSm>
        </Tile>
        <Tile area="c" kind="paper" mark={4}>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href="#subscribe" tone="secondary">
              {dispatch.emailLink}
            </Cta>
          </div>
        </Tile>
        <Tile area="d" kind="ink" mark={5}>
          <p className={styles.quote}>{dispatch.quoteLine1}</p>
          <p className={`${styles.quote} ${styles.accent}`}>{dispatch.quoteLine2}</p>
        </Tile>
        <Tile area="e" kind="paper" mark={6}>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external onward>
              {dispatch.cta}
            </Cta>
          </div>
        </Tile>
        <Tile area="f" kind="media" mark={7}>
          <Plate plate={explainPlate(locale, 'engraving')} />
        </Tile>
        <Tile area="tall" kind="spot" mark={8}>
          <Tag dot>{dispatch.proofMeta}</Tag>
          <BigFigure className={styles.push}>{dispatch.proofNumber}</BigFigure>
          <Lede>{dispatch.fact2}</Lede>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
