import { chapterId, nodeId } from '../ids';
import type { ChapterId, NodeId } from '../ids';
import type { Chapter, NodeSpec, PuzzleRef } from '../schema';
import { CHAPTER_1 } from './chapter-1';
import { CHAPTER_2 } from './chapter-2';
import { CHAPTER_3 } from './chapter-3';
import { CHAPTER_5 } from './chapter-5';
import { CHAPTER_6 } from './chapter-6';
import { CHAPTER_7 } from './chapter-7';
import { CHAPTER_8 } from './chapter-8';
import { CHAPTER_9 } from './chapter-9';

// Bump whenever a stop deals different material or asks a different question
// for the same ref, and list the stops in CONTENT_CHANGES. Saved progress carries
// the version it was made with; `progress` decides how to migrate, content only
// refuses mismatches (AC-47). The archive format is versioned separately
// (`schemaVersion`, progress/codec.ts). fingerprint.test.ts fails when material
// changes without a bump.
export const CONTENT_VERSION = 15;

// The stops each version changed, keyed by the version that changed them. Saved
// unfinished work on a listed stop may no longer fit its material; on every
// other stop it must still fit exactly.
export const CONTENT_CHANGES: Readonly<Record<number, ReadonlyArray<NodeId>>> = {
  // 2026-10-14: decoy partners, shuffled partner order and one-coloured spares
  // on the big-number stops 10, 12 and 17.
  2: [nodeId('ch1-n10'), nodeId('ch1-n11'), nodeId('ch1-n12')],
  // 2026-10-15: every mat fitted to its stop's material (D-037). 8 and 17
  // keep their 6 × 5. Saved work moves onto the new mat when it fits.
  3: [
    ...['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n9', 'n10', 'n11'].map((n) => nodeId(`ch1-${n}`)),
    ...['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'].map((n) => nodeId(`ch2-${n}`)),
  ],
  // 2026-10-15: Number Island 5–9 reordered (D-044): 5 = a 3 + singles, the
  // square-then-line 4, the 8 brick from two 4s, 9 = 5 + 4. The 6 tower stays.
  4: [nodeId('ch1-n5'), nodeId('ch1-n6'), nodeId('ch1-n8'), nodeId('ch1-n9')],
  // 2026-10-16: 5 deals five singles beside its 3, not four (review A-6), so
  // counting out singles reaches 5 too.
  5: [nodeId('ch1-n5')],
  // 2026-10-16 (Phase 19): Join Island 5–7 start with a partner on the mat
  // ("who's missing?": 2 + ? = 5, 4 + ? = 6, 3 + ? = 7). The new boss ch2-n8
  // (7 made two ways) is not listed: no archive from an earlier version can
  // hold work for a stop it did not have, so there is nothing of it to migrate.
  6: [nodeId('ch2-n5'), nodeId('ch2-n6'), nodeId('ch2-n7')],
  // 2026-10-18 (Phase 21): Join Island 8 → 12 stops. The new ch2-n9 – n12 sit
  // between the old ones in map order; no old stop changed, and no archive
  // from an earlier version can hold work for the new ones, so nothing to list.
  7: [],
  // 2026-10-19 (Phase 22): Take-away Island (ch3, eight stops) after Join
  // Island. No old stop changed, and no archive from an earlier version can
  // hold work for the new ones, so nothing to list.
  8: [],
  // 2026-10-23 (Phase 23a): six new picture stops among the old ones (Number
  // Island 12 → 17 stops: ch1-n13 – n17; Join Island 12 → 13: ch2-n13). No old
  // stop changed, and no archive from an earlier version can hold work for the
  // new ones, so nothing to list.
  9: [],
  // 2026-10-23 (Phase 23b): Shape Island (ch5, eight stops), after Number
  // Island (SHAPE_ISLAND_POSITION). No old stop changed, and no archive from
  // an earlier version can hold work for the new ones, so nothing to list.
  10: [],
  // 2026-10-23 (Phase 23c): Compare Island's first version (ch4, eight stops),
  // after Take-away Island. No old stop changed. Retired in version 12.
  11: [],
  // 2026-10-27 (Phase 23d, D-129): Compare Island redone as ch6 (ten stops:
  // two numbers and a sign); ch4 is retired (RETIRED_STOPS). No stop that is
  // still on the map changed.
  12: [],
  // 2026-11-01 (Phase 25a): Music Island (ch7, seventeen stops), a side
  // island after Shape Island (MUSIC_ISLAND_POSITION). No old stop changed,
  // and no archive from an earlier version can hold work for the new ones, so
  // nothing to list.
  13: [],
  // 2026-12-25: Christmas Island (ch8, twelve stops), last on the map
  // (CHRISTMAS_ISLAND_POSITION). No old stop changed (a tune's `instrument`
  // and `beats` are only on the bells), and no archive from an earlier version
  // can hold work for the new ones, so nothing to list.
  14: [],
  // 2026-12-25: Fireworks Island (ch9, nine stops), last on the map
  // (NEW_YEAR_ISLAND_POSITION). No old stop changed, and no archive from an
  // earlier version can hold work for the new ones, so nothing to list.
  15: [],
};

// Stops a version took off the map, keyed by that version (Phase 23d): an
// expected upgrade drops their completions, saved work, album pictures and a
// map resting on one (progress/migrate.ts), so none of it is reported as
// damage. Their ids are never used again. Version 12: the first Compare Island
// (Ted, D-129: clear it and start the new island from its first stop).
export const RETIRED_STOPS: Readonly<Record<number, ReadonlyArray<NodeId>>> = {
  12: ['ch4-n1', 'ch4-n2', 'ch4-n3', 'ch4-n4', 'ch4-n5', 'ch4-n6', 'ch4-n7', 'ch4-n8'].map(nodeId),
};

// Where Shape Island sits on the map (PRD §4.2.2, §8 #7): 'after-ch1', the
// second island (the child loves shapes, and it needs only what Number Island
// taught: partners, decoys, pictures); 'append', after Take-away Island. A
// default for Ted. Either way the ids stay ch5, so moving it is one word.
export const SHAPE_ISLAND_POSITION: 'after-ch1' | 'append' = 'after-ch1';

// Whether Shape Island is on the way (PRD §4.2.2, §8 #17): 'none' leaves it a
// side island: finishing Number Island opens both its first stop and the
// island after it, so Join Island never waits for it; 'before-join' makes it
// part of the way, Join Island's first stop opening only once Shape Island's
// boss is done. A default for Ted (`none`); progress/unlock.ts reads SIDE_ISLANDS.
export const SHAPE_ISLAND_GATE: 'none' | 'before-join' = 'none';

// Compare Island (Phase 23d) comes last, after Take-away Island, on the way:
// its first stop opens when Take-away Island's boss is done. With Shape Island
// appended it still follows Take-away Island (Shape Island is off the way and
// passed over, openerOf), so either way ch3-n8 opens ch6-n1.
//
// Music Island (Phase 25a, PRD §11 #11 `MUSIC_ISLAND_POSITION`): 'after-ch5',
// right after Shape Island, the third island, off the way (SIDE_ISLANDS): its
// first stop opens when Number Island's boss (ch1-n12, the 17) is done, and
// Join Island does not wait for it. 'append', last on the map, after Compare
// Island: then Compare Island's boss (ch6-n10) opens it. A default for Ted;
// the ids stay ch7 either way.
export const MUSIC_ISLAND_POSITION: 'after-ch5' | 'append' = 'after-ch5';

// One island into the map after another (or at the end when that one is not there).
function insertAfter(base: ReadonlyArray<Chapter>, after: Chapter, chapter: Chapter): ReadonlyArray<Chapter> {
  const at = base.indexOf(after);
  return at < 0 ? [...base, chapter] : [...base.slice(0, at + 1), chapter, ...base.slice(at + 1)];
}

const WITH_SHAPE: ReadonlyArray<Chapter> =
  SHAPE_ISLAND_POSITION === 'after-ch1' ? [CHAPTER_1, CHAPTER_5, CHAPTER_2, CHAPTER_3, CHAPTER_6] : [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_5, CHAPTER_6];

const WITH_MUSIC: ReadonlyArray<Chapter> = MUSIC_ISLAND_POSITION === 'after-ch5' ? insertAfter(WITH_SHAPE, CHAPTER_5, CHAPTER_7) : [...WITH_SHAPE, CHAPTER_7];

// Christmas Island (2026-12-25, docs/christmas-island-prd.md §9 #1): 'append',
// last on the map, after Compare Island (the map's little tree button goes
// straight there); 'after-ch1', the second island. A default for Ted; the ids
// stay ch8 either way.
export const CHRISTMAS_ISLAND_POSITION: 'append' | 'after-ch1' = 'append';

const WITH_CHRISTMAS: ReadonlyArray<Chapter> = CHRISTMAS_ISLAND_POSITION === 'append' ? [...WITH_MUSIC, CHAPTER_8] : insertAfter(WITH_MUSIC, CHAPTER_1, CHAPTER_8);

// Fireworks Island (2026-12-25, docs/fireworks-island-prd.md §9): 'append',
// last on the map (its own little button goes straight there); 'after-ch1',
// the second island. A default for Ted; the ids stay ch9 either way.
export const NEW_YEAR_ISLAND_POSITION: 'append' | 'after-ch1' = 'append';

export const CHAPTERS: ReadonlyArray<Chapter> = NEW_YEAR_ISLAND_POSITION === 'append' ? [...WITH_CHRISTMAS, CHAPTER_9] : insertAfter(WITH_CHRISTMAS, CHAPTER_1, CHAPTER_9);

// Islands that are a treat, not part of the journey (PRD §9 #2): the first
// stop is open from the day the app is opened (progress/unlock.ts openerOf),
// the rest still open one by one; no other island leads there or waits for it
// (nextNodeOf, SIDE_ISLANDS), the trophy does not count it (ROAD_CHAPTERS), and
// what is played there says nothing about how far the child has come
// (challenge.ts). A default for Ted: an island left out of the set is a side
// island like Music Island, opened by the stop before it.
export const HOLIDAY_ISLANDS: ReadonlySet<ChapterId> = new Set<ChapterId>([CHAPTER_8.id, CHAPTER_9.id]);

// Every other island, in map order: the ones the trophy and "every island is
// done" are about.
export const ROAD_CHAPTERS: ReadonlyArray<Chapter> = CHAPTERS.filter((c) => !HOLIDAY_ISLANDS.has(c.id));

// Islands off the way (SHAPE_ISLAND_GATE; Music Island and the holiday islands
// always): a stop after one opens when the stop before the island is finished,
// as if the island were not there; its own first stop opens the same way (a
// holiday island's is open already).
export const SIDE_ISLANDS: ReadonlySet<ChapterId> = new Set<ChapterId>([...(SHAPE_ISLAND_GATE === 'none' ? [CHAPTER_5.id] : []), CHAPTER_7.id, CHAPTER_8.id, CHAPTER_9.id]);

// Stops where, the first time they are solved, "next" waits until the child
// has counted every block on the mat (2026-10-16 review A-1: no stop asks for
// counting, the heart of the lesson). Counting is tapping, so this keeps "you
// move on by tapping" (PRD §5); a stop finished before stays as it is (D-038).
// EMPTY ON PURPOSE: whether to turn it on, and for which stops, is Ted's call.
// The review suggests "the four bosses"; there are five: ch1-n4 (3 corner),
// ch1-n8 (8 brick), ch1-n12 (17), ch2-n4 (free sum 5), ch2-n8 (7 made two
// ways; ch2-n7, the old 3 + 4, is a "who's missing?" stop since Phase 19).
export const COUNT_TO_PASS: ReadonlySet<NodeId> = new Set<NodeId>();

// Stops where a boss makes an entrance (Phase 21, play review F2): while the
// stop is not solved, a dashed outline of the answer (one row of n cells)
// lies across the middle of the mat with a sleeping face, and lights up a cell
// for each block put on. Scenery only (no touch, no judging, no snapping).
// A default for Ted: Join Island's two bosses, the free sum 5 and 7 made two
// ways. Number Island's bosses ask for shapes, which have their own picture.
export const BOSS_ENTRANCE: ReadonlySet<NodeId> = new Set<NodeId>([nodeId('ch2-n4'), nodeId('ch2-n8')]);

// The stop whose finished work an island's page shows, where it is not the
// island's last boss (Phase 22, design §4.6): the countdown rocket ends with a
// single red 1, so Take-away Island shows its mini boss, 5 split two ways. An
// island not listed shows its last boss. A default for Ted (design §9 #14).
// Fireworks Island shows the big firework she made herself.
export const ISLAND_SHOWCASE: Readonly<Partial<Record<ChapterId, NodeId>>> = { [chapterId('ch3')]: nodeId('ch3-n4'), [chapterId('ch9')]: nodeId('ch9-n7') };

export function findChapter(id: ChapterId): Chapter {
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (chapter === undefined) {
    throw new Error(`content: unknown chapter ${id}`);
  }
  return chapter;
}

export function findNode(ref: PuzzleRef): { readonly chapter: Chapter; readonly node: NodeSpec } {
  if (ref.contentVersion !== CONTENT_VERSION) {
    throw new Error(`content: ref is for content version ${ref.contentVersion}, this build is ${CONTENT_VERSION}`);
  }
  const chapter = findChapter(ref.chapterId);
  const node = chapter.nodes.find((n) => n.id === ref.nodeId);
  if (node === undefined) {
    throw new Error(`content: unknown node ${ref.nodeId} in chapter ${ref.chapterId}`);
  }
  return { chapter, node };
}
