import type { Metadata } from 'next';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import {
  ABOUT_HERO_COPY,
  ABOUT_JOIN_COPY,
  ABOUT_MISSION_COPY,
  ABOUT_TECHNOLOGY_COPY,
} from '@sync/civic/press/About.copy';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { HOW_HERO_COPY } from '@sync/civic/press/HowItWorks.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { Plate } from '@/components/press/explain/Plate';
import { navHref, type Locale } from '@/lib/i18n';
import styles from '@/components/press/explain/Explain.module.css';

interface AboutMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, AboutMetaCopy> = {
  he: {
    title: 'אודות',
    description: 'למדו על החזון שלנו ועל הטכנולוגיה שמאחורי תַּרְאוּ.',
  },
  en: {
    title: 'About',
    description: 'Learn about our vision and the technology behind Taruu.',
  },
};

interface AboutPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: AboutPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/**
 * Who we are and what we build (docs/SITE_BENTO.md §5): the manifesto, the
 * mission and its four values, the three layers that make a vote credible,
 * and the founders' ask. /what-is-taruu keeps the case and /how-it-works the
 * mechanism; this page keeps the vision and the technology.
 *
 * Running order: `split` (the manifesto) · `column` (the mission) ·
 * `notch` (the technology) · `triptych` (the ask).
 */
export default async function AboutPage({ params }: AboutPageProps) {
  const { locale } = await params;
  const hero = ABOUT_HERO_COPY[locale];
  const mission = ABOUT_MISSION_COPY[locale];
  const tech = ABOUT_TECHNOLOGY_COPY[locale];
  const join = ABOUT_JOIN_COPY[locale];
  const bento = BENTO_COPY[locale];

  return (
    <BentoMain page="about">
      <Sheet composition="split" height="opening" label={hero.ariaLabel}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={explainPlate(locale, 'local')} />
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{hero.kicker}</Tag>
            <Display>
              {hero.headlineTop} <span className={styles.accent}>{hero.headlineAccent}</span>
            </Display>
          </Notch>
        </Tile>
        <Tile area="a" kind="ink" mark={3}>
          <Kicker>{mission.pullMeta}</Kicker>
          <p className={`${styles.quote} ${styles.push}`}>{mission.pullText}</p>
        </Tile>
        <Tile area="text" kind="bare" mark={4}>
          <p className={styles.meta}>{hero.meta}</p>
          <Lede className={styles.statement}>{hero.lead}</Lede>
        </Tile>
        <Tile area="b" kind="paper" mark={5}>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={navHref(locale, bento.secondaryCta.href)} onward>
              {bento.secondaryCta.label}
            </Cta>
            <Cta href={navHref(locale, 'what-is-taruu')} tone="secondary">
              {HOW_HERO_COPY[locale].secondaryCta}
            </Cta>
          </div>
        </Tile>
      </Sheet>

      <Sheet composition="column" label={mission.ariaLabel}>
        <Tile area="head" kind="bare" mark={1}>
          <Kicker>{mission.kicker}</Kicker>
          <Title>
            {mission.headlineStart} <span className={styles.accent}>{mission.headlineAccent}</span>
          </Title>
        </Tile>
        <Tile area="strip" kind="paper" mark={2}>
          <ol className={`${styles.lozenges} ${styles.quad}`}>
            {mission.values.map((value, index) => (
              <li key={value.key} className={styles.lozenge}>
                <span className={styles.stepNo}>{String(index + 1).padStart(2, '0')}</span>
                <TitleSm>{value.title}</TitleSm>
                <p className={styles.stepText}>{value.description}</p>
              </li>
            ))}
          </ol>
        </Tile>
        <Tile area="foot" kind="paper" mark={3}>
          <Lede>{mission.body1}</Lede>
          <Lede>{mission.body2}</Lede>
        </Tile>
        <Tile area="tall" kind="media" mark={4}>
          <Plate plate={explainPlate(locale, 'engraving')} />
        </Tile>
      </Sheet>

      <Sheet composition="notch" label={tech.ariaLabel}>
        <Tile area="slab" kind="media" mark={1}>
          <Plate plate={explainPlate(locale, 'vote')} />
          <Notch corner="bottom-start" mark={2}>
            <div className={`${styles.stack} ${styles.notchCard}`}>
              <Tag dot>{tech.kicker}</Tag>
              <Title>
                {tech.headlineStart} <span className={styles.accent}>{tech.headlineAccent}</span>
              </Title>
              <Lede>{tech.sub}</Lede>
            </div>
          </Notch>
        </Tile>
        {tech.items.map((item, index) => (
          <Tile key={item.spec} area={['a', 'b', 'c'][index] ?? 'c'} kind="paper" mark={index + 3}>
            <p className={styles.stepNo}>{item.spec}</p>
            <TitleSm>{item.title}</TitleSm>
            <Lede>{item.description}</Lede>
          </Tile>
        ))}
      </Sheet>

      <Sheet composition="triptych" label={join.ariaLabel} id="join">
        <Tile area="lead" kind="paper" mark={1}>
          <Kicker>{`${join.kicker} · ${join.meta}`}</Kicker>
          <Title>
            {join.headlineStart} <span className={styles.accent}>{join.headlineAccent}</span>
          </Title>
          <Lede>{join.sub}</Lede>
        </Tile>
        <Tile area="hero" kind="media" mark={2} className={styles.mediaMin}>
          <Plate plate={explainPlate(locale, 'knesset')} />
        </Tile>
        <Tile area="side" kind="spot" mark={3}>
          <Lede>{join.microcopy}</Lede>
          <div className={`${styles.actions} ${styles.push}`}>
            <Cta href={WHATSAPP_FOUNDERS_LINK} external tone="secondary" onward>
              {join.ctaLabel}
            </Cta>
          </div>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
