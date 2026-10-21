'use client';

import type { ReactNode } from 'react';
import type { HomePiece } from '@sync/civic/press/home-running-order';
import { pillClass } from '@/components/press/bento/type';
import { useCompose } from './ComposeProvider';
import styles from './Compose.module.css';

interface ComposeFrameProps {
  readonly piece: HomePiece;
  /** Each page that prints the piece: its path, and the piece's position there. */
  readonly appearances: readonly { readonly path: string; readonly position: number }[];
  /** The piece, printed by the server as its page prints it. */
  readonly children: ReactNode;
}

/**
 * One piece of the catalogue: its name, where each page prints it, and the
 * control that adds it to the order or takes it out; its place in the order
 * is the badge. The piece prints below at the size it ships at.
 */
export function ComposeFrame({ piece, appearances, children }: ComposeFrameProps) {
  const { t, order, toggle } = useCompose();
  const at = order.indexOf(piece);
  const selected = at >= 0;
  const nameId = `compose-${piece}`;

  return (
    <div
      role="group"
      aria-labelledby={nameId}
      className={styles.frame}
      data-piece={piece}
      data-selected={selected ? '' : undefined}
    >
      <div className={styles.frameHead}>
        <span className={styles.badge} aria-hidden>
          {selected ? at + 1 : null}
        </span>
        <h2 id={nameId} className={styles.frameName}>
          {t.pieces[piece]}
        </h2>
        <ul className={styles.chips} data-compose-chips>
          {appearances.map(({ path, position }) => (
            <li key={path} className={styles.chip}>
              <bdi>{path}</bdi>
              <span>·</span>
              <span>{position}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={pillClass}
          aria-pressed={selected}
          onClick={() => toggle(piece)}
        >
          {t.select}
        </button>
      </div>
      <div className={styles.stage}>{children}</div>
    </div>
  );
}
