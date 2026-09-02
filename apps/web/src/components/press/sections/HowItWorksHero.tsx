import type { ReactNode } from 'react';
import { NewsButton } from '@/components/press/NewsButton';
import { OpeningMandateSheet } from '@/components/press/CinematicIntro/stages/BeatStages';
import { OPENING_COPY } from '@/components/press/CinematicIntro/thesisBeats';
import { localePrefix, type Locale } from '@/lib/i18n';
import styles from './HowItWorksHero.module.css';

/**
 * The homepage's opening claim, printed still.
 *
 * /how-it-works walks the whole argument, so it opens on the same two
 * sentences the homepage splashes - OPENING_COPY is the single source for
 * both - with the mandate sheet standing witness beside them. No GSAP and no
 * runway: this page is read, not staged, and the chapters below carry the
 * choreography budget.
 *
 * The doors differ from the homepage's by one: the reader is already on the
 * mechanism page, so the second button offers the case for it instead.
 */

interface HeroCopy {
  brandName: string;
  secondaryCta: string;
}

const COPY: Record<Locale, HeroCopy> = {
  he: { brandName: 'תַּרְאוּ', secondaryCta: 'מהי תַּרְאוּ?' },
  en: { brandName: 'Taruu', secondaryCta: 'What is Taruu?' },
};

/** `*text*` marks emphasis in the shared copy; set it in the house red. */
function withEmphasis(text: string): ReactNode[] {
  return text.split(/\*([^*]+)\*/g).map((part, index) =>
    index % 2 === 1 ? (
      <b key={index} className={styles.stress}>
        {part}
      </b>
    ) : (
      part
    )
  );
}

export function HowItWorksHero({ locale = 'he' }: { locale?: Locale }) {
  const t = COPY[locale];
  const opening = OPENING_COPY[locale];
  const prefix = localePrefix(locale);
  const arrow = locale === 'he' ? '←' : '→';

  return (
    <section className={styles.hero} aria-labelledby="how-it-works-headline">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <p className={styles.wordmark}>
            {t.brandName}
            <span>.</span>
          </p>
          <h1 id="how-it-works-headline" className={styles.headline}>
            {withEmphasis(opening.headline)}
          </h1>
          <p className={styles.standfirst}>{withEmphasis(opening.standfirst)}</p>
          <div className={styles.actions}>
            <NewsButton
              href={`${prefix}/feed`}
              variant="red"
              size="lg"
              trailing={<span aria-hidden>{arrow}</span>}
            >
              {opening.cta}
            </NewsButton>
            <NewsButton
              href={`${prefix}/what-is-taruu`}
              variant="outline"
              size="lg"
            >
              {t.secondaryCta}
            </NewsButton>
          </div>
        </div>

        {/* The sheet is evidence, not a control: inert, like a chapter
            backdrop, so its demo links never enter the tab order. */}
        <div className={styles.aside} aria-hidden inert>
          <OpeningMandateSheet locale={locale} />
        </div>
      </div>
    </section>
  );
}
