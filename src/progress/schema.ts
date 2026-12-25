import type { BenchState } from '../core';
import type { Lang, NodeId, PuzzleRef } from '../content';

export type NodeStatus = 'locked' | 'available' | 'in-progress' | 'completed';

export interface NodeProgress {
  // Fixed when the stop is first entered; language switches and map visits keep it.
  readonly ref: PuzzleRef;
  // The stable state after the last committed command; null until the child acts.
  readonly work: BenchState | null;
}

export interface ProgressState {
  readonly schemaVersion: 1;
  readonly contentVersion: number;
  // Device-level, handed in once at creation.
  readonly seed: number;
  readonly language: Lang;
  readonly completedNodeIds: ReadonlySet<NodeId>;
  // Her place on the map: the last stop she went to that was still to play, or the
  // one a parent picked (startAt). Which stops move it: reducer.ts goTo.
  readonly current: NodeId | null;
  // A parent has just picked `current` (startAt): the map rests on it even when
  // its holiday island is finished (defaultCurrent). In memory only, never written
  // to the archive. Going there for the first time, playing it again or finishing
  // it drops it, and so does her place moving to another stop (reducer.ts goTo);
  // a finished stop, looked at or played again, does not.
  readonly chosen?: true;
  // Only stops that were entered at least once.
  readonly nodes: ReadonlyMap<NodeId, NodeProgress>;
  // The album (2026-10-15 review Q): each stop's mat as the child last had it
  // right (on a stop in steps, the last step). Mistakes, undo, "play again",
  // a new variant and content upgrades never clear it; a new right answer
  // replaces it; only resetting the progress empties it. History, not play
  // state: a snapshot carries its own mat size, colours and partners and is
  // drawn on its own, never checked against the stop's current material.
  readonly album: ReadonlyMap<NodeId, BenchState>;
  // Free play (2026-10-15 review O): the sandbox mat as the child left it, null
  // until they first move something there. Not a stop: it never counts as a
  // completion, never unlocks anything and never moves `current`. Always the
  // fixed sandbox material (content/sandbox.ts); only resetting the progress clears it.
  readonly sandbox: BenchState | null;
  // Music Island (Phase 25a, PRD §9.3): on a stop whose tune saves its
  // progress (`resume`: ★12, n15, n16, ★17), how many phrases the child has
  // played through, 1 ≤ k < phrases, so leaving and coming back carries on
  // from the next phrase. Absent when nothing is saved (an archive from before
  // has none, D-047's optional top-level field). Finishing the tune or "play
  // again" clears its entry.
  readonly melody?: ReadonlyMap<NodeId, number>;
}

// Same shape as AsyncStorage, so `screens` can hand the real one straight in.
export interface ProgressStorage {
  readonly getItem: (key: string) => Promise<string | null>;
  readonly setItem: (key: string, value: string) => Promise<void>;
  readonly removeItem: (key: string) => Promise<void>;
}

export type ProgressReject = 'locked' | 'not-entered' | 'not-matched' | 'not-completed' | 'unknown-node';

export type ProgressResult<T> = { ok: true; value: T } | { ok: false; reason: ProgressReject };

export function reject<T>(reason: ProgressReject): ProgressResult<T> {
  return { ok: false, reason };
}
