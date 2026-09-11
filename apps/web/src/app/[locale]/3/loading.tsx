import styles from './loading.module.css';

/**
 * The ballot's own shape, empty.
 *
 * Deliberately not a spinner: the reader is waiting for a question with two
 * sides and a rail of figures, and a skeleton that lays those out in the
 * places they will land keeps the page from jumping when the ledger arrives.
 */
export default function LoadingVariant3() {
  return (
    <div className="np-page">
      <div className={styles.shell} aria-hidden>
        <div className={styles.grid}>
          <div>
            <span className={`${styles.bone} ${styles.kicker}`} />
            <span className={`${styles.bone} ${styles.line1}`} />
            <span className={`${styles.bone} ${styles.line2}`} />
            <span className={`${styles.bone} ${styles.standfirst}`} />
            <div className={styles.sides}>
              <span className={`${styles.bone} ${styles.side}`} />
              <span className={`${styles.bone} ${styles.side}`} />
            </div>
          </div>
          <div className={styles.rail}>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={`${styles.bone} ${styles.railRow}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
