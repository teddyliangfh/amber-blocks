import { CHAPTERS } from '../content';
import type { Chapter, NodeId } from '../content';
import type { ProgressState } from './schema';

// Music Island's saved phrases (Phase 25a, PRD §9.3): the one rule every
// path shares (the reducer, migrate, sanitize). Only a stop whose tune saves
// its progress (`resume`) keeps an entry, and only 1 ≤ k < its phrases: no
// phrase played is nothing to save, the whole tune is a finished stop.

// How many phrases a stop's tune has, when it saves its progress; else null.
export function savedPhrasesOf(id: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): number | null {
  for (const chapter of chapters) {
    const node = chapter.nodes.find((n) => n.id === id);
    if (node !== undefined) {
      return node.spec.kind === 'melody' && node.spec.resume === true ? node.spec.phrases.length : null;
    }
  }
  return null;
}

export function keepsPhrases(id: NodeId, k: number, chapters: ReadonlyArray<Chapter> = CHAPTERS): boolean {
  const total = savedPhrasesOf(id, chapters);
  return total !== null && Number.isInteger(k) && k >= 1 && k < total;
}

// The state with `id`'s entry set to k (or removed, null). The field is left
// out altogether when nothing is saved, so an archive without Music Island
// progress is written as before. Unchanged: the same state.
export function withPhrases(state: ProgressState, id: NodeId, k: number | null): ProgressState {
  const now = state.melody?.get(id);
  if (now === (k ?? undefined)) {
    return state;
  }
  const melody = new Map(state.melody ?? []);
  if (k === null) {
    melody.delete(id);
  } else {
    melody.set(id, k);
  }
  const { melody: _old, ...rest } = state;
  return melody.size === 0 ? rest : { ...rest, melody };
}

// Only the entries `keep` says yes to; the same state when that is all of them.
export function filterPhrases(state: ProgressState, keep: (id: NodeId, k: number) => boolean): ProgressState {
  if (state.melody === undefined) {
    return state;
  }
  const melody = new Map([...state.melody].filter(([id, k]) => keep(id, k)));
  if (melody.size === state.melody.size) {
    return state;
  }
  const { melody: _old, ...rest } = state;
  return melody.size === 0 ? rest : { ...rest, melody };
}
