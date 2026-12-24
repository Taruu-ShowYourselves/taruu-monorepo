'use client';

/**
 * "Who represents you?" as the reader works it (docs/HOME_CANVAS_BUILD.md §4.5; canvas board
 * `Profiles`): the tabs and the search, the chamber by faction beside the factions that filter it
 * and the members, the rows with their score dials, "show all", the hint that explains the dial,
 * the house's page and the source line. The reads are the server's; this island only filters the
 * model it is handed, so it holds no figure of its own. The layout is the container's
 * (PeopleBoard.module.css): the markup is the same at every width.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import { hemicycle } from '@sync/civic/living-consensus/chamber';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { PEOPLE_COPY, type PeopleCopy, type PeopleTab } from '@sync/civic/press/People.copy';
import { ScoreText } from '@/components/uikit/score-text';
import { localeDirections, navHref, type Locale } from '@/lib/i18n';
import type { AuthoritiesTab, MembersTab, PersonRow } from './people-model';
import {
  ALL,
  anyScored,
  beyondNarrow,
  DIAL,
  DIAL_TRACK,
  dialArcOf,
  FIRST,
  dialBandOf,
  dotStateOf,
  membersOf,
  sameFilter,
  seatStateOf,
  visibleOf,
  type FactionFilter,
} from './people-view';
import styles from './PeopleBoard.module.css';

interface PeopleBoardProps {
  readonly locale: Locale;
  /** Null when the roster read failed: the tab does not print. */
  readonly members: MembersTab | null;
  /** Null when the authorities read failed: the tab does not print. */
  readonly authorities: AuthoritiesTab | null;
}

type TipId = 'chamber' | 'dial';

export function PeopleBoard({ locale, members, authorities }: PeopleBoardProps) {
  const copy = PEOPLE_COPY[locale];
  const tabs = (['members', 'authorities'] as const).filter((tab) =>
    tab === 'members' ? members !== null : authorities !== null
  );
  const [tab, setTab] = useState<PeopleTab>(tabs[0] ?? 'members');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FactionFilter>(ALL);
  const [expanded, setExpanded] = useState(false);
  const [tip, setTip] = useState<TipId | null>(null);

  const pickTab = (next: string) => {
    setTab(next === 'authorities' ? 'authorities' : 'members');
    setQuery('');
    setExpanded(false);
    setTip(null);
  };
  const pickFaction = (next: FactionFilter) => {
    setFilter(next);
    setExpanded(false);
  };
  const toggleTip = (id: TipId) => setTip((open) => (open === id ? null : id));

  const counts: Readonly<Record<PeopleTab, number>> = {
    members: members?.seated.length ?? 0,
    authorities: authorities?.rows.length ?? 0,
  };

  const panel = (which: PeopleTab): ReactNode =>
    which === 'members' && members ? (
      <MembersPanel
        tab={members}
        copy={copy}
        locale={locale}
        query={query}
        filter={filter}
        expanded={expanded}
        tip={tip}
        onFaction={pickFaction}
        onExpand={() => setExpanded(true)}
        onTip={toggleTip}
      />
    ) : which === 'authorities' && authorities ? (
      <RowsBlock
        kind="authorities"
        all={authorities.rows}
        rows={authorities.rows}
        copy={copy}
        locale={locale}
        query={query}
        expanded={expanded}
        onExpand={() => setExpanded(true)}
      />
    ) : null;

  const search = (
    <label className={styles.search}>
      <SearchGlyph />
      <input
        className={styles.searchField}
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setExpanded(false);
        }}
        placeholder={copy.search[tab]}
        aria-label={copy.search[tab]}
        enterKeyHint="search"
      />
    </label>
  );

  if (tabs.length < 2) {
    return (
      <div className={styles.board}>
        <div className={styles.bar}>{search}</div>
        {panel(tab)}
      </div>
    );
  }

  return (
    <Tabs.Root
      className={styles.board}
      value={tab}
      onValueChange={pickTab}
      dir={localeDirections[locale]}
    >
      <div className={styles.bar}>
        <Tabs.List className={styles.tabs} aria-label={copy.tabsLabel}>
          {tabs.map((id) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className={styles.tab}
              aria-label={copy.labelWithCount(copy.tabs[id], countOf(counts[id], locale))}
            >
              {copy.tabs[id]}
              <span className={styles.tabCount}>{countOf(counts[id], locale).text}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {search}
      </div>
      {tabs.map((id) => (
        <Tabs.Content key={id} value={id} className={styles.panel}>
          {panel(id)}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

/* ---- the members ---------------------------------------------------------- */

interface MembersPanelProps {
  readonly tab: MembersTab;
  readonly copy: PeopleCopy;
  readonly locale: Locale;
  readonly query: string;
  readonly filter: FactionFilter;
  readonly expanded: boolean;
  readonly tip: TipId | null;
  readonly onFaction: (filter: FactionFilter) => void;
  readonly onExpand: () => void;
  readonly onTip: (id: TipId) => void;
}

function MembersPanel({
  tab,
  copy,
  locale,
  query,
  filter,
  expanded,
  tip,
  onFaction,
  onExpand,
  onTip,
}: MembersPanelProps) {
  const roster = [...tab.seated, ...tab.unseated];
  if (roster.length === 0) return <p className={styles.note}>{copy.empty.members}</p>;
  const hint = copy.dialHint(countOf(tab.attendanceOnly, locale), countOf(roster.length, locale));
  return (
    <>
      <div className={styles.split}>
        <Chamber tab={tab} copy={copy} locale={locale} filter={filter} tip={tip} onTip={onTip} />
        <FactionList tab={tab} copy={copy} locale={locale} filter={filter} onFaction={onFaction} />
      </div>
      <RowsBlock
        kind="members"
        all={roster}
        rows={membersOf(tab, filter, query)}
        copy={copy}
        locale={locale}
        query={query}
        expanded={expanded}
        onExpand={onExpand}
        hint={
          <Tip
            id="dial"
            open={tip === 'dial'}
            onToggle={onTip}
            label={copy.dialHintLabel}
            text={hint}
            glyph={<DialGlyph />}
          />
        }
        hintBelow={<Disclosure label={copy.dialHintLabel} text={hint} glyph={<DialGlyph />} />}
      />
      <div className={styles.house}>
        <div className={styles.houseWords}>
          <p className={styles.houseTitle}>{copy.house.title}</p>
          <p className={styles.houseText}>{copy.house.text}</p>
        </div>
        <Link className={styles.houseCta} href={navHref(locale, 'government')} prefetch={false}>
          {copy.house.cta}
          <ArrowGlyph />
        </Link>
      </div>
      {tab.sources.length > 0 && tab.asOf !== null ? (
        <p className={styles.source}>
          {copy.sourceAsOf(tab.asOf)}{' '}
          {tab.sources.map((source) => (
            <a
              key={source.url}
              className={styles.sourceLink}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {source.name}
            </a>
          ))}
        </p>
      ) : null}
    </>
  );
}

/** Four places: a ten-thousandth of the drawing, where server and browser trig agree. */
const at = (value: number): number => Math.round(value * 1e4) / 1e4;
const PAD = 0.04;

function Chamber({
  tab,
  copy,
  locale,
  filter,
  tip,
  onTip,
}: Pick<MembersPanelProps, 'tab' | 'copy' | 'locale' | 'filter' | 'tip' | 'onTip'>) {
  const layout = useMemo(() => hemicycle(tab.seats), [tab.seats]);
  const flip = localeDirections[locale] === 'rtl' ? 1 : -1;
  const term = tab.term === null ? null : countOf(tab.term, locale);
  const faction = filter.kind === 'faction' ? tab.factions.find((f) => f.key === filter.key) : null;
  const [figure, label] =
    filter.kind === 'unseated'
      ? [tab.unseated.length, copy.seatsUnseated]
      : faction
        ? [faction.seats, copy.seatsOfFaction(faction.name)]
        : [tab.seats, copy.seatsOfHouse(term)];
  const shown = countOf(figure, locale);
  return (
    <figure className={styles.chamber} aria-label={copy.chamberLabel(term)}>
      <svg
        className={styles.hemicycle}
        viewBox={`${-1 - PAD} ${-1 - PAD} ${2 + 2 * PAD} ${1 + 2 * PAD}`}
        role="img"
        aria-label={copy.chamberAria(shown, label)}
      >
        {layout.seats.map((seat, index) => {
          const owner = tab.owners[index] ?? null;
          return (
            <circle
              key={`${seat.row}-${seat.angle}`}
              className={styles.seat}
              data-state={seatStateOf(owner, filter, tab)}
              cx={at(seat.x * flip) || 0}
              cy={at(-seat.y)}
              r={at(layout.dot)}
            />
          );
        })}
      </svg>
      <figcaption className={styles.chamberCaption}>
        <bdi className={styles.chamberFigure}>{shown.text}</bdi>
        <span className={styles.chamberLabel}>{label}</span>
        <Tip
          id="chamber"
          open={tip === 'chamber'}
          onToggle={onTip}
          label={copy.chamberHintLabel}
          text={copy.chamberHint(countOf(tab.seats, locale))}
        />
      </figcaption>
    </figure>
  );
}

function FactionList({
  tab,
  copy,
  locale,
  filter,
  onFaction,
}: Pick<MembersPanelProps, 'tab' | 'copy' | 'locale' | 'filter' | 'onFaction'>) {
  const entries: readonly {
    readonly filter: FactionFilter;
    readonly name: string;
    readonly count: number;
  }[] = [
    { filter: ALL, name: copy.allFactions, count: tab.seated.length },
    ...tab.factions.map((faction) => ({
      filter: { kind: 'faction', key: faction.key } as const,
      name: faction.name,
      count: faction.seats,
    })),
    ...(tab.unseated.length > 0
      ? [{ filter: { kind: 'unseated' } as const, name: copy.unseated, count: tab.unseated.length }]
      : []),
  ];
  return (
    <div className={styles.factions} role="group" aria-label={copy.factionsLabel}>
      {entries.map((entry) => {
        const on = sameFilter(entry.filter, filter);
        return (
          <button
            key={entry.filter.kind === 'faction' ? `f-${entry.filter.key}` : entry.filter.kind}
            type="button"
            className={styles.faction}
            aria-pressed={on}
            data-mark={dotStateOf(entry.filter, filter)}
            aria-label={copy.labelWithCount(entry.name, countOf(entry.count, locale))}
            onClick={() => onFaction(entry.filter)}
          >
            <span className={styles.factionDot} aria-hidden="true" />
            <span className={styles.factionName}>{entry.name}</span>
            <bdi className={styles.factionCount}>{countOf(entry.count, locale).text}</bdi>
          </button>
        );
      })}
    </div>
  );
}

/* ---- the rows --------------------------------------------------------------- */

interface RowsBlockProps {
  readonly kind: PeopleTab;
  /** The tab's whole read: whether any row is scored is decided over it. */
  readonly all: readonly PersonRow[];
  /** The rows the filter leaves, before the search. */
  readonly rows: readonly PersonRow[];
  readonly copy: PeopleCopy;
  readonly locale: Locale;
  readonly query: string;
  readonly expanded: boolean;
  readonly onExpand: () => void;
  /** Beside the count on a wide board; under the rows on a narrow one. */
  readonly hint?: ReactNode;
  readonly hintBelow?: ReactNode;
}

function RowsBlock({
  kind,
  all,
  rows,
  copy,
  locale,
  query,
  expanded,
  onExpand,
  hint,
  hintBelow,
}: RowsBlockProps) {
  const list = useRef<HTMLUListElement>(null);
  /** The first row "show all" reveals: focus goes there, not to the page. */
  const revealFrom = useRef<number | null>(null);
  useEffect(() => {
    const from = revealFrom.current;
    if (!expanded || from === null) return;
    revealFrom.current = null;
    list.current
      ?.querySelectorAll<HTMLElement>(':scope > li > a, :scope > li > span')
      [from]?.focus();
  }, [expanded]);

  if (all.length === 0) return <p className={styles.note}>{copy.empty[kind]}</p>;
  const scored = anyScored(all);
  const visible = visibleOf(rows, query, expanded);
  const found = countOf(visible.found.length, locale);
  const count = (shown: number) =>
    visible.found.length === 0 ? copy.noneFound : copy.shown(countOf(shown, locale), found);
  const expand = () => {
    const rowsShown = [...(list.current?.children ?? [])].filter(
      (item) => item instanceof HTMLElement && item.offsetParent !== null
    ).length;
    revealFrom.current = rowsShown;
    onExpand();
  };
  return (
    <div className={styles.rowsBlock}>
      <div className={styles.countBar}>
        <p className={styles.count} aria-live="polite">
          <span data-width="wide">{count(visible.shown.length)}</span>
          <span data-width="narrow">
            {count(expanded ? visible.shown.length : Math.min(visible.found.length, FIRST.narrow))}
          </span>
          {scored ? null : <span className={styles.countNote}>{copy.noneScored[kind]}</span>}
        </p>
        {hint && scored ? <div data-width="wide">{hint}</div> : null}
      </div>
      <ul ref={list} className={styles.rows} data-dials={scored ? '' : undefined}>
        {visible.shown.map((row, index) => (
          <li
            key={row.key}
            className={styles.row}
            data-beyond-narrow={beyondNarrow(index, expanded) ? '' : undefined}
          >
            <RowLink row={row} copy={copy} dial={scored} />
          </li>
        ))}
      </ul>
      {visible.moreNarrow ? (
        <button
          type="button"
          className={styles.more}
          data-wide-complete={visible.moreWide ? undefined : ''}
          onClick={expand}
        >
          {copy.showAll(found)}
        </button>
      ) : null}
      {hintBelow && scored ? <div data-width="narrow">{hintBelow}</div> : null}
    </div>
  );
}

/**
 * One row: the name first, so a screen reader says who before the score (the dial stands at
 * the reading side's start by its grid place, not its order).
 */
function RowLink({
  row,
  copy,
  dial,
}: {
  readonly row: PersonRow;
  readonly copy: PeopleCopy;
  readonly dial: boolean;
}) {
  const body = (
    <>
      <span className={styles.rowWords}>
        <span className={styles.rowName}>{row.name}</span>
        {row.line ? <span className={styles.rowLine}>{row.line}</span> : null}
      </span>
      {dial ? <Dial score={row.score} copy={copy} /> : null}
      {row.href ? <ChevronGlyph /> : null}
    </>
  );
  return row.href ? (
    <Link className={styles.rowLink} href={row.href} prefetch={false}>
      {body}
    </Link>
  ) : (
    <span className={styles.rowLink} tabIndex={-1}>
      {body}
    </span>
  );
}

/** The score as a small dial: the half circle from -100 to +100, its arc from 0 to the score. */
function Dial({ score, copy }: { readonly score: number | null; readonly copy: PeopleCopy }) {
  const arc = dialArcOf(score);
  return (
    <span
      className={styles.dial}
      data-band={dialBandOf(score)}
      role="img"
      aria-label={
        score === null ? copy.dialUnmeasuredAria : copy.dialAria(`${score > 0 ? '+' : ''}${score}`)
      }
    >
      <svg
        className={styles.dialDrawing}
        viewBox={`0 0 ${DIAL.width} ${DIAL.height}`}
        aria-hidden="true"
      >
        <path className={styles.dialTrack} d={DIAL_TRACK} />
        {arc ? <path className={styles.dialArc} d={arc} /> : null}
        <line
          className={styles.dialTick}
          x1={DIAL.cx}
          x2={DIAL.cx}
          y1={DIAL.tick[0]}
          y2={DIAL.tick[1]}
        />
      </svg>
      <span className={styles.dialFigure} aria-hidden="true">
        {score === null ? copy.dialUnmeasured : <ScoreText score={score} />}
      </span>
    </span>
  );
}

/* ---- hints -------------------------------------------------------------- */

/**
 * A tip: a button that opens its words under it. A press opens and closes it, so a touch screen
 * reaches it; where the pointer hovers it also shows on hover. Escape dismisses it however it
 * was shown, and it closes when focus leaves it (WCAG 1.4.13). The words describe the button
 * either way.
 */
function Tip({
  id,
  open,
  onToggle,
  label,
  text,
  glyph,
}: {
  readonly id: TipId;
  readonly open: boolean;
  readonly onToggle: (id: TipId) => void;
  readonly label: string;
  readonly text: string;
  readonly glyph?: ReactNode;
}) {
  const body = useId();
  const [hushed, setHushed] = useState(false);
  return (
    <span
      className={styles.tip}
      data-labelled={glyph ? '' : undefined}
      data-hushed={hushed ? '' : undefined}
      onPointerLeave={() => setHushed(false)}
    >
      <button
        type="button"
        className={styles.tipButton}
        aria-expanded={open}
        aria-describedby={body}
        aria-label={glyph ? undefined : label}
        onClick={() => {
          setHushed(false);
          onToggle(id);
        }}
        onBlur={() => {
          setHushed(false);
          if (open) onToggle(id);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          if (open) onToggle(id);
          setHushed(true);
        }}
      >
        {glyph}
        {glyph ? <span>{label}</span> : null}
        <InfoGlyph />
      </button>
      <span id={body} className={styles.tipBody} role="note">
        {text}
      </span>
    </span>
  );
}

/** A hint as a row that opens: the narrow board's form of a tip. */
function Disclosure({
  label,
  text,
  glyph,
}: {
  readonly label: string;
  readonly text: string;
  readonly glyph: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const body = useId();
  return (
    <div className={styles.disclosure}>
      <button
        type="button"
        className={styles.disclosureButton}
        aria-expanded={open}
        aria-controls={body}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.disclosureGlyph} aria-hidden="true">
          {glyph}
        </span>
        <span>{label}</span>
        <ChevronGlyph turn />
      </button>
      <p id={body} className={styles.disclosureBody} hidden={!open}>
        {text}
      </p>
    </div>
  );
}

/* ---- glyphs ------------------------------------------------------------- */

function SearchGlyph() {
  return (
    <svg className={styles.searchGlyph} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </svg>
  );
}

function InfoGlyph() {
  return (
    <svg className={styles.glyph} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

function DialGlyph() {
  return (
    <svg
      className={styles.dialGlyph}
      viewBox={`0 0 ${DIAL.width} ${DIAL.height}`}
      aria-hidden="true"
    >
      <path d={DIAL_TRACK} />
    </svg>
  );
}

/** Onward: toward the reading side's end. With `turn`, a disclosure's open mark. */
function ChevronGlyph({ turn = false }: { readonly turn?: boolean }) {
  return (
    <svg
      className={turn ? styles.disclosureChevron : styles.chevron}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={turn ? 'M6 9l6 6 6-6' : 'M15 6l-6 6 6 6'} />
    </svg>
  );
}

function ArrowGlyph() {
  return (
    <svg className={styles.arrow} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}
