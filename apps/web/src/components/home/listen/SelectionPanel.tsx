import { Fragment, type CSSProperties } from 'react';
import type {
  ListenRun,
  ListenSectionCopy,
  ListenView,
} from '@sync/civic/press/ListenSection.copy';
import type { Count } from '@sync/civic/living-consensus/civic-format';
import type { ListenTown, ListenWord } from './listen-model';
import { familyVars } from '@/components/home/family-ink';
import { GLYPH_BOX, CYCLE_GLYPHS } from './icons';
import styles from './ListenStage.module.css';

/** A sentence's runs: its strong parts in bold, the rest as words. */
function Runs({ runs }: { readonly runs: readonly ListenRun[] }) {
  return (
    <>
      {runs.map((run, index) =>
        run.strong ? <b key={index}>{run.text}</b> : <Fragment key={index}>{run.text}</Fragment>
      )}
    </>
  );
}

/**
 * The panel of the selection beside the views (docs/HOME_CANVAS_BUILD.md §4.3): on the map, the
 * selected town's place, count and leading category, a solid panel in its bubble's fill, its words
 * in that fill's `on` (the well and the page's ink where the category wears no slot); on the phrases, the
 * selected category's count, in its family, and two of its latest topics, the categories taking
 * turns until the reader pauses them or picks one (board `Listen-B`; still under reduced motion).
 * Both panels stand in one cell, and the category's examples print every category's set in one
 * cell too, so the panel reserves its tallest content and a new selection never moves what is
 * under it.
 */
export function SelectionPanel({
  view,
  town,
  word,
  words,
  townsHeard,
  townsOnMap,
  copy,
  cycle,
}: {
  readonly view: ListenView;
  readonly town: ListenTown | undefined;
  readonly word: ListenWord | undefined;
  readonly words: readonly ListenWord[];
  readonly townsHeard: Count;
  readonly townsOnMap: Count;
  readonly copy: ListenSectionCopy;
  /** The examples' cycle and its control; null where there is nothing to cycle. */
  readonly cycle: {
    readonly playing: boolean;
    /** Everything live is held: the control rests until the page resumes. */
    readonly held: boolean;
    readonly cycling: boolean;
    readonly onToggle: () => void;
  } | null;
}) {
  return (
    // A cycling panel would speak every few seconds: it is announced only when it holds still.
    <div className={styles.panels} aria-live={cycle?.cycling ? 'off' : 'polite'}>
      {town ? (
        <div
          className={styles.townPanel}
          data-on={view === 'map' ? '' : undefined}
          style={familyVars(town.family) as CSSProperties}
        >
          <p className={styles.panelMeta}>{copy.townRank(town.rank, townsHeard)}</p>
          <p className={styles.townName}>{town.key}</p>
          <p className={styles.panelLine}>
            <Runs runs={copy.townHeard(town.count, town.leadingLabel)} />
          </p>
          <p className={styles.panelMeta}>{copy.townShare(town.share, townsOnMap)}</p>
        </div>
      ) : null}
      {word ? (
        <div
          className={styles.wordPanel}
          data-on={view === 'phrases' ? '' : undefined}
          style={familyVars(word.family) as CSSProperties}
        >
          <p className={styles.figure}>{word.count.text}</p>
          <p className={styles.panelLine}>
            <Runs
              runs={copy.categoryHeard(word.count, word.label, (word.examples?.length ?? 0) > 0)}
            />
          </p>
          <div className={styles.examples}>
            {words.map((each) =>
              each.examples && each.examples.length > 0 ? (
                <ul
                  key={each.key}
                  className={styles.exampleSet}
                  data-on={each.key === word.key ? '' : undefined}
                >
                  {each.examples.map((example) => (
                    <li key={example.id} className={styles.example}>
                      <b className={styles.exampleWhere}>
                        <bdi lang="he">{example.town}</bdi>
                        {copy.exampleWhen(example.when)}
                      </b>{' '}
                      <bdi lang="he">{example.title}</bdi>
                    </li>
                  ))}
                </ul>
              ) : null
            )}
          </div>
          {cycle ? (
            <button
              type="button"
              className={styles.cycle}
              disabled={cycle.held}
              onClick={cycle.onToggle}
            >
              <svg className={styles.glyph} viewBox={GLYPH_BOX} aria-hidden focusable="false">
                <path d={cycle.playing ? CYCLE_GLYPHS.pause : CYCLE_GLYPHS.play} />
              </svg>
              {cycle.playing ? copy.cyclePause : copy.cyclePlay}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
