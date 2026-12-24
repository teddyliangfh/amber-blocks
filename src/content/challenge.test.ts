import { apply, judge } from '../core';
import type { BenchState } from '../core';
import { CHAPTERS } from './catalog';
import { BRIDGE_10, BOAT_5, BOAT_5_C, BRICK_2X4, CORNER_3, CORNER_5, DOG_6, DUCK_5, HOUSE_7, LINE_4, L_4, PLUS_5, PRESENT_13, REINDEER_6, RING_8, ROCKET_6, SQUARE_2X2, SQUARE_3X3, STAIRS_10, STAIRS_6, S_4, TEN_2X5, TEN_STANDING, TOWER_2X3, TREE_5, T_4, XMASTREE_10 } from './catalog/shapes';
import { CHALLENGE_RULES, CHALLENGE_SHADOW, challengeCap, nextChallenge } from './challenge';
import type { Challenge } from './challenge';
import { nodeId } from './ids';
import type { NodeId } from './ids';
import { validate } from './validate';

const order = CHAPTERS.flatMap((c) => c.nodes.map((n) => n.id));
// Every stop up to and including `last`, finished.
const upTo = (last: string): ReadonlySet<NodeId> => new Set(order.slice(0, order.indexOf(nodeId(last)) + 1));
const none: ReadonlySet<NodeId> = new Set();
const all: ReadonlySet<NodeId> = new Set(order);

const SHAPES = new Map([
  [SQUARE_2X2, 'square'],
  [CORNER_3, 'corner'],
  [LINE_4, 'line'],
  [TOWER_2X3, 'tower'],
  [BRICK_2X4, 'brick'],
  [TEN_2X5, 'ten'],
  [STAIRS_6, 'stairs'],
  [T_4, 'mushroom'],
  [S_4, 'zigzag'],
  [L_4, 'boot'],
  [PLUS_5, 'plus'],
  [RING_8, 'ring'],
  [SQUARE_3X3, 'big square'],
  [TEN_STANDING, 'standing ten'],
  [STAIRS_10, 'big stairs'],
  [DUCK_5, 'duck'],
  [TREE_5, 'tree'],
  [BOAT_5, 'boat'],
  [HOUSE_7, 'house'],
  [CORNER_5, 'big corner'],
  [BOAT_5_C, 'boat turned'],
  [DOG_6, 'dog'],
  [ROCKET_6, 'rocket'],
]);
const shapeOf = (c: Challenge) => (c.puzzle.question.kind === 'quantity_shape' ? SHAPES.get(c.puzzle.question.template) : undefined);

function many(done: ReadonlySet<NodeId>, count = 300): ReadonlyArray<Challenge> {
  return Array.from({ length: count }, (_, seed) => nextChallenge(done, seed * 7919 + 1));
}

function replay(initial: BenchState, c: Challenge): BenchState {
  return c.puzzle.solution.reduce((s, cmd) => {
    const r = apply(s, cmd);
    if (!r.ok) {
      throw new Error(r.reason);
    }
    return r.value;
  }, initial);
}

describe('free play random puzzles (Phase 21): they follow progress', () => {
  test('the same progress, seed and last puzzle give the same puzzle', () => {
    const last = nextChallenge(all, 5);
    expect(nextChallenge(all, 42, last)).toEqual(nextChallenge(all, 42, last));
    expect(nextChallenge(none, 9)).toEqual(nextChallenge(none, 9));
  });

  test('the cap: the biggest number of a finished stop, never under 3', () => {
    expect(CHALLENGE_RULES.startCap).toBe(3);
    expect(challengeCap(none)).toBe(3);
    expect(challengeCap(upTo('ch1-n1'))).toBe(3);
    expect(challengeCap(upTo('ch1-n3'))).toBe(4);
    expect(challengeCap(upTo('ch1-n8'))).toBe(8);
    expect(challengeCap(upTo('ch1-n12'))).toBe(17);
    // A parent who started on Join Island: only what was finished there counts.
    expect(challengeCap(new Set([nodeId('ch2-n1'), nodeId('ch2-n2')]))).toBe(3);
    expect(challengeCap(new Set([nodeId('ch2-n12')]))).toBe(13);
    // An id this build does not know is ignored.
    expect(challengeCap(new Set([nodeId('ch99-n9')]))).toBe(3);
  });

  test('Phase 25a: Music Island finished raises no cap (high do is a key, not 8 blocks), and no random puzzle is a tune', () => {
    const music = new Set(CHAPTERS.find((c) => c.id === 'ch7')!.nodes.map((n) => n.id));
    expect(music.size).toBe(17);
    expect(challengeCap(music)).toBe(3);
    expect(challengeCap(new Set([...upTo('ch1-n3'), ...music]))).toBe(4);
    expect(challengeCap(new Set([...order].filter((id) => !music.has(id))))).toBe(challengeCap(all));
    expect(many(new Set([...upTo('ch1-n12'), ...music]), 200).every((c) => c.puzzle.melody === undefined && c.n <= 17)).toBe(true);
  });

  test('2026-12-25: Christmas Island does not count: open from the first day, its pictures of 10 and 13 raise no cap and never come up, and no random puzzle is a string of lights', () => {
    const xmas = new Set(CHAPTERS.find((c) => c.id === 'ch8')!.nodes.map((n) => n.id));
    expect(xmas.size).toBe(12);
    expect(challengeCap(xmas)).toBe(3);
    expect(challengeCap(new Set([...upTo('ch1-n3'), ...xmas]))).toBe(4);
    // Only Christmas Island finished: the puzzles of someone who has finished nothing, one for one.
    expect(many(xmas, 200)).toEqual(many(none, 200));
    // Everything finished: the same as without it, none of its pictures, no lights, no bells.
    const got = many(all, 1500);
    expect(got).toEqual(many(new Set([...all].filter((id) => !xmas.has(id))), 1500));
    const pictures = [XMASTREE_10, REINDEER_6, PRESENT_13];
    expect(got.filter((c) => c.puzzle.garland !== undefined || c.puzzle.melody !== undefined || (c.puzzle.question.kind === 'quantity_shape' && pictures.includes(c.puzzle.question.template)))).toEqual([]);
  });

  test('2026-12-25: nor does Fireworks Island: no cap raised, not its bridge, no random puzzle is a firework', () => {
    const island = new Set(CHAPTERS.find((c) => c.id === 'ch9')!.nodes.map((n) => n.id));
    expect(island.size).toBe(9);
    expect(challengeCap(island)).toBe(3);
    expect(many(island, 200)).toEqual(many(none, 200));
    const got = many(all, 1500);
    expect(got).toEqual(many(new Set([...all].filter((id) => !island.has(id))), 1500));
    expect(got.filter((c) => c.puzzle.firework !== undefined || (c.puzzle.question.kind === 'quantity_shape' && c.puzzle.question.template === BRIDGE_10))).toEqual([]);
  });

  test('nothing finished: only numbers 1 to 3, all three of them', () => {
    const got = many(none);
    expect(new Set(got.map((c) => c.kind))).toEqual(new Set(['quantity']));
    expect(new Set(got.map((c) => c.n))).toEqual(new Set([1, 2, 3]));
    for (const c of got) {
      expect(c.puzzle.question).toEqual({ kind: 'quantity', target: c.n });
      expect(c.puzzle.prompt).toBe('prompt.quantity');
    }
  });

  test('after the first shape stop: shapes too, only the square, nothing over 4', () => {
    const got = many(upTo('ch1-n3'));
    expect(new Set(got.map((c) => c.kind))).toEqual(new Set(['quantity', 'quantity_shape']));
    expect(new Set(got.filter((c) => c.kind === 'quantity_shape').map(shapeOf))).toEqual(new Set(['square']));
    expect(Math.max(...got.map((c) => c.n))).toBe(4);
  });

  test('Number Island finished: the ten pictures it showed (five since Phase 23a), numbers up to 17 carried as partners past 6, no sums yet', () => {
    const got = many(upTo('ch1-n12'), 900);
    expect(new Set(got.map((c) => c.kind))).toEqual(new Set(['quantity', 'quantity_shape']));
    expect(new Set(got.filter((c) => c.kind === 'quantity_shape').map(shapeOf))).toEqual(new Set(['square', 'corner', 'line', 'tower', 'brick', 'mushroom', 'zigzag', 'boot', 'plus', 'ring', 'big square', 'standing ten']));
    expect(Math.max(...got.map((c) => c.n))).toBe(17);
    for (const c of got.filter((x) => x.kind === 'quantity')) {
      const singles = c.puzzle.solution.filter((cmd) => cmd.type === 'take').length;
      expect(`${c.n} ${singles <= CHALLENGE_RULES.maxSingles}`).toBe(`${c.n} true`);
      // Past six, the number comes as partners with a decoy, as on Number Island.
      if (c.n > CHALLENGE_RULES.maxSingles) {
        expect(c.spec.kind === 'quantity' && c.spec.handles !== undefined && c.spec.decoys?.length === 1).toBe(true);
      }
    }
  });

  test('after 1 + 1: sums, each partner at least 1, the total no more than 10 and the cap, a distractor of another size', () => {
    const early = many(upTo('ch2-n1'), 600);
    expect(new Set(early.map((c) => c.kind))).toEqual(new Set(['quantity', 'quantity_shape', 'addition_exact']));
    const capped = many(new Set([nodeId('ch2-n1')]), 300).filter((c) => c.kind === 'addition_exact');
    expect(capped.length).toBeGreaterThan(0);
    expect(Math.max(...capped.map((c) => c.n))).toBeLessThanOrEqual(3);
    for (const c of early.filter((x) => x.kind === 'addition_exact')) {
      const q = c.puzzle.question;
      if (q.kind !== 'addition_exact' || c.spec.kind !== 'addition_exact') {
        throw new Error('not a sum');
      }
      const [a, b] = q.operands;
      expect(a).toBeGreaterThanOrEqual(1);
      expect(b).toBeGreaterThanOrEqual(1);
      expect(a + b).toBe(c.n);
      expect(c.n).toBeLessThanOrEqual(CHALLENGE_RULES.sumMax);
      expect(c.spec.distractors).toHaveLength(1);
      expect([a, b]).not.toContain(c.spec.distractors[0]);
      expect(c.puzzle.prompt).toBe('prompt.addition_exact');
    }
    expect(Math.max(...early.filter((c) => c.kind === 'addition_exact').map((c) => c.n))).toBe(10);
  });

  test('everything finished: the ten and the stairs join the pictures', () => {
    const got = many(all, 1500);
    expect(new Set(got.filter((c) => c.kind === 'quantity_shape').map(shapeOf))).toEqual(
      new Set(['square', 'corner', 'line', 'tower', 'brick', 'ten', 'stairs', 'mushroom', 'zigzag', 'boot', 'plus', 'ring', 'big square', 'standing ten', 'big stairs', 'duck', 'tree', 'boat', 'house', 'big corner', 'boat turned', 'dog', 'rocket']),
    );
  });

  test('Phase 23b: a Shape Island picture keeps its name, its shadow and its turning (CHALLENGE_SHADOW); the mushroom comes once, as Number Island dealt it first', () => {
    expect(CHALLENGE_SHADOW).toBe('as-stop');
    const got = many(all, 1500).filter((c) => c.kind === 'quantity_shape');
    const rocket = got.find((c) => shapeOf(c) === 'rocket')!;
    expect(rocket.puzzle.picture).toBe('rocket');
    expect(rocket.puzzle.shadow).toEqual({ onHelp: 2 });
    expect(rocket.puzzle.prompt).toBe('prompt.picture.rocket');
    const dog = got.find((c) => shapeOf(c) === 'dog')!;
    expect(dog.spec).toMatchObject({ symmetry: { rotation: false, mirror: true }, picture: 'dog', shadow: { onHelp: 1 } });
    const duck = got.find((c) => shapeOf(c) === 'duck')!;
    expect(duck.puzzle.shadow).toBe('always');
    // The corner before the boat is a plain shape (no name, no shadow); the boat after it is the stop's picture.
    const corner = got.find((c) => shapeOf(c) === 'big corner')!;
    expect(corner.puzzle.picture).toBeUndefined();
    expect(corner.puzzle.shadow).toBeUndefined();
    expect(corner.puzzle.prompt).toBe('prompt.quantity_shape');
    expect(got.find((c) => shapeOf(c) === 'boat turned')!.puzzle).toMatchObject({ picture: 'boat', shadow: 'always' });
    const mushroom = got.find((c) => shapeOf(c) === 'mushroom')!;
    expect(mushroom.puzzle.picture).toBeUndefined();
    expect(mushroom.spec).toMatchObject({ symmetry: { rotation: true, mirror: true } });
  });

  test('Phase 23a: a random standing ten keeps its stop\'s 6 × 5 mat, and its stop\'s no-turning; the three faces of 4 come one at a time, either way round', () => {
    const got = many(all, 900).filter((c) => c.kind === 'quantity_shape');
    const ten = got.find((c) => shapeOf(c) === 'standing ten')!;
    expect(ten.puzzle.initial.bounds).toEqual({ cols: 6, rows: 5 });
    expect(ten.spec).toMatchObject({ symmetry: { rotation: false, mirror: false } });
    const boot = got.find((c) => shapeOf(c) === 'boot')!;
    expect(boot.puzzle.steps).toBeUndefined();
    expect(boot.spec).toMatchObject({ symmetry: { rotation: true, mirror: true } });
  });

  test('never the same kind of puzzle with the same number twice in a row', () => {
    for (const done of [none, upTo('ch1-n3'), upTo('ch2-n1'), all]) {
      let last: Challenge | null = null;
      for (let seed = 1; seed <= 200; seed += 1) {
        const c: Challenge = nextChallenge(done, seed, last);
        if (last !== null) {
          expect(`${c.kind}:${c.n}`).not.toBe(`${last.kind}:${last.n}`);
        }
        last = c;
      }
    }
  });

  test('every puzzle dealt validates and its reference answer passes the judge', () => {
    for (const done of [none, upTo('ch1-n3'), upTo('ch1-n8'), upTo('ch1-n12'), upTo('ch2-n1'), upTo('ch2-n9'), all]) {
      for (const c of many(done, 150)) {
        expect(() => validate(c.puzzle, c.spec)).not.toThrow();
        expect(judge(replay(c.puzzle.initial, c), c.puzzle.question).matched).toBe(true);
        // Nothing starts on the mat; its own mat holds everything.
        expect(c.puzzle.initial.bench.size).toBe(0);
        expect(c.puzzle.ref.chapterId).toBe('challenge');
      }
    }
  });
});
