'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
} from 'react';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import {
  composeNotices,
  forwardNotice,
  holdNotices,
  whatsappHref,
} from '@/lib/living-consensus/notice';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import { SITE_URL } from '@/lib/site';
import type { VariantProps } from './ListShared';
import { AnswerGroup, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

type Say = (message: string) => void;

type Copying =
  | { readonly state: 'idle' }
  | { readonly state: 'copied' }
  | { readonly state: 'failed'; readonly url: string };

const IDLE: Copying = { state: 'idle' };

/** Web Share rejections that are the resident's or the sheet's own doing, not a failure. */
const SHARE_DECLINED = new Set(['AbortError', 'InvalidStateError']);

interface ForwardProps extends Pick<VariantProps, 't' | 'locale' | 'topicHref'> {
  readonly ballot: CivicBallot;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly say: Say;
}

/**
 * "Pass it to the neighbours": the device's share sheet where there is one;
 * otherwise, or when it fails, WhatsApp and a link to copy. The message is
 * composed at each tap and exists in no link on the page - an anchor holding
 * it would be read by any outbound-click collector. The block is also kept
 * out of the site's own click analytics.
 */
function Forward({ ballot, t, locale, topicHref, open, onOpenChange, say }: ForwardProps) {
  const [copying, setCopying] = useState<Copying>(IDLE);
  const menuId = useId();
  const firstOption = useRef<HTMLButtonElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const sharing = useRef(false);

  const compose = () => {
    const notice = forwardNotice(
      ballot,
      { now: Date.now(), locale, site: SITE_URL, topicHref },
      t.noticeWords
    );
    if (!notice) say(t.noticeClosed);
    return notice;
  };

  // The fallback appears after an await: focus follows it, and a failed copy
  // hands focus to the link to select.
  useEffect(() => {
    if (open) firstOption.current?.focus();
  }, [open]);
  useEffect(() => {
    if (copying.state === 'failed') linkField.current?.focus();
  }, [copying]);

  const forward = async () => {
    if (open) {
      onOpenChange(false);
      return;
    }
    const notice = compose();
    if (!notice) return;
    if (typeof navigator.share === 'function') {
      if (sharing.current) return;
      sharing.current = true;
      try {
        await navigator.share(notice);
        return;
      } catch (error) {
        if (error instanceof DOMException && SHARE_DECLINED.has(error.name)) return;
      } finally {
        sharing.current = false;
      }
    }
    setCopying(IDLE);
    onOpenChange(true);
  };

  const openWhatsapp = () => {
    const notice = compose();
    if (notice) window.open(whatsappHref(notice), '_blank', 'noopener,noreferrer');
  };

  const copy = async () => {
    const notice = compose();
    if (!notice) return;
    try {
      await navigator.clipboard.writeText(notice.url);
      setCopying({ state: 'copied' });
      say(t.noticeCopied);
    } catch {
      setCopying({ state: 'failed', url: notice.url });
      say(t.noticeCopyFailed);
    }
  };

  return (
    <div className={styles.forward} data-no-analytics>
      <p className={styles.forwardAsk}>{t.noticeAsk}</p>
      <button
        type="button"
        className={styles.forwardButton}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => void forward()}
      >
        {t.noticeForward}
      </button>
      <div id={menuId} className={styles.forwardMenu} hidden={!open}>
        {open ? (
          <>
            <button
              ref={firstOption}
              type="button"
              className={styles.forwardOption}
              onClick={openWhatsapp}
            >
              {t.noticeWhatsapp}
              <span aria-hidden="true">↗</span>
            </button>
            <button type="button" className={styles.forwardOption} onClick={() => void copy()}>
              {t.noticeCopy}
            </button>
            {copying.state === 'copied' ? (
              <p className={styles.forwardDone}>{t.noticeCopied}</p>
            ) : null}
            {copying.state === 'failed' ? (
              <label className={styles.forwardLink}>
                <span>{t.noticeCopyFailed}</span>
                <input
                  ref={linkField}
                  className={styles.forwardUrl}
                  readOnly
                  value={copying.url}
                  aria-label={t.noticeLink}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

interface NoticeProps extends VariantProps {
  readonly ballot: CivicBallot;
  readonly forwardOpen: boolean;
  readonly onForwardOpenChange: (open: boolean) => void;
  readonly say: Say;
}

function Notice(props: NoticeProps) {
  const { ballot, locale, t, now, topicHref, onAnswer, pendingId, say } = props;
  const titleId = useId();
  const howId = useId();
  const answered = props.answered.get(ballot.vote.id) ?? null;
  return (
    <li className={styles.pinnedItem}>
      <article className={styles.pinned} aria-labelledby={titleId}>
        <p className={styles.pinnedTo}>{t.noticeTo(ballot.vote.municipality)}</p>
        <TopicTitle
          ballot={ballot}
          id={titleId}
          href={topicHref(ballot.vote.id)}
          onAnswer={onAnswer}
          className={styles.pinnedTitle}
          as="h4"
        />
        {ballot.summary ? <p className={styles.pinnedSummary}>{ballot.summary}</p> : null}
        <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
        <div className={styles.tearOff}>
          {answered ? null : (
            <p id={howId} className={styles.tearHow}>
              {t.noticeHow}
            </p>
          )}
          <AnswerGroup
            ballot={ballot}
            t={t}
            titleId={titleId}
            describedBy={answered ? undefined : howId}
            onAnswer={onAnswer}
            pendingId={pendingId}
            answered={answered}
          />
        </div>
        <Forward
          ballot={ballot}
          t={t}
          locale={locale}
          topicHref={topicHref}
          open={props.forwardOpen}
          onOpenChange={props.onForwardOpenChange}
          say={say}
        />
      </article>
    </li>
  );
}

/**
 * V10 - לוח המודעות. The head of the day's queue pinned up as lobby notices:
 * each addressed to the town, its answers along a perforated foot, and a way
 * to pass it to the neighbours. The notices keep their places while the
 * resident is at the board - pointer, focus, an answer opening, its dialog,
 * or a forwarding menu; the full queue is one link away.
 */
export function Noticeboard(props: VariantProps & { queueHref: string; sheetOpen: boolean }) {
  const { ballots, now, t, locale, queueHref, sheetOpen, pendingId } = props;
  const fresh = useMemo(() => composeNotices(ballots, now).notices, [ballots, now]);
  const [held, setHeld] = useState<readonly CivicBallot[]>(fresh);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [forwarding, setForwarding] = useState<string | null>(null);
  // A repeated message is still announced: the sequence alternates a
  // trailing no-break space, so the live region's text always changes.
  const [status, setStatus] = useState({ text: '', seq: 0 });
  const say = (text: string) => setStatus((current) => ({ text, seq: current.seq + 1 }));

  // A menu belongs to a notice still on the board; one that left takes it along.
  const forwardingShown = held.some((ballot) => ballot.vote.id === forwarding) ? forwarding : null;
  const engaged =
    pointerInside || focusInside || sheetOpen || pendingId !== null || forwardingShown !== null;

  useEffect(() => {
    setHeld((current) => holdNotices(current, fresh, now, engaged));
  }, [fresh, now, engaged]);

  // Leaving the window blurs with no related target while focus stays put.
  const onBlur = (event: FocusEvent<HTMLOListElement>) => {
    const board = event.currentTarget;
    if (board.contains(event.relatedTarget as Node | null)) return;
    if (board.contains(document.activeElement)) return;
    setFocusInside(false);
  };

  return (
    <div className={styles.noticeboard}>
      <div className={styles.agendaHead}>
        <h3 className={styles.concernsTitle}>{t.noticeTitle}</h3>
        <p className={styles.deck}>{t.noticeDeck}</p>
      </div>
      {held.length === 0 ? (
        <p className={styles.notice}>{t.empty}</p>
      ) : (
        <ol
          className={styles.notices}
          style={{ '--notice-columns': CIVIC_VOTES.noticeboard.columns } as CSSProperties}
          onPointerEnter={() => setPointerInside(true)}
          onPointerLeave={() => setPointerInside(false)}
          onFocus={() => setFocusInside(true)}
          onBlur={onBlur}
        >
          {held.map((ballot) => (
            <Notice
              key={ballot.vote.id}
              {...props}
              ballot={ballot}
              forwardOpen={forwardingShown === ballot.vote.id}
              onForwardOpenChange={(open) => setForwarding(open ? ballot.vote.id : null)}
              say={say}
            />
          ))}
        </ol>
      )}
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status.text}
        {status.seq % 2 === 1 ? ' ' : ''}
      </p>
      <a className={styles.chapterMore} href={queueHref}>
        {t.toQueue}
        <span aria-hidden="true">{locale === 'he' ? ' ←' : ' →'}</span>
      </a>
    </div>
  );
}
