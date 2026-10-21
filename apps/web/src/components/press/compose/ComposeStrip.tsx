'use client';

import { useState } from 'react';
import { MotionConfig, Reorder } from 'framer-motion';
import { orderLine, serializeOrder } from '@sync/civic/press/home-running-order';
import { Action } from '@/components/press/bento/type';
import { useCompose } from './ComposeProvider';
import styles from './Compose.module.css';

/**
 * The order strip, docked under the catalogue: the selection in order, each
 * item dragged into place or moved with its buttons, and the composer's
 * actions. Copying yields the order as the table's line for the home
 * (`RUNNING_ORDERS`), so a chosen order ships in one paste.
 */
export function ComposeStrip() {
  const { t, ready, order, view, move, remove, clear, drag, hold, drop, setView, openPreview } =
    useCompose();
  const [copiedOrder, setCopiedOrder] = useState<string | null>(null);
  const copied = copiedOrder === serializeOrder(order);

  const copy = () => {
    void navigator.clipboard
      .writeText(orderLine('home', order))
      .then(() => setCopiedOrder(serializeOrder(order)));
  };

  return (
    <MotionConfig reducedMotion="user">
      <aside
        className={styles.strip}
        aria-label={t.stripLabel}
        aria-busy={!ready}
        data-compose-strip
      >
        <p className={styles.stripTitle}>
          {t.stripLabel}
          <span className={styles.badge}>{order.length}</span>
        </p>

        {order.length === 0 ? (
          <p className={styles.stripEmpty}>{t.empty}</p>
        ) : (
          <Reorder.Group
            as="ol"
            axis="x"
            values={[...order]}
            onReorder={drag}
            className={styles.order}
          >
            {order.map((piece, index) => {
              const name = t.pieces[piece];
              return (
                <Reorder.Item
                  key={piece}
                  value={piece}
                  className={styles.item}
                  data-piece={piece}
                  onDragStart={hold}
                  onDragEnd={drop}
                >
                  <span className={styles.itemIndex}>{index + 1}</span>
                  <span>{name}</span>
                  <button
                    type="button"
                    className={styles.itemButton}
                    aria-label={`${t.earlier}: ${name}`}
                    disabled={index === 0}
                    onClick={() => move(piece, -1)}
                  >
                    {t.earlierGlyph}
                  </button>
                  <button
                    type="button"
                    className={styles.itemButton}
                    aria-label={`${t.later}: ${name}`}
                    disabled={index === order.length - 1}
                    onClick={() => move(piece, 1)}
                  >
                    {t.laterGlyph}
                  </button>
                  <button
                    type="button"
                    className={styles.itemButton}
                    aria-label={`${t.remove}: ${name}`}
                    onClick={() => remove(piece)}
                  >
                    ×
                  </button>
                </Reorder.Item>
              );
            })}
          </Reorder.Group>
        )}

        <div className={styles.stripActions}>
          <Action
            tone="secondary"
            aria-pressed={view === 'overview'}
            onClick={() => setView(view === 'overview' ? 'full' : 'overview')}
          >
            {t.overview}
          </Action>
          <Action tone="secondary" disabled={order.length === 0} onClick={copy}>
            {copied ? t.copied : t.copy}
          </Action>
          <Action tone="secondary" disabled={order.length === 0} onClick={clear}>
            {t.clear}
          </Action>
          <Action tone="primary" onClick={openPreview} data-compose-open>
            {t.openPreview}
          </Action>
        </div>
      </aside>
    </MotionConfig>
  );
}
