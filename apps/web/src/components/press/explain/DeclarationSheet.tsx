import { DECLARATION_COPY, REMINDER_COPY } from '@sync/civic/press/WhatIsTaruu.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Title } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import { Plate } from './Plate';
import styles from './Explain.module.css';

/**
 * The reminder and the declaration (docs/SITE_BENTO.md §5) as a `triptych`:
 * who the branches work for, the manifesto plate, and the binding sentence
 * of the whole argument on ink, with the one door to take part.
 */
export function DeclarationSheet({ locale }: { readonly locale: Locale }) {
  const reminder = REMINDER_COPY[locale];
  const t = DECLARATION_COPY[locale];
  return (
    <Sheet composition="triptych" label={t.editionLine}>
      <Tile area="lead" kind="paper" mark={1}>
        <Kicker>{t.editionLine}</Kicker>
        <Title>
          {reminder.headline} <span className={styles.accent}>{reminder.headlineStrong}</span>
        </Title>
        <div className={`${styles.actions} ${styles.push}`}>
          <Cta href={navHref(locale, 'sign-up')} onward>
            {t.cta}
          </Cta>
        </div>
      </Tile>
      <Tile area="hero" kind="media" mark={2}>
        <Plate plate={explainPlate(locale, 'poster')} />
      </Tile>
      <Tile area="side" kind="ink" mark={3}>
        <Kicker>{t.label}</Kicker>
        <blockquote className={styles.statement}>
          {t.lead}
          <strong>{t.strong1}</strong>
          {t.mid} <strong>{t.strong2}</strong>
          {t.tail} <strong className={styles.accent}>{t.strong3}</strong>
        </blockquote>
        <p className={`${styles.meta} ${styles.push}`}>{t.footnote}</p>
      </Tile>
    </Sheet>
  );
}
