/**
 * The briefing's player (docs/HOME_CANVAS_BUILD.md §4.2, the canvas's "התדריך
 * שלכם"): the ballot told in a few steps, each one line and its figure, each
 * drawn from a chapter the ballot has, so a step never says what no chapter
 * holds. Pure: the words arrive from the copy, the figures from the chapters.
 */
import type { BriefingChart } from '@sync/civic/living-consensus/ballot-briefing';
import type { BriefingStepName } from '@sync/civic/press/DeskBriefing.copy';
import { chapterOf, type BallotChapter, type ChapterKind } from './chapters';

/** How a row's mark is coloured: its chapter's, an answer's tone, the count's, the chamber's. */
export type StepTone = 'chapter' | 'for' | 'against' | 'count' | 'house';

export interface StepRow {
  readonly figure: string;
  readonly note: string;
  readonly tone: StepTone;
}

export type StepFigure =
  | { readonly kind: 'bars'; readonly chart: BriefingChart }
  | { readonly kind: 'rows'; readonly rows: readonly StepRow[] };

export interface BriefingStep {
  readonly name: BriefingStepName;
  /** The chapter the step is drawn from, where its full telling is. */
  readonly chapter: ChapterKind;
  readonly text: string;
  readonly figure: StepFigure | null;
}

/** The words a step says that are not the ballot's own. */
export interface StepWords {
  readonly onTable: (title: string) => string;
  readonly sidesSay: string;
  readonly impactSay: string;
  readonly standsVeiled: (voters: string) => string;
  readonly forLabel: string;
  readonly againstLabel: string;
  readonly votersRow: string;
  readonly closesRow: string;
}

export interface StepInput {
  readonly chapters: readonly BallotChapter[];
  readonly title: string;
  readonly brief: string | null;
  /** The count of voters, formatted. */
  readonly voters: string;
  /** When it closes, formatted; null where the close cannot be said. */
  readonly closes: string | null;
  /** The results in one line once the visitor has answered; null while they wait. */
  readonly result: string | null;
  readonly words: StepWords;
}

const rowsOf = (rows: readonly StepRow[]): StepFigure | null =>
  rows.length > 0 ? { kind: 'rows', rows } : null;

/**
 * The steps, in the order the canvas tells them: the proposal, what changes,
 * who tried before, the two sides, who it touches, and where it stands. A
 * ballot with no in-brief chapter has no player.
 */
export function briefingSteps(input: StepInput): readonly BriefingStep[] {
  const { chapters, words } = input;
  const brief = chapterOf(chapters, 'brief');
  if (!brief) return [];
  const history = chapterOf(chapters, 'history');
  const impact = chapterOf(chapters, 'impact');
  const { opening, compare, changes, sides } = brief.parts;
  const steps: (BriefingStep | null)[] = [
    {
      name: 'proposal',
      chapter: 'brief',
      text: opening ?? input.brief ?? words.onTable(input.title),
      figure: compare ? { kind: 'bars', chart: compare } : null,
    },
    changes
      ? {
          name: 'changes',
          chapter: 'brief',
          text: changes.say,
          figure: rowsOf(changes.rows.map((row) => ({ ...row, tone: 'chapter' }))),
        }
      : null,
    history
      ? {
          name: 'history',
          chapter: 'history',
          text: history.parts.say,
          figure: rowsOf(
            history.parts.steps.map((step) => ({
              figure: step.year,
              note: step.government,
              tone: 'chapter',
            }))
          ),
        }
      : null,
    sides
      ? {
          name: 'sides',
          chapter: 'brief',
          text: words.sidesSay,
          figure: rowsOf([
            { figure: words.forLabel, note: sides.for, tone: 'for' },
            { figure: words.againstLabel, note: sides.against, tone: 'against' },
          ]),
        }
      : null,
    impact
      ? {
          name: 'impact',
          chapter: 'impact',
          text: words.impactSay,
          figure: rowsOf(
            impact.parts.groups.map((group) => ({
              figure: group.who,
              note: group.note ?? '',
              tone: 'chapter',
            }))
          ),
        }
      : null,
    {
      name: 'stands',
      chapter: chapterOf(chapters, 'gap') ? 'gap' : 'brief',
      text: input.result ?? words.standsVeiled(input.voters),
      figure: rowsOf([
        { figure: input.voters, note: words.votersRow, tone: 'count' },
        ...(input.closes
          ? [{ figure: input.closes, note: words.closesRow, tone: 'house' as const }]
          : []),
      ]),
    },
  ];
  return steps.filter((step): step is BriefingStep => step !== null);
}

/**
 * How long a step stands before the next, in loops of the motion's loop
 * token: one to take the figure in, and a tenth more for every word, so a
 * long line stays longer (about the pace of reading aloud).
 */
export const stepSpanOf = (text: string): number =>
  1 + text.split(/\s+/).filter(Boolean).length / 10;
