import { copyKey } from '../copy';
import { chapterId, nodeId } from '../ids';
import type { Chapter, FireworkRoundSpec, NodeSpec, QuestionSpec } from '../schema';
import { PICTURE_SYMMETRY } from './chapter-5';
import { BRIDGE_10 } from './shapes';

// Fireworks Island (2026-12-25, docs/fireworks-island-prd.md §2): Sydney
// Harbour on New Year's Eve. One new move, "as many on the other side": half a
// firework is lit, she puts the same on the other half and lights the fuse. n
// and n make 2n, from 2 and 2 up to 5 and 5. It grows by the rows (one, two,
// three) and by what the tray holds (the same bars; then two that make one).
// Between them, moves she knows: "=" from Compare Island, a shadow picture, and
// two fireworks of her own, which the last stop's show sets off. Decoys are
// short or too long, never as many as the whole side, and no tray can leave
// her stuck (firework.ts stuckStates). Numbers, trays and order are defaults
// for Ted: changing any changes what the stop deals, so bump CONTENT_VERSION
// and list the stop.

const r = (rows: ReadonlyArray<number>, tray: ReadonlyArray<number>): FireworkRoundSpec => ({ rows, tray });

function firework(n: number, role: NodeSpec['role'], rounds: ReadonlyArray<FireworkRoundSpec>, more: Pick<Extract<QuestionSpec, { kind: 'firework' }>, 'free' | 'ending'> = {}): NodeSpec {
  return { id: nodeId(`ch9-n${n}`), role, spec: { kind: 'firework', rounds, ...more } };
}

export const CHAPTER_9: Chapter = {
  id: chapterId('ch9'),
  title: copyKey('chapter.ch9.title'),
  nodes: [
    // The new move, one row: a decoy too short, one too long, then one of each.
    firework(1, 'normal', [r([3], [3, 1]), r([2], [2, 4]), r([4], [2, 4, 5])]),
    // Two rows, two rings; the last is 5 and 5.
    firework(2, 'normal', [r([1, 3], [1, 3, 5]), r([2, 1], [1, 2, 4]), r([3, 2], [2, 3, 4])]),
    // Her own: she builds one side, the other grows by itself.
    firework(3, 'normal', [r([], [1, 2, 3, 4, 5])], { free: true }),
    // ★ Three rows; the bridge's lamps come on.
    firework(4, 'boss', [r([2, 1, 2], [1, 2, 2, 3]), r([1, 3, 1], [1, 1, 3, 4])], { ending: 'bridge' }),
    // As many on both sides is "=".
    { id: nodeId('ch9-n5'), role: 'normal', spec: { kind: 'sign', rounds: [{ left: 3, right: 3 }, { left: { n: 4, parts: [2, 2] }, right: 4 }, { left: { n: 6, parts: [3, 3] }, right: 5 }] } },
    // No bar in the tray is the same: two make it.
    firework(6, 'normal', [r([3], [1, 2, 4]), r([4], [2, 2, 3]), r([5], [2, 3, 4])]),
    // Her big one, from many small bars; the show ends with it.
    firework(7, 'normal', [r([], [5, 3, 2, 2, 1, 1, 1])], { free: true }),
    // The bridge the countdown lights: the top, two pillars, the road.
    { id: nodeId('ch9-n8'), role: 'normal', spec: { kind: 'quantity_shape', target: 10, templates: [BRIDGE_10], symmetry: PICTURE_SYMMETRY, extra: 1, handles: [3, 1, 1, 5], decoys: [2], picture: 'bridge', shadow: 'always' } },
    // ★ New Year's Eve: three rows and "two make it" together, then 10 to 1.
    firework(9, 'boss', [r([2, 3], [1, 1, 3, 4]), r([1, 2, 2], [1, 1, 1, 2, 3])], { ending: 'newyear' }),
  ],
};
