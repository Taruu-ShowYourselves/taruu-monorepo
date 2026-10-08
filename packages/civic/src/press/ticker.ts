/**
 * The chrome's ticker (docs/SITE_BENTO_LIVE.md §3): the lines it runs, built
 * from one ledger reading and nothing else. The ballot box as the reading
 * finds it, the week's topics and towns, the closed record and the groups
 * watched, with the newest topics heard set between them.
 */

import type { Locale } from '../i18n/config';
import { countOf } from '../living-consensus/civic-format';
import type { Ledger } from '../living-consensus/ledger';
import { LEDGER } from '../living-consensus/params';
import { LEDGER_COPY } from './Ledger.copy';

export function tickerLinesOf(ledger: Ledger, locale: Locale): readonly string[] {
  const t = LEDGER_COPY[locale];
  const { readout } = ledger;
  const figure = (value: number, label: string) => `${countOf(value, locale).text} ${label}`;
  const figures = [
    t.ticker.open(countOf(readout.votesOpen, locale)),
    figure(readout.heardWeek, t.readout.heardWeek),
    figure(readout.townsWeek, t.readout.townsWeek),
    t.closed(countOf(readout.votesClosed, locale)),
    figure(readout.sourcesWatched, t.readout.sourcesWatched),
  ];
  const heard = ledger.dispatch
    .slice(0, LEDGER.tickerHeard)
    .map((topic) => t.ticker.heardIn(topic.town, topic.title));
  return figures.flatMap((line, index) => {
    const topic = heard[index];
    return topic === undefined ? [line] : [line, topic];
  });
}
