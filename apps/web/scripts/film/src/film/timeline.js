// @ts-check
/**
 * The cut: one table of shots, laid end to end. Captions and flash cuts are
 * declared against a shot and its local frames, so retiming a shot moves
 * everything that rides on it.
 */

/** @typedef {'brand' | 'search' | 'desk' | 'vote' | 'ballot' | 'mandate' | 'roster' | 'outro'} ShotId */

/** @type {{ id: ShotId, duration: number }[]} */
const CUT = [
  { id: 'brand', duration: 84 }, //    the wordmark letterpressed, then a one-second rest
  { id: 'search', duration: 111 }, //  the local desks: type the town, pick it
  { id: 'desk', duration: 200 }, //    the town's table; one topic lifts, step one beside it
  { id: 'vote', duration: 50 }, //     title card: step two
  { id: 'ballot', duration: 110 }, //  the bill's ballot: its options stack in
  { id: 'mandate', duration: 50 }, //  title card: step four
  { id: 'roster', duration: 115 }, //  the Knesset roster embeds, member by member
  { id: 'outro', duration: 150 }, //   group photo, wordmark, a one-second rest
];

/** @type {Record<ShotId, { from: number, duration: number }>} */
export const SHOTS = /** @type {any} */ (
  Object.fromEntries(
    CUT.reduce(
      (acc, s) => {
        const from = acc.length ? acc[acc.length - 1][1].from + acc[acc.length - 1][1].duration : 0;
        acc.push([s.id, { from, duration: s.duration }]);
        return acc;
      },
      /** @type {[ShotId, { from: number, duration: number }][]} */ ([]),
    ),
  )
);

export const FILM = {
  fps: 30,
  width: 1920,
  height: 1080,
  total: CUT.reduce((sum, s) => sum + s.duration, 0),
};

/** Narration over the live shots: [shot, local from, local to]. The outro stays clean. */
export const CAPTION_CUES = /** @type {const} */ ([
  ['search', 14, 82],
  ['desk', 18, 92],
  ['ballot', 40, 104],
  ['roster', 12, 108],
]);

/** Paper flashes straddle the hard cuts into these shots (from − 5, ten frames). */
export const FLASH_INTO = /** @type {ShotId[]} */ (['desk', 'ballot', 'roster']);
