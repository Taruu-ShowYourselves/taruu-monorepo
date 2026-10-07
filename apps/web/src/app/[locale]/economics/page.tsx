import type { Metadata } from 'next';
import { BAG_FEE_SHARE, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import {
  ECON_CTA_COPY,
  ECON_FAQ_COPY,
  ECON_FLYWHEEL_COPY,
  ECON_HERO_COPY,
  ECON_TRACKS_COPY,
  type TrackStep,
} from '@sync/civic/press/Economics.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { SUPPORT_FLOW_COPY } from '@sync/civic/press/Support.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Arrow } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { QuestionList } from '@/components/press/explain/QuestionList';
import { navHref, type Locale } from '@/lib/i18n';
import { wordsAt } from '@/lib/launch';
import { LiveDashboard } from './components/LiveDashboard';
import styles from '@/components/press/explain/Explain.module.css';

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'איך תַּרְאוּ עובדת | הכלכלה שמאחורי ההצבעות',
    description:
      'המודל הכלכלי של תַּרְאוּ: ההצבעה חינם, כל הצבעה מקבלת BAG ב-bags.fm, והשקעות חיצוניות מזרימות כסף לקרן הקהילתית. כל עסקה גלויה.',
    openGraph: {
      title: 'הכלכלה האזרחית של תַּרְאוּ',
      description:
        'כל הצבעה מקבלת BAG משלה ב-bags.fm: מטבע ממים מבוסס בלוקצ׳יין שמאפשר לכל אחד להשקיע בתנועה הכלכלית של הנושא ולתמוך בביצוע ההחלטה. כל עסקה גלויה.',
      type: 'website',
    },
  },
  en: {
    title: 'How Taruu works | The economics behind the votes',
    description:
      "Taruu's economic model: voting is free, every vote gets a BAG on bags.fm, and outside investment flows money into the community fund. Every transaction is visible.",
    openGraph: {
      title: 'The civic economics of Taruu',
      description:
        'Every vote gets its own BAG on bags.fm: a blockchain-based meme coin that lets anyone invest in the economic momentum of a topic and back carrying out the decision. Every transaction is visible.',
      type: 'website',
    },
  },
};

interface EconomicsPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: EconomicsPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

function Track({ title, badge, steps }: { title: string; badge: string; steps: readonly TrackStep[] }) {
  return (
    <>
      <Tag dot>{badge}</Tag>
      <TitleSm>{title}</TitleSm>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.number} className={styles.step}>
            <span className={styles.stepNo}>{step.number.padStart(2, '0')}</span>
            <span className={styles.stepBody}>
              <strong className={styles.stepTitle}>{step.title}</strong>
              <span className={styles.stepText}>{step.description}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

/**
 * The economics behind the votes (docs/SITE_BENTO.md §5): the claim and its
 * flow, the live dashboard on its own reads, the ledger loop, the model, the
 * two ways to take part, and the page's own questions beside the founders'
 * ask. The percentages are the model's stated split, not measurements; the
 * measured figures are the dashboard's, live or withheld.
 *
 * Running order: `ribbon` · `column` (live) · `mosaic` (the loop) ·
 * `split` (the model) · `triptych` (the tracks) · `notch` (questions).
 */
export default async function EconomicsPage({ params }: EconomicsPageProps) {
  const { locale } = await params;
  const hero = ECON_HERO_COPY[locale];
  const loop = ECON_FLYWHEEL_COPY[locale];
  const tracks = ECON_TRACKS_COPY[locale];
  const faq = ECON_FAQ_COPY[locale];
  const cta = wordsAt(ECON_CTA_COPY[locale], Date.now());
  const support = SUPPORT_FLOW_COPY[locale];

  return (
    <BentoMain page="economics">
      <Sheet composition="ribbon" label={hero.kicker}>
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{hero.kicker}</Kicker>
          <Display>
            {hero.headlineLead} <span className={styles.accent}>{hero.headlineAccent}</span>
          </Display>
          <Lede>{hero.standfirst}</Lede>
        </Tile>
        <PlateTile area="media" plate={explainPlate(locale, 'poster')} mark={2} className={styles.mediaMin} />
        <Tile area="ctrl" kind="paper" mark={3}>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external onward>
              {hero.foundersCta}
            </Cta>
            <Cta href="#flywheel" tone="secondary">
              {hero.howItWorks}
            </Cta>
          </div>
        </Tile>
        <Tile area="note" kind="ink" mark={4}>
          <Kicker>{hero.flowHead}</Kicker>
          <ol className={styles.steps} aria-label={hero.flowAria}>
            {hero.flow.map((node, index) => (
              <li key={node.label} className={styles.step}>
                <span className={styles.stepNo}>{String(index + 1).padStart(2, '0')}</span>
                <strong className={styles.stepTitle}>{node.label}</strong>
              </li>
            ))}
          </ol>
        </Tile>
        <Tile area="wide" kind="paper" mark={5}>
          <Kicker>{cta.kicker}</Kicker>
          <dl className={styles.figures}>
            {cta.trustStats.map((stat) => (
              <div key={stat.label} className={styles.figureCell}>
                <dt className={styles.figureLabel}>{stat.label}</dt>
                <dd className={styles.figureValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </Tile>
      </Sheet>

      <LiveDashboard locale={locale} />

      <Sheet composition="mosaic" label={loop.kicker} id="flywheel">
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{loop.kicker}</Kicker>
          <Title>
            {loop.headlineLead} <span className={styles.accent}>{loop.headlineAccent}</span>
          </Title>
        </Tile>
        {loop.steps.map((step, index) => (
          <Tile key={step.id} area={['a', 'b', 'c', 'd', 'e', 'f'][index] ?? 'f'} kind="paper" mark={index + 2}>
            <span className={styles.ordinal}>{String(index + 1).padStart(2, '0')}</span>
            <TitleSm>{step.title}</TitleSm>
            <p className={styles.stepText}>{step.description}</p>
            {index < loop.steps.length - 1 ? <Arrow className={`${styles.flowArrow} ${styles.push}`} /> : null}
          </Tile>
        ))}
        <Tile area="tall" kind="spot" mark={8}>
          <Kicker>{loop.resultLabel}</Kicker>
          <p className={`${styles.quote} ${styles.push}`}>
            {loop.resultLead}
            <BigFigure as="span">{loop.resultNum}</BigFigure>
            {loop.resultTail}
          </p>
        </Tile>
      </Sheet>

      <Sheet composition="split" label={loop.revenueTitle}>
        <Tile area="slab" kind="paper" mark={1}>
          <TitleSm>{loop.revenueTitle}</TitleSm>
          <div className={styles.table} role="table" aria-label={loop.revenueTitle}>
            <div className={`${styles.tableRow} ${styles.tableHead}`} role="row">
              <span role="columnheader">{loop.colStream}</span>
              <span role="columnheader">{loop.colSource}</span>
              <span role="columnheader">{loop.colAllocation}</span>
            </div>
            {loop.revenueStreams.map((row) => (
              <div key={row.stream} className={styles.tableRow} role="row">
                <strong role="cell">{row.stream}</strong>
                <span role="cell">{row.source}</span>
                <span role="cell">{row.allocation}</span>
              </div>
            ))}
          </div>
        </Tile>
        <Tile area="a" kind="ink" mark={2}>
          <TitleSm>{loop.noteHead}</TitleSm>
          <ul className={styles.checks}>
            {loop.sustainabilityPoints.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </Tile>
        <Tile area="text" kind="paper" mark={3}>
          <div className={styles.price}>
            <BigFigure as="span">{BAG_FEE_SHARE.municipality}%</BigFigure>
          </div>
          <Lede>{tracks.feeTitle}</Lede>
          <p className={styles.meta}>{tracks.feeSub}</p>
        </Tile>
        <PlateTile
          area="b"
          plate={explainPlate(locale, 'patronSeal')}
          fit="contain"
          mark={4}
          className={styles.mediaMin}
        />
      </Sheet>

      <Sheet composition="triptych" label={tracks.kicker}>
        <Tile area="lead" kind="bare" mark={1}>
          <Kicker>{tracks.kicker}</Kicker>
          <Title>
            {tracks.headlineLead} <span className={styles.accent}>{tracks.headlineAccent}</span>
          </Title>
          <Lede>{tracks.standfirst}</Lede>
        </Tile>
        <Tile area="hero" kind="paper" mark={2} as="section" label={tracks.residentTitle}>
          <Track title={tracks.residentTitle} badge={tracks.residentBadge} steps={tracks.residentSteps} />
        </Tile>
        <Tile area="side" kind="paper" mark={3} as="section" label={tracks.supporterTitle}>
          <Track title={tracks.supporterTitle} badge={tracks.supporterBadge} steps={tracks.supporterSteps} />
        </Tile>
      </Sheet>

      <Sheet composition="notch" label={faq.kicker}>
        <Tile area="slab" kind="paper" mark={1}>
          <Kicker>{faq.kicker}</Kicker>
          <Title>
            {faq.headlineLead} <span className={styles.accent}>{faq.headlineAccent}</span>
          </Title>
          <Lede>{faq.standfirst}</Lede>
          <QuestionList items={faq.faqs.map((item, index) => ({ id: `econ-${index}`, ...item }))} />
        </Tile>
        <Tile area="a" kind="spot" mark={2}>
          <Kicker>{cta.kicker}</Kicker>
          <TitleSm>
            {cta.headlineLead} {cta.headlineAccent}
          </TitleSm>
          <Lede>{cta.standfirst}</Lede>
          <div className={styles.actions}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="secondary" onward>
              {cta.foundersCta}
            </Cta>
          </div>
        </Tile>
        <PlateTile
          area="b"
          plate={explainPlate(locale, 'voterSeal')}
          fit="contain"
          mark={3}
          className={styles.mediaMin}
        />
        <Tile area="c" kind="paper" mark={4}>
          <TitleSm>{support.faqTitle}</TitleSm>
          <Cta href={navHref(locale, 'faq')} tone="secondary" onward>
            {support.faqMore}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
