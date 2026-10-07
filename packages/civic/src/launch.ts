/**
 * The national launch: 04.08.26, midnight Israel time (IDT, UTC+3). A fixed
 * moment, so server and client - and every surface - reach the same verdict,
 * and a server render never flashes the wrong composition.
 */
export const LAUNCH_AT = Date.parse('2026-08-04T00:00:00+03:00');

/** Voting is open nationally at `now`. */
export const hasLaunched = (now: number): boolean => now >= LAUNCH_AT;

/**
 * Words whose tense turns at launch: `live` holds the ones that replace the
 * pre-launch words once voting is open ("the first vote opens on" becomes
 * "voting opened on"). A page reads the record through `wordsAt`, so every
 * surface turns on the same moment as `hasLaunched`.
 */
export type LaunchWords<T extends object> = T & { readonly live?: Partial<T> };

/**
 * The record as it reads at `now`: the pre-launch words, or with `live` laid
 * over them. `live` itself is dropped, so the result is the record alone (a
 * page's metadata, say) and nothing downstream reads both tenses.
 */
export function wordsAt<T extends object>(copy: LaunchWords<T>, now: number): T {
  const { live, ...words } = copy;
  // `words` is `T` without its `live` key; TypeScript cannot narrow an Omit of a generic back to it.
  return (hasLaunched(now) && live ? { ...words, ...live } : words) as T;
}
