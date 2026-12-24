import { copyKey } from '../copy';
import { chapterId, nodeId } from '../ids';
import type { Chapter, GarlandRoundSpec, GarlandScene, JianpuDegree, NodeSpec, PictureId } from '../schema';
import type { ShapeTemplate } from '../../core';
import { PICTURE_SYMMETRY } from './chapter-5';
import { PRESENT_13, REINDEER_6, XMASTREE_10 } from './shapes';

// Christmas Island (2026-12-25, docs/christmas-island-prd.md §2). One new move,
// "find the pattern": a string of lights repeats one unit (1, 3, 1, 3 ...) and
// the child hangs the lights that are missing. It grows by the knobs: how many
// sockets are empty, how many kinds the box holds, the unit (AB, then ABB /
// AAB, then ABC), whether the gap is at the end or in the middle, and where the
// string hangs (★6 a ring, ★12 a tree whose pattern runs on into the next
// row). Between them, moves she knows in Christmas dress: three shadow
// pictures, the bells to ring along, and a string of her own. Numbers, sockets,
// boxes and order are defaults for Ted (PRD §9 #3): changing any changes what
// the stop deals, so bump CONTENT_VERSION and list the stop.

const g = (unit: ReadonlyArray<number>, length: number, gaps: ReadonlyArray<number>, bulbs: ReadonlyArray<number>): GarlandRoundSpec => ({ unit, length, gaps, bulbs });

function lights(n: number, role: NodeSpec['role'], scene: GarlandScene, rounds: ReadonlyArray<GarlandRoundSpec>): NodeSpec {
  return { id: nodeId(`ch8-n${n}`), role, spec: { kind: 'garland', scene, rounds } };
}

// A shadow picture as on Shape Island, its shadow there from the start. All
// three have a top (a star's place, antlers, a bow), so none stands on its head.
function picture(n: number, id: PictureId, target: number, template: ShapeTemplate, handles: ReadonlyArray<number>): NodeSpec {
  return {
    id: nodeId(`ch8-n${n}`),
    role: 'normal',
    spec: { kind: 'quantity_shape', target, templates: [template], symmetry: PICTURE_SYMMETRY, extra: 1, handles, decoys: [2], picture: id, shadow: 'always' },
  };
}

// The second half of the chorus of Jingle Bells (1857, public domain), four
// lines, 25 notes, do to so; 32 beats, the last line's two half beats leading in.
const JINGLE: ReadonlyArray<ReadonlyArray<JianpuDegree>> = [
  [3, 3, 3, 3, 3, 3],
  [3, 5, 1, 2, 3],
  [4, 4, 4, 4, 4, 3, 3],
  [3, 3, 5, 5, 4, 2, 1],
];
const JINGLE_BEATS: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 1, 2, 1, 1, 2],
  [1, 1, 1.5, 0.5, 4],
  [1, 1, 1.5, 0.5, 1, 1, 1],
  [0.5, 0.5, 1, 1, 1, 1, 4],
];

export const CHAPTER_8: Chapter = {
  id: chapterId('ch8'),
  title: copyKey('chapter.ch8.title'),
  nodes: [
    // The new move: one light short, then two, then three; 1 and 3, 5 and 2 are
    // the furthest apart in colour, height and note.
    lights(1, 'normal', 'string', [g([1, 3], 6, [5], [1, 3]), g([5, 2], 6, [4, 5], [2, 5]), g([3, 1], 8, [5, 6, 7], [1, 3])]),
    picture(2, 'xmastree', 10, XMASTREE_10, [1, 3, 5, 1]),
    // A gap in the middle for the first time; then a box with a light the string never uses.
    lights(3, 'normal', 'string', [g([2, 4], 8, [3], [2, 4]), g([5, 3], 6, [4, 5], [1, 3, 5]), g([4, 1], 8, [4, 5, 6, 7], [1, 2, 4])]),
    // The bells: ring the one that lights up.
    { id: nodeId('ch8-n4'), role: 'normal', spec: { kind: 'melody', range: 5, cue: 'glow', phrases: JINGLE, beats: JINGLE_BEATS, tune: 'jinglebells', instrument: 'bells' } },
    // Units of three, two alike side by side; a whole unit to go on with.
    lights(5, 'normal', 'string', [g([1, 3, 3], 9, [6, 7, 8], [1, 3]), g([4, 4, 2], 9, [6, 7, 8], [2, 4]), g([5, 2, 2], 9, [6, 7, 8], [2, 5])]),
    // ★ The wreath: the pattern has no end, the last light meets the first.
    lights(6, 'boss', 'wreath', [g([1, 3], 8, [7], [1, 3]), g([3, 2], 8, [5, 6, 7], [1, 2, 3]), g([1, 3, 3], 9, [7, 8], [1, 2, 3])]),
    // Which light is missing? A unit of three with the gap in the middle, a whole one on each side.
    lights(7, 'normal', 'string', [g([2, 5, 5], 9, [3], [2, 5]), g([4, 4, 1], 9, [5], [1, 2, 4]), g([3, 3, 5], 9, [3, 4], [1, 3, 5])]),
    // Two antlers, a face, a red nose.
    picture(8, 'reindeer', 6, REINDEER_6, [1, 1, 3, 1]),
    // Three kinds: do mi so; the stairs; then no stairs, so counting does not help.
    lights(9, 'normal', 'string', [g([1, 3, 5], 9, [6, 7, 8], [1, 3, 5]), g([1, 2, 3], 9, [6, 7, 8], [1, 2, 3]), g([2, 5, 1], 9, [3, 4], [1, 2, 5])]),
    // The bow, the lid, the box: five partners, the biggest picture.
    picture(10, 'present', 13, PRESENT_13, [1, 1, 5, 3, 3]),
    // Her own string: any light anywhere, nothing to get right.
    { id: nodeId('ch8-n11'), role: 'normal', spec: { kind: 'garland', scene: 'string', rounds: [g([], 8, [0, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5])], free: true } },
    // ★ The big tree, 3 + 5 + 7 lights: the pattern runs on from one row into the next.
    lights(12, 'boss', 'tree', [g([1, 3], 15, [7, 8], [1, 2, 3]), g([3, 1, 1], 15, [3, 8, 12], [1, 2, 3]), g([1, 2, 3], 15, [6, 7, 8, 9], [1, 2, 3])]),
  ],
};
