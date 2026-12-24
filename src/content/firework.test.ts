import { apply, judge } from '../core';
import type { BenchState } from '../core';
import { benchFor, fitBench } from './bench';
import { CONTENT_VERSION, findChapter } from './catalog';
import {
  FIREWORK_FREE,
  FIREWORK_MAX,
  VARIANT_FLIPS,
  dropBar,
  fireworkBounds,
  fireworkFullRows,
  fireworkTitleKey,
  fireworkWork,
  nextMove,
  picturedFirework,
  startOf,
  stuckStates,
} from './firework';
import type { RoundState } from './firework';
import { picturedGarland } from './garland';
import { materialize, materializeNode } from './generate';
import { chapterId, nodeId } from './ids';
import { hueFor, presetMaterial } from './material';
import { picturedDigits } from './melody';
import type { FireworkRoundSpec, NodeSpec, Puzzle, PuzzleRef, QuestionSpec } from './schema';
import { validate } from './validate';

type Firework = Extract<QuestionSpec, { kind: 'firework' }>;

const ref = (node: string, attemptVariant = 0, seed = 1): PuzzleRef => ({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch9'), nodeId: nodeId(node), attemptVariant, seed });
const fireworks = (): ReadonlyArray<{ readonly node: NodeSpec; readonly spec: Firework }> =>
  findChapter(chapterId('ch9')).nodes.flatMap((node) => (node.spec.kind === 'firework' ? [{ node, spec: node.spec }] : []));
const judged = () => fireworks().filter(({ spec }) => spec.free !== true);
const r = (rows: ReadonlyArray<number>, tray: ReadonlyArray<number>): FireworkRoundSpec => ({ rows, tray });
const sum = (list: ReadonlyArray<number>) => list.reduce((a, b) => a + b, 0);
const text = (s: RoundState) => `${s.rows.map((x) => x.join('+') || '-').join('/')} | ${s.tray.join(' ')}`;

// Every state a child can reach by dropping any bar on any row.
function reachable(round: FireworkRoundSpec): ReadonlyArray<RoundState> {
  const seen = new Map([[text(startOf(round)), startOf(round)]]);
  const queue = [startOf(round)];
  for (let s = queue.pop(); s !== undefined; s = queue.pop()) {
    for (let row = 0; row < round.rows.length; row += 1) {
      for (let bar = 0; bar < s.tray.length; bar += 1) {
        const next = dropBar(round.rows, s, bar, row).state;
        if (!seen.has(text(next))) {
          seen.set(text(next), next);
          queue.push(next);
        }
      }
    }
  }
  return [...seen.values()];
}

// Fireworks Island (2026-12-25, docs/fireworks-island-prd.md §2, §3.1, §6.1).
describe('firework.ts: what a dropped bar does', () => {
  test('as many: full; fewer: it stays; longer than the row: nothing changes', () => {
    const round = r([4], [2, 4, 5]);
    const start = startOf(round);
    expect(text(start)).toBe('- | 2 4 5');
    const full = dropBar(round.rows, start, 1, 0);
    expect([full.result, text(full.state), full.back]).toEqual(['full', '4 | 2 5', []]);
    const short = dropBar(round.rows, start, 0, 0);
    expect([short.result, text(short.state), short.back]).toEqual(['short', '2 | 4 5', []]);
    const long = dropBar(round.rows, start, 2, 0);
    expect(long.result).toBe('too-long');
    expect(long.state).toBe(start);
  });

  test('a second bar goes on beside the first; one there is no room for sends the others back and stays, even when it fills the row alone', () => {
    const five = r([5], [2, 3, 4]);
    const two = dropBar(five.rows, startOf(five), 0, 0).state;
    const full = dropBar(five.rows, two, 0, 0);
    expect([full.result, text(full.state), full.back]).toEqual(['full', '2+3 | 4', []]);
    const swapped = dropBar(five.rows, two, 1, 0);
    expect([swapped.result, text(swapped.state), swapped.back]).toEqual(['swapped', '4 | 3 2', [2]]);
    const three = r([3], [3, 1]);
    const one = dropBar(three.rows, startOf(three), 1, 0).state;
    const alone = dropBar(three.rows, one, 0, 0);
    expect([alone.result, text(alone.state), alone.back]).toEqual(['full', '3 | 1', [1]]);
  });

  test('a full row is locked; the other rows are not touched; a bar or a row there is not is a bug', () => {
    const round = r([2, 1, 2], [1, 2, 2, 3]);
    const top = dropBar(round.rows, startOf(round), 1, 0).state;
    expect(text(top)).toBe('2/-/- | 1 2 3');
    const again = dropBar(round.rows, top, 0, 0);
    expect(again.result).toBe('too-long');
    expect(again.state).toBe(top);
    expect(() => dropBar(round.rows, top, 3, 1)).toThrow(/no bar 3 or no row 1/);
    expect(() => dropBar(round.rows, top, 0, 3)).toThrow(/no bar 0 or no row 3/);
  });

  test('no bar is ever lost or made, no row ever holds more than it wants, over every state of every round', () => {
    const bad: string[] = [];
    for (const { node, spec } of judged()) {
      for (const round of spec.rounds) {
        const all = [...round.tray].sort().join();
        for (const s of reachable(round)) {
          if ([...s.rows.flat(), ...s.tray].sort().join() !== all || s.rows.some((x, i) => sum(x) > round.rows[i]!)) {
            bad.push(`${node.id} ${text(s)}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('firework.ts: the way to the end', () => {
  test('from every state of every round there is a next bar, and following it always ends, in as many steps as bars at the most', () => {
    const bad: string[] = [];
    for (const { node, spec } of judged()) {
      for (const round of spec.rounds) {
        expect(`${node.id} ${stuckStates(round)}`).toBe(`${node.id} 0`);
        for (const from of reachable(round)) {
          let s = from;
          let steps = 0;
          for (let m = nextMove(round.rows, s); m !== null; m = nextMove(round.rows, s)) {
            const drop = dropBar(round.rows, s, m.bar, m.row);
            if (m.fill[0] !== s.tray[m.bar] || drop.result === 'too-long' || steps > round.tray.length) {
              bad.push(`${node.id} ${text(from)}: ${text(s)}`);
              break;
            }
            s = drop.state;
            steps += 1;
          }
          if (!s.rows.every((x, i) => sum(x) === round.rows[i])) {
            bad.push(`${node.id} ${text(from)} ends at ${text(s)}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  test('the top row first; one bar, or the two that make it; what is there already counts; null once every row is full', () => {
    const two = r([1, 3], [1, 3, 5]);
    expect(nextMove(two.rows, startOf(two))).toEqual({ bar: 0, row: 0, fill: [1] });
    const six = r([3], [1, 2, 4]);
    expect(nextMove(six.rows, startOf(six))).toEqual({ bar: 0, row: 0, fill: [1, 2] });
    expect(nextMove(six.rows, { rows: [[2]], tray: [1, 4] })).toEqual({ bar: 0, row: 0, fill: [1] });
    // The 3 on the 4 has no 1 to go with it: swap it out for a 2, then the other.
    const four = r([4], [2, 2, 3]);
    expect(nextMove(four.rows, { rows: [[3]], tray: [2, 2] })).toEqual({ bar: 0, row: 0, fill: [2, 2] });
    expect(nextMove(six.rows, { rows: [[1, 2]], tray: [4] })).toBeNull();
    // The free stop has no end to help her to.
    expect(nextMove([], { rows: [], tray: [1, 2, 3, 4, 5] })).toBeNull();
  });

  test('a tray that can leave her stuck is counted, one that can never fill the rows too', () => {
    // The 2 on the 2 / the 1 and 1 on the 3: nothing left for the 3 but swapping what is there.
    expect(stuckStates(r([2, 2], [2, 1, 3]))).toBeGreaterThan(0);
    expect(nextMove([5], { rows: [[]], tray: [2, 2] })).toBeNull();
  });
});

describe('firework.ts: the picture a firework leaves', () => {
  test('both halves of the last round on the mat, the same left and right, a row in its number\'s colour whichever bars made it; nothing to do', () => {
    const p = materialize(ref('ch9-n9'));
    expect(p.firework).toEqual({ rounds: expect.any(Array), lit: 'left', free: false, ending: 'newyear' });
    expect(p.initial.bounds).toEqual({ cols: 4, rows: 3 });
    expect(p.solution).toEqual([]);
    expect(p.display).toEqual({ target: null, operands: null, template: null, partnerIds: [] });
    expect(judge(p.initial, p.question).matched).toBe(true);
    expect(p.question).toEqual({ kind: 'quantity', target: 10 });
    expect([...p.initial.bench].map(([id, c]) => `${id.slice('ch9-n9-v0-'.length)}@${c.x},${c.y} ${p.initial.units.get(id)!.hue}`)).toEqual([
      'f0-l0@1,0 n1', 'f0-r0@2,0 n1', 'f1-l0@1,1 n2', 'f1-r0@2,1 n2', 'f1-l1@0,1 n2', 'f1-r1@3,1 n2', 'f2-l0@1,2 n2', 'f2-r0@2,2 n2', 'f2-l1@0,2 n2', 'f2-r1@3,2 n2',
    ]);
    // Read back whatever order the archive keeps the blocks in.
    const sorted = { ...p.initial, bench: new Map([...p.initial.bench].reverse()) };
    expect(picturedFirework(sorted)).toEqual({ rows: [[1], [2], [2]], bars: [] });
    expect(fireworkWork(p, [])).toBe(p.initial);
  });

  test('every stop materializes and validates over seeds and visits; the numbers and the tray stay, only the lit half changes sides', () => {
    expect(VARIANT_FLIPS).toBe(true);
    for (const { node, spec } of fireworks()) {
      const bounds = benchFor(findChapter(chapterId('ch9')), node);
      for (const v of [0, 1, 2, 3]) {
        for (const seed of [1, 77, 4242]) {
          const p = materialize(ref(node.id, v, seed));
          expect(p.initial.bounds).toEqual(bounds);
          expect(p.firework!.rounds).toBe(spec.rounds);
          expect(`${node.id} v${v} ${p.firework!.lit}`).toBe(`${node.id} v${v} ${spec.free !== true && v % 2 === 1 ? 'right' : 'left'}`);
          if (spec.free !== true) {
            expect(picturedFirework(p.initial)!.rows).toEqual(spec.rounds.at(-1)!.rows.map((n) => [n]));
          }
        }
      }
    }
  });

  test('blocks, a tune\'s notes, a string of lights and an empty mat are not a firework, nor a firework any of them', () => {
    const at = (chapter: string, node: string) => materialize({ ...ref(node), chapterId: chapterId(chapter) }).initial;
    expect(picturedFirework(presetMaterial(3, { cols: 4, rows: 3 }, 'q'))).toBeNull();
    expect(picturedFirework(at('ch8', 'ch8-n1'))).toBeNull();
    expect(picturedFirework(at('ch8', 'ch8-n4'))).toBeNull();
    expect(picturedFirework(at('ch9', 'ch9-n5'))).toBeNull();
    expect(picturedFirework(at('ch9', 'ch9-n3'))).toBeNull();
    const mine = fireworkWork(materialize(ref('ch9-n3')), [[0], [], []]);
    for (const work of [at('ch9', 'ch9-n1'), mine]) {
      expect(picturedGarland(work)).toBeNull();
      expect(picturedDigits(work)).toBeNull();
    }
  });

  test('her own: every bar in the tray; each row from the line outwards, empty rows and all, read back as she built it, in any order of blocks', () => {
    const p = materialize(ref('ch9-n7', 1));
    expect(p.firework).toMatchObject({ free: true, lit: 'left', ending: null });
    expect(p.initial.bench.size).toBe(0);
    expect(p.initial.units.size).toBe(FIREWORK_FREE.cols * FIREWORK_FREE.rows);
    // Tray: 5 3 2 2 1 1 1. Top row a 1, a 3 and another 1; nothing in the middle; the 2 (the second one) below.
    const mine = [[4, 1, 6], [], [3]];
    const work = fireworkWork(p, mine);
    expect(work.bench.size).toBe(7);
    expect(work.units).toBe(p.initial.units);
    const back = { rows: [[1, 3, 1], [], [2]], bars: mine };
    expect(picturedFirework(work)).toEqual(back);
    expect(picturedFirework({ ...work, bench: new Map([...work.bench].sort(([a], [b]) => (a < b ? -1 : 1))) })).toEqual(back);
    // The line is at the mat's right edge; a bar keeps its own number's colour.
    expect([...work.bench].map(([id, c]) => `${c.x},${c.y} ${work.units.get(id)!.hue}`)).toEqual([`4,0 ${hueFor(1)}`, `3,0 ${hueFor(3)}`, `2,0 ${hueFor(3)}`, `1,0 ${hueFor(3)}`, `0,0 ${hueFor(1)}`, `4,2 ${hueFor(2)}`, `3,2 ${hueFor(2)}`]);
    // Rows left out at the end are empty rows.
    expect(picturedFirework(fireworkWork(p, [[0]]))).toEqual({ rows: [[5], [], []], bars: [[0], [], []] });
  });

  test('the free stops\' reference answer has every bar on it: 5, 4 1, 3 2 and 5, 3 2, 2 1 1 1', () => {
    for (const [id, rows] of [['ch9-n3', [[5], [4, 1], [3, 2]]], ['ch9-n7', [[5], [3, 2], [2, 1, 1, 1]]]] as const) {
      const p = materialize(ref(id));
      const done = p.solution.reduce<BenchState>((s, cmd) => {
        const next = apply(s, cmd);
        if (!next.ok) {
          throw new Error(next.reason);
        }
        return next.value;
      }, p.initial);
      expect(judge(done, p.question).matched).toBe(true);
      expect(picturedFirework(done)!.rows).toEqual(rows);
      expect(picturedFirework(fireworkWork(p, fireworkFullRows(p.firework!.rounds[0]!.tray)))).toEqual(picturedFirework(done));
    }
    expect(() => fireworkFullRows([4, 4, 4, 3])).toThrow(/do not fill 3 rows of 5/);
  });

  test('a firework with nothing on it, a bar used twice or never dealt, a row past five, a fourth row, and a stop without fireworks are bugs', () => {
    const p = materialize(ref('ch9-n3'));
    for (const rows of [[], [[], [], []], [[0], [0]], [[5]], [[4, 0]], [[0], [1], [2], [3]]]) {
      expect(() => fireworkWork(p, rows)).toThrow(/is not a firework from the bars 1 2 3 4 5/);
    }
    expect(() => fireworkWork(materialize(ref('ch9-n8')), [[0]])).toThrow(/ch9-n8 has no firework to light/);
    // A mat the sparks do not fit.
    expect(() => materializeNode(fireworks()[0]!.node, { cols: 4, rows: 1 }, ref('ch9-n1'))).toThrow(/could not put a spark up/);
    expect(() => fireworkBounds({ kind: 'firework', rounds: [] })).toThrow(/at least one round/);
  });

  test('what a stop\'s firework is called', () => {
    expect(fireworks().map(({ spec }) => fireworkTitleKey(spec))).toEqual(['stop.firework', 'stop.firework', 'stop.firework.free', 'stop.firework', 'stop.firework', 'stop.firework.free', 'stop.firework.newyear']);
  });
});

describe('validate: a firework a child could not finish, or that teaches the wrong thing, is refused', () => {
  const make = (rounds: ReadonlyArray<FireworkRoundSpec>, more: Partial<Firework> = {}) => {
    const spec: Firework = { kind: 'firework', rounds, ...more };
    return materializeNode({ id: nodeId('ch9-n1'), role: 'normal', spec }, fitBench(spec), ref('ch9-n1'));
  };

  test('a round like the table\'s passes', () => {
    expect(() => make([r([3], [3, 1])])).not.toThrow();
    expect(() => make([r([2, 1, 2], [1, 2, 2, 3])], { ending: 'bridge' })).not.toThrow();
  });

  test.each([
    ['four rows', r([1, 1, 1, 1], [1, 1, 1, 1, 2]), /one to 3 rows/],
    ['a row of none', r([2, 0], [2, 1]), /from 1 to 5/],
    ['a bar of 6', r([3], [3, 6]), /from 1 to 5/],
    ['six on a side', r([3, 3], [3, 3, 1]), new RegExp(`6 on a side, at most ${FIREWORK_MAX.side}`)],
    ['no bar too many', r([3], [1, 2]), /needs a bar too many/],
    ['a bar as long as the whole side', r([1, 3], [1, 3, 4]), /as many as the whole side/],
    ['bars that cannot make it', r([5], [2, 2, 2]), /to get stuck/],
    ['a way to get stuck', r([2, 2], [2, 1, 3]), /to get stuck/],
  ] as const)('%s', (_name, round, message) => {
    expect(() => make([round])).toThrow(message);
    // In the middle of a stop just the same.
    expect(() => make([r([3], [3, 1]), round, r([3], [3, 1])])).toThrow(message);
  });

  test('the free stop: one round, no lit half, no ending, bars that fill three rows of five exactly', () => {
    const free = (rounds: ReadonlyArray<FireworkRoundSpec>, more: Partial<Firework> = {}) => make(rounds, { free: true, ...more });
    expect(() => free([r([], [5, 5, 5])])).not.toThrow();
    expect(() => free([r([], [5, 5, 4])])).toThrow();
    expect(() => free([r([3], [1, 2, 3, 4, 5])])).toThrow(/one round of bars that make 15/);
    expect(() => free([r([], [1, 2, 3, 4, 5])], { ending: 'bridge' })).toThrow(/one round of bars that make 15/);
    expect(() => free([r([], [1, 2, 3, 4, 5]), r([], [1, 2, 3, 4, 5])])).toThrow(/one round of bars that make 15/);
    const { spec } = fireworks().find(({ spec: s }) => s.free === true)!;
    const p = materialize(ref('ch9-n3'));
    expect(() => validate({ ...p, initial: fireworkWork(p, [[0]]) }, spec)).toThrow(/deals its bars in the tray/);
  });

  test('a puzzle that does not match its spec: other rounds, the wrong half, another ending, a half missing, another colour', () => {
    const { node, spec } = fireworks()[1]!;
    const p = materialize(ref(node.id));
    const f = p.firework!;
    expect(() => validate(p, spec)).not.toThrow();
    for (const other of [{ ...f, rounds: f.rounds.slice(1) }, { ...f, lit: 'right' as const }, { ...f, ending: 'bridge' as const }, { ...f, free: true }]) {
      expect(() => validate({ ...p, firework: other }, spec)).toThrow(/asks its spec's rounds as they are/);
    }
    expect(() => validate({ ...p, firework: undefined } as unknown as Puzzle, spec)).toThrow(/asks its spec's rounds as they are/);
    expect(() => validate({ ...p, question: { kind: 'quantity', target: 5 } }, spec)).toThrow(/judged as all its blocks/);
    const [first] = p.initial.bench.keys();
    expect(() => validate({ ...p, initial: { ...p.initial, units: new Map(p.initial.units).set(first!, { id: first!, hue: hueFor(5) }) } }, spec)).toThrow(/both halves on the mat/);
    // Another stop's picture with as many blocks.
    expect(() => validate({ ...p, initial: materialize(ref('ch9-n4')).initial }, spec)).toThrow(/both halves on the mat/);
    const plain = materializeNode({ id: nodeId('q'), role: 'normal', spec: { kind: 'quantity', targets: [3], extra: 1 } }, { cols: 4, rows: 3 }, ref('ch9-n1'));
    expect(() => validate({ ...plain, firework: f } as Puzzle, { kind: 'quantity', targets: [3], extra: 1 })).toThrow(/comes from a firework spec/);
  });
});
