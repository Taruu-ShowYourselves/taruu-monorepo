import 'server-only';
import { Suspense, type ReactNode } from 'react';
import { COMPOSE_COPY } from '@sync/civic/press/Compose.copy';
import type { HomePiece as Piece } from '@sync/civic/press/home-running-order';
import { BentoNotch } from '@/components/press/bento/BentoNotch';
import { Sheet, type Composition } from '@/components/press/bento/Sheet';
import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import { IsraelMapDesk } from '@/components/press/sections/IsraelMapDesk';
import type { Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';
import { boothVotes } from '@/server/read/booth';
import { mapReadings } from '@/server/read/map-readings';
import { AppJoinSheet } from './app-join/AppJoinSheet';
import { ConsensusSheet } from './ConsensusSheet';
import { HomeFilm } from './HomeFilm';
import { HomeOpening } from './HomeOpening';
import { HomeThesis } from './HomeThesis';
import { JoinSheet } from './JoinSheet';
import { NationalBoard } from './NationalBoard';
import { ScoreSheet } from './ScoreSheet';
import { OpeningSpotlight } from './spotlight/OpeningSpotlight';
import { ListenBand } from '@/components/home/claims/ListenBand';
import { MajorityBand } from '@/components/home/claims/MajorityBand';
import { ScoreBand } from '@/components/home/claims/ScoreBand';
import { OpeningDesk } from '@/components/home/desk/OpeningDesk';
import { OpeningHero } from '@/components/home/hero/OpeningHero';
import { PeopleSection } from '@/components/home/people/PeopleSection';

interface PieceProps {
  readonly locale: Locale;
  /** The page the consensus desk's links return to; the locale home by default. */
  readonly path?: string;
}

/**
 * Each piece of the home's running order (docs/HOME_COMPOSER.md §2), by id.
 * A piece makes its own reads; they are React-cached, so a page that prints
 * several pieces pays for each read once.
 */
const PIECES: Readonly<Record<Piece, (props: PieceProps) => Promise<ReactNode> | ReactNode>> = {
  'opening-hero': ({ locale }) => <OpeningHero locale={locale} />,
  'opening-desk': ({ locale }) => <OpeningDesk locale={locale} />,
  'opening-spotlight': ({ locale }) => <OpeningSpotlight locale={locale} />,
  'opening-triptych': async ({ locale }) => {
    const [figures, map] = await Promise.all([bentoFigures(), mapReadings()]);
    return <HomeOpening locale={locale} figures={figures} map={map} />;
  },
  'opening-notch': async ({ locale }) => {
    const [figures, booth] = await Promise.all([bentoFigures(), boothVotes()]);
    return <BentoNotch locale={locale} figures={figures} booth={booth.unwrapOr(null)} />;
  },
  film: ({ locale }) => <HomeFilm locale={locale} />,
  'consensus-desk': ({ locale, path }) => <ConsensusSheet locale={locale} path={path} />,
  'locality-desk': ({ locale }) => <LocalityDesk locale={locale} />,
  join: ({ locale }) => <JoinSheet locale={locale} />,
  claim: ({ locale }) => <ScoreSheet locale={locale} />,
  'claim-listen': ({ locale }) => <ListenBand locale={locale} />,
  'claim-majority': ({ locale }) => <MajorityBand locale={locale} />,
  'claim-score': ({ locale }) => <ScoreBand locale={locale} />,
  people: ({ locale }) => <PeopleSection locale={locale} />,
  thesis: ({ locale }) => <HomeThesis locale={locale} />,
  'map-desk': ({ locale }) => <IsraelMapDesk locale={locale} />,
  'national-board': ({ locale }) => <NationalBoard locale={locale} />,
  'app-join': ({ locale }) => <AppJoinSheet locale={locale} />,
};

/**
 * The sheet each piece stands in while its reads are out: its own
 * composition, an opening high, so the page holds its place. The vote desk
 * is no sheet and never waits (it hands its read on in flight), so it has
 * none; nor has the people section, which stands far down the page and prints
 * whole with its board or not at all. The listening and score bands are no
 * sheet but wait on their reads, so they stand in a plain one (docs/HOME_CANVAS_BUILD.md
 * §5). A piece whose reads are all withheld prints nothing, and the page closes over it.
 */
const PENDING: Readonly<Record<Piece, Composition | null>> = {
  'opening-hero': 'solo',
  'opening-desk': null,
  'opening-spotlight': 'spotlight',
  'opening-triptych': 'triptych',
  'opening-notch': 'notch',
  film: 'notch',
  'consensus-desk': 'ribbon',
  'locality-desk': 'split',
  join: 'mosaic',
  claim: 'column',
  'claim-listen': 'solo',
  'claim-majority': null,
  'claim-score': 'solo',
  people: null,
  thesis: null,
  'map-desk': 'notch',
  'national-board': 'board',
  'app-join': 'solo',
};

/** A piece whose reads are still out: its sheet, empty, named and marked busy. */
function PendingPiece({ piece, locale }: { readonly piece: Piece; readonly locale: Locale }) {
  const composition = PENDING[piece];
  if (composition === null) return null;
  return (
    <Sheet
      composition={composition}
      height="opening"
      label={COMPOSE_COPY[locale].pieces[piece]}
      aria-busy="true"
    >
      {null}
    </Sheet>
  );
}

/** A piece's own print, its reads awaited inside the piece's boundary. */
async function PieceBody({ piece, ...props }: PieceProps & { readonly piece: Piece }) {
  return PIECES[piece](props);
}

/**
 * One piece, printed as its page prints it. Each stands in its own Suspense
 * boundary, so no piece's reads hold back the page's first byte or another
 * piece: a stalled read leaves its sheet pending, never the page.
 */
export function HomePiece({ piece, ...props }: PieceProps & { readonly piece: Piece }) {
  return (
    <Suspense fallback={<PendingPiece piece={piece} locale={props.locale} />}>
      <PieceBody piece={piece} {...props} />
    </Suspense>
  );
}

/** A running order: its pieces, in order (`RUNNING_ORDERS`, or a composer's selection). */
export function RunningOrder({
  pieces,
  ...props
}: PieceProps & { readonly pieces: readonly Piece[] }) {
  return (
    <>
      {pieces.map((piece) => (
        <HomePiece key={piece} piece={piece} {...props} />
      ))}
    </>
  );
}
