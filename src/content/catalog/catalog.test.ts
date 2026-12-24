import { benchFor } from '../bench';
import { materialize } from '../generate';
import { BOSS_ENTRANCE, CHAPTERS, CHRISTMAS_ISLAND_POSITION, CONTENT_CHANGES, CONTENT_VERSION, HOLIDAY_ISLANDS, ISLAND_SHOWCASE, MUSIC_ISLAND_POSITION, NEW_YEAR_ISLAND_POSITION, RETIRED_STOPS, ROAD_CHAPTERS, SHAPE_ISLAND_GATE, SHAPE_ISLAND_POSITION, SIDE_ISLANDS, findChapter, findNode } from './index';
import { SHADOW_POLICY } from './chapter-5';
import { chapterId, nodeId } from '../ids';
import type { PuzzleRef, QuestionSpec } from '../schema';
import type { ShapeTemplate } from '../../core';
import { DEFAULT_SYMMETRY, judge, matchesTemplate, mirrorX, rotate90, variants } from '../../core';
import { format } from '../copy';
import { fireworkTitleKey } from '../firework';
import { garlandTitleKey } from '../garland';
import { melodyTitleKey, picturedDigits } from '../melody';
import { SIGN_MAX_ROWS, picturedSides, roundOf, sideShape } from '../sign';
import { SINGLES_DRAG_CAP } from './chapter-1';
import { BOSS_TUNE_LENGTH } from './chapter-7';
import { BOAT_5, BOAT_5_C, BRIDGE_10, CORNER_5, DOG_6, DUCK_5, L_4, PLUS_5, PRESENT_13, REINDEER_6, RING_8, SQUARE_3X3, STAIRS_10, STAIRS_6, S_4, TEN_2X5, TEN_STANDING, T_4, XMASTREE_10 } from './shapes';

// An island by its number (ch5, Shape Island, sits second on the map since Phase 23b).
const ch = (n: number) => findChapter(chapterId(`ch${n}`));
const at6 = (id: string) => ch(6).nodes.find((n) => n.id === id)!;

const ref = (chapter: string, node: string, contentVersion = CONTENT_VERSION): PuzzleRef => ({
  contentVersion,
  chapterId: chapterId(chapter),
  nodeId: nodeId(node),
  attemptVariant: 0,
  seed: 1,
});

describe('catalog', () => {
  test('map: three islands, three legs with a boss each (seventeen stops since Phase 23a), thirteen join stops, then eight take-away stops', () => {
    // Phase 23b: Shape Island (ch5) between Number Island and Join Island (SHAPE_ISLAND_POSITION).
    // Phase 25a: Music Island (ch7) right after it (MUSIC_ISLAND_POSITION).
    // 2026-12-25: Christmas Island (ch8), then Fireworks Island (ch9) last
    // (CHRISTMAS_ISLAND_POSITION, NEW_YEAR_ISLAND_POSITION).
    expect(CHAPTERS.map((c) => c.id)).toEqual(['ch1', 'ch5', 'ch7', 'ch2', 'ch3', 'ch6', 'ch8', 'ch9']);
    expect(ch(3).nodes).toHaveLength(8);
    expect(ch(3).nodes.filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch3-n4', 'ch3-n8']);
    expect(ch(1).nodes).toHaveLength(17);
    expect(ch(1).nodes.filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch1-n4', 'ch1-n8', 'ch1-n12']);
    expect(ch(2).nodes).toHaveLength(13);
    expect(ch(2).nodes.filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch2-n4', 'ch2-n8']);
    const seventeen = ch(1).nodes.find((n) => n.id === 'ch1-n12')?.spec;
    expect(ch(1).nodes[16]?.id).toBe('ch1-n12');
    expect(seventeen).toEqual({ kind: 'quantity', targets: [17], extra: 2, handles: [10, 5, 2], decoys: [4] });
    // Carrying every partner over is never the answer: a decoy makes it too
    // many, or the partners fall short and singles finish it (5 = 3 + two).
    for (const node of ch(1).nodes ?? []) {
      if ((node.spec.kind === 'quantity' || node.spec.kind === 'quantity_shape') && node.spec.handles !== undefined) {
        const all = [...node.spec.handles, ...(node.spec.decoys ?? [])].reduce((a, b) => a + b, 0);
        expect(all).not.toBe(node.spec.kind === 'quantity' ? node.spec.targets[0]! : node.spec.target);
      }
    }
    // No island fixes a mat: each stop's is fitted to its material (2026-10-15).
    expect(findChapter(chapterId('ch1')).bounds).toBeUndefined();
    expect(findChapter(chapterId('ch2')).bounds).toBeUndefined();
    expect(findChapter(chapterId('ch3')).bounds).toBeUndefined();
    const mats = Object.fromEntries(CHAPTERS.flatMap((c) => c.nodes.map((n) => [n.id, `${benchFor(c, n).cols}x${benchFor(c, n).rows}`])));
    expect(mats).toEqual({
      'ch1-n1': '3x3', 'ch1-n2': '3x3', 'ch1-n3': '5x3', 'ch1-n4': '4x3', 'ch1-n5': '6x3', 'ch1-n6': '5x5',
      'ch1-n7': '6x4', 'ch1-n8': '6x5', 'ch1-n9': '6x3', 'ch1-n10': '6x3', 'ch1-n11': '6x4', 'ch1-n12': '6x5',
      'ch2-n1': '4x3', 'ch2-n2': '5x3', 'ch2-n3': '5x3', 'ch2-n4': '6x3', 'ch2-n5': '6x3', 'ch2-n6': '7x3', 'ch2-n7': '8x3', 'ch2-n8': '8x3',
      // Phase 21: the ten is judged lying down only, so its mat is not tall;
      // the row to send back from and the 10 with its other half fill nine columns.
      'ch2-n9': '6x3', 'ch2-n10': '9x3', 'ch2-n11': '6x4', 'ch2-n12': '9x3',
      // Phase 22: the row the stop opens with, one column to pull a block
      // away into or to leave empty (design §3.1).
      // Phase 23a: the new pictures; the standing ten's 6 × 5 is set on the stop.
      'ch1-n13': '5x4', 'ch1-n14': '6x4', 'ch1-n15': '6x4', 'ch1-n16': '6x4', 'ch1-n17': '6x5', 'ch2-n13': '6x5',
      // Phase 23b: Shape Island, fitted as PRD §4.2.1 has them, but the duck:
      // never turned, it needs no room standing up (6 × 3, not 6 × 5).
      'ch5-n1': '5x4', 'ch5-n2': '6x3', 'ch5-n3': '6x4', 'ch5-n4': '6x4', 'ch5-n5': '6x4', 'ch5-n6': '6x4', 'ch5-n7': '6x4', 'ch5-n8': '6x5',
      'ch3-n1': '4x3', 'ch3-n2': '5x3', 'ch3-n3': '5x3', 'ch3-n4': '6x3', 'ch3-n5': '6x3', 'ch3-n6': '7x3', 'ch3-n7': '8x3', 'ch3-n8': '6x3',
      // Phase 23d: the widest round's two sides and the gap for the sign, as
      // tall as the tallest side (the finished picture; nothing moves on it).
      'ch6-n1': '3x5', 'ch6-n2': '3x4', 'ch6-n3': '3x5', 'ch6-n4': '3x6', 'ch6-n5': '7x4', 'ch6-n6': '3x5', 'ch6-n7': '3x9', 'ch6-n8': '5x10', 'ch6-n9': '6x10', 'ch6-n10': '5x10',
      // Phase 25a: one row, a column per digit the tune uses (nothing moves on it).
      'ch7-n1': '3x1', 'ch7-n2': '3x1', 'ch7-n3': '3x1', 'ch7-n4': '3x1', 'ch7-n5': '3x1', 'ch7-n6': '5x1', 'ch7-n7': '3x1', 'ch7-n8': '4x1', 'ch7-n9': '4x1',
      'ch7-n10': '4x1', 'ch7-n11': '5x1', 'ch7-n12': '6x1', 'ch7-n13': '6x1', 'ch7-n14': '8x1', 'ch7-n15': '6x1', 'ch7-n16': '8x1', 'ch7-n17': '8x1',
      // 2026-12-25: Christmas Island. The pictures never turn, so they need no
      // room to; a string is its last round's lights, one cell each (a row, a
      // ring of 9 in 5 × 5, the tree's three rows); the free one also has room
      // for every light it deals; the bells' row of notes as on Music Island.
      'ch8-n1': '8x1', 'ch8-n2': '6x5', 'ch8-n3': '8x1', 'ch8-n4': '5x1', 'ch8-n5': '9x1', 'ch8-n6': '5x5', 'ch8-n7': '9x1', 'ch8-n8': '6x4', 'ch8-n9': '9x1', 'ch8-n10': '6x5', 'ch8-n11': '8x5', 'ch8-n12': '7x3',
      // 2026-12-25: Fireworks Island: both halves of the last round; her own,
      // one half of three rows of five; the bridge, never turned.
      'ch9-n1': '8x1', 'ch9-n2': '6x2', 'ch9-n3': '5x3', 'ch9-n4': '6x3', 'ch9-n5': '3x6', 'ch9-n6': '10x1', 'ch9-n7': '5x3', 'ch9-n8': '6x4', 'ch9-n9': '4x3',
    });
  });

  test('AC-43: every shape stop has as many template cells as its target', () => {
    for (const chapter of CHAPTERS) {
      for (const node of chapter.nodes) {
        if (node.spec.kind === 'quantity_shape') {
          for (const t of node.spec.templates) {
            expect(t.cells).toHaveLength(node.spec.target);
          }
        }
      }
    }
  });

  test('Phase 21: Join Island is twelve stops (thirteen since Phase 23a), a new kind of move every two or three', () => {
    const specs = ch(2).nodes.map((n) => [n.id, n.role, n.spec]);
    expect(specs).toEqual([
      ['ch2-n1', 'normal', { kind: 'addition_exact', pairs: [[1, 1]], distractors: [3] }],
      ['ch2-n2', 'normal', { kind: 'addition_exact', pairs: [[2, 1]], distractors: [4] }],
      ['ch2-n3', 'normal', { kind: 'addition_exact', pairs: [[2, 2]], distractors: [3, 1] }],
      ['ch2-n9', 'normal', { kind: 'quantity_shape', target: 10, templates: [TEN_2X5], symmetry: { rotation: false, mirror: false }, extra: 1, handles: [5, 5], decoys: [4] }],
      ['ch2-n4', 'boss', { kind: 'sum_composition', sum: 5, allowed: [[2, 3], [4, 1]], distractors: [5] }],
      ['ch2-n10', 'normal', { kind: 'sum_composition', sum: 7, onMat: [3, 4, 2], allowed: [[3, 4]], distractors: [] }],
      ['ch2-n5', 'normal', { kind: 'sum_composition', sum: 5, given: 2, allowed: [[2, 3]], distractors: [1, 4] }],
      ['ch2-n6', 'normal', { kind: 'sum_composition', sum: 6, given: 4, allowed: [[4, 2]], distractors: [1, 3] }],
      ['ch2-n11', 'normal', { kind: 'quantity_shape', target: 6, templates: [STAIRS_6], extra: 1, handles: [1, 2, 3], decoys: [4] }],
      ['ch2-n13', 'normal', { kind: 'quantity_shape', target: 10, templates: [STAIRS_10], extra: 1, handles: [1, 2, 3, 4], decoys: [5] }],
      ['ch2-n7', 'normal', { kind: 'sum_composition', sum: 7, given: 3, allowed: [[3, 4]], distractors: [2, 5] }],
      ['ch2-n12', 'normal', { kind: 'sum_composition', sum: 13, given: 10, allowed: [[10, 3]], distractors: [2, 4] }],
      ['ch2-n8', 'boss', { kind: 'sum_composition', sum: 7, allowed: [[3, 4], [5, 2]], ways: 2, distractors: [1] }],
    ]);
    for (const node of ch(2).nodes) {
      const s = node.spec;
      if (s.kind === 'quantity_shape') {
        // Of the partners alone, only the handles cover the picture: the decoy
        // makes no other set that does (2 + 4 is 6, but a 4 is no step of the stairs).
        const partners = [...s.handles!, ...s.decoys!];
        const sets = subsets(partners).filter((set) => set.reduce((a, b) => a + b, 0) === s.target);
        const covering = sets.filter((set) => coversWithBars(set, s.templates[0]!, s.symmetry));
        expect(`${node.id} ${covering.map((set) => [...set].sort().join('+')).join(' ')}`).toBe(`${node.id} ${[...s.handles!].sort().join('+')}`);
        continue;
      }
      if (s.kind !== 'sum_composition') {
        continue;
      }
      // No distractor finishes the partner already on the mat.
      if (s.given !== undefined) {
        expect(s.distractors.filter((d) => d + s.given! === s.sum)).toEqual([]);
      }
      // The row to send back from: exactly one pair in it makes 7, 3 + 4, side
      // by side; the 2 at the end is the only thing to send back.
      if (s.onMat !== undefined) {
        const row = s.onMat;
        const pairs = row.flatMap((_, i) => row.slice(i + 1).map((__, k) => [i, i + 1 + k] as const)).filter(([i, j]) => row[i]! + row[j]! === s.sum);
        expect(pairs).toEqual([[0, 1]]);
        const p = materializeFor(node.id);
        expect(p.solution).toEqual([{ type: 'returnGroup', groupId: p.onMat![2] }]);
        expect(p.prompt).toBe('prompt.send_away');
      }
      // The boss's tray makes 7 exactly the two allowed ways: 3 + 4 and 5 + 2.
      if (s.ways !== undefined) {
        const tray = [...s.allowed.flat(), ...s.distractors];
        const pairs = tray.flatMap((a, i) => tray.slice(i + 1).filter((b) => a + b === s.sum).map((b) => [a, b].sort().join('+')));
        expect(pairs.sort()).toEqual(['2+5', '3+4']);
      }
    }
    // A "who's missing?" stop opens with its partner on the mat and asks for the other half.
    const seven = materializeFor('ch2-n7');
    expect(groupSizeOf(seven, seven.given!)).toBe(3);
    expect(seven.prompt).toBe('prompt.missing_part');
    const teen = materializeFor('ch2-n12');
    expect(groupSizeOf(teen, teen.given!)).toBe(10);
    expect(materializeFor('ch2-n8').ways).toBe(2);
    // Every two or three stops the move changes (brief 21: no more than two of a kind in a row).
    const move = (s: QuestionSpec) =>
      s.kind === 'quantity_shape' ? 'shape' : s.kind === 'addition_exact' ? 'join' : s.kind !== 'sum_composition' ? 'quantity' : s.onMat !== undefined ? 'send' : s.given !== undefined ? 'missing' : s.ways !== undefined ? 'ways' : 'free';
    const moves = ch(2).nodes.map((n) => move(n.spec));
    expect(moves).toEqual(['join', 'join', 'join', 'shape', 'free', 'send', 'missing', 'missing', 'shape', 'shape', 'missing', 'missing', 'ways']);
  });

  test('Phase 22: Take-away Island is eight stops: pull apart, send home, choose who goes, count down', () => {
    const specs = ch(3).nodes.map((n) => [n.id, n.role, n.spec]);
    expect(specs).toEqual([
      ['ch3-n1', 'normal', { kind: 'split', total: 3, parts: 2 }],
      ['ch3-n2', 'normal', { kind: 'split', total: 4, parts: 2 }],
      ['ch3-n3', 'normal', { kind: 'take_away', start: 4, take: 1 }],
      ['ch3-n4', 'boss', { kind: 'split', total: 5, parts: 2, ways: 2 }],
      ['ch3-n5', 'normal', { kind: 'take_away', start: 5, take: 2 }],
      ['ch3-n6', 'normal', { kind: 'take_away', start: 6, take: 2, onMat: [4, 2] }],
      ['ch3-n7', 'normal', { kind: 'take_away', start: 7, take: 3, onMat: [3, 2, 2] }],
      ['ch3-n8', 'boss', { kind: 'take_away', start: 5, take: 4, steps: [1, 1, 1, 1] }],
    ]);
    // Numbers never pass 7, and nothing is taken down to nothing (design §1.1).
    for (const node of ch(3).nodes) {
      const s = node.spec;
      const whole = s.kind === 'split' ? s.total : s.kind === 'take_away' ? s.start : 0;
      expect(`${node.id} ${whole <= 7}`).toBe(`${node.id} true`);
      if (s.kind === 'take_away') {
        expect(s.start - s.take).toBeGreaterThanOrEqual(1);
        // From partners: exactly one set of them (by sizes) is the take, so
        // there is one right thing to send home. 7 − 3 from 3 + 2 + 2: only the 3
        // (the two 2s are 4 blocks, not 3).
        if (s.onMat !== undefined) {
          const sets = subsets(s.onMat).filter((set) => set.reduce((a, b) => a + b, 0) === s.take).map((set) => [...set].sort().join('+'));
          expect(`${node.id} ${[...new Set(sets)].join(' ')}`).toBe(`${node.id} ${s.take}`);
          expect(s.onMat.reduce((a, b) => a + b, 0)).toBe(s.start);
        }
      }
      // Two ways to split 5: 1 + 4 and 2 + 3 are different, and there are no more.
      if (s.kind === 'split' && s.ways !== undefined) {
        expect(s.ways).toBeLessThanOrEqual(Math.floor(s.total / 2));
      }
    }
    // What each stop opens with and how it is solved.
    const three = materializeFor('ch3-n1');
    expect(three.initial.bench.size).toBe(3);
    expect(three.solution).toEqual([{ type: 'move', unitId: expect.any(String), to: { x: 3, y: 1 } }]);
    expect(three.prompt).toBe('prompt.split');
    const four = materializeFor('ch3-n3');
    expect(four.question).toEqual({ kind: 'quantity', target: 3 });
    expect(four.takeAway).toEqual({ start: 4, take: 1 });
    expect(four.solution.map((c) => c.type)).toEqual(['return']);
    expect(four.prompt).toBe('prompt.take_away');
    expect(materializeFor('ch3-n4').ways).toBe(2);
    const six = materializeFor('ch3-n6');
    expect(six.onMat!.map((id) => groupSizeOf(six, id))).toEqual([4, 2]);
    expect(six.solution).toEqual([{ type: 'returnGroup', groupId: six.onMat![1] }]);
    expect(six.prompt).toBe('prompt.take_away.partner');
    const seven = materializeFor('ch3-n7');
    expect(seven.solution).toEqual([{ type: 'returnGroup', groupId: seven.onMat![0] }]);
    const rocket = materializeFor('ch3-n8');
    expect(rocket.steps!.map((q) => (q.kind === 'quantity' ? q.target : 0))).toEqual([4, 3, 2, 1]);
    expect(rocket.solution.map((c) => c.type)).toEqual(['return', 'return', 'return', 'return']);
    expect(rocket.takeAway).toEqual({ start: 5, take: 4 });
    // Every stop is at most six single-block drags (the countdown is four).
    const moves = ch(3).nodes.map((n) => [n.id, materializeFor(n.id).solution.length] as const);
    expect(moves).toEqual([['ch3-n1', 1], ['ch3-n2', 1], ['ch3-n3', 1], ['ch3-n4', 2], ['ch3-n5', 2], ['ch3-n6', 1], ['ch3-n7', 1], ['ch3-n8', 4]]);
  });

  test('AC-47: a ref from another content version or an unknown node is refused', () => {
    expect(() => findNode(ref('ch1', 'ch1-n1', CONTENT_VERSION + 1))).toThrow(new RegExp(`content version ${CONTENT_VERSION + 1}`));
    expect(() => findNode(ref('ch1', 'ch1-n1', CONTENT_VERSION - 1))).toThrow(/content version/);
    expect(() => findNode(ref('ch1', 'ch1-n99'))).toThrow(/unknown node/);
    expect(() => findNode(ref('ch99', 'ch1-n1'))).toThrow(/unknown chapter/);
    expect(findNode(ref('ch1', 'ch1-n4')).node.role).toBe('boss');
  });

  test('2026-10-15 review L: Number Island 5–9 is 5 (3 + singles), the same 4 twice, the 6 tower, 8 from 4 + 4, 9 from 5 + 4', () => {
    const spec = (n: number) => ch(1).nodes.find((x) => x.id === `ch1-n${n}`)!.spec;
    // 2026-10-16 review A-6: five singles beside the 3 (extra 3), so counting out singles reaches 5 too.
    expect(spec(5)).toEqual({ kind: 'quantity', targets: [5], extra: 3, handles: [3] });
    expect(spec(6)).toMatchObject({ kind: 'quantity_shape', target: 4, sequence: true });
    expect(spec(7)).toMatchObject({ kind: 'quantity_shape', target: 6 });
    expect(spec(8)).toMatchObject({ kind: 'quantity_shape', target: 8, handles: [4, 4], decoys: [3] });
    expect(ch(1).nodes.find((x) => x.id === 'ch1-n8')!.role).toBe('boss');
    expect(spec(9)).toEqual({ kind: 'quantity', targets: [9], extra: 2, handles: [5, 4], decoys: [3] });
    // The 4 is a square first, then a line: two steps on the same blocks.
    const four = materializeFor('ch1-n6');
    expect(four.steps).toHaveLength(2);
    expect(four.steps!.map((s) => (s.kind === 'quantity_shape' ? s.template.cells.length : 0))).toEqual([4, 4]);
  });

  test('2026-10-15 review L: no stop asks for more than six single blocks; a stop of single blocks takes at most SINGLES_DRAG_CAP drags, changes included', () => {
    expect(SINGLES_DRAG_CAP).toBe(6);
    for (const chapter of CHAPTERS) {
      for (const node of chapter.nodes) {
        const p = materializeFor(node.id);
        // (Christmas Island's free string is eight lights hung as she likes, no
        // number to count out; its own screen asks for nothing else.)
        if (p.garland?.free === true) {
          expect(`${node.id} ${p.solution.length}`).toBe('ch8-n11 8');
          continue;
        }
        // (Nor do Fireworks Island's own two: whole bars, put where she likes.)
        if (p.firework?.free === true) {
          expect(['ch9-n3 5', 'ch9-n7 7']).toContain(`${node.id} ${p.firework.rounds[0]!.tray.length}`);
          continue;
        }
        const singles = p.solution.filter((c) => c.type === 'take').length;
        expect(`${node.id} ${singles <= 6}`).toBe(`${node.id} true`);
        if (node.spec.kind === 'quantity_shape' && node.spec.handles === undefined) {
          expect(`${node.id} ${p.solution.length <= SINGLES_DRAG_CAP}`).toBe(`${node.id} true`);
        }
      }
    }
  });

  test('Phase 23a: six new pictures among the old stops, the old ones as they were; shape stops 7 → 13 of 38', () => {
    const at = (id: string) => CHAPTERS.flatMap((c) => c.nodes).find((n) => n.id === id)!;
    expect(ch(1).nodes.map((n) => n.id)).toEqual(['ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4', 'ch1-n5', 'ch1-n6', 'ch1-n13', 'ch1-n7', 'ch1-n14', 'ch1-n8', 'ch1-n15', 'ch1-n9', 'ch1-n16', 'ch1-n10', 'ch1-n17', 'ch1-n11', 'ch1-n12']);
    expect(ch(2).nodes.map((n) => n.id).slice(8, 10)).toEqual(['ch2-n11', 'ch2-n13']);
    const both = { rotation: true, mirror: true };
    expect(at('ch1-n13').spec).toEqual({ kind: 'quantity_shape', target: 4, templates: [T_4, S_4, L_4], symmetry: both, extra: 2, sequence: true });
    expect(at('ch1-n14').spec).toEqual({ kind: 'quantity_shape', target: 5, templates: [PLUS_5], extra: 2 });
    expect(at('ch1-n15').spec).toEqual({ kind: 'quantity_shape', target: 8, templates: [RING_8], extra: 1, handles: [3, 3, 1, 1], decoys: [2] });
    expect(at('ch1-n16').spec).toEqual({ kind: 'quantity_shape', target: 9, templates: [SQUARE_3X3], extra: 1, handles: [3, 3, 3], decoys: [4] });
    expect(at('ch1-n17').spec).toEqual({ kind: 'quantity_shape', target: 10, templates: [TEN_STANDING], symmetry: { rotation: false, mirror: false }, extra: 1, handles: [2, 2, 2, 2, 2], decoys: [3] });
    expect(at('ch1-n17').bounds).toEqual({ cols: 6, rows: 5 });
    expect(at('ch2-n13').spec).toEqual({ kind: 'quantity_shape', target: 10, templates: [STAIRS_10], extra: 1, handles: [1, 2, 3, 4], decoys: [5] });
    for (const id of ['ch1-n13', 'ch1-n14', 'ch1-n15', 'ch1-n16', 'ch1-n17', 'ch2-n13']) {
      expect(at(id).role).toBe('normal');
    }
    // (Shape Island's eight, Phase 23b, and the islands after it left out.)
    const all = CHAPTERS.filter((c) => !['ch5', 'ch6', 'ch7', 'ch8', 'ch9'].includes(c.id)).flatMap((c) => c.nodes);
    expect(all).toHaveLength(38);
    expect(all.filter((n) => n.spec.kind === 'quantity_shape')).toHaveLength(13);
    // Three faces of 4: one block moved for each new picture (4 + 1 + 1 drags).
    const faces = materializeFor('ch1-n13');
    expect(faces.steps).toHaveLength(3);
    expect(faces.solution.map((c) => c.type)).toEqual(['take', 'take', 'take', 'take', 'move', 'move']);
    // The standing ten is not the lying one: turned, it is refused.
    const ten = materializeFor('ch1-n17');
    expect(variants(TEN_STANDING, { rotation: false, mirror: false }).map((v) => v.map((c) => `${c.x},${c.y}`).sort().join(' '))).not.toContain(TEN_2X5.cells.map((c) => `${c.x},${c.y}`).sort().join(' '));
    expect(ten.initial.bounds).toEqual({ cols: 6, rows: 5 });
  });

  test('Phase 23a: of the partners alone, a set with a decoy that makes the number never makes the picture; only the handles do', () => {
    const expected: Record<string, ReadonlyArray<string>> = { 'ch1-n15': ['2+3+3'], 'ch1-n16': [], 'ch1-n17': [], 'ch2-n13': ['1+4+5', '2+3+5'] };
    for (const [id, traps] of Object.entries(expected)) {
      const s = CHAPTERS.flatMap((c) => c.nodes).find((n) => n.id === id)!.spec;
      if (s.kind !== 'quantity_shape') {
        throw new Error(id);
      }
      const decoyAt = s.handles!.length;
      const partners = [...s.handles!, ...s.decoys!];
      const indexed = subsets(partners.map((_, i) => i)).filter((set) => set.reduce((a, i) => a + partners[i]!, 0) === s.target);
      const withDecoy = indexed.filter((set) => set.some((i) => i >= decoyAt)).map((set) => set.map((i) => partners[i]!));
      const names = [...new Set(withDecoy.map((set) => [...set].sort((a, b) => a - b).join('+')))].sort();
      expect(`${id} ${names.join(' ')}`).toBe(`${id} ${traps.join(' ')}`);
      for (const set of withDecoy) {
        expect(`${id} ${set.join('+')} ${coversWithBars(set, s.templates[0]!, s.symmetry)}`).toBe(`${id} ${set.join('+')} false`);
      }
      expect(coversWithBars(s.handles!, s.templates[0]!, s.symmetry)).toBe(true);
    }
  });
});

describe('Phase 23b: Shape Island', () => {
  const at = (id: string) => ch(5).nodes.find((n) => n.id === id)!;

  test('eight stops after Number Island, numbers 4 to 7, a mini boss and a boss; every stop a named picture with a shadow; 21 of 46 stops are pictures', () => {
    expect(SHAPE_ISLAND_POSITION).toBe('after-ch1');
    expect(SHAPE_ISLAND_GATE).toBe('none');
    expect(SIDE_ISLANDS).toEqual(new Set(['ch5', 'ch7', 'ch8', 'ch9']));
    expect(ch(5).title).toBe('chapter.ch5.title');
    expect(ch(5).nodes.map((n) => n.id)).toEqual(['ch5-n1', 'ch5-n2', 'ch5-n3', 'ch5-n4', 'ch5-n5', 'ch5-n6', 'ch5-n7', 'ch5-n8']);
    expect(ch(5).nodes.filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch5-n4', 'ch5-n8']);
    const specs = ch(5).nodes.map((n) => n.spec);
    expect(specs.map((s) => (s.kind === 'quantity_shape' ? [s.target, s.picture, s.handles ?? 'singles', s.decoys ?? []] : s.kind))).toEqual([
      [4, 'mushroom', [3, 1], [2]],
      [5, 'duck', [4, 1], [2]],
      [5, 'tree', [3, 1, 1], [2]],
      [5, 'boat', [3, 1, 1], [2, 4]],
      [7, 'house', [1, 3, 3], [2]],
      [5, 'boat', 'singles', []],
      [6, 'dog', [3, 1, 1, 1], [2]],
      [6, 'rocket', [3, 1, 1, 1], [2]],
    ]);
    // SHADOW_POLICY: there from the start on n1 – n6; on the first ask on n7, the second on n8.
    expect(SHADOW_POLICY).toEqual({ n1: 'always', n2: 'always', n3: 'always', n4: 'always', n5: 'always', n6: 'always', n7: { onHelp: 1 }, n8: { onHelp: 2 } });
    expect(specs.map((s) => (s.kind === 'quantity_shape' ? s.shadow : null))).toEqual(['always', 'always', 'always', 'always', 'always', 'always', { onHelp: 1 }, { onHelp: 2 }]);
    // PICTURE_SYMMETRY: the duck and the dog face either way, never upside down; the rest turn.
    expect(at('ch5-n2').spec).toMatchObject({ symmetry: { rotation: false, mirror: true } });
    expect(at('ch5-n7').spec).toMatchObject({ symmetry: { rotation: false, mirror: true } });
    for (const id of ['ch5-n1', 'ch5-n3', 'ch5-n4', 'ch5-n5', 'ch5-n6', 'ch5-n8']) {
      expect(at(id).spec).not.toHaveProperty('symmetry');
    }
    expect(BOSS_ENTRANCE.has(nodeId('ch5-n8'))).toBe(false);
    // (Compare Island's ten, Phase 23d, Music Island's seventeen, Phase 25a, and
    // Christmas Island's twelve left out.)
    const all = CHAPTERS.filter((c) => !['ch6', 'ch7', 'ch8', 'ch9'].includes(c.id)).flatMap((c) => c.nodes);
    expect(all).toHaveLength(46);
    expect(all.filter((n) => n.spec.kind === 'quantity_shape')).toHaveLength(21);
    // Every mat is six columns or fewer.
    for (const n of ch(5).nodes) {
      expect(benchFor(ch(5), n).cols).toBeLessThanOrEqual(6);
    }
  });

  test('the tasks name the pictures; the reference answers take 2, 2, 3, 3, 3, 6, 4 and 4 drags', () => {
    expect(ch(5).nodes.map((n) => materializeFor(n.id).prompt)).toEqual([
      'prompt.picture.mushroom', 'prompt.picture.duck', 'prompt.picture.tree', 'prompt.picture.boat', 'prompt.picture.house', 'prompt.quantity_shape', 'prompt.picture.dog', 'prompt.picture.rocket',
    ]);
    expect(ch(5).nodes.map((n) => materializeFor(n.id).solution.length)).toEqual([2, 2, 3, 3, 3, 6, 4, 4]);
    expect(materializeFor('ch5-n8')).toMatchObject({ picture: 'rocket', shadow: { onHelp: 2 } });
  });

  test('of the partners alone, a set with a decoy that makes the number never makes the picture (n3 3+2, n4 3+2 / 4+1, n7 3+2+1, n8 3+2+1); n1 and n2\'s decoy only makes the count wrong', () => {
    const expected: Record<string, ReadonlyArray<string>> = { 'ch5-n1': [], 'ch5-n2': [], 'ch5-n3': ['2+3'], 'ch5-n4': ['1+4', '2+3'], 'ch5-n5': [], 'ch5-n7': ['1+2+3'], 'ch5-n8': ['1+2+3'] };
    for (const [id, traps] of Object.entries(expected)) {
      const s = at(id).spec;
      if (s.kind !== 'quantity_shape') {
        throw new Error(id);
      }
      const decoyAt = s.handles!.length;
      const partners = [...s.handles!, ...s.decoys!];
      const indexed = subsets(partners.map((_, i) => i)).filter((set) => set.reduce((a, i) => a + partners[i]!, 0) === s.target);
      const withDecoy = indexed.filter((set) => set.some((i) => i >= decoyAt)).map((set) => set.map((i) => partners[i]!));
      const names = [...new Set(withDecoy.map((set) => [...set].sort((a, b) => a - b).join('+')))].sort();
      expect(`${id} ${names.join(' ')}`).toBe(`${id} ${traps.join(' ')}`);
      for (const set of withDecoy) {
        expect(`${id} ${set.join('+')} ${coversWithBars(set, s.templates[0]!, s.symmetry)}`).toBe(`${id} ${set.join('+')} false`);
      }
      expect(coversWithBars(s.handles!, s.templates[0]!, s.symmetry)).toBe(true);
    }
  });

  test('the duck and the dog: mirrored they count, turned half round they do not; turned, 3 + 2 + 1 would make the dog', () => {
    const cells = (c: ReadonlyArray<{ x: number; y: number }>) => c.map((p) => `${p.x},${p.y}`).sort().join(' ');
    for (const [id, picture] of [['ch5-n2', DUCK_5], ['ch5-n7', DOG_6]] as const) {
      const sym = { rotation: false, mirror: true };
      expect(`${id} ${matchesTemplate(mirrorX(picture.cells), picture, sym)}`).toBe(`${id} true`);
      expect(`${id} ${matchesTemplate(rotate90(rotate90(picture.cells)), picture, sym)}`).toBe(`${id} false`);
      expect(cells(variants(picture, sym)[0]!)).toBe(cells(picture.cells));
    }
    expect(coversWithBars([3, 2, 1], DOG_6, { rotation: true, mirror: true })).toBe(true);
    expect(coversWithBars([3, 2, 1], DOG_6, { rotation: false, mirror: true })).toBe(false);
  });

  test('n6: the corner turns into the boat a quarter round by one block (the same boat to the judge, a shadow of its own)', () => {
    const p = materializeFor('ch5-n6');
    expect(p.steps?.map((q) => (q.kind === 'quantity_shape' ? q.template : null))).toEqual([CORNER_5, BOAT_5_C]);
    expect(p.solution.map((c) => c.type)).toEqual(['take', 'take', 'take', 'take', 'take', 'move']);
    expect(matchesTemplate(BOAT_5_C.cells, BOAT_5)).toBe(true);
    expect(BOAT_5_C.cells).not.toEqual(BOAT_5.cells);
  });
});

describe('Phase 23d: Compare Island, two numbers and a sign', () => {
  const stops = () => ch(6).nodes;
  const sides = (spec: QuestionSpec) => (spec.kind === 'sign' ? spec.rounds.map(roundOf) : []);
  const answers = (spec: QuestionSpec) => sides(spec).map((r) => r.answer);
  const runOf3 = (list: ReadonlyArray<string>) => list.some((s, i) => i >= 2 && s === list[i - 1] && s === list[i - 2]);

  test('ten stops after Take-away Island, on the way, bosses at 4 and 10; ch4 is retired and never reused', () => {
    // The last island on the way (Christmas Island, after it since 2026-12-25, is not on it).
    expect(ROAD_CHAPTERS[ROAD_CHAPTERS.length - 1]!.id).toBe('ch6');
    expect(CHAPTERS.some((c) => c.id === 'ch4')).toBe(false);
    expect(SIDE_ISLANDS.has(chapterId('ch6'))).toBe(false);
    expect(ch(6).title).toBe('chapter.ch6.title');
    expect(stops().map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10'].map((n) => `ch6-${n}`));
    expect(stops().filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch6-n4', 'ch6-n10']);
    expect(stops().every((n) => n.spec.kind === 'sign')).toBe(true);
    expect(RETIRED_STOPS[12]).toEqual(['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'].map((n) => `ch4-${n}`));
    expect(BOSS_ENTRANCE.has(nodeId('ch6-n4')) || BOSS_ENTRANCE.has(nodeId('ch6-n10'))).toBe(false);
  });

  test('the rounds (PRD §4, and Ted\'s two-digit stops 8 – 10): three a stop, four and five for the bosses', () => {
    const show = (side: ReturnType<typeof roundOf>['left']) => (side.parts !== null ? `${side.parts.join('+')}${side.beside ? '|' : ''}` : side.layout === 'tower' ? `${side.n}` : `${side.n}${side.layout[0]}`);
    expect(stops().map((n) => sides(n.spec).map((r) => `${show(r.left)} ${r.answer} ${show(r.right)}`))).toEqual([
      ['4 > 1', '1 < 3', '5 > 2'],
      ['2 = 2', '1 < 4', '3 = 3'],
      ['4 < 5', '3 > 2', '5 = 5'],
      ['6 > 2', '3 < 4', '5 = 5', '6 > 5'],
      ['3 < 4s', '4r = 4', '5r > 3'],
      ['2+1 = 3', '2+2 > 3', '1+3 < 5'],
      ['7 < 9', '8 > 6', '9 = 9'],
      ['10 > 9', '10+2| > 10', '10+1| < 10+3|'],
      ['6+6| > 10', '7+7| = 10+4|', '10+3| < 5+5+5|'],
      ['6 < 9', '4s > 3', '2+3 = 5', '10 < 4+4+4|', '7+7| > 10+3|'],
    ]);
    expect(stops().map((n) => (n.spec.kind === 'sign' ? n.spec.signs ?? '><=' : null))).toEqual([['>', '<'], ...Array(9).fill('><=')]);
  });

  test('every stop is fair (PRD §4 checks): two relations or more, never one sign three rounds running, no pair twice, every answer in the tray', () => {
    for (const n of stops()) {
      const a = answers(n.spec);
      expect(`${n.id} ${new Set(a).size >= 2}`).toBe(`${n.id} true`);
      expect(`${n.id} ${runOf3(a)}`).toBe(`${n.id} false`);
      const pairs = sides(n.spec).map((r) => JSON.stringify([r.left, r.right]));
      expect(`${n.id} ${new Set(pairs).size}`).toBe(`${n.id} ${pairs.length}`);
      const signs = n.spec.kind === 'sign' ? n.spec.signs ?? ['>', '<', '='] : [];
      expect(a.every((x) => signs.includes(x))).toBe(true);
    }
    // A boss is never lopsided: always putting the same sign wins two rounds at most.
    for (const n of stops().filter((s) => s.role === 'boss')) {
      for (const sign of ['>', '<', '=']) {
        expect(`${n.id} ${sign} ${answers(n.spec).filter((x) => x === sign).length <= 2}`).toBe(`${n.id} ${sign} true`);
      }
    }
  });

  test('the curve: up to 5 first, 6 at the mini boss, 6 – 9 at 7, two-digit numbers only from stop 8; layouts that mislead at 5, 9 and the boss', () => {
    const biggest = stops().map((n) => Math.max(...sides(n.spec).flatMap((r) => [r.left.n, r.right.n])));
    expect(biggest).toEqual([5, 4, 5, 6, 5, 5, 9, 13, 15, 14]);
    // The taller side is the fewer at least once where the layouts change.
    const misleads = (id: string) =>
      sides(at6(id).spec).some((r) => {
        const [hl, hr] = [sideShape(r.left).rows, sideShape(r.right).rows];
        return (hl > hr && r.left.n < r.right.n) || (hr > hl && r.right.n < r.left.n);
      });
    expect(['ch6-n5', 'ch6-n9', 'ch6-n10'].map(misleads)).toEqual([true, true, true]);
    // Nothing stands taller than SIGN_MAX_ROWS.
    for (const n of stops()) {
      for (const r of sides(n.spec)) {
        expect(Math.max(sideShape(r.left).rows, sideShape(r.right).rows)).toBeLessThanOrEqual(SIGN_MAX_ROWS);
      }
    }
  });

  test('the material is the last round\'s two sides already on the mat: nothing to do there, always right, and it reads back as the round', () => {
    for (const n of stops()) {
      for (const attemptVariant of [0, 1, 2, 3]) {
        const p = materialize({ ...ref('ch6', n.id), attemptVariant });
        const last = p.sign!.rounds[p.sign!.rounds.length - 1]!;
        expect(p.prompt).toBe('prompt.sign');
        expect(p.display.target).toBeNull();
        expect(p.solution).toEqual([]);
        expect(p.initial.bench.size).toBe(p.initial.units.size);
        expect(judge(p.initial, p.question).matched).toBe(true);
        expect(picturedSides(p.initial)).toEqual({ left: last.left.n, right: last.right.n, gap: sideShape(last.left).cols });
        expect(p.initial.bounds).toEqual(benchFor(ch(6), n));
      }
    }
    // Partners are partners in their own colours; a plain side is one partner.
    const twelve = materialize({ ...ref('ch6', 'ch6-n9'), attemptVariant: 0 });
    expect([...twelve.initial.groups.values()].map((g) => g.unitIds.length)).toEqual([10, 3, 5, 5, 5]);
  });

  test('"play again" asks the same rounds in another order, never one sign three times running; the first visit keeps the catalog\'s order', () => {
    for (const n of stops()) {
      const plain = sides(n.spec).map((r) => `${r.left.n}${r.answer}${r.right.n}`);
      let previous = '';
      for (let attemptVariant = 0; attemptVariant < 6; attemptVariant += 1) {
        const p = materialize({ ...ref('ch6', n.id), attemptVariant });
        const order = p.sign!.rounds.map((r) => `${r.left.n}${r.answer}${r.right.n}`);
        expect([...order].sort()).toEqual([...plain].sort());
        expect(runOf3(p.sign!.rounds.map((r) => r.answer))).toBe(false);
        if (attemptVariant === 0) {
          expect(order).toEqual(plain);
        } else if (new Set(plain).size > 1) {
          expect(`${n.id} v${attemptVariant} ${order.join() !== previous}`).toBe(`${n.id} v${attemptVariant} true`);
        }
        previous = order.join();
      }
    }
  });
});

describe('Phase 25a: Music Island, from one note to Do-Re-Mi', () => {
  const stops = () => ch(7).nodes;
  type Tune = Extract<QuestionSpec, { kind: 'melody' }>;
  const tune = (id: string): Tune => {
    const spec = ch(7).nodes.find((n) => n.id === id)!.spec;
    if (spec.kind !== 'melody') {
      throw new Error(`${id} is not a tune`);
    }
    return spec;
  };
  const notes = (id: string) => tune(id).phrases.flat();
  const DO_RE_MI = [
    [1, 2, 3, 1, 3, 1, 3],
    [2, 3, 4, 4, 3, 2, 4],
    [3, 4, 5, 3, 5, 3, 5],
    [4, 5, 6, 6, 5, 4, 6],
    [5, 1, 2, 3, 4, 5, 6],
    [6, 2, 3, 4, 5, 6, 7],
    [7, 3, 4, 5, 6, 7, 8],
    [8, 7, 6, 4, 7, 5, 8],
  ];

  test('seventeen stops after Shape Island, off the way, bosses at 4, 8, 12 and 17; the table of PRD §5 as it is', () => {
    expect(MUSIC_ISLAND_POSITION).toBe('after-ch5');
    expect(CHAPTERS.map((c) => c.id as string).indexOf('ch7')).toBe(CHAPTERS.map((c) => c.id as string).indexOf('ch5') + 1);
    expect(SIDE_ISLANDS.has(chapterId('ch7'))).toBe(true);
    expect(ch(7).title).toBe('chapter.ch7.title');
    expect(stops().map((n) => n.id)).toEqual(Array.from({ length: 17 }, (_, i) => `ch7-n${i + 1}`));
    expect(stops().filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch7-n4', 'ch7-n8', 'ch7-n12', 'ch7-n17']);
    expect(stops().map((n) => {
      const t = tune(n.id);
      return [t.range, t.cue, t.phrases, t.tune ?? null];
    })).toEqual([
      [3, 'glow', [[1], [2], [3], [1], [3], [2]], null],
      [3, 'glow', [[1, 2], [2, 3], [3, 2], [1, 3], [3, 1]], null],
      [3, 'glow', [[3, 2, 1], [1, 2, 3], [2, 3, 2], [3, 2, 1]], null],
      [3, 'digit', [[3, 2, 1], [3, 2, 1], [1, 1, 1, 1, 2, 2, 2, 2], [3, 2, 1]], 'hotcrossbuns'],
      [5, 'glow', [[4], [5], [4, 5], [5, 4], [3, 4, 5]], null],
      [5, 'digit', [[1, 2, 3, 4, 5], [5, 4, 3, 2, 1]], null],
      [5, 'digit', [[1, 3, 5], [5, 3, 1], [1, 3], [3, 5], [5, 1], [1, 5]], null],
      [5, 'digit', [[3, 2, 1, 2, 3, 3, 3], [2, 2, 2, 3, 5, 5], [3, 2, 1, 2, 3, 3, 3, 3], [2, 2, 3, 2, 1]], 'mary'],
      [4, 'digit', DO_RE_MI.slice(0, 2), null],
      [6, 'glow', [[6], [5, 6], [6, 5], DO_RE_MI[2], DO_RE_MI[3]], null],
      [5, 'digit', [[5, 3, 5, 3, 5, 3, 1], [2, 4, 3, 2, 5], [5, 3, 5, 3, 5, 3, 1], [2, 4, 3, 2, 1]], 'painter'],
      [6, 'digit', [[1, 1, 5, 5, 6, 6, 5], [4, 4, 3, 3, 2, 2, 1], [5, 5, 4, 4, 3, 3, 2], [5, 5, 4, 4, 3, 3, 2], [1, 1, 5, 5, 6, 6, 5], [4, 4, 3, 3, 2, 2, 1]], 'twinkle'],
      [7, 'glow', [[7], [6, 7], [7, 6], [5, 6, 7], DO_RE_MI[5]], null],
      [8, 'glow', [[1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1], DO_RE_MI[6]], null],
      [6, 'digit', DO_RE_MI.slice(0, 4), null],
      [8, 'digit', DO_RE_MI.slice(4), null],
      [8, 'digit', DO_RE_MI, 'doremi'],
    ]);
    // Notes counted from the phrases, never copied by hand (PRD review #12: n7 is 14, not 15).
    expect(notes('ch7-n7')).toHaveLength(14);
    expect(notes('ch7-n17')).toHaveLength(56);
  });

  test('every phrase is 1 – 8 notes in the range, the range is the highest digit used; a boss has four phrases or more; only n12, n15, n16, n17 save their progress', () => {
    for (const n of stops()) {
      const t = tune(n.id);
      for (const phrase of t.phrases) {
        expect(phrase.length).toBeGreaterThanOrEqual(1);
        expect(phrase.length).toBeLessThanOrEqual(8);
        expect(phrase.every((d) => d >= 1 && d <= t.range)).toBe(true);
      }
      expect(`${n.id} ${Math.max(...t.phrases.flat())}`).toBe(`${n.id} ${t.range}`);
      if (n.role === 'boss') {
        expect(t.phrases.length).toBeGreaterThanOrEqual(4);
      }
      if (t.resume === true) {
        expect(t.phrases.length).toBeGreaterThanOrEqual(4);
      }
    }
    expect(stops().filter((n) => tune(n.id).resume === true).map((n) => n.id)).toEqual(['ch7-n12', 'ch7-n15', 'ch7-n16', 'ch7-n17']);
  });

  test('the keys light by themselves only where a note comes in, and every note comes in on such a stop (n14: high do, the dot)', () => {
    const glows = stops().filter((n) => tune(n.id).cue === 'glow').map((n) => n.id);
    expect(glows).toEqual(['ch7-n1', 'ch7-n2', 'ch7-n3', 'ch7-n5', 'ch7-n10', 'ch7-n13', 'ch7-n14']);
    const seen = new Set<number>();
    for (const n of stops()) {
      const fresh = [...new Set(notes(n.id))].filter((d) => !seen.has(d));
      if (fresh.length > 0) {
        expect(`${n.id} ${tune(n.id).cue}`).toBe(`${n.id} glow`);
      }
      fresh.forEach((d) => seen.add(d));
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(stops().findIndex((n) => notes(n.id).includes(8))).toBe(13);
  });

  test('each boss its twist: the first song with keys that no longer light, seven to a phrase, a whole song of six phrases, all eight keys and 56 notes', () => {
    const before = (id: string) => stops().slice(0, stops().findIndex((n) => n.id === id));
    // ★4: the first song, and the first stop that only reads the score.
    expect(tune('ch7-n4')).toMatchObject({ cue: 'digit', tune: 'hotcrossbuns' });
    expect(before('ch7-n4').every((n) => tune(n.id).cue === 'glow' && tune(n.id).tune === undefined)).toBe(true);
    // ★8: long phrases for the first time (most of them six notes or more;
    // ★4's one long phrase is four 1s and four 2s), and the longest tune yet.
    const longOnes = (id: string) => tune(id).phrases.filter((p) => p.length >= 6).length / tune(id).phrases.length;
    expect(longOnes('ch7-n8')).toBeGreaterThan(0.5);
    expect(before('ch7-n8').every((n) => longOnes(n.id) <= 0.5 && notes(n.id).length < notes('ch7-n8').length)).toBe(true);
    // ★12: all of Twinkle, six phrases of seven (BOSS_TUNE_LENGTH 'full').
    expect(BOSS_TUNE_LENGTH).toBe('full');
    expect(tune('ch7-n12').phrases.map((p) => p.length)).toEqual([7, 7, 7, 7, 7, 7]);
    expect(notes('ch7-n12')).toHaveLength(42);
    // ★17: all eight keys, eight phrases, 56 notes; the two halves before it are its halves.
    expect(tune('ch7-n17').range).toBe(8);
    expect(tune('ch7-n17').phrases).toHaveLength(8);
    expect(new Set(notes('ch7-n17')).size).toBe(8);
    expect([...tune('ch7-n15').phrases, ...tune('ch7-n16').phrases]).toEqual(tune('ch7-n17').phrases);
    // Each Do-Re-Mi phrase starts on the note it names (Doe = 1 … Tea = 7, back to Do = 1̇).
    expect(tune('ch7-n17').phrases.map((p) => p[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('a stop\'s material is the digits its tune uses, one block each, on a one-row mat; the same on every visit; nothing to do on it', () => {
    for (const n of stops()) {
      for (const attemptVariant of [0, 1]) {
        const p = materialize({ ...ref('ch7', n.id), attemptVariant });
        const digits = [...new Set(notes(n.id))].sort((a, b) => a - b);
        expect(p.melody).toEqual({ range: tune(n.id).range, cue: tune(n.id).cue, phrases: tune(n.id).phrases, tune: tune(n.id).tune ?? null, resume: tune(n.id).resume === true });
        expect(p.initial.bounds).toEqual({ cols: digits.length, rows: 1 });
        expect([...p.initial.bench.values()].map((c) => c.x).sort()).toEqual(digits.map((_, i) => i));
        expect([...picturedDigits(p.initial)!.values()].sort()).toEqual(digits);
        expect(p.solution).toEqual([]);
        expect(judge(p.initial, p.question).matched).toBe(true);
        expect(p.prompt).toBe(tune(n.id).cue === 'glow' ? 'prompt.melody.glow' : 'prompt.melody.digit');
        expect(p.display.target).toBeNull();
      }
    }
    // High do wears do's colour.
    const big = materialize(ref('ch7', 'ch7-n14')).initial;
    const hues = [...big.units.values()].map((u) => u.hue);
    expect(hues[0]).toBe('n1');
    expect(hues[7]).toBe('n1');
  });

  test('review S5: every stop has a title in both languages, from one place: its song\'s name, else its own', () => {
    for (const n of stops()) {
      const key = melodyTitleKey(n.id, tune(n.id).tune);
      expect(key).toBe(tune(n.id).tune !== undefined ? `tune.${tune(n.id).tune}` : `stop.ch7.${n.id.slice(4)}`);
      for (const lang of ['zh', 'en'] as const) {
        expect(format(key, lang).length).toBeGreaterThan(0);
      }
    }
    expect(stops().filter((n) => tune(n.id).tune === undefined)).toHaveLength(12);
    expect(() => melodyTitleKey('ch7-n99', undefined)).toThrow('copy: unknown key stop.ch7.n99');
  });
});

describe('2026-12-25: Christmas Island, find the pattern', () => {
  const stops = () => ch(8).nodes;
  const at = (id: string) => stops().find((n) => n.id === id)!;
  const show = (spec: QuestionSpec) => (spec.kind === 'garland' ? spec.rounds.map((r) => `${r.unit.join('')} ×${r.length} _${r.gaps.join(',')} [${r.bulbs.join('')}]`) : []);

  test('twelve stops, at the end of the map; a holiday island: off the way, not one of the islands the trophy is about; bosses at 6 and 12', () => {
    expect(CONTENT_VERSION).toBeGreaterThanOrEqual(14);
    expect(CONTENT_CHANGES[14]).toEqual([]);
    expect(CHRISTMAS_ISLAND_POSITION).toBe('append');
    // Last until Fireworks Island came after it.
    expect(CHAPTERS.filter((c) => c.id !== 'ch9').at(-1)!.id).toBe('ch8');
    expect(HOLIDAY_ISLANDS.has(chapterId('ch8'))).toBe(true);
    expect(SIDE_ISLANDS.has(chapterId('ch8'))).toBe(true);
    expect(ROAD_CHAPTERS).toEqual(CHAPTERS.slice(0, 6));
    expect(ch(8).title).toBe('chapter.ch8.title');
    expect(stops().map((n) => n.id)).toEqual(Array.from({ length: 12 }, (_, i) => `ch8-n${i + 1}`));
    expect(stops().filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch8-n6', 'ch8-n12']);
    expect(stops().map((n) => (n.spec.kind === 'garland' ? n.spec.scene : n.spec.kind))).toEqual([
      'string', 'quantity_shape', 'string', 'melody', 'string', 'wreath', 'string', 'quantity_shape', 'string', 'quantity_shape', 'string', 'tree',
    ]);
  });

  test('the table of PRD §2 as it is: unit, sockets, the empty ones, the box', () => {
    expect(stops().filter((n) => n.spec.kind === 'garland').map((n) => [n.id, ...show(n.spec)])).toEqual([
      ['ch8-n1', '13 ×6 _5 [13]', '52 ×6 _4,5 [25]', '31 ×8 _5,6,7 [13]'],
      ['ch8-n3', '24 ×8 _3 [24]', '53 ×6 _4,5 [135]', '41 ×8 _4,5,6,7 [124]'],
      ['ch8-n5', '133 ×9 _6,7,8 [13]', '442 ×9 _6,7,8 [24]', '522 ×9 _6,7,8 [25]'],
      ['ch8-n6', '13 ×8 _7 [13]', '32 ×8 _5,6,7 [123]', '133 ×9 _7,8 [123]'],
      ['ch8-n7', '255 ×9 _3 [25]', '441 ×9 _5 [124]', '335 ×9 _3,4 [135]'],
      ['ch8-n9', '135 ×9 _6,7,8 [135]', '123 ×9 _6,7,8 [123]', '251 ×9 _3,4 [125]'],
      ['ch8-n11', ' ×8 _0,1,2,3,4,5,6,7 [12345]'],
      ['ch8-n12', '13 ×15 _7,8 [123]', '311 ×15 _3,8,12 [123]', '123 ×15 _6,7,8,9 [123]'],
    ]);
    expect(stops().filter((n) => n.spec.kind === 'garland' && n.spec.free === true).map((n) => n.id)).toEqual(['ch8-n11']);
    // The first line each stop opens with.
    expect(stops().map((n) => materializeFor(n.id).prompt)).toEqual([
      'prompt.garland.next', 'prompt.picture.xmastree', 'prompt.garland.missing', 'prompt.bells', 'prompt.garland.next', 'prompt.garland.missing',
      'prompt.garland.missing', 'prompt.picture.reindeer', 'prompt.garland.next', 'prompt.picture.present', 'prompt.garland.free', 'prompt.garland.missing',
    ]);
  });

  test('the bells: the second half of the Jingle Bells chorus, 25 notes from do to so, each with its beat, 32 beats in all; the next bell lights up; nothing saved half way', () => {
    const spec = at('ch8-n4').spec;
    if (spec.kind !== 'melody') {
      throw new Error('ch8-n4 is not a tune');
    }
    expect(spec).toMatchObject({ range: 5, cue: 'glow', tune: 'jinglebells', instrument: 'bells' });
    expect(spec.resume).toBeUndefined();
    expect(spec.phrases.map((p) => p.join(''))).toEqual(['333333', '35123', '4444433', '3355421']);
    expect(spec.phrases.flat()).toHaveLength(25);
    expect(spec.beats!.map((b) => b.length)).toEqual(spec.phrases.map((p) => p.length));
    expect(spec.beats!.map((b) => b.reduce((a, x) => a + x, 0))).toEqual([8, 8, 7, 9]);
    expect(melodyTitleKey('ch8-n4', spec.tune)).toBe('tune.jinglebells');
    // Every other tune stays on the piano, with no beats.
    for (const n of ch(7).nodes) {
      expect(n.spec).not.toHaveProperty('instrument');
      expect(n.spec).not.toHaveProperty('beats');
    }
  });

  test('three shadow pictures of lying partners: a tree of 1, 3, 5, 1; a reindeer of 1, 1, 3, 1; a present of 1, 1, 5, 3, 3; never upside down; the decoy 2 never makes one', () => {
    const expected = [['ch8-n2', 10, 'xmastree', XMASTREE_10, [1, 3, 5, 1], ['1+2+3+5', '2+3+5']], ['ch8-n8', 6, 'reindeer', REINDEER_6, [1, 1, 3, 1], ['1+2+3']], ['ch8-n10', 13, 'present', PRESENT_13, [1, 1, 5, 3, 3], ['2+3+3+5']]] as const;
    const upright = { rotation: false, mirror: true };
    for (const [id, target, picture, template, handles, traps] of expected) {
      const s = at(id).spec;
      expect(s).toEqual({ kind: 'quantity_shape', target, templates: [template], symmetry: upright, extra: 1, handles, decoys: [2], picture, shadow: 'always' });
      if (s.kind !== 'quantity_shape') {
        throw new Error(id);
      }
      expect(coversWithBars(handles, template, upright)).toBe(true);
      const partners = [...handles, 2];
      const withDecoy = subsets(partners.map((_, i) => i)).filter((set) => set.includes(handles.length) && set.reduce((a, i) => a + partners[i]!, 0) === target);
      const names = [...new Set(withDecoy.map((set) => set.map((i) => partners[i]!).sort((a, b) => a - b).join('+')))].sort();
      expect(`${id} ${names.filter((n) => traps.includes(n as never)).join(' ')} ${names.length}`).toBe(`${id} ${names.join(' ')} ${names.length}`);
      for (const set of withDecoy) {
        expect(`${id} ${coversWithBars(set.map((i) => partners[i]!), template, upright)}`).toBe(`${id} false`);
      }
      expect(matchesTemplate(rotate90(rotate90(template.cells)), template, upright)).toBe(false);
      expect(materializeFor(id).solution).toHaveLength(handles.length);
      expect(materializeFor(id).solution.every((c) => c.type === 'takeGroup')).toBe(true);
    }
  });

  test('every string has a title in both languages, and so have the three pictures', () => {
    for (const n of stops()) {
      const key = n.spec.kind === 'garland' ? garlandTitleKey(n.spec) : n.spec.kind === 'quantity_shape' ? `picture.${n.spec.picture}` : 'tune.jinglebells';
      for (const lang of ['zh', 'en'] as const) {
        expect(format(key as ReturnType<typeof garlandTitleKey>, lang).length).toBeGreaterThan(0);
      }
    }
    expect(stops().flatMap((n) => (n.spec.kind === 'garland' ? [format(garlandTitleKey(n.spec), 'zh')] : []))).toEqual(['彩灯', '彩灯', '彩灯', '花环', '彩灯', '彩灯', '我的彩灯', '大圣诞树']);
  });
});

describe('2026-12-25: Fireworks Island, as many on the other side', () => {
  const stops = () => ch(9).nodes;
  const at = (id: string) => stops().find((n) => n.id === id)!;

  test('nine stops, last on the map; the second holiday island, off the way; bosses at 4 and 9; its page shows the big firework she made', () => {
    expect(CONTENT_VERSION).toBe(15);
    expect(CONTENT_CHANGES[15]).toEqual([]);
    expect(NEW_YEAR_ISLAND_POSITION).toBe('append');
    expect(CHAPTERS.at(-1)!.id).toBe('ch9');
    expect(HOLIDAY_ISLANDS).toEqual(new Set(['ch8', 'ch9']));
    expect(SIDE_ISLANDS.has(chapterId('ch9'))).toBe(true);
    expect(ROAD_CHAPTERS).toEqual(CHAPTERS.slice(0, 6));
    expect(ISLAND_SHOWCASE).toEqual({ ch3: 'ch3-n4', ch9: 'ch9-n7' });
    expect(ch(9).title).toBe('chapter.ch9.title');
    expect(stops().map((n) => n.id)).toEqual(Array.from({ length: 9 }, (_, i) => `ch9-n${i + 1}`));
    expect(stops().filter((n) => n.role === 'boss').map((n) => n.id)).toEqual(['ch9-n4', 'ch9-n9']);
  });

  test('the table of PRD §2 as it is: the lit half and the tray', () => {
    expect(stops().flatMap((n) => (n.spec.kind === 'firework' ? [[n.id, ...n.spec.rounds.map((r) => `${r.rows.join('/')} < ${r.tray.join(' ')}`), n.spec.free === true ? 'free' : (n.spec.ending ?? '')]] : []))).toEqual([
      ['ch9-n1', '3 < 3 1', '2 < 2 4', '4 < 2 4 5', ''],
      ['ch9-n2', '1/3 < 1 3 5', '2/1 < 1 2 4', '3/2 < 2 3 4', ''],
      ['ch9-n3', ' < 1 2 3 4 5', 'free'],
      ['ch9-n4', '2/1/2 < 1 2 2 3', '1/3/1 < 1 1 3 4', 'bridge'],
      ['ch9-n6', '3 < 1 2 4', '4 < 2 2 3', '5 < 2 3 4', ''],
      ['ch9-n7', ' < 5 3 2 2 1 1 1', 'free'],
      ['ch9-n9', '2/3 < 1 1 3 4', '1/2/2 < 1 1 1 2 3', 'newyear'],
    ]);
    expect(stops().map((n) => materializeFor(n.id).prompt)).toEqual([
      'prompt.firework', 'prompt.firework', 'prompt.firework.free', 'prompt.firework', 'prompt.sign', 'prompt.firework', 'prompt.firework.free', 'prompt.picture.bridge', 'prompt.firework',
    ]);
    const signs = materializeFor('ch9-n5').sign!.rounds;
    expect(signs.map((r) => `${r.left.n} ${r.answer} ${r.right.n}`).sort()).toEqual(['3 = 3', '4 = 4', '6 > 5']);
  });

  test('the bridge: ten cells in one piece, the same left and right, from lying partners 3, 1, 1 and 5; never upside down; the decoy 2 never makes it', () => {
    const upright = { rotation: false, mirror: true };
    expect(at('ch9-n8').spec).toEqual({ kind: 'quantity_shape', target: 10, templates: [BRIDGE_10], symmetry: upright, extra: 1, handles: [3, 1, 1, 5], decoys: [2], picture: 'bridge', shadow: 'always' });
    expect(BRIDGE_10.cells).toHaveLength(10);
    expect(BRIDGE_10.cells.every((c) => BRIDGE_10.cells.some((d) => d.x === 4 - c.x && d.y === c.y))).toBe(true);
    expect(coversWithBars([3, 1, 1, 5], BRIDGE_10, upright)).toBe(true);
    const partners = [3, 1, 1, 5, 2];
    const withDecoy = subsets(partners.map((_, i) => i)).filter((set) => set.includes(4) && set.reduce((a, i) => a + partners[i]!, 0) === 10);
    expect(withDecoy.map((set) => set.map((i) => partners[i]!).sort((a, b) => a - b).join('+'))).toEqual(['2+3+5']);
    expect(withDecoy.some((set) => coversWithBars(set.map((i) => partners[i]!), BRIDGE_10, upright))).toBe(false);
    expect(matchesTemplate(rotate90(rotate90(BRIDGE_10.cells)), BRIDGE_10, upright)).toBe(false);
    const p = materializeFor('ch9-n8');
    expect(p.solution).toHaveLength(4);
    expect(p.solution.every((c) => c.type === 'takeGroup')).toBe(true);
  });

  test('every stop has a title in both languages', () => {
    const names = (lang: 'zh' | 'en') => stops().flatMap((n) => (n.spec.kind === 'firework' ? [format(fireworkTitleKey(n.spec), lang)] : []));
    expect(names('zh')).toEqual(['烟花', '烟花', '我的烟花', '烟花', '烟花', '我的烟花', '跨年夜']);
    expect(names('en')).toEqual(['Firework', 'Firework', 'My firework', 'Firework', 'Firework', 'My firework', 'New Year\'s Eve']);
    // "Two too many" is spoken as 两个, not 二个.
    expect(format('feedback.firework.long' as never, 'zh', { k: 2 }, { numbers: 'word' })).toBe('多了 两 个');
    expect(format('feedback.firework.more' as never, 'zh', { k: 2 }, { numbers: 'word' })).toBe('还差 两 个');
    expect(format('feedback.firework.double' as never, 'zh', { n: 2, t: 4 }, { numbers: 'word' })).toBe('二 和 二 是 四');
  });
});

function materializeFor(id: string) {
  return materialize(ref(id.slice(0, 3), id));
}

function groupSizeOf(p: ReturnType<typeof materializeFor>, id: NonNullable<ReturnType<typeof materializeFor>['given']>): number {
  return p.initial.groups.get(id)!.unitIds.length;
}

// Every sub-multiset of sizes (by position).
function subsets(sizes: ReadonlyArray<number>): ReadonlyArray<ReadonlyArray<number>> {
  return sizes.reduce<ReadonlyArray<ReadonlyArray<number>>>((all, n) => [...all, ...all.map((set) => [...set, n])], [[]]);
}

// Can rigid partner bars (one row up to 5, a partner is never turned) cover
// some turn of the picture exactly? Tries every way, from the top-left gap.
function coversWithBars(sizes: ReadonlyArray<number>, picture: ShapeTemplate, symmetry = DEFAULT_SYMMETRY): boolean {
  const bar = (n: number) => Array.from({ length: Math.min(n, 5) }, (_, x) => ({ x, y: 0 })).concat(Array.from({ length: Math.max(0, n - 5) }, (_, x) => ({ x, y: 1 })));
  return variants(picture, symmetry).some((cells) => {
    const key = (c: { x: number; y: number }) => `${c.x},${c.y}`;
    const inside = new Set(cells.map(key));
    const order = [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
    const fill = (left: ReadonlyArray<number>, covered: ReadonlySet<string>): boolean => {
      const next = order.find((c) => !covered.has(key(c)));
      if (next === undefined) {
        return left.length === 0;
      }
      return left.some((n, i) => {
        const mine = bar(n).map((c) => key({ x: c.x + next.x, y: c.y + next.y }));
        return mine.every((k) => inside.has(k) && !covered.has(k)) && fill(left.filter((_, j) => j !== i), new Set([...covered, ...mine]));
      });
    };
    return fill(sizes, new Set());
  });
}
