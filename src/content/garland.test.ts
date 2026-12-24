import { apply, createBenchState, judge } from '../core';
import { benchFor, fitBench } from './bench';
import { CONTENT_VERSION, findChapter } from './catalog';
import { GARLAND_MAX, GARLAND_TOP, GARLAND_TREE_ROWS, garlandAsk, garlandBounds, garlandCells, garlandRounds, garlandTitleKey, garlandWork, picturedGarland, settled, wholeUnits } from './garland';
import { materialize, materializeNode } from './generate';
import { chapterId, nodeId } from './ids';
import { presetMaterial } from './material';
import { picturedDigits } from './melody';
import type { GarlandRound, GarlandRoundSpec, GarlandScene, NodeSpec, Puzzle, PuzzleRef, QuestionSpec } from './schema';
import { validate } from './validate';

type Garland = Extract<QuestionSpec, { kind: 'garland' }>;

const ref = (node: string, attemptVariant = 0, seed = 1): PuzzleRef => ({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId(node), attemptVariant, seed });
const lights = (): ReadonlyArray<{ readonly node: NodeSpec; readonly spec: Garland }> =>
  findChapter(chapterId('ch8')).nodes.flatMap((node) => (node.spec.kind === 'garland' ? [{ node, spec: node.spec }] : []));
const judged = () => lights().filter(({ spec }) => spec.free !== true);
const g = (unit: ReadonlyArray<number>, length: number, gaps: ReadonlyArray<number>, bulbs: ReadonlyArray<number>): GarlandRoundSpec => ({ unit, length, gaps, bulbs });
const full = (r: GarlandRoundSpec): GarlandRound => ({ ...r, answer: Array.from({ length: r.length }, (_, i) => r.unit[i % r.unit.length]!) });
const alike = (unit: ReadonlyArray<number>) => unit.map((n) => unit.indexOf(n)).join();

// Christmas Island's lights (2026-12-25, docs/christmas-island-prd.md §2, §7.1).
describe('garland.ts: where the lights hang', () => {
  test('a string is a row, the wreath runs clockwise from the top, the tree is three rows in the middle', () => {
    const at = (scene: GarlandScene, n: number) => garlandCells(scene, n).map((c) => `${c.x},${c.y}`).join(' ');
    expect(at('string', 3)).toBe('0,0 1,0 2,0');
    expect(at('wreath', 8)).toBe('1,0 2,0 2,1 2,2 1,2 0,2 0,1 0,0');
    expect(at('wreath', 9)).toBe('2,0 3,0 4,2 4,3 3,4 1,4 0,3 0,2 1,0');
    expect(at('tree', 15)).toBe('2,0 3,0 4,0 1,1 2,1 3,1 4,1 5,1 0,2 1,2 2,2 3,2 4,2 5,2 6,2');
    expect(GARLAND_TREE_ROWS.reduce((a, b) => a + b, 0)).toBe(GARLAND_MAX.tree);
    for (const [scene, n] of [['string', 9], ['wreath', 8], ['wreath', 9], ['tree', 15]] as const) {
      expect(new Set(garlandCells(scene, n).map((c) => `${c.x},${c.y}`)).size).toBe(n);
    }
  });

  test('a wreath of 7 or a tree of 14 is a content bug', () => {
    expect(() => garlandCells('wreath', 7)).toThrow(/a wreath has 8 or 9 lights, not 7/);
    expect(() => garlandCells('tree', 14)).toThrow(/a tree has 15 lights, not 14/);
  });

  test('the mat is exactly the last round\'s string; the free one has a row for every kind of light', () => {
    const spec = (scene: GarlandScene, ...rounds: GarlandRoundSpec[]): Garland => ({ kind: 'garland', scene, rounds });
    expect(garlandBounds(spec('string', g([1, 3], 6, [5], [1, 3]), g([1, 3], 8, [7], [1, 3])))).toEqual({ cols: 8, rows: 1 });
    expect(garlandBounds(spec('wreath', g([1, 3], 8, [7], [1, 3])))).toEqual({ cols: 3, rows: 3 });
    expect(garlandBounds(spec('wreath', g([1, 3, 3], 9, [8], [1, 3])))).toEqual({ cols: 5, rows: 5 });
    expect(garlandBounds(spec('tree', g([1, 3], 15, [7], [1, 3])))).toEqual({ cols: 7, rows: 3 });
    expect(() => garlandBounds(spec('string'))).toThrow(/at least one round/);
    const eleven = lights().find(({ spec: s }) => s.free === true)!;
    expect(fitBench(eleven.spec)).toEqual({ cols: 8, rows: 5 });
  });
});

describe('garland.ts: what a round asks', () => {
  test('whole units: the ones with no empty socket in them', () => {
    expect(wholeUnits(g([1, 3], 6, [5], [1, 3]))).toBe(2);
    expect(wholeUnits(g([1, 3], 6, [], [1, 3]))).toBe(3);
    expect(wholeUnits(g([2, 5, 5], 9, [3], [2, 5]))).toBe(2);
    expect(wholeUnits(g([3, 1, 1], 15, [3, 8, 12], [1, 2, 3]))).toBe(2);
    // A tree of ABAB… stops part way through a unit; that last light is no unit.
    expect(wholeUnits(g([1, 3], 15, [], [1, 3]))).toBe(7);
    expect(wholeUnits(g([], 8, [0], [1]))).toBe(0);
  });

  test('one answer only: 1 3 1 _ 1 3 1 could be a unit of four with anything in the gap; one more light before the gap settles it', () => {
    expect(settled(full(g([1, 3], 7, [3], [1, 3])), 'string')).toBe(true);
    expect(settled({ unit: [1, 3], length: 8, gaps: [3, 7], bulbs: [1, 3], answer: [1, 3, 1, 3, 1, 3, 1, 3] }, 'string')).toBe(false);
    expect(settled(full(g([1, 3], 8, [4], [1, 3])), 'string')).toBe(true);
    // Read as a unit of two it fits the lights that hang, and gives another answer.
    expect(settled({ unit: [1, 3, 1, 5], length: 8, gaps: [3, 7], bulbs: [1, 3, 5], answer: [1, 3, 1, 5, 1, 3, 1, 5] }, 'string')).toBe(false);
    // On a ring only a unit that goes round evenly counts.
    expect(settled(full(g([1, 3, 3], 9, [7, 8], [1, 2, 3])), 'wreath')).toBe(true);
  });

  test('what comes next, or which is missing: a gap with lights after it, or a ring', () => {
    expect(garlandAsk('string', g([1, 3], 8, [5, 6, 7], [1, 3]))).toBe('next');
    expect(garlandAsk('string', g([2, 4], 8, [3], [2, 4]))).toBe('missing');
    expect(garlandAsk('string', g([1, 3], 8, [4, 7], [1, 3]))).toBe('missing');
    expect(garlandAsk('wreath', g([1, 3], 8, [7], [1, 3]))).toBe('missing');
    expect(garlandAsk('tree', g([1, 3], 15, [7, 8], [1, 2, 3]))).toBe('missing');
    expect(garlandAsk('string', g([], 8, [0, 1, 2, 3, 4, 5, 6, 7], [1]))).toBe('free');
    expect(['string', 'wreath', 'tree'].map((scene) => garlandTitleKey({ scene: scene as GarlandScene }))).toEqual(['stop.garland.string', 'stop.garland.wreath', 'stop.garland.tree']);
    expect(garlandTitleKey({ scene: 'string', free: true })).toBe('stop.garland.free');
  });
});

describe('garland.ts: "play again" keeps the pattern and changes the numbers', () => {
  const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
  const VARIANTS = [1, 2, 3, 4];

  test('the first visit has the table\'s own numbers, whatever the seed; the same ref always deals the same', () => {
    for (const { node, spec } of lights()) {
      for (const seed of SEEDS.slice(0, 20)) {
        expect(garlandRounds(ref(node.id, 0, seed), spec).map(({ answer: _answer, ...r }) => r)).toEqual(spec.rounds);
        expect(garlandRounds(ref(node.id, 3, seed), spec)).toEqual(garlandRounds(ref(node.id, 3, seed), spec));
      }
    }
  });

  test('800 visits a stop: sockets, lengths and order stay; the box keeps as many kinds and has the unit\'s; numbers the scene allows; no unit twice in a visit, none the round had last time', () => {
    const bad: string[] = [];
    for (const { node, spec } of judged()) {
      const { scene } = spec;
      for (const seed of SEEDS) {
        let previous = garlandRounds(ref(node.id, 0, seed), spec);
        for (const v of VARIANTS) {
          const rounds = garlandRounds(ref(node.id, v, seed), spec);
          const where = `${node.id} seed ${seed} v${v}`;
          const say = (what: string, ok: boolean) => (ok ? undefined : bad.push(`${where}: ${what} ${JSON.stringify(rounds.map((r) => r.unit))}`));
          say('no unit twice', new Set(rounds.map((r) => r.unit.join())).size === rounds.length);
          rounds.forEach((r, i) => {
            const was = spec.rounds[i]!;
            say('not last time\'s', r.unit.join() !== previous[i]!.unit.join());
            say('the same sockets', r.length === was.length && r.gaps === was.gaps);
            say('the same pattern', alike(r.unit) === alike(was.unit) && r.bulbs.length === was.bulbs.length);
            say('a box in order with the unit in it', r.unit.every((n) => r.bulbs.includes(n)) && r.bulbs.every((n, k) => n >= 1 && n <= GARLAND_TOP[scene] && (k === 0 || n > r.bulbs[k - 1]!)));
            say('the answer', r.answer.length === r.length && r.answer.every((n, k) => n === r.unit[k % r.unit.length]));
            const kinds = [...new Set(r.unit)].sort((a, b) => a - b);
            if (kinds.length === 2) {
              say('two kinds far enough apart', scene === 'string' ? kinds[1]! - kinds[0]! >= 2 : kinds.join() !== '1,2');
            }
            if (scene === 'wreath' && r.length === 9) {
              say('a wreath of 9 is 1 and 3', ['1,3,3', '3,1,1'].includes(r.unit.join()));
            }
            say('two whole units', wholeUnits(r) >= 2);
            say('one answer', settled(r, scene));
          });
          previous = rounds;
        }
      }
    }
    expect(bad).toEqual([]);
  });

  test('the numbers really change: over many seeds every stop has asked a good many different units', () => {
    for (const { node, spec } of judged()) {
      const units = new Set(SEEDS.flatMap((seed) => garlandRounds(ref(node.id, 1, seed), spec).map((r) => r.unit.join())));
      expect(`${node.id} ${units.size >= (spec.scene === 'string' ? 12 : 5)}`).toBe(`${node.id} true`);
    }
  });

  test('a round with no other numbers to have keeps the table\'s; the free string never changes', () => {
    // A wreath of 9 may only be 1 with 3, so this one (which the catalog does not have) has no other.
    const odd: Garland = { kind: 'garland', scene: 'wreath', rounds: [g([1, 2, 3], 9, [8], [1, 2, 3])] };
    expect(garlandRounds(ref('ch8-n6', 2), odd)).toEqual(odd.rounds.map(full));
    const eleven = lights().find(({ spec }) => spec.free === true)!;
    expect(garlandRounds(ref('ch8-n11', 5, 77), eleven.spec)).toEqual([{ ...eleven.spec.rounds[0]!, answer: [] }]);
  });

  test('every stop materializes and validates over 40 seeds and three more visits, on the same mat each time', () => {
    for (const { node } of judged()) {
      const bounds = benchFor(findChapter(chapterId('ch8')), node);
      for (const seed of SEEDS.slice(0, 40)) {
        for (const v of [0, 1, 2, 3]) {
          const p = materialize(ref(node.id, v, seed));
          expect(p.initial.bounds).toEqual(bounds);
          const last = p.garland!.rounds[p.garland!.rounds.length - 1]!;
          expect(picturedGarland(p.initial)!.map((b) => b.n)).toEqual(last.answer);
        }
      }
    }
  });
});

describe('garland.ts: the picture a string leaves', () => {
  test('every light on the mat, one block each in its number\'s colour, nothing to do; read back in the order the string runs', () => {
    const p = materialize(ref('ch8-n12'));
    expect(p.garland).toMatchObject({ scene: 'tree', free: false });
    expect(p.solution).toEqual([]);
    expect(p.display).toEqual({ target: null, operands: null, template: null, partnerIds: [] });
    expect(judge(p.initial, p.question).matched).toBe(true);
    expect([...p.initial.units.values()].slice(0, 4).map((u) => `${u.id} ${u.hue}`)).toEqual(['ch8-n12-v0-b0-g1 n1', 'ch8-n12-v0-b1-g2 n2', 'ch8-n12-v0-b2-g3 n3', 'ch8-n12-v0-b3-g1 n1']);
    // The archive sorts blocks by id, b10 before b2: the sockets still come back in order.
    const sorted = { ...p.initial, bench: new Map([...p.initial.bench].sort(([a], [b]) => (a < b ? -1 : 1))) };
    expect([...sorted.bench.keys()][2]).toBe('ch8-n12-v0-b10-g2');
    const back = picturedGarland(sorted)!;
    expect(back.map((b) => b.seat)).toEqual(Array.from({ length: 15 }, (_, i) => i));
    expect(back.map((b) => b.n)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3]);
    expect(back.map((b) => ({ x: b.x, y: b.y }))).toEqual(garlandCells('tree', 15));
    expect(garlandWork(p, [])).toBe(p.initial);
  });

  test('blocks, a tune\'s notes and an empty mat are not a string of lights, nor lights a tune', () => {
    expect(picturedGarland(presetMaterial(3, { cols: 4, rows: 3 }, 'q'))).toBeNull();
    expect(picturedGarland(createBenchState({ units: [], bounds: { cols: 1, rows: 1 } }))).toBeNull();
    expect(picturedGarland(materialize(ref('ch8-n4')).initial)).toBeNull();
    expect(picturedDigits(materialize(ref('ch8-n1')).initial)).toBeNull();
  });

  test('the free string: a light of every kind for every socket, in the tray; hung as she likes it, right as soon as it is full; a light changed is a new string', () => {
    const p = materialize(ref('ch8-n11'));
    expect(p.garland!.free).toBe(true);
    expect(p.initial.units.size).toBe(40);
    expect(p.initial.bench.size).toBe(0);
    expect(p.question).toEqual({ kind: 'quantity', target: 8 });
    expect(p.solution).toHaveLength(8);
    const mine = [5, 5, 5, 5, 5, 5, 5, 5];
    const work = garlandWork(p, mine);
    expect(judge(work, p.question).matched).toBe(true);
    expect(picturedGarland(work)!.map((b) => `${b.seat}:${b.n}@${b.x},${b.y}`)).toEqual(mine.map((n, i) => `${i}:${n}@${i},0`));
    const changed = garlandWork(p, [5, 5, 1, 5, 5, 5, 5, 5]);
    expect(picturedGarland(changed)!.map((b) => b.n)).toEqual([5, 5, 1, 5, 5, 5, 5, 5]);
    expect(changed.units).toBe(p.initial.units);
    // The reference answer is a string like any other.
    const reference = p.solution.reduce((s, cmd) => {
      const r = apply(s, cmd);
      if (!r.ok) {
        throw new Error(r.reason);
      }
      return r.value;
    }, p.initial);
    expect(picturedGarland(reference)!.map((b) => b.n)).toEqual([1, 2, 1, 2, 1, 2, 1, 2]);
  });

  test('a string that is not full, a light the box never had, and a stop without lights are bugs', () => {
    const p = materialize(ref('ch8-n11'));
    expect(() => garlandWork(p, [1, 2, 3])).toThrow(/not a full string of 8/);
    expect(() => garlandWork(p, [1, 2, 3, 4, 5, 6, 1, 2])).toThrow(/not a full string/);
    expect(() => garlandWork(materialize(ref('ch8-n2')), [1])).toThrow(/ch8-n2 has no lights to hang/);
    // A mat the lights do not fit.
    const one = lights()[0]!;
    expect(() => materializeNode(one.node, { cols: 3, rows: 1 }, ref('ch8-n1'))).toThrow(/could not hang a light/);
  });
});

describe('validate: a garland a child could not finish, or could read two ways, is refused', () => {
  const make = (scene: GarlandScene, round: GarlandRoundSpec, attemptVariant = 0) => {
    const spec: Garland = { kind: 'garland', scene, rounds: [round] };
    return materializeNode({ id: nodeId('ch8-n1'), role: 'normal', spec }, fitBench(spec), ref('ch8-n1', attemptVariant));
  };

  test('a round like the table\'s passes', () => {
    expect(() => make('string', g([1, 3], 6, [5], [1, 3]))).not.toThrow();
    expect(() => make('tree', g([1, 2], 15, [7], [1, 2, 3]))).not.toThrow();
  });

  test.each([
    ['a unit of one', 'string', g([1], 6, [5], [1]), /two or three lights/],
    ['a unit of four', 'string', g([1, 2, 3, 4], 8, [7], [1, 2, 3, 4]), /two or three lights/],
    ['a unit all alike', 'string', g([2, 2], 6, [5], [2]), /at least two kinds/],
    ['a string that stops part way', 'string', g([1, 3], 7, [6], [1, 3]), /whole units on a string or a wreath/],
    ['a wreath whose ends do not meet', 'wreath', g([1, 2, 3], 8, [7], [1, 2, 3]), /whole units on a string or a wreath/],
    ['a string of ten', 'string', g([1, 3], 10, [9], [1, 3]), /at most 9 lights/],
    ['no empty socket', 'string', g([1, 3], 6, [], [1, 3]), /empty sockets/],
    ['a socket past the end', 'string', g([1, 3], 6, [6], [1, 3]), /empty sockets 6/],
    ['sockets out of order', 'string', g([1, 3], 8, [7, 6], [1, 3]), /empty sockets 7 6 are not in order/],
    ['a socket twice', 'string', g([1, 3], 8, [7, 7], [1, 3]), /empty sockets/],
    ['a light the box does not hold', 'string', g([1, 3], 6, [5], [1, 2]), /holds every light/],
    ['a box out of order', 'string', g([1, 3], 6, [5], [3, 1]), /in order/],
    ['a 6 on a string', 'string', g([1, 6], 6, [5], [1, 6]), /1 to 5/],
    ['a 4 on a wreath', 'wreath', g([1, 4], 8, [7], [1, 4]), /1 to 3/],
    ['a 5 on the tree', 'tree', g([1, 5], 15, [7], [1, 5]), /1 to 3/],
    ['one whole unit', 'string', g([1, 3], 6, [3, 5], [1, 3]), /only 1 whole unit/],
    ['a gap that could be anything (1 3 1 _ 1 3 1 _)', 'string', g([1, 3], 8, [3, 7], [1, 3]), /read another way/],
  ] as const)('%s', (_name, scene, round, message) => {
    expect(() => make(scene, round)).toThrow(message);
  });

  test('a puzzle that does not match its spec: other rounds, other numbers on the first visit, a changed answer, lights off the mat', () => {
    const { node, spec } = lights()[0]!;
    const p = materialize(ref(node.id));
    const rounds = p.garland!.rounds;
    const withRounds = (next: ReadonlyArray<GarlandRound>): Puzzle => ({ ...p, garland: { ...p.garland!, rounds: next } });
    expect(() => validate(p, spec)).not.toThrow();
    expect(() => validate(withRounds(rounds.slice(1)), spec)).toThrow(/asks its spec's rounds, in order/);
    expect(() => validate(withRounds([rounds[1]!, rounds[0]!, rounds[2]!]), spec)).toThrow(/asks its spec's rounds, in order/);
    expect(() => validate({ ...p, garland: { ...p.garland!, scene: 'wreath' } }, spec)).toThrow(/asks its spec's rounds/);
    expect(() => validate(withRounds([full(g([1, 4], 6, [5], [1, 4])), ...rounds.slice(1)]), spec)).toThrow(/first visit has its spec's own numbers/);
    expect(() => validate(withRounds([{ ...rounds[0]!, answer: [1, 3, 1, 3, 1, 1] }, ...rounds.slice(1)]), spec)).toThrow(/the unit again and again/);
    expect(() => validate({ ...p, question: { kind: 'quantity', target: 7 } }, spec)).toThrow(/judged as its 8 lights/);
    // The last round's picture is not another round's.
    const other = materialize(ref(node.id, 1));
    expect(() => validate({ ...p, initial: other.initial }, spec)).toThrow(/material is its last round/);
    expect(() => validate(p, { kind: 'quantity', targets: [8], extra: 1 })).toThrow();
    expect(() => validate({ ...p, garland: undefined } as unknown as Puzzle, spec)).toThrow(/asks its spec's rounds/);
    const plain = materializeNode({ id: nodeId('q'), role: 'normal', spec: { kind: 'quantity', targets: [3], extra: 1 } }, { cols: 4, rows: 3 }, ref('ch8-n1'));
    expect(() => validate({ ...plain, garland: p.garland } as Puzzle, { kind: 'quantity', targets: [3], extra: 1 })).toThrow(/comes from a garland spec/);
  });

  test('the free string: one row of nothing but empty sockets, and all its lights in the tray', () => {
    const free = (round: GarlandRoundSpec, scene: GarlandScene = 'string') => {
      const spec: Garland = { kind: 'garland', scene, rounds: [round], free: true };
      return materializeNode({ id: nodeId('ch8-n11'), role: 'normal', spec }, fitBench(spec), ref('ch8-n11'));
    };
    expect(() => free(g([], 4, [0, 1, 2, 3], [1, 2]))).not.toThrow();
    expect(() => free(g([], 4, [1, 2, 3], [1, 2]))).toThrow(/one row of empty sockets/);
    expect(() => free(g([], 4, [0, 1, 2, 3], [2, 1]))).toThrow(/one row of empty sockets/);
    expect(() => free(g([], 10, Array.from({ length: 10 }, (_, i) => i), [1, 2]))).toThrow(/one row of empty sockets/);
    expect(() => free(g([], 4, [0, 1, 2, 3], [1, 2]), 'wreath')).toThrow(/one row of empty sockets/);
    const { spec } = lights().find(({ spec: s }) => s.free === true)!;
    const p = materialize(ref('ch8-n11'));
    expect(() => validate({ ...p, initial: garlandWork(p, [1, 1, 1, 1, 1, 1, 1, 1]) }, spec)).toThrow(/in the tray/);
  });
});

describe('the bells: a tune on another instrument, with beats', () => {
  const four = findChapter(chapterId('ch8')).nodes.find((n) => n.id === 'ch8-n4')!;
  const spec = four.spec as Extract<QuestionSpec, { kind: 'melody' }>;
  const make = (over: Partial<typeof spec>) => {
    const s = { ...spec, ...over };
    return materializeNode({ ...four, spec: s }, fitBench(s), ref('ch8-n4'));
  };

  test('the puzzle carries the instrument and the beats; a piano tune has neither field at all', () => {
    const p = materialize(ref('ch8-n4'));
    expect(p.melody).toEqual({ range: 5, cue: 'glow', phrases: spec.phrases, tune: 'jinglebells', resume: false, instrument: 'bells', beats: spec.beats });
    expect(p.prompt).toBe('prompt.bells');
    const piano = materialize({ ...ref('ch7-n4'), chapterId: chapterId('ch7') });
    expect(Object.keys(piano.melody!)).toEqual(['range', 'cue', 'phrases', 'tune', 'resume']);
  });

  test('a beat for every note, each longer than nothing; the puzzle is the spec\'s', () => {
    expect(() => make({})).not.toThrow();
    expect(() => make({ beats: spec.beats!.slice(1) })).toThrow(/one beat for every note/);
    expect(() => make({ beats: [[1], ...spec.beats!.slice(1)] })).toThrow(/one beat for every note/);
    expect(() => make({ beats: [[1, 1, 2, 1, 1, 0], ...spec.beats!.slice(1)] })).toThrow(/one beat for every note/);
    const p = make({});
    expect(() => validate({ ...p, melody: { ...p.melody!, instrument: undefined } }, spec)).toThrow(/tune as it is/);
    expect(() => validate({ ...p, melody: { ...p.melody!, beats: [] } }, spec)).toThrow(/tune as it is/);
  });
});
