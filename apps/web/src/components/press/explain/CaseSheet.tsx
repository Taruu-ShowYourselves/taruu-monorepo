import { CASE_COPY } from '@sync/civic/press/WhatIsTaruu.copy';
import { explainPlate } from '@sync/civic/press/Explain.copy';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Display, Kicker, Lede, TitleSm } from '@/components/press/bento/type';
import type { Locale } from '@/lib/i18n';
import styles from './Explain.module.css';

/**
 * The case (docs/SITE_BENTO.md §5): the three branches that balance one
 * another, the diagnosis of their processes, and the mechanism Taruu adds
 * beside them, in a `column`. It opens /what-is-taruu and the investor
 * edition alike, the same three beats in the same words.
 */
export function CaseSheet({ locale, id }: { readonly locale: Locale; readonly id?: string }) {
  const t = CASE_COPY[locale];
  return (
    <Sheet composition="column" label={t.headline} id={id}>
      <Tile area="head" kind="bare" mark={1}>
        <Kicker>{t.editionLine}</Kicker>
        <Display>{t.headline}</Display>
      </Tile>
      <Tile area="strip" kind="paper" mark={2}>
        <ol className={styles.lozenges} aria-label={t.authoritiesLabel}>
          {t.authorities.map((authority) => (
            <li key={authority.number} className={styles.lozenge}>
              <span className={styles.ordinal}>{authority.number}</span>
              <TitleSm as="h2">{authority.title}</TitleSm>
              <p className={styles.stepText}>{authority.role}</p>
            </li>
          ))}
        </ol>
      </Tile>
      <Tile area="foot" kind="paper" mark={3}>
        <Lede className={styles.statement}>
          {t.lede.map((run, index) =>
            run.tone === 'mark' ? (
              <mark key={index} className={styles.mark}>
                {run.text}
              </mark>
            ) : run.tone === 'strong' ? (
              <strong key={index} className={styles.strong}>
                {run.text}
              </strong>
            ) : (
              <span key={index}>{run.text}</span>
            )
          )}
        </Lede>
      </Tile>
      <PlateTile area="tall" plate={explainPlate(locale, 'knesset')} mark={4}>
        <Notch corner="bottom-start" mark={5} label={t.mechanismLabel}>
          <div className={`${styles.stack} ${styles.notchCard}`}>
            <Kicker>{t.mechanismLabel}</Kicker>
            <ol className={styles.steps}>
              {t.mechanism.map((step) => (
                <li key={step.number} className={styles.step}>
                  <span className={styles.stepNo}>{step.number}</span>
                  <p className={styles.stepText}>
                    <strong>{step.title}</strong> {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </Notch>
      </PlateTile>
    </Sheet>
  );
}
