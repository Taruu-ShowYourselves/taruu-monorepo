/** A value, or the reasons it could not be made. */
export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

export const map = <T, U, E>(r: Result<T, E>, f: (t: T) => U): Result<U, E> =>
  r.ok ? ok(f(r.value)) : r;

export const chain = <T, U, E>(r: Result<T, E>, f: (t: T) => Result<U, E>): Result<U, E> =>
  r.ok ? f(r.value) : r;

/** All values, or every error collected (not only the first). */
export const all = <T extends Record<string, Result<unknown, string>>>(
  results: T
): Result<
  { [K in keyof T]: T[K] extends Result<infer V, string> ? V : never },
  readonly string[]
> => {
  const errors = Object.values(results).flatMap((r) => (r.ok ? [] : [r.error]));
  if (errors.length > 0) return err(errors);
  const values = Object.fromEntries(
    Object.entries(results).map(([k, r]) => [k, (r as { value: unknown }).value])
  );
  return ok(values as { [K in keyof T]: T[K] extends Result<infer V, string> ? V : never });
};

/** Every value of a list of results, or every error among them. */
export const sequence = <T, E>(
  results: readonly Result<T, E>[]
): Result<readonly T[], readonly E[]> => {
  const errors = results.flatMap((r) => (r.ok ? [] : [r.error]));
  return errors.length > 0 ? err(errors) : ok(results.flatMap((r) => (r.ok ? [r.value] : [])));
};

export const unwrap = <T, E>(r: Result<T, E>, what: string): T => {
  if (r.ok) return r.value;
  const detail = Array.isArray(r.error) ? r.error.join('\n  ') : String(r.error);
  throw new Error(`${what}:\n  ${detail}`);
};
