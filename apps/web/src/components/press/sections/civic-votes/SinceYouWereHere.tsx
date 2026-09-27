"use client";

import { useId, useMemo } from "react";
import {
  countOf,
  formatAgo,
  formatCount,
} from "@/lib/living-consensus/civic-format";
import type { ClosedBallot } from "@/lib/living-consensus/closed";
import {
  composeSince,
  windowOf,
  type SinceWindow,
} from "@/lib/living-consensus/since";
import { Closure } from "./ClosedRecord";
import { DocketRow } from "./DocketRow";
import type { VariantProps } from "./ListShared";
import { useVisitMark } from "./useVisitMark";
import styles from "./CivicVotes.module.css";

function rangeLine(
  range: SinceWindow,
  cutoff: number,
  { t, locale }: VariantProps,
): string {
  if (range.kind === "visit") {
    return t.sinceVisit(
      formatAgo(new Date(range.since).toISOString(), cutoff, locale) ?? "",
    );
  }
  const days = countOf(range.days, locale);
  return range.kind === "clamped" ? t.sinceClamped(days) : t.sinceFirst(days);
}

function Onward({
  href,
  label,
  locale,
}: {
  href: string;
  label: string;
  locale: VariantProps["locale"];
}) {
  return (
    <a className={styles.chapterMore} href={href}>
      {label}
      <span aria-hidden="true">{locale === "he" ? " ←" : " →"}</span>
    </a>
  );
}

/** "Opened 2 days ago", or nothing when the opening cannot be read. */
function OpenedNote({
  openedAt,
  now,
  t,
  locale,
}: Pick<VariantProps, "now" | "t" | "locale"> & { openedAt: string | null }) {
  const ago = openedAt ? formatAgo(openedAt, now, locale) : null;
  return ago ? <span>{t.openedAgo(ago)}</span> : null;
}

function Figure({
  value,
  label,
  locale,
}: {
  value: number;
  label: string;
  locale: VariantProps["locale"];
}) {
  return (
    <li className={styles.sinceFigure}>
      <span className={styles.figure}>{formatCount(value, locale)}</span>{" "}
      <span className={styles.sinceFigureLabel}>{label}</span>
    </li>
  );
}

/**
 * V9 - מאז שביקרת. A returning resident's catch-up: what opened and what
 * closed in their town since the data they were last shown, counted in one
 * row of figures, with the newest open questions to answer and the latest
 * closures' final split. The rest is one link away.
 */
export function SinceYouWereHere(
  props: VariantProps & {
    /** The town's closures over the record window; null when they could not be read. */
    closed: readonly ClosedBallot[] | null;
    /** When the ballots on screen were read - the window's end and the mark saved. */
    cutoff: number;
    town: string;
    queueHref: string;
    recordHref: string;
  },
) {
  const {
    ballots,
    closed,
    cutoff,
    town,
    locale,
    t,
    now,
    queueHref,
    recordHref,
  } = props;
  const freshId = useId();
  const closuresId = useId();
  const mark = useVisitMark(town, cutoff);
  const range = useMemo(() => windowOf(mark, cutoff), [mark, cutoff]);
  const digest = useMemo(
    () => composeSince(ballots, closed ?? [], range, now),
    [ballots, closed, range, now],
  );
  const quiet = closed !== null && digest.opened === 0 && digest.closed === 0;

  return (
    <div className={styles.since}>
      <div className={styles.agendaHead}>
        <h3 className={styles.concernsTitle}>{t.sinceTitle}</h3>
        <p className={styles.deck}>{rangeLine(range, cutoff, props)}</p>
      </div>

      {quiet ? (
        <p className={styles.sinceQuiet}>
          {t.sinceQuiet(countOf(digest.stillOpen, locale))}
        </p>
      ) : (
        <ul className={styles.sinceFigures}>
          {/* Without the closures, "opened" would miss those already closed: not printed. */}
          {closed === null ? null : (
            <Figure
              value={digest.opened}
              label={t.sinceOpened(countOf(digest.opened, locale))}
              locale={locale}
            />
          )}
          {closed === null ? null : (
            <Figure
              value={digest.closed}
              label={t.sinceClosed(
                countOf(digest.closed, locale),
                countOf(digest.unanswered, locale),
              )}
              locale={locale}
            />
          )}
          <Figure
            value={digest.stillOpen}
            label={t.sinceStillOpen(countOf(digest.stillOpen, locale))}
            locale={locale}
          />
        </ul>
      )}

      {digest.fresh.length > 0 ? (
        <section className={styles.sinceBand} aria-labelledby={freshId}>
          <h4 id={freshId} className={styles.chapterTitle}>
            {t.sinceFresh}
          </h4>
          <ol className={styles.docket}>
            {digest.fresh.map((ballot) => (
              <DocketRow
                key={ballot.vote.id}
                {...props}
                ballot={ballot}
                titleAs="h5"
                note={
                  <OpenedNote
                    openedAt={ballot.openedAt}
                    now={now}
                    t={t}
                    locale={locale}
                  />
                }
              />
            ))}
          </ol>
          <Onward href={queueHref} label={t.toQueue} locale={locale} />
        </section>
      ) : quiet ? (
        <Onward href={queueHref} label={t.toQueue} locale={locale} />
      ) : null}

      {closed === null ? (
        <p className={styles.notice}>{t.unavailableClosed}</p>
      ) : digest.closures.length > 0 ? (
        <section className={styles.sinceBand} aria-labelledby={closuresId}>
          <h4 id={closuresId} className={styles.chapterTitle}>
            {t.sinceClosures}
          </h4>
          <ol className={styles.closures}>
            {digest.closures.map((ballot) => (
              <Closure
                key={ballot.id}
                ballot={ballot}
                locale={locale}
                t={t}
                // The figure says it once when every closure went unanswered.
                stamped={digest.unanswered < digest.closed}
                titleAs="h5"
              />
            ))}
          </ol>
          <Onward href={recordHref} label={t.toRecord} locale={locale} />
        </section>
      ) : null}
    </div>
  );
}
