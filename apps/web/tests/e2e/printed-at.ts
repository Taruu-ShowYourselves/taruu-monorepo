import {
  appearancesOf,
  ORDER_PARAM,
  PAGE_PATHS,
  RUNNING_ORDERS,
  type HomePiece,
  type RunningOrderPage,
} from '@sync/civic/press/home-running-order';

/** Every page that prints the home, the home first. */
export const PAGES = Object.keys(RUNNING_ORDERS) as RunningOrderPage[];

/** Where a piece is checked: the first page that prints it, and its place there counted from 0. */
export interface PrintedAt {
  readonly route: string;
  readonly index: number;
}

/**
 * Where `piece` prints: the first page whose running order holds it, or,
 * when none does, the composer's preview of it alone.
 */
export const printedAt = (piece: HomePiece): PrintedAt => {
  const [first] = appearancesOf(piece, PAGES);
  return first === undefined
    ? { route: `/compose/preview?${ORDER_PARAM}=${piece}`, index: 0 }
    : { route: PAGE_PATHS[first.page], index: first.position - 1 };
};
