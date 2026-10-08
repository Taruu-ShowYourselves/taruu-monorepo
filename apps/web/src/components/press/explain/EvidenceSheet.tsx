import type { MatchedVote } from '@sync/shared/contracts';
import { EXPLAIN_COPY } from '@sync/civic/press/Explain.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Title } from '@/components/press/bento/type';
import { MatchedVoteList } from '@/components/press/government/MatchedVoteList';
import { GOV_COPY } from '@/components/press/government/copy';
import { LedgerDispatch } from '@/components/press/home/LiveLedger';
import { navHref, type Locale } from '@/lib/i18n';
import styles from './Explain.module.css';

/**
 * The investor edition's evidence (docs/SITE_BENTO_LIVE.md backlog 15): the
 * legacy intro's two panels, on the record. What residents are raising in
 * the towns now, from the live ledger's dispatch, beside what the plenum
 * decided in its latest roll calls with the public's answer set against it
 * (`MatchedVoteList`, the government pages' own evidence). A failed roll-call
 * read says so; none matched says that.
 */
export function EvidenceSheet({
  locale,
  house,
}: {
  readonly locale: Locale;
  /** The plenum's latest matched roll calls; null when the read failed. */
  readonly house: readonly MatchedVote[] | null;
}) {
  const x = EXPLAIN_COPY[locale];
  const gov = GOV_COPY[locale];
  return (
    <Sheet composition="column" label={x.deckEvidenceKicker}>
      <Tile area="head" kind="bare" mark={1}>
        <Kicker>{x.deckEvidenceKicker}</Kicker>
        <Title>{x.deckEvidenceTitle}</Title>
      </Tile>
      <Tile area="strip" kind="paper" mark={2}>
        <Kicker>{x.deckHouseKicker}</Kicker>
        {house === null ? (
          <p className={styles.empty}>{BENTO_COPY[locale].unreadable}</p>
        ) : house.length === 0 ? (
          <p className={styles.empty}>{gov.matchedEmptyBody}</p>
        ) : (
          <>
            <Lede>{gov.matchedNote}</Lede>
            <MatchedVoteList votes={[...house]} locale={locale} t={gov} />
          </>
        )}
      </Tile>
      <Tile area="foot" kind="paper" mark={3}>
        <div className={styles.actions}>
          <Cta href={navHref(locale, 'government')} tone="secondary" onward>
            {x.deckHouseCta}
          </Cta>
        </div>
      </Tile>
      <Tile area="tall" kind="paper" mark={4}>
        <Kicker>{x.deckTownsKicker}</Kicker>
        <p className={styles.meta}>{LEDGER_COPY[locale].dispatchNote}</p>
        <LedgerDispatch locale={locale} />
      </Tile>
    </Sheet>
  );
}
