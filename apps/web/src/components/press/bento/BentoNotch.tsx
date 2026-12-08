import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { BentoFigures, BoothVote } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { fieldSrcOf } from './field-src';
import { OpeningLede, OpeningPlate } from './opening';
import { RisoField } from './RisoField';
import { Sheet } from './Sheet';
import { Notch, Tile } from './Tile';
import { DotDisc, Figure } from './parts';
import { BigFigure, Lede, RoundAction, Tag } from './type';
import { VoteBooth } from './VoteBooth';
import styles from './Bento.module.css';

interface BentoNotchProps {
  readonly locale: Locale;
  readonly figures: BentoFigures;
  /** The vote boxes (docs/LIVE_TALLY.md §5); null when the ledger could not be read. */
  readonly booth: readonly BoothVote[] | null;
}

/**
 * `notch` as an opening (docs/SITE_BENTO.md §2, reel wire 5): a media slab
 * with the title cut into its foot, beside a rail of the live booth, a plate
 * and a caption. The booth prints the open votes as boxes whose bars move as
 * ballots land (docs/LIVE_TALLY.md §5); with none open, or none readable, it
 * prints the open count as a figure. The kit's reference for the composition;
 * its plate and its reminder are the opening's own (`opening.tsx`), which the
 * spotlight's opening prints too.
 */
export function BentoNotch({ locale, figures, booth }: BentoNotchProps) {
  const t = BENTO_COPY[locale];
  const opening = OPENING_COPY[locale];

  return (
    <Sheet
      composition="notch"
      height="opening"
      label={plainOf(opening.headline)}
      data-section={homeSectionAttr('opening')}
    >
      <Tile area="slab" kind="media" mark={1}>
        <OpeningPlate locale={locale} mark={2} />
      </Tile>

      <Tile area="a" kind="spot" mark={3} labelledBy="notch-open">
        <Tag dot>
          <span id="notch-open">{t.latestKicker}</span>
        </Tag>
        <VoteBooth
          votes={booth ?? []}
          locale={locale}
          count={
            <p className={styles.boothCount}>
              <Figure value={figures.openVotes} locale={locale} withheld={t.withheld} />
              <span>{t.orbitOpenVotes}</span>
            </p>
          }
          empty={
            <>
              <BigFigure>
                <Figure value={figures.openVotes} locale={locale} withheld={t.withheld} />
              </BigFigure>
              <Lede>{t.orbitOpenVotes}</Lede>
              <span className={styles.spotDots} aria-hidden>
                <DotDisc rings={3} />
                <DotDisc rings={3} />
                <DotDisc rings={3} />
              </span>
            </>
          }
        />
        <Notch corner="bottom-end">
          <RoundAction href={navHref(locale, t.primaryCta.href)} label={t.primaryCta.label} />
        </Notch>
      </Tile>

      <Tile area="b" kind="media" mark={4}>
        <RisoField src={fieldSrcOf(t.rail.src, t.rail.alt)} alt={t.rail.alt} />
      </Tile>

      <OpeningLede locale={locale} area="c" mark={5} />
    </Sheet>
  );
}
