/** How a registration's town was settled (`pilot_registrations.resolution`). */
export type PilotResolution = 'manual' | 'profile' | 'none';

export interface PilotResidence {
  /** The town the registration is for, or null when none was confirmed. */
  readonly resolved: string | null;
  readonly resolution: PilotResolution;
  /** A confirmed town that differs from where the position suggested. */
  readonly mismatch: boolean;
}

/**
 * Pure rule (docs/SITE_BENTO_LIVE.md §3.1): a registration's town is the one
 * the reader confirmed, else the one on their profile. A position is
 * evidence beside it, never the answer: nearest-point matching is a
 * suggestion the reader confirms, not proof of residence.
 */
export function resolvePilotResidence(
  confirmed: string | null,
  suggested: string | null,
  profile: string | null
): PilotResidence {
  const resolved = confirmed ?? profile;
  return {
    resolved,
    resolution: confirmed ? 'manual' : profile ? 'profile' : 'none',
    mismatch: Boolean(confirmed && suggested) && confirmed !== suggested,
  };
}
