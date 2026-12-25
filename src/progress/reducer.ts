import type { BenchState, Verdict } from '../core';
import { CHAPTERS } from '../content';
import type { Chapter, Lang, NodeId } from '../content';
import { sameWork } from './codec';
import { reject } from './schema';
import type { NodeProgress, ProgressResult, ProgressState } from './schema';
import { keepsPhrases, withPhrases } from './melody';
import { chapterOf, isUnlocked, mapOrder } from './unlock';

export type ProgressCommand =
  | { readonly type: 'enter'; readonly nodeId: NodeId }
  | { readonly type: 'saveWork'; readonly nodeId: NodeId; readonly work: BenchState }
  // `work`: the right mat itself. Saved as the stop's work and kept as its album
  // picture in the same step, so a solve is one write (2026-10-15 review Q).
  | { readonly type: 'complete'; readonly nodeId: NodeId; readonly verdict: Verdict; readonly work?: BenchState }
  | { readonly type: 'replay'; readonly nodeId: NodeId }
  | { readonly type: 'newVariant'; readonly nodeId: NodeId }
  // Recovery only: forget a stop's ref and work so the next entry starts clean.
  // Completion and the rest of the map are untouched.
  | { readonly type: 'resetNode'; readonly nodeId: NodeId }
  // Parents only (2026-10-15 review M): play starts at this stop. Only `current`
  // moves; nothing counts as finished and the rest of the map unlocks in order.
  | { readonly type: 'startAt'; readonly nodeId: NodeId }
  | { readonly type: 'setLanguage'; readonly language: Lang }
  // Free play (2026-10-15 review O): the sandbox mat after a change. Only the
  // sandbox changes; completions, unlocks and `current` never do.
  | { readonly type: 'saveSandbox'; readonly work: BenchState }
  // Music Island (Phase 25a, PRD §9.3): `phrases` of a stop's tune are played
  // through. Kept only on a stop that saves its progress, 1 ≤ k < its phrases
  // (anything else writes nothing); `complete`, `replay` ("play again") and
  // `resetNode` clear it.
  | { readonly type: 'phraseDone'; readonly nodeId: NodeId; readonly phrases: number };

function known(nodeId: NodeId, chapters: ReadonlyArray<Chapter>): boolean {
  return mapOrder(chapters).some((e) => e.nodeId === nodeId);
}

function withNode(state: ProgressState, nodeId: NodeId, node: NodeProgress): ReadonlyMap<NodeId, NodeProgress> {
  return new Map(state.nodes).set(nodeId, node);
}

// She goes to `nodeId`. A stop still to play takes her place on the map
// (`current`); a finished one is only a visit, opened or played again, and
// leaves it where it was (2026-12-25 review replay-1). A parent's choice of
// where to start has done its work once she is there or her place moves. While
// the stop picked is open only because it was picked (unlock.ts isUnlocked),
// one she has been on before leaves it too, or the pick would lock again; a
// stop she has never been on takes her place all the same.
function goTo(state: ProgressState, nodeId: NodeId, chapters: ReadonlyArray<Chapter>): ProgressState {
  const waits = state.current !== null && !isUnlocked({ ...state, current: null }, state.current, chapters);
  if (state.current !== nodeId && (state.completedNodeIds.has(nodeId) || (waits && state.nodes.has(nodeId)))) {
    return state;
  }
  const { chosen: _chosen, ...rest } = state;
  return { ...rest, current: nodeId };
}

export function reduce(state: ProgressState, cmd: ProgressCommand, chapters: ReadonlyArray<Chapter> = CHAPTERS): ProgressResult<ProgressState> {
  if (cmd.type === 'setLanguage') {
    // Language is the only thing that changes: work, refs and the map stay put (AC-18, AC-42).
    return { ok: true, value: { ...state, language: cmd.language } };
  }
  if (cmd.type === 'saveSandbox') {
    // A mat equal to the saved one (say, a copy read back from storage) writes nothing.
    return { ok: true, value: sameWork(state.sandbox, cmd.work) ? state : { ...state, sandbox: cmd.work } };
  }
  if (!known(cmd.nodeId, chapters)) {
    return reject('unknown-node');
  }
  const existing = state.nodes.get(cmd.nodeId);

  switch (cmd.type) {
    case 'enter': {
      if (!isUnlocked(state, cmd.nodeId, chapters)) {
        return reject('locked');
      }
      if (existing !== undefined) {
        return { ok: true, value: goTo(state, cmd.nodeId, chapters) };
      }
      const node: NodeProgress = {
        ref: {
          contentVersion: state.contentVersion,
          chapterId: chapterOf(cmd.nodeId, chapters).id,
          nodeId: cmd.nodeId,
          attemptVariant: 0,
          seed: state.seed,
        },
        work: null,
      };
      return { ok: true, value: { ...goTo(state, cmd.nodeId, chapters), nodes: withNode(state, cmd.nodeId, node) } };
    }
    case 'saveWork': {
      if (existing === undefined) {
        return reject('not-entered');
      }
      return { ok: true, value: { ...state, nodes: withNode(state, cmd.nodeId, { ...existing, work: cmd.work }) } };
    }
    case 'complete': {
      if (!cmd.verdict.matched) {
        return reject('not-matched');
      }
      if (existing === undefined) {
        return reject('not-entered');
      }
      const work = cmd.work;
      const nodes = work === undefined || sameWork(existing.work, work) ? state.nodes : withNode(state, cmd.nodeId, { ...existing, work });
      const album = work === undefined || sameWork(state.album.get(cmd.nodeId), work) ? state.album : new Map(state.album).set(cmd.nodeId, work);
      const completedNodeIds = state.completedNodeIds.has(cmd.nodeId) ? state.completedNodeIds : new Set(state.completedNodeIds).add(cmd.nodeId);
      // Finishing the stop a parent picked ends the choice too: a stop she has
      // been on before opens without another `enter`.
      const unpicked = state.chosen === true && state.current === cmd.nodeId ? goTo(state, cmd.nodeId, chapters) : state;
      // A finished tune keeps no phrases to carry on from.
      const cleared = withPhrases(unpicked, cmd.nodeId, null);
      if (nodes === state.nodes && album === state.album && completedNodeIds === state.completedNodeIds && cleared === state) {
        // Idempotent: replaying a finished stop never counts twice (AC-41), and
        // a picture already kept is not written again.
        return { ok: true, value: state };
      }
      return { ok: true, value: { ...cleared, completedNodeIds, nodes, album } };
    }
    case 'replay': {
      if (!state.completedNodeIds.has(cmd.nodeId) || existing === undefined) {
        return reject('not-completed');
      }
      return { ok: true, value: { ...goTo(withPhrases(state, cmd.nodeId, null), cmd.nodeId, chapters), nodes: withNode(state, cmd.nodeId, { ...existing, work: null }) } };
    }
    case 'phraseDone': {
      if (existing === undefined) {
        return reject('not-entered');
      }
      // A finished stop played again keeps nothing to carry on from: it opens
      // finished anyway (PRD §4.1 #8; 25a review S9, decided).
      if (state.completedNodeIds.has(cmd.nodeId)) {
        return { ok: true, value: state };
      }
      return { ok: true, value: keepsPhrases(cmd.nodeId, cmd.phrases, chapters) ? withPhrases(state, cmd.nodeId, cmd.phrases) : state };
    }
    case 'startAt': {
      return { ok: true, value: { ...state, current: cmd.nodeId, chosen: true } };
    }
    case 'resetNode': {
      if (existing === undefined) {
        return { ok: true, value: state };
      }
      const nodes = new Map(state.nodes);
      nodes.delete(cmd.nodeId);
      return { ok: true, value: { ...withPhrases(state, cmd.nodeId, null), nodes } };
    }
    case 'newVariant': {
      if (existing === undefined) {
        return reject('not-entered');
      }
      const ref = { ...existing.ref, attemptVariant: existing.ref.attemptVariant + 1 };
      return { ok: true, value: { ...state, nodes: withNode(state, cmd.nodeId, { ref, work: null }) } };
    }
  }
}
