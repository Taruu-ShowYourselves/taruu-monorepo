'use client';

/**
 * The desk's briefing (docs/HOME_CANVAS_BUILD.md §4.2): the ballot in the
 * middle of the desk, under it in the page; scrolling on merges it into the
 * desk (LiquidMerge), its header and folder coming in to meet the reader and
 * its pinned tabs sliding in one after another. A header (where, the question, its brief where it has one, how many
 * voted, when it closes), then a folder of the chapters the ballot has
 * (`chapters.ts`), one at a time behind tabs pinned on its inline side (a
 * sticky strip at the phone's width), or all of them in sequence; then, as
 * its last block, the ballot's record in full (the focus stage). Every figure is the desk's own
 * or the record's; a chapter with nothing to print is not built.
 */
import { useRef, type RefObject } from 'react';
import {
  countOf,
  formatCivicDay,
  formatCivicTime,
} from '@sync/civic/living-consensus/civic-format';
import type { Tally, TallyOption } from '@sync/civic/living-consensus/tally';
import {
  DESK_BRIEFING_COPY,
  type BriefingVerdict,
  type DeskBriefingCopy,
} from '@sync/civic/press/DeskBriefing.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { Locale } from '@/lib/i18n';
import { DESK_BRIEFING_ID, type DeskBallot, type DeskSource } from '@/lib/vote-desk';
import { GroundChambers, GroundCuts, GroundPulse } from '../DeskGround';
import { FocusStage } from '../FocusStage';
import {
  busiestTownOf,
  chapterAfter,
  chapterOf,
  gapReadingOf,
  type BallotChapter,
  type BriefingView,
  type ChapterKind,
  type GapVerdict,
} from './chapters';
import {
  BriefBody,
  HistoryBody,
  ImpactBody,
  PLAYER_TITLE_ID,
  ProposersBody,
} from './EditorialChapters';
import { chapterVars } from './chapter-family';
import { Glyph } from './icons';
import { ReachMap } from './ReachMap';
import { briefingSteps, type BriefingStep } from './steps';
import { mergePart } from './useLiquidMerge';
import styles from './DeskBriefing.module.css';

export interface DeskBriefingProps {
  readonly locale: Locale;
  readonly rtl: boolean;
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly options: readonly TallyOption[];
  readonly revealed: boolean;
  readonly chapters: readonly BallotChapter[];
  readonly view: BriefingView;
  readonly onView: (view: BriefingView) => void;
  readonly source: DeskSource;
  readonly now: number;
  readonly trendHours: number;
  /** The ballots open in the scope, for the arrivals' titles. */
  readonly scopeBallots: readonly DeskBallot[];
  readonly answers: Readonly<Record<string, string>>;
  /** The briefing's heading: where the cue, from the keyboard, moves the focus. */
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

const verdictWord = (verdict: GapVerdict): BriefingVerdict => {
  switch (verdict.kind) {
    case 'opposed':
      return verdict.forSide === 'public' ? 'publicFor' : 'houseFor';
    default:
      return verdict.kind;
  }
};

interface Words {
  readonly lead: string;
  readonly sub: string;
}

const joined = (...parts: readonly string[]): string => parts.filter(Boolean).join(' ');

/** A chapter's one sentence, and the line under it that says what to make of it. */
function wordsOf(chapter: BallotChapter, tally: Tally, revealed: boolean, locale: Locale): Words {
  const copy = DESK_BRIEFING_COPY[locale];
  switch (chapter.kind) {
    // The in-brief chapter is told by its player, whose heading names it.
    case 'brief':
      return { lead: '', sub: '' };
    case 'history':
      return { lead: chapter.parts.lead, sub: chapter.parts.sub };
    case 'impact':
      return {
        lead: chapter.parts.lead ?? copy.impact.lead(countOf(chapter.parts.groups.length, locale)),
        sub: '',
      };
    case 'proposers':
      return { lead: copy.proposers.lead(countOf(chapter.parts.length, locale)), sub: '' };
    case 'gap': {
      const { chamber, houseSeats } = chapter.parts;
      // A scale of a hundred voters is no chamber: it has no vote of its own to set beside theirs.
      const voting = chamber.kind === 'hundred' ? null : chamber.kind;
      const reading = gapReadingOf(tally, voting ? houseSeats : null, revealed);
      if (reading.kind === 'gap' && voting) {
        return {
          lead: copy.gap.gapLead(verdictWord(reading.verdict), voting),
          sub: copy.gap.gapSub(reading.forPercent, reading.houseForPercent, reading.points, voting),
        };
      }
      if (reading.kind === 'public') {
        return {
          lead: copy.gap.publicLead[reading.lean],
          sub: joined(
            copy.gap.publicSub(reading.forPercent, reading.againstPercent),
            copy.gap.houseUnknown[chamber.kind]
          ),
        };
      }
      return { lead: copy.gap.veiledLead, sub: copy.gap.veiledSub };
    }
    case 'live':
      return {
        lead: copy.live.lead,
        sub: joined(copy.live.sub, revealed ? '' : VOTE_DESK_COPY[locale].veil),
      };
    case 'map': {
      const { where } = chapter.parts;
      if (where.view === 'turnout') {
        // The map's own note says what its circles mean; the lead names the busiest town.
        const town = busiestTownOf(where.places);
        return { lead: town ? copy.map.turnoutLead(town) : '', sub: '' };
      }
      return { lead: copy.map.reachLead(where.town), sub: '' };
    }
  }
}

const EDITORIAL: ReadonlySet<ChapterKind> = new Set(['brief', 'history', 'impact', 'proposers']);

/** Where a chapter's figures come from, said once at its foot. */
function sourceLine(chapter: BallotChapter, copy: DeskBriefingCopy, locale: Locale): string {
  if (chapter.source.origin === 'demo') return copy.source.demo;
  if (EDITORIAL.has(chapter.kind)) return copy.source.briefing;
  if (chapter.kind === 'map' && chapter.parts.where.view === 'reach') return copy.source.open;
  const at =
    chapter.source.asOf === null
      ? null
      : formatCivicTime(new Date(chapter.source.asOf).toISOString(), locale);
  return copy.source.tally(at);
}

interface ChapterPanelProps extends Omit<
  DeskBriefingProps,
  'chapters' | 'view' | 'heading' | 'now' | 'source'
> {
  readonly chapter: BallotChapter;
  /** In the full report each chapter names itself; alone, its tab does. */
  readonly named: boolean;
  /** The player's steps, for the in-brief chapter. */
  readonly steps: readonly BriefingStep[];
  /** Opens a chapter in full, from a step of the player. */
  readonly onChapter: (kind: ChapterKind) => void;
}

function ChapterPanel(props: ChapterPanelProps) {
  const { chapter, locale, rtl, tally, revealed, named } = props;
  const copy = DESK_BRIEFING_COPY[locale];
  const words = wordsOf(chapter, tally, revealed, locale);
  const leadId = chapter.kind === 'brief' ? PLAYER_TITLE_ID : `desk-chapter-${chapter.kind}`;
  const others =
    chapter.kind === 'map' && chapter.parts.where.view === 'reach'
      ? chapter.parts.where.open.length
      : 0;

  return (
    <section
      className={styles.chapter}
      data-kind={chapter.kind}
      style={chapterVars(chapter.kind)}
      aria-labelledby={leadId}
    >
      {named || words.lead ? (
        <header className={styles.chapterHead}>
          {named ? (
            <p className={styles.kicker}>
              <Glyph name={chapter.kind} className={styles.kickerGlyph} />
              {copy.tabs[chapter.kind]}
            </p>
          ) : null}
          {words.lead ? (
            <h3 id={leadId} className={styles.lead}>
              {words.lead}
            </h3>
          ) : null}
          {words.sub ? <p className={styles.sub}>{words.sub}</p> : null}
        </header>
      ) : null}

      {chapter.kind === 'brief' ? (
        <BriefBody
          chapter={chapter}
          steps={props.steps}
          locale={locale}
          rtl={rtl}
          onChapter={props.onChapter}
        />
      ) : null}
      {chapter.kind === 'history' ? <HistoryBody chapter={chapter} locale={locale} /> : null}
      {chapter.kind === 'impact' ? <ImpactBody chapter={chapter} /> : null}
      {chapter.kind === 'proposers' ? <ProposersBody chapter={chapter} locale={locale} /> : null}

      {chapter.kind === 'gap' ? (
        <GroundChambers
          locale={locale}
          rtl={rtl}
          tally={tally}
          revealed={revealed}
          parts={chapter.parts}
        />
      ) : null}

      {chapter.kind === 'live' ? (
        <GroundPulse
          locale={locale}
          rtl={rtl}
          revealed={revealed}
          parts={chapter.parts}
          trendHours={props.trendHours}
          ballots={props.scopeBallots}
          answers={props.answers}
        />
      ) : null}

      {chapter.kind === 'map' ? (
        <div className={styles.mapBody}>
          {chapter.parts.where.view === 'reach' ? (
            <figure className={styles.reach}>
              <ReachMap
                where={chapter.parts.where}
                label={copy.map.reachAria(chapter.parts.where.town, countOf(others, locale))}
              />
              {others > 0 ? (
                <figcaption className={styles.sub}>
                  {copy.map.reachSub(countOf(others, locale))}
                </figcaption>
              ) : null}
            </figure>
          ) : null}
          {chapter.parts.where.view === 'turnout' || chapter.parts.cuts.length > 0 ? (
            <GroundCuts
              locale={locale}
              revealed={revealed}
              places={chapter.parts.where.view === 'turnout' ? chapter.parts.where.places : []}
              cuts={chapter.parts.cuts}
              options={props.options}
            />
          ) : null}
        </div>
      ) : null}

      <p className={styles.source}>{sourceLine(chapter, copy, locale)}</p>
    </section>
  );
}

export function DeskBriefing(props: DeskBriefingProps) {
  const { locale, ballot, tally, chapters, view, onView, heading } = props;
  const copy = DESK_BRIEFING_COPY[locale];
  const desk = VOTE_DESK_COPY[locale];
  const folder = useRef<HTMLDivElement>(null);
  const closes = formatCivicDay(ballot.endDate, locale);
  const all = view === 'all';
  const shown = all ? chapters : chapters.filter((chapter) => chapter.kind === view);
  const after = all ? null : chapterAfter(view, chapters);
  const voters = countOf(tally.total, locale);
  const gap = chapterOf(chapters, 'gap');
  /** The player's steps: each from a chapter the ballot has, its last where the vote stands. */
  const steps = briefingSteps({
    chapters,
    title: ballot.title,
    brief: ballot.brief,
    voters: voters.text,
    closes,
    result: props.revealed && gap ? wordsOf(gap, tally, true, locale).sub || null : null,
    words: {
      onTable: copy.brief.onTable,
      sidesSay: copy.brief.sidesSay,
      impactSay: copy.brief.impactSay,
      standsVeiled: copy.brief.standsVeiled,
      forLabel: tally.segments.find((segment) => segment.position === 0)?.label ?? '',
      againstLabel: tally.segments.find((segment) => segment.position === 1)?.label ?? '',
      votersRow: copy.brief.votersRow,
      closesRow: copy.brief.closesRow,
    },
  });

  /** A new view starts at the folder's top, wherever the reader had scrolled inside the last. */
  const show = (next: BriefingView) => {
    onView(next);
    const top = folder.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) folder.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <section
      id={DESK_BRIEFING_ID}
      className={styles.briefing}
      aria-label={copy.label}
      data-view={view}
    >
      <div className={styles.sheet}>
        <header className={styles.head} {...mergePart('head')}>
          <p className={styles.where}>
            <span className={styles.place}>{ballot.place}</span>
            {ballot.stage ? <span>{desk.stages[ballot.stage]}</span> : null}
          </p>
          <h2 ref={heading} tabIndex={-1} className={styles.title}>
            {ballot.title}
          </h2>
          <div className={styles.facts}>
            {ballot.brief ? <p className={styles.brief}>{ballot.brief}</p> : null}
            <ul className={styles.meta}>
              <li>
                <Glyph name="voters" className={styles.metaGlyph} />
                {desk.voters(voters)}
              </li>
              {closes ? (
                <li>
                  <Glyph name="calendar" className={styles.metaGlyph} />
                  {copy.closesOn(closes)}
                </li>
              ) : null}
            </ul>
          </div>
        </header>

        <div
          ref={folder}
          className={styles.folder}
          {...mergePart('folder')}
          data-kind={view}
          style={all ? undefined : chapterVars(view)}
        >
          <nav className={styles.tabs} aria-label={copy.tabsLabel}>
            <div className={styles.tabRow}>
              {chapters.map((chapter) => (
                <button
                  key={chapter.kind}
                  type="button"
                  className={styles.tab}
                  {...mergePart('pin')}
                  data-kind={chapter.kind}
                  style={chapterVars(chapter.kind)}
                  aria-pressed={view === chapter.kind}
                  onClick={() => {
                    show(chapter.kind);
                  }}
                >
                  <Glyph name={chapter.kind} className={styles.tabGlyph} />
                  <span>{copy.tabs[chapter.kind]}</span>
                </button>
              ))}
              {chapters.length > 1 ? (
                <button
                  type="button"
                  className={styles.tab}
                  {...mergePart('pin')}
                  data-kind="all"
                  aria-pressed={all}
                  onClick={() => {
                    show('all');
                  }}
                >
                  <Glyph name="all" className={styles.tabGlyph} />
                  <span>{copy.tabs.all}</span>
                </button>
              ) : null}
            </div>
          </nav>

          <div className={styles.pages}>
            {all ? (
              <div className={styles.reportHead}>
                <div>
                  <p className={styles.reportTitle}>{copy.reportTitle}</p>
                  <p className={styles.sub}>{copy.reportNote}</p>
                </div>
              </div>
            ) : null}

            {shown.map((chapter) => (
              <ChapterPanel
                key={chapter.kind}
                {...props}
                chapter={chapter}
                named={all}
                steps={steps}
                onChapter={show}
              />
            ))}

            <div className={styles.folderFoot}>
              {all ? (
                <>
                  <button
                    type="button"
                    className={styles.onward}
                    onClick={() => {
                      show(chapters[0]?.kind ?? 'all');
                    }}
                  >
                    {copy.reportBack}
                  </button>
                  <button
                    type="button"
                    className={styles.quiet}
                    onClick={() => {
                      folder.current?.scrollIntoView({ block: 'start' });
                    }}
                  >
                    {copy.reportTop}
                  </button>
                </>
              ) : (
                <>
                  {after ? (
                    <button
                      type="button"
                      className={styles.onward}
                      data-kind={after}
                      style={chapterVars(after)}
                      onClick={() => {
                        show(after);
                      }}
                    >
                      {copy.next(copy.tabs[after])}
                      <Glyph name="on" className={styles.onwardGlyph} />
                    </button>
                  ) : null}
                  {chapters.length > 1 ? (
                    <button
                      type="button"
                      className={styles.quiet}
                      onClick={() => {
                        show('all');
                      }}
                    >
                      {copy.showAll}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>

        <FocusStage
          ballot={ballot}
          tally={tally}
          revealed={props.revealed}
          source={props.source}
          locale={locale}
          now={props.now}
        />
      </div>
    </section>
  );
}
