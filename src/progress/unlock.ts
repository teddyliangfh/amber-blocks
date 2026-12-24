import { CHAPTERS, HOLIDAY_ISLANDS, SIDE_ISLANDS } from '../content';
import type { Chapter, ChapterId, NodeId } from '../content';
import type { NodeStatus, ProgressState } from './schema';

export interface MapEntry {
  readonly chapterId: ChapterId;
  readonly nodeId: NodeId;
}

// The map as one ordered list: chapters in order, stops in order within each.
export function mapOrder(chapters: ReadonlyArray<Chapter> = CHAPTERS): ReadonlyArray<MapEntry> {
  return chapters.flatMap((c) => c.nodes.map((n) => ({ chapterId: c.id, nodeId: n.id })));
}

function indexOf(nodeId: NodeId, chapters: ReadonlyArray<Chapter>): number {
  const index = mapOrder(chapters).findIndex((e) => e.nodeId === nodeId);
  if (index === -1) {
    throw new Error(`progress: unknown node ${nodeId}`);
  }
  return index;
}

// The stop whose finishing opens this one (undefined for the very first, and
// for a holiday island's first, content HOLIDAY_ISLANDS: both are open from the
// start): the stop before it in map order, passing over an island off the way (content
// SIDE_ISLANDS, Phase 23b: Shape Island) for a stop not on that island. So
// finishing Number Island opens both Shape Island's first stop and Join
// Island's, and Join Island never waits for Shape Island.
export function openerOf(nodeId: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): NodeId | undefined {
  const order = mapOrder(chapters);
  const index = indexOf(nodeId, chapters);
  const own = order[index]!.chapterId;
  if (HOLIDAY_ISLANDS.has(own) && order[index - 1]?.chapterId !== own) {
    return undefined;
  }
  let i = index - 1;
  while (i >= 0 && order[i]!.chapterId !== own && SIDE_ISLANDS.has(order[i]!.chapterId)) {
    i -= 1;
  }
  return order[i]?.nodeId;
}

// Unlocking looks at completed stops only. Previews, animations and half-built
// work never open the next stop (AC-46). Two exceptions keep a parent's choice
// playable (2026-10-15 review M): the stop play starts at (`current`) is open,
// and a stop once entered stays open (in normal play it was open to enter).
export function isUnlocked(state: ProgressState, nodeId: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): boolean {
  if (state.current === nodeId || state.nodes.has(nodeId)) {
    return true;
  }
  const opener = openerOf(nodeId, chapters);
  return opener === undefined || state.completedNodeIds.has(opener);
}

export function statusOf(state: ProgressState, nodeId: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): NodeStatus {
  if (state.completedNodeIds.has(nodeId)) {
    return 'completed';
  }
  if (state.nodes.has(nodeId)) {
    return 'in-progress';
  }
  return isUnlocked(state, nodeId, chapters) ? 'available' : 'locked';
}

// The stop "next" goes to: the one after it on the map. Never from another
// island onto a holiday island, nor off one (HOLIDAY_ISLANDS): the last stop on
// the way is still the last, and Christmas Island's boss goes back to the map.
export function nextNodeOf(nodeId: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): NodeId | null {
  const order = mapOrder(chapters);
  const index = indexOf(nodeId, chapters);
  const own = order[index]!.chapterId;
  const next = order.slice(index + 1).find((e) => e.chapterId === own || (!HOLIDAY_ISLANDS.has(own) && !HOLIDAY_ISLANDS.has(e.chapterId)));
  return next === undefined ? null : next.nodeId;
}

export function chapterOf(nodeId: NodeId, chapters: ReadonlyArray<Chapter> = CHAPTERS): Chapter {
  const chapter = chapters.find((c) => c.nodes.some((n) => n.id === nodeId));
  if (chapter === undefined) {
    throw new Error(`progress: unknown node ${nodeId}`);
  }
  return chapter;
}

export function chapterCompletion(
  state: ProgressState,
  chapterId: ChapterId,
  chapters: ReadonlyArray<Chapter> = CHAPTERS,
): { readonly done: number; readonly total: number } {
  const chapter = chapters.find((c) => c.id === chapterId);
  if (chapter === undefined) {
    throw new Error(`progress: unknown chapter ${chapterId}`);
  }
  const done = chapter.nodes.filter((n) => state.completedNodeIds.has(n.id)).length;
  return { done, total: chapter.nodes.length };
}

// Where the map should rest: the stop the child is on, else the first stop that
// can be played, else the last stop when everything is done. What a parent has
// just picked stands as it is until she enters a stop (`chosen`). A finished
// holiday island leads nowhere (nextNodeOf), nor does its finished last stop
// (a parent may start her right there), so a child left on it rests on the first
// stop still to play elsewhere, and "play" is never stuck on the Christmas
// tree: on the way first, then on the other holiday island; with nothing left
// to play she stays. On the way it is a stop that finishing has opened, when
// there is one (as in migrate.ts firstOpen): ch1-n1 is open to everyone, and a
// child a parent started further on goes back to her own stop, not to the very
// first.
export function defaultCurrent(state: ProgressState, chapters: ReadonlyArray<Chapter> = CHAPTERS): NodeId {
  if (state.current !== null && state.chosen === true) {
    return state.current;
  }
  const order = mapOrder(chapters);
  const isOpen = (e: MapEntry) => {
    const status = statusOf(state, e.nodeId, chapters);
    return status === 'available' || status === 'in-progress';
  };
  if (state.current !== null) {
    const here = chapters.find((c) => c.nodes.some((n) => n.id === state.current));
    const atTheEnd = state.completedNodeIds.has(state.current) && nextNodeOf(state.current, chapters) === null;
    const over = here !== undefined && HOLIDAY_ISLANDS.has(here.id) && (atTheEnd || here.nodes.every((n) => state.completedNodeIds.has(n.id)));
    const open = over ? order.filter(isOpen) : [];
    const road = open.filter((e) => !HOLIDAY_ISLANDS.has(e.chapterId));
    return (road.find((e) => openerOf(e.nodeId, chapters) !== undefined) ?? road[0] ?? open[0])?.nodeId ?? state.current;
  }
  return (order.find(isOpen) ?? (order[order.length - 1] as MapEntry)).nodeId;
}
