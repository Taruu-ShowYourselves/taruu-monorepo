'use client';

import { printsAny } from '@sync/civic/living-consensus/breakdown';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { consentNotice } from '@sync/civic/living-consensus/consent';
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BREAKDOWN_COPY } from '@sync/civic/press/Breakdown.copy';
import type { BreakdownState } from '@/hooks/useVoteBreakdown';
import { NewsButton } from '@/components/press/NewsButton';
import { BreakdownTabs, useBreakdownFrame } from '@/components/press/bento/BreakdownTabs';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { BigFigure, Kicker, Lede, Title } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';

interface BreakdownSheetProps {
  readonly voteId: string;
  readonly state: BreakdownState;
  /** The vote's options as the page read them, in any order. */
  readonly options: readonly TallyOption[];
  readonly locale: Locale;
}

/**
 * The vote's breakdown (docs/LIVE_TALLY.md §4.4, §6): one dimension at a
 * time, switched by tabs, each value's split as the server let it leave and
 * `breakdownOf` prints it over the page's own options, so the page can only
 * withhold more than the server. Beside it, how a group prints and where the
 * values come from. With no row to print, one tile says from how many
 * answers a group prints; a failed read says it failed. While the reader pauses what is live
 * the sheet holds its frame, options and tables together; the first frame a
 * read settles on prints at once.
 */
export function BreakdownSheet({ voteId, state, options, locale }: BreakdownSheetProps) {
  const t = BREAKDOWN_COPY[locale];
  const frame = useBreakdownFrame(voteId, state, options);

  if (frame.status === 'loading' || frame.status === 'absent') return null;

  // A failed read, or nothing yet to print: one tile that says which.
  const quiet = frame.status === 'failed' || !printsAny(frame.tables);
  if (quiet) {
    return (
      <Sheet composition="solo" label={t.title}>
        <Tile area="main" kind="paper" mark={1}>
          <Kicker>{t.kicker}</Kicker>
          <Title>{t.title}</Title>
          {frame.status === 'failed' ? (
            <Lede>{t.unreadable}</Lede>
          ) : (
            <>
              <Lede>{t.empty(countOf(frame.floor, locale))}</Lede>
              <p className={act.note}>{t.source}</p>
            </>
          )}
        </Tile>
      </Sheet>
    );
  }

  const floor = countOf(frame.floor, locale);
  const plate = BENTO_COPY[locale];

  return (
    <Sheet composition="split" label={t.title}>
      <Tile area="slab" kind="paper" mark={1}>
        <Kicker>{t.kicker}</Kicker>
        <Title>{t.title}</Title>
        <BreakdownTabs tables={frame.tables} keyTally={frame.key} locale={locale} />
      </Tile>

      <Tile area="a" kind="ink" mark={2}>
        <Kicker>{t.floorKicker}</Kicker>
        <BigFigure>{floor.text}</BigFigure>
        <p className={act.note}>{t.floorNote(floor)}</p>
      </Tile>

      <Tile area="text" kind="paper" mark={3}>
        <Kicker>{t.sourceKicker}</Kicker>
        <p className={act.note}>{t.source}</p>
        {consentNotice() ? (
          <NewsButton variant="outline" size="md" href={navHref(locale, 'settings/breakdown')}>
            {t.answerCta}
          </NewsButton>
        ) : null}
      </Tile>

      <PlateTile area="b" plate={plate.plates[1] ?? plate.rail} mark={4} className={act.plate} />
    </Sheet>
  );
}
