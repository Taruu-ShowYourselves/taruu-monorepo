'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { press } from '@sync/design-tokens/press';
import { typeScale } from '@sync/design-tokens/typography';
import { DIMENSIONS, printsAny } from '@sync/civic/living-consensus/breakdown';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { SPOTLIGHT } from '@sync/civic/living-consensus/params';
import {
  canStep,
  spotlightOf,
  spotlightPosition,
  spotlightSlots,
  spotlightStep,
} from '@sync/civic/living-consensus/spotlight';
import { BREAKDOWN_COPY } from '@sync/civic/press/Breakdown.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { SPOTLIGHT_COPY } from '@sync/civic/press/Spotlight.copy';
import { useBoothFrame } from '@/hooks/useBoothFrame';
import type { BoothVote } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { BreakdownTabs, type BreakdownPrint } from '@/components/press/bento/BreakdownTabs';
import { useMotionAllowed } from '@/components/press/bento/motion';
import {
  Arrow,
  FigureLine,
  pulseDotClass,
  srOnlyClass,
  stageTileClass,
} from '@/components/press/bento/parts';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, titleClass } from '@/components/press/bento/type';
import { useLedger } from '@/components/press/home/LiveLedger';
import { SpotlightSlide } from './SpotlightSlide';
import { useBallotBeats } from './useBallotBeats';
import { useSettled } from './useSettled';
import { useSpotlightCuts } from './useSpotlightCuts';
import { useSpotlightId, writeSpotlight } from './useSpotlightId';
import styles from './Spotlight.module.css';

const NO_VOTES: readonly BoothVote[] = [];
const NO_EXTRA = {};
const HEAD_ID = 'spotlight-head';
const TRACK_ID = 'spotlight-track';

/**
 * The cascade's geometry, from the house's own tables: its reach to a side
 * (`SPOTLIGHT.reach`), and each step back one step down the type scale.
 */
const TRACK_STYLE = {
  ['--spotlight-reach' as string]: SPOTLIGHT.reach,
  ['--spotlight-step-back' as string]: 1 / typeScale.ratio,
} as CSSProperties;

/** A row the reader scrolls (the phone's), as the page lays it out: never a second breakpoint. */
const scrolls = (track: HTMLElement): boolean =>
  window.getComputedStyle(track).scrollSnapType !== 'none';

/** Brings the card for `id` to the centre of a scrolling row; the page itself never scrolls. */
const centre = (track: HTMLElement, id: string, smooth: boolean): void => {
  const card = [...track.querySelectorAll<HTMLElement>('[data-vote]')].find(
    (node) => node.dataset.vote === id
  );
  if (!card) return;
  const box = card.getBoundingClientRect();
  const row = track.getBoundingClientRect();
  const by = box.left + box.width / 2 - (row.left + row.width / 2);
  if (Math.abs(by) >= 1) track.scrollBy({ left: by, behavior: smooth ? 'smooth' : 'instant' });
};

/** The cuts' dimensions as one list in the edition's words ("gender, age and camp"). */
const dimensionsOf = (locale: Locale): string =>
  new Intl.ListFormat(locale, { type: 'conjunction' }).format(
    DIMENSIONS.map((dimension) => BREAKDOWN_COPY[locale].dimensions[dimension.id])
  );

/**
 * The spotlight's cuts under its action (docs/HOME_SPOTLIGHT.md §3.5): the
 * tabs once a reading prints a row, the floor's sentence while none does, a
 * failed read said as one; nothing while there is nothing to read.
 */
function SpotlightCuts({
  print,
  locale,
}: {
  readonly print: BreakdownPrint;
  readonly locale: Locale;
}) {
  const b = BREAKDOWN_COPY[locale];
  if (print.status === 'failed') return <p className={styles.cutsNote}>{b.unreadable}</p>;
  if (print.status !== 'ready') return null;
  return (
    <div className={styles.cuts}>
      <Kicker as="h4">{b.title}</Kicker>
      {printsAny(print.tables) ? (
        <BreakdownTabs tables={print.tables} keyTally={print.key} locale={locale} />
      ) : (
        <p className={styles.cutsNote}>{b.empty(countOf(print.floor, locale))}</p>
      )}
    </div>
  );
}

interface VoteSpotlightProps {
  /** The ranked open votes (`spotlightVotes`); null when they could not be read. */
  readonly votes: readonly BoothVote[] | null;
  /** The edition's open count as the server read it; null when it could not vouch for one. */
  readonly open: number | null;
  /** The breakdown floor; null while the questions are closed (docs/HOME_SPOTLIGHT.md §3.3). */
  readonly floor: number | null;
  readonly locale: Locale;
  /** The sheet's name: the opening's headline, as the notch study names it. */
  readonly label: string;
  /** The opening's plate, printed on the server: the slab's ground under the stage, its notch included. */
  readonly plate: ReactNode;
  /** The paper's reminder, printed on the server: the side column's tile under the head. */
  readonly lede: ReactNode;
}

/**
 * The open votes at the centre of the home's first screen
 * (docs/HOME_SPOTLIGHT.md): one in the spotlight with all its data, the
 * others cascading to each side, in one stream (`useBoothFrame`, the live
 * core it shares with the booth). It prints the notched opening's sheet
 * (§3.1): the stage stands on the opening's plate in the slab, the head
 * tops the side column over the paper's reminder, and the state spans both.
 *
 * The spotlight's vote has one source of truth, the link's hash
 * (`useSpotlightId`): the controls, the arrow keys on them, a cascade card's
 * press and, on a phone, the card the row settles on all write it, and the
 * page reads it back. A WAI-ARIA carousel with manual rotation only: the
 * stage is its region, named by the head (an h2; the reminder's headline is
 * the page's h1) whose controls name the track they move, each card a group
 * named by its place, one polite announcement per move and none per ballot.
 * The sheet itself is named by the opening's headline, so the reminder and
 * its action are never read as the carousel's.
 *
 * Live: the head's count is the ledger's, its dot the tally stream's status,
 * and a ballot gives its card one pulse; the pause holds all of it.
 */
export function VoteSpotlight({
  votes,
  open,
  floor,
  locale,
  label,
  plate,
  lede,
}: VoteSpotlightProps) {
  const t = SPOTLIGHT_COPY[locale];
  const tally = LIVE_TALLY_COPY[locale];
  const pathname = usePathname();
  const { frame, demo } = useBoothFrame(votes ?? NO_VOTES, NO_EXTRA);
  const ledger = useLedger();
  const moving = useMotionAllowed();
  const wanted = useSpotlightId();
  const boxes = frame.boxes;
  const ids = useMemo(() => boxes.map((box) => box.vote.id), [boxes]);
  const count = boxes.length;
  const at = spotlightOf(ids, wanted);
  const lead = boxes[at] ?? null;
  const settled = useSettled(lead?.vote.id ?? null, press.motion.durationRevealMs);
  const print = useSpotlightCuts({ lead, settled, floor, demo });
  const beats = useBallotBeats(boxes, moving);
  // Cards travel only once the reader has moved them: a restored link opens in place.
  const [moved, setMoved] = useState(false);
  const [said, setSaid] = useState('');
  const track = useRef<HTMLDivElement>(null);

  const openNow = demo ? count : (ledger?.readout.votesOpen ?? open);
  const heading = t.heading(openNow === null ? null : countOf(openNow, locale));

  const positionAt = (index: number) => {
    const place = spotlightPosition(count, index);
    return { ordinal: countOf(place.ordinal, locale), count: countOf(place.count, locale) };
  };

  const bring = (index: number, steer: boolean) => {
    const box = boxes[index];
    if (!box || index === at) return;
    const place = positionAt(index);
    setMoved(true);
    setSaid(`${t.position(place.ordinal, place.count)}: ${box.vote.title}`);
    writeSpotlight(box.vote.id);
    if (steer && track.current && scrolls(track.current)) {
      centre(track.current, box.vote.id, moving);
    }
  };
  const step = (by: number) => {
    if (canStep(count, at, by)) bring(spotlightStep(count, at, by), true);
  };

  // The arrows move in the reading direction: in Hebrew the next vote is to the left.
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = window.getComputedStyle(event.currentTarget).direction === 'rtl';
    const keys: Partial<Record<string, number>> = {
      ArrowLeft: rtl ? 1 : -1,
      ArrowRight: rtl ? -1 : 1,
    };
    const by = keys[event.key];
    if (by === undefined) return;
    event.preventDefault();
    step(by);
  };

  // The latest of what the row's observer acts on, without re-observing per render.
  const latest = useRef({ at, bring });
  useLayoutEffect(() => {
    latest.current = { at, bring };
  });

  // A restored link on a phone: the row opens on the reader's vote, in place.
  const leadId = lead?.vote.id ?? null;
  useEffect(() => {
    if (leadId !== null && track.current && scrolls(track.current) && !moved) {
      centre(track.current, leadId, false);
    }
  }, [leadId, moved]);

  // On a phone the row is the control: the card it settles on is the spotlight's.
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    let centred: string | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) centred = (entry.target as HTMLElement).dataset.vote ?? null;
        }
      },
      { root: row, rootMargin: '0px -50% 0px -50%' }
    );
    row.querySelectorAll('[data-vote]').forEach((card) => observer.observe(card));
    const settle = () => {
      if (!scrolls(row) || centred === null) return;
      const index = ids.indexOf(centred);
      if (index >= 0 && index !== latest.current.at) latest.current.bring(index, false);
    };
    row.addEventListener('scrollend', settle);
    return () => {
      observer.disconnect();
      row.removeEventListener('scrollend', settle);
    };
  }, [ids]);

  const emptyCuts =
    !demo && floor !== null ? t.emptyCuts(countOf(floor, locale), dimensionsOf(locale)) : null;
  const record = LEDGER_COPY[locale].record;

  return (
    <Sheet
      composition="spotlight"
      height="opening"
      label={label}
      data-section={homeSectionAttr('opening')}
    >
      <Tile area="head" kind="paper" mark={1} className={styles.head}>
        <div className={styles.heading}>
          <h2 id={HEAD_ID} className={titleClass}>
            <FigureLine text={heading} />
          </h2>
          {frame.stream === 'live' ? (
            <span className={styles.live}>
              <i className={pulseDotClass} aria-hidden />
              <span className={srOnlyClass}>{t.live}</span>
            </span>
          ) : frame.stream === 'reconnecting' ? (
            <span className={styles.live} role="status">
              {tally.reconnecting}
            </span>
          ) : null}
        </div>
        <div className={styles.steer}>
          {count > 1 ? (
            <div className={styles.controls} onKeyDown={onKeys}>
              <button
                type="button"
                className={styles.step}
                aria-label={t.previous}
                aria-controls={TRACK_ID}
                aria-disabled={!canStep(count, at, -1)}
                onClick={() => step(-1)}
              >
                <Arrow className={styles.back} />
              </button>
              <p className={styles.position}>
                <span className={styles.positionFigure}>{positionAt(at).ordinal.text}</span>
                {' / '}
                <span>{positionAt(at).count.text}</span>
              </p>
              <button
                type="button"
                className={styles.step}
                aria-label={t.next}
                aria-controls={TRACK_ID}
                aria-disabled={!canStep(count, at, 1)}
                onClick={() => step(1)}
              >
                <Arrow />
              </button>
            </div>
          ) : null}
          {demo ? (
            <p className={styles.demo}>
              <Tag dot>{tally.demoStamp}</Tag>
              <span>
                {tally.demoNote} {/* The same page without the flag: the record. */}
                <Link href={pathname}>{tally.demoExit}</Link>
              </span>
            </p>
          ) : null}
        </div>
      </Tile>

      <Tile area="slab" kind="media" mark={2} className={stageTileClass}>
        {plate}
        <div
          className={styles.stage}
          role="region"
          aria-roledescription={t.carousel}
          aria-labelledby={HEAD_ID}
        >
          {count === 0 ? (
            <div className={styles.none}>
              {votes === null ? (
                <>
                  <h3 className={styles.emptyTitle}>{t.unreadableTitle}</h3>
                  <Lede>{t.unreadableBody}</Lede>
                </>
              ) : (
                <>
                  {openNow === 0 ? null : <h3 className={styles.emptyTitle}>{t.noneTitle}</h3>}
                  <Lede>{t.noneBody}</Lede>
                  <div>
                    <Cta href={navHref(locale, record.href)} tone="secondary" onward>
                      {record.label}
                    </Cta>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div
              ref={track}
              id={TRACK_ID}
              className={styles.track}
              style={TRACK_STYLE}
              data-moved={moved && moving ? '' : undefined}
            >
              {spotlightSlots(boxes.length, at, SPOTLIGHT.reach).map(({ index, distance }) => {
                const box = boxes[index];
                return box ? (
                  <SpotlightSlide
                    key={box.vote.id}
                    box={box}
                    now={frame.now}
                    locale={locale}
                    distance={distance}
                    reach={SPOTLIGHT.reach}
                    position={positionAt(index)}
                    beat={beats.get(box.vote.id) ?? 0}
                    href={demo ? pathname : navHref(locale, `votes/${box.vote.id}`)}
                    act={demo ? tally.demoExit : t.act}
                    actFirst={demo ? tally.demoExit : t.actFirst}
                    emptyCuts={emptyCuts}
                    cuts={index === at ? <SpotlightCuts print={print} locale={locale} /> : null}
                    onBring={() => bring(index, true)}
                  />
                ) : null;
              })}
            </div>
          )}
        </div>
      </Tile>

      {lede}

      <p className={srOnlyClass} aria-live="polite">
        {said}
      </p>
    </Sheet>
  );
}
