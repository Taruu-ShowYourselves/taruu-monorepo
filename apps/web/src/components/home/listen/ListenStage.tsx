'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { CivicCategory } from '@sync/shared';
import { LISTEN_SECTION_COPY, type ListenView } from '@sync/civic/press/ListenSection.copy';
import type { Locale } from '@/lib/i18n';
import { quotedOf } from './example-cycle';
import type { ListenStageModel } from './listen-model';
import { MyDeskLink } from './MyDeskLink';
import { PhraseCloud } from './PhraseCloud';
import { ScrollCue } from './ScrollCue';
import { SelectionPanel } from './SelectionPanel';
import { TownMap } from './TownMap';
import { useExampleCycle } from './useExampleCycle';
import { useFrameFits } from './useFrameFits';
import { useScrollDrive } from './useScrollDrive';
import { useStageFit } from './useStageFit';
import { ViewSwitch } from './ViewSwitch';
import styles from './ListenStage.module.css';

/**
 * The listening section's island (docs/HOME_CANVAS_BUILD.md §4.3, §4.9; boards `Listen-D` →
 * `Listen-B`): the switch, the stage where the phrases and the town map turn into each other, the
 * panel of the selection and the door to the reader's desk. The reads stay on the server; this
 * holds only the view and the selection. The server and the first client render print the same
 * markup: the first view, the busiest town and the most heard category; on the phrases the
 * categories with examples then take the panel in turn (`useExampleCycle`) until paused or picked.
 *
 * The views are both reachable by the switch everywhere. Where the page is wide, the frame fits
 * one screen, the browser runs scroll-driven animations and motion is not reduced, the stylesheet
 * also turns them with the scroll (the track holds the frame while it passes); the selection
 * follows by observer.
 */
export function ListenStage({
  locale,
  heading,
  model,
}: {
  readonly locale: Locale;
  /** The headline and the count, printed by the server. */
  readonly heading: ReactNode;
  readonly model: ListenStageModel;
}) {
  const t = LISTEN_SECTION_COPY[locale];
  const [view, setView] = useState<ListenView>(model.first);
  const [town, setTown] = useState(0);
  const [category, setCategory] = useState<CivicCategory | null>(model.words[0]?.key ?? null);
  const track = useRef<HTMLDivElement>(null);
  const heldZone = useRef<HTMLSpanElement>(null);
  const afterZone = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const reaches = useMemo(() => model.towns.map((each) => each.reach), [model.towns]);
  const pair = useMemo(
    () => [model.first, model.views[1] ?? model.first] as const,
    [model.first, model.views]
  );
  useStageFit(stage, reaches, locale);
  const fits = useFrameFits(frame);
  const zones = useMemo(() => [heldZone, afterZone] as const, []);
  const show = useScrollDrive(track, zones, pair, setView);
  const switchable = model.views.length > 1;
  const quoted = useMemo(() => quotedOf(model.words), [model.words]);
  const cycle = useExampleCycle(track, quoted, view === 'phrases', setCategory);
  const pick = (key: CivicCategory) => {
    setCategory(key);
    cycle.setPlaying(false);
  };

  return (
    <div ref={track} className={styles.track} data-fits={fits ? '' : undefined}>
      <span ref={heldZone} className={styles.zone} data-zone="first" aria-hidden />
      <span ref={afterZone} className={styles.zone} data-zone="other" aria-hidden />
      <div ref={frame} className={styles.frame}>
        <div className={styles.lead}>
          {heading}
          {switchable ? (
            <ViewSwitch
              label={t.viewsLabel}
              views={model.views}
              names={t.views}
              chosen={view}
              onChoose={show}
            />
          ) : null}
        </div>

        <div ref={stage} className={styles.stage} data-stage="" data-view={view}>
          {model.towns.length > 0 ? (
            <TownMap
              towns={model.towns}
              legend={model.legend}
              legendRest={model.legendRest}
              chosen={town}
              onChoose={setTown}
              copy={t}
              hidden={view !== 'map'}
            />
          ) : null}
          <PhraseCloud
            words={model.words}
            chosen={category}
            onChoose={pick}
            label={t.cloudLabel}
            hidden={view !== 'phrases'}
          />
        </div>

        <div className={styles.side}>
          <SelectionPanel
            view={view}
            town={model.towns[town]}
            word={model.words.find((word) => word.key === category)}
            words={model.words}
            townsHeard={model.townsHeard}
            townsOnMap={model.townsOnMap}
            copy={t}
            cycle={
              quoted.length > 1
                ? {
                    playing: cycle.playing,
                    held: cycle.held,
                    cycling: cycle.cycling,
                    onToggle: () => cycle.setPlaying((on) => !on),
                  }
                : null
            }
          />
          <div className={styles.foot}>
            {switchable ? (
              <ScrollCue
                forward={t.cueForward[model.first]}
                back={t.cueBack[model.first]}
                turned={view !== model.first}
              />
            ) : null}
            <MyDeskLink locale={locale} label={t.desk} />
          </div>
        </div>
      </div>
    </div>
  );
}
