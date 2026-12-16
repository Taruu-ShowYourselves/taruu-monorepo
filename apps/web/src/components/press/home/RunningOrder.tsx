import 'server-only';
import type { ReactNode } from 'react';
import type { HomePiece as Piece } from '@sync/civic/press/home-running-order';
import { BentoNotch } from '@/components/press/bento/BentoNotch';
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
import { JoinSheet } from './JoinSheet';
import { NationalBoard } from './NationalBoard';
import { ScoreSheet } from './ScoreSheet';
import { OpeningSpotlight } from './spotlight/OpeningSpotlight';
import { OpeningDesk } from '@/components/home/desk/OpeningDesk';
import { OpeningHero } from '@/components/home/hero/OpeningHero';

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
  'map-desk': ({ locale }) => <IsraelMapDesk locale={locale} />,
  'national-board': ({ locale }) => <NationalBoard locale={locale} />,
  'app-join': ({ locale }) => <AppJoinSheet locale={locale} />,
};

/** One piece, printed as its page prints it. */
export async function HomePiece({ piece, ...props }: PieceProps & { readonly piece: Piece }) {
  return PIECES[piece](props);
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
