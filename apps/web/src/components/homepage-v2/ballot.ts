/**
 * The two sides of a ballot, and what a tap on each one casts.
 *
 * Boundary-free on purpose: the door is a client component and this is the
 * one decision inside it worth reasoning about without a DOM. Getting it
 * wrong does not look broken - it quietly casts the opposite of what the
 * reader pressed.
 *
 * The regexes mirror `standingOf` on the desk (DeskTopicRow). They are copied
 * rather than imported because that module is a 900-line client component and
 * this variant is meant to be deletable without touching the control; if the
 * ballot vocabulary ever changes, both have to change together.
 */

const FOR_TEXT = /^(בעד|for)$/i;
const AGAINST_TEXT = /^(נגד|against)$/i;
const ABSTAIN_TEXT = /^(נמנע|abstain)$/i;

export interface DoorOption {
  id: string;
  text: string;
  votes: number;
}

/**
 * Which arena a question belongs to.
 *
 * The door carries both. An earlier build filtered the national ones out on
 * the grounds that "your town, right now" was the claim - which quietly threw
 * away half of what the platform is for, and left a reader with no way to
 * learn that the Knesset stream exists at all.
 */
export type DoorArena = 'local' | 'knesset';

export interface DoorTopic {
  id: string;
  title: string;
  municipality: string;
  arena: DoorArena;
  participantCount: number;
  options: DoorOption[];
}

export interface DoorSides {
  for: DoorOption | null;
  against: DoorOption | null;
  /** Ballots cast across every option, abstentions included. */
  total: number;
  /** Share of the two named sides, rounded, 0 when nothing has been cast. */
  forPct: number;
  againstPct: number;
}

/**
 * Resolve the two sides of a topic.
 *
 * Named options win; a ballot that phrases its sides in its own words falls
 * back to first-and-second declared order, which is how the desk reads them
 * too. Abstentions count toward the total but are never a side - the door
 * offers a position, and "no position" is leaving the page.
 */
export function sidesOf(options: DoorOption[]): DoorSides {
  const named = (re: RegExp) => options.find((o) => re.test(o.text.trim())) ?? null;
  const unnamed = options.filter(
    (o) => !FOR_TEXT.test(o.text.trim()) && !AGAINST_TEXT.test(o.text.trim())
  );

  const forOption = named(FOR_TEXT) ?? unnamed[0] ?? null;
  const againstOption = named(AGAINST_TEXT) ?? unnamed[1] ?? null;

  const total = options.reduce((sum, o) => sum + o.votes, 0);
  const pct = (o: DoorOption | null) =>
    total > 0 && o ? Math.round((o.votes / total) * 100) : 0;

  return {
    for: forOption,
    against: againstOption,
    total,
    forPct: pct(forOption),
    againstPct: pct(againstOption),
  };
}

/** A topic can stand at the door only if both sides resolve to real options. */
export function isDoorReady(topic: DoorTopic): boolean {
  const sides = sidesOf(topic.options);
  return Boolean(sides.for && sides.against && sides.for.id !== sides.against.id);
}

/**
 * Order the door's queue: contested and already-moving first, one town before
 * any town repeats.
 *
 * Three keys, in this order, and the first one is the one that matters.
 *
 * A topic nobody has voted on yet has no standing to show - the bar prints
 * empty and the turnout line reads "be the first". That is an honest state
 * and the door keeps it, but it is the wrong thing to lead with: the reader
 * arrives with no evidence that anyone else is here, which is the single
 * strongest thing the door has to offer. So a ballot with any votes on it
 * outranks every untouched one.
 *
 * Within the ones that are moving, closest-to-even wins: that is the topic
 * where one more ballot actually changes the answer. Turnout breaks the tie,
 * so a 50/50 split of six does not outrank a 51/49 split of six hundred.
 */
export function orderForDoor(topics: DoorTopic[]): DoorTopic[] {
  const scored = topics.filter(isDoorReady).map((topic) => {
    const sides = sidesOf(topic.options);
    return {
      topic,
      live: sides.total > 0,
      /** 0 = dead even, 100 = unanimous. Only meaningful once `live`. */
      spread: Math.abs(sides.forPct - sides.againstPct),
      turnout: topic.participantCount,
    };
  });

  scored.sort(
    (a, b) =>
      Number(b.live) - Number(a.live) ||
      a.spread - b.spread ||
      b.turnout - a.turnout
  );

  const seen = new Set<string>();
  const lead: DoorTopic[] = [];
  const rest: DoorTopic[] = [];
  for (const { topic } of scored) {
    if (seen.has(topic.municipality)) rest.push(topic);
    else {
      seen.add(topic.municipality);
      lead.push(topic);
    }
  }
  return [...lead, ...rest];
}
