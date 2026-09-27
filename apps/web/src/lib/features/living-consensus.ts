/**
 * Server-side rollout gate for the Living Consensus canvas.
 *
 * Off by default: the homepage's local panel renders the existing
 * ConsensusDesk until LIVING_CONSENSUS_ENABLED is exactly "true". The page is
 * ISR-cached, so a change takes effect on the next deploy plus at most one
 * revalidation window (docs/LIVING_CONSENSUS_ARCHITECTURE.md §8).
 */
export function isLivingConsensusEnabled(): boolean {
  return process.env.LIVING_CONSENSUS_ENABLED === 'true';
}

/**
 * Its live layer (recent-activity pulses and scene refresh) ships behind its
 * own gate, so the field can roll out static first. Requires the field gate.
 */
export function isLivingConsensusLiveEnabled(): boolean {
  return isLivingConsensusEnabled() && process.env.LIVING_CONSENSUS_LIVE === 'true';
}

/**
 * The diffusion layer's frame service (services/diffusion-renderer), as a
 * WebSocket URL. Unset, the field is procedural only - the shipping baseline.
 * Requires the field gate.
 */
export function livingConsensusDiffusionUrl(): string | null {
  const url = process.env.LIVING_CONSENSUS_DIFFUSION_URL?.trim();
  return isLivingConsensusEnabled() && url && /^wss?:\/\//.test(url) ? url : null;
}
