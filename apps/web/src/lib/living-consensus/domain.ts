/**
 * Living Consensus - the civic scene model.
 *
 * The canvas never reads database rows. It reads `SceneVote`, the smallest
 * description of an open topic the scene needs, and derives everything else
 * here, in pure functions. `SceneVote` deliberately carries no ballot data:
 * which option leads, option labels and per-kind reactions never enter the
 * scene, so no visual quantity can depend on them (see the neutrality test).
 */

import type { CivicCategory } from '@sync/shared';

/** One open topic, as far as the scene is concerned. */
export interface SceneVote {
  readonly id: string;
  readonly title: string;
  /** The municipality the topic is addressed to (Hebrew name, the ledger key). */
  readonly municipality: string;
  /** Pipeline classification; null when the topic was published unclassified. */
  readonly category: CivicCategory | null;
  /** `hotnessOf` of the topic's source engagement, 0-100 - the desk's heat. */
  readonly heat: number;
  /** Residents who took part. Displayed, not weighted. */
  readonly participants: number;
  /** ISO timestamp the ballot closes. */
  readonly endDate: string;
}

/**
 * The group a topic renders in. `uncategorised` is its own group, never folded
 * into the real `other` category: "the pipeline said other" and "the pipeline
 * said nothing" are different facts.
 */
export type ClusterKey = CivicCategory | 'uncategorised';

export interface CivicScope {
  readonly kind: 'municipality';
  /** Ledger key - the Hebrew municipality name. */
  readonly id: string;
  readonly openCount: number;
}

export interface CivicCluster {
  readonly key: ClusterKey;
  /** Every open topic in the group, in desk order (heat, then closing date, then id). */
  readonly votes: readonly SceneVote[];
  readonly openCount: number;
  /** Bounded 0-1 size, absolute in `openCount` - see `metrics.logScale`. */
  readonly size: number;
}

export interface CivicSceneState {
  readonly scope: CivicScope;
  /** Groups drawn as regions, in cluster order. */
  readonly clusters: readonly CivicCluster[];
  /**
   * Groups that did not fit the field. Never dropped: the overflow region
   * lists every one of them and every topic inside.
   */
  readonly overflow: readonly CivicCluster[];
  /**
   * Topology fingerprint: changes when a topic joins or leaves the scope or
   * moves group, not when heat or participation move. Layout is cached on it.
   */
  readonly topology: string;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export type Direction = 'rtl' | 'ltr';

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface PositionedCluster {
  readonly key: ClusterKey | 'overflow';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Stable angle the group is anchored to, radians. */
  readonly anchor: number;
  /** The region plus its label - what the separation pass keeps apart. */
  readonly bounds: Box;
}

export interface SceneLayout {
  readonly viewport: Viewport;
  readonly direction: Direction;
  readonly clusters: readonly PositionedCluster[];
  /** `layoutScene` fell back to the stable grid. */
  readonly fallback: boolean;
}

/** Why a region looks the way it does - the debug inspector's content. */
export interface VisualExplanation {
  readonly key: ClusterKey | 'overflow';
  readonly sizeReason: string;
  readonly orderReason: string;
  readonly positionReason: string;
}
