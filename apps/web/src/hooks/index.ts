export { useReducedMotion, getMotionProps } from './useReducedMotion';
export { useLockPageScroll } from './useLockPageScroll';
// useLiveTallies is deliberately NOT re-exported here. Its module pulls in
// @/lib/supabase/client, whose module-scope side effects drag all of
// @supabase/supabase-js (~61KB gz) into every consumer of this barrel - which
// includes the homepage components. Import it directly from
// '@/hooks/useLiveTallies' instead.
export type { LiveTallies, TallyStatus } from './useLiveTallies';
export { useVotingGate } from './useVotingGate';
export type { VoterGateStatus } from './useVotingGate';
