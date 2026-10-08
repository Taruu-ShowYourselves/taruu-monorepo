import type { ReactNode } from 'react';
import { EXPLAIN_COPY } from '@sync/civic/press/Explain.copy';
import { INTRO_COPY } from '@sync/civic/press/Intro.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { mapTileClass } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import { LedgerFigure, LedgerMap } from '@/components/press/home/LiveLedger';
import { navHref, type Locale } from '@/lib/i18n';
import styles from './Explain.module.css';

/** The intro's `*text*` emphasis, set as the kit's stress. */
const stressed = (text: string): ReactNode[] =>
  emphasisParts(text).map(({ text: part, stressed: on }, index) =>
    on ? (
      <mark key={index} className={styles.mark}>
        {part}
      </mark>
    ) : (
      <span key={index}>{part}</span>
    )
  );

/**
 * The investor edition's opening (docs/SITE_BENTO_LIVE.md backlog 15): the
 * legacy intro's question asked over the live map, through the record. Its
 * first line is the ledger's own count of the topics residents raised, where
 * the intro had a figure of speech; its second is the intro's "why does no
 * one hear them". Beside it the groups the system follows, the thesis line
 * and the ways on, each naming where it leads. Read inside the page's live
 * ledger reading (`LiveLedger`).
 */
export function QuestionSheet({ locale }: { readonly locale: Locale }) {
  const x = EXPLAIN_COPY[locale];
  const intro = INTRO_COPY[locale];
  const ledger = LEDGER_COPY[locale];
  return (
    <Sheet composition="notch" height="opening" label={x.deckQuestionKicker}>
      <Tile area="slab" kind="media" mark={1} className={mapTileClass}>
        <LedgerMap locale={locale} />
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{x.deckQuestionKicker}</Tag>
          <Display>
            <span className={styles.questionFigure}>
              <LedgerFigure field="heardAll" locale={locale} />
            </span>{' '}
            {x.deckQuestionHeard}{' '}
            <span className={styles.questionAsk}>
              {intro.q2pre}
              <mark className={styles.mark}>{intro.q2mark}</mark>
              {intro.q2mid}
              {intro.q2strong}
            </span>
          </Display>
        </Notch>
      </Tile>

      <Tile area="a" kind="spot" mark={3}>
        <Tag dot>{ledger.readoutLabel}</Tag>
        <BigFigure className={styles.push}>
          <LedgerFigure field="sourcesWatched" locale={locale} />
        </BigFigure>
        <Lede>{ledger.readout.sourcesWatched}</Lede>
      </Tile>

      <Tile area="b" kind="paper" mark={4}>
        <Title as="p">{intro.brandName}</Title>
        <Lede>{stressed(intro.thesisLede)}</Lede>
        <p className={styles.thesisAsk}>
          <Kicker as="span">{intro.thesisAskLead}</Kicker>
          <span className={styles.thesisQuote}>{stressed(intro.thesisAskQuote)}</span>
        </p>
      </Tile>

      <Tile area="c" kind="ink" mark={5}>
        <div className={`${styles.actions} ${styles.push}`}>
          <Cta href={navHref(locale, 'explore')} onward>
            {x.deckAgendaCta}
          </Cta>
          <Cta href={navHref(locale, ledger.howItWorks.href)} tone="secondary" onward>
            {ledger.howItWorks.label}
          </Cta>
        </div>
      </Tile>
    </Sheet>
  );
}
