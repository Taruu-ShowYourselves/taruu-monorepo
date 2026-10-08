'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { durations, easings } from '@sync/design-tokens/animations';
import { useMotionAllowed, useMotionPreferred } from './motion';
import { BigFigure, Kicker, Title } from './type';
import styles from './Bento.module.css';

gsap.registerPlugin(CustomEase, ScrollTrigger, useGSAP);

/** The house curve, as GSAP takes it: the token's control points, never restated. */
const PRESS = CustomEase.create('press', easings.press.join(','));

/** One step of a story: what it is called, what it does, and the record's figure for it. */
export interface StoryStep {
  readonly key: string;
  readonly name: string;
  readonly line: string;
  readonly figure: ReactNode;
  readonly figureLabel: string;
}

interface ScrollStoryProps {
  readonly kicker: string;
  readonly title: string;
  readonly steps: readonly StoryStep[];
}

/**
 * A narrative told as the reader scrolls (docs/SITE_BENTO_LIVE.md §6, the
 * kit's GSAP + ScrollTrigger job). For a reader who has not asked for less
 * motion the story holds one viewport of scroll per step: its frame stays in
 * view while they pass through them, the step they have reached opens with
 * its line and its figure, and a rail fills with their progress. That
 * geometry is the stylesheet's, on the reader's preference alone, so the
 * server and the wireframe print draw it too; the rail eases only in the
 * design print. For a reader who asked for less motion it is a plain list of
 * the steps, every one open: the same words, nothing hidden.
 */
export function ScrollStory({ kicker, title, steps }: ScrollStoryProps) {
  const driven = useMotionPreferred();
  const eased = useMotionAllowed();
  const root = useRef<HTMLDivElement | null>(null);
  const fill = useRef<HTMLElement | null>(null);
  const [reached, setReached] = useState(0);

  useGSAP(
    () => {
      if (!driven || !root.current || !fill.current) return;
      const target = fill.current;
      const toFill = eased
        ? gsap.quickTo(target, 'scaleY', { duration: durations.normal / 1000, ease: PRESS })
        : (progress: number) => gsap.set(target, { scaleY: progress });
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: ({ progress }) => {
          toFill(progress);
          setReached(Math.min(steps.length - 1, Math.floor(progress * steps.length)));
        },
      });
    },
    { scope: root, dependencies: [driven, eased, steps.length], revertOnUpdate: true }
  );

  return (
    <div
      ref={root}
      className={styles.story}
      data-story={driven ? 'live' : 'still'}
      style={{ '--story-steps': steps.length } as CSSProperties}
    >
      <div className={styles.storyFrame}>
        <header className={styles.storyHead}>
          <Kicker>{kicker}</Kicker>
          <Title>{title}</Title>
        </header>
        <ol className={styles.storySteps}>
          {steps.map((step, index) => {
            const open = !driven || index === reached;
            return (
              <li
                key={step.key}
                className={styles.storyStep}
                data-open={open}
                data-passed={driven && index < reached}
                aria-current={driven && open ? 'step' : undefined}
              >
                <span className={styles.storyNo} aria-hidden>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className={styles.storyName}>{step.name}</h3>
                <div className={styles.storyBody}>
                  <div className={styles.storyInner}>
                    <p className={styles.storyLine}>{step.line}</p>
                    <div className={styles.storyFigure}>
                      <BigFigure>{step.figure}</BigFigure>
                      <p className={styles.storyFigureLabel}>{step.figureLabel}</p>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <span className={styles.storyRail} aria-hidden>
          <i ref={fill} />
        </span>
      </div>
    </div>
  );
}
