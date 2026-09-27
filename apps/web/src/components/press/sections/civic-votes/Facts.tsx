import { Children, Fragment, type ReactNode } from 'react';
import styles from './CivicVotes.module.css';

/**
 * A line of short facts - category, deadline, counts. The eye takes the gap
 * between them; a screen reader gets a pause, so they are not read as one
 * phrase. A fact that renders nothing leaves at most a silent separator.
 */
export function Facts({
  as: Line = 'p',
  className,
  children,
}: {
  as?: 'p' | 'div';
  className: string;
  children: ReactNode;
}) {
  return (
    <Line className={className}>
      {Children.toArray(children).map((fact, index) => (
        <Fragment key={index}>
          {index > 0 ? <span className={styles.srOnly}>, </span> : null}
          {fact}
        </Fragment>
      ))}
    </Line>
  );
}
