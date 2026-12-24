import { DEFAULT_SYMMETRY, SIGNS, apply, areTouching, assertInvariants, clusters, groupSize, judge, signOf, variants } from '../core';
import type { BenchState, Bounds, Cell, Group, Question, ShapeTemplate, Symmetry } from '../core';
import { holdsMaterial } from './bench';
import { hueFor } from './material';
import { MAX_NUMBER_WORD } from './copy';
import { digitHue, digitsOf, picturedDigits } from './melody';
import { FIREWORK_FREE, FIREWORK_MAX, fireworkLit, picturedFirework, stuckStates } from './firework';
import { GARLAND_MAX, GARLAND_TOP, GARLAND_WHOLE_UNITS, garlandCells, picturedGarland, settled, wholeUnits } from './garland';
import { SIGN_MAX_ROWS, roundOf, sideShape } from './sign';
import { assertDistractors } from './distractors';
import type { FireworkRoundSpec, GarlandRound, GarlandRoundSpec, GarlandScene, Puzzle, QuestionSpec } from './schema';
import { benchPair, questionAt, samePair, stepCount } from './steps';
import type { Pair } from './steps';

// Refuses any puzzle a child could not finish. Every failure throws: a content
// bug must surface in tests, never degrade into a skipped stop.

function fits(cells: ReadonlyArray<Cell>, bounds: Bounds): boolean {
  return cells.every((c) => c.x >= 0 && c.y >= 0 && c.x < bounds.cols && c.y < bounds.rows);
}

function assertPartnersFit(state: BenchState): void {
  for (const group of state.groups.values()) {
    if (!fits(group.shape, state.bounds)) {
      throw new Error(`content: partner ${group.id} does not fit the bench`);
    }
  }
}

function assertDistinctPartners(groups: ReadonlyArray<Group>, sizes: ReadonlyArray<number>): void {
  const pool = [...groups];
  for (const size of sizes) {
    const index = pool.findIndex((g) => groupSize(g) === size);
    if (index === -1) {
      throw new Error(`content: no distinct partner of size ${size} for the answer`);
    }
    pool.splice(index, 1);
  }
}

// Can these partners, all of them, each moved but never turned (a partner is
// rigid), cover an accepted turn of the picture exactly? (screens/hints.ts
// `covers` asks the same with single blocks too.)
function partnersTile(shapes: ReadonlyArray<ReadonlyArray<Cell>>, template: ShapeTemplate, symmetry: Symmetry): boolean {
  const key = (c: Cell) => `${c.x},${c.y}`;
  return variants(template, symmetry).some((cells) => {
    const inside = new Set(cells.map(key));
    const order = [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
    const place = (left: ReadonlyArray<ReadonlyArray<Cell>>, taken: ReadonlySet<string>): boolean => {
      const next = order.find((c) => !taken.has(key(c)));
      if (next === undefined) {
        return left.length === 0;
      }
      return left.some((shape, i) => {
        const head = [...shape].sort((a, b) => a.y - b.y || a.x - b.x)[0]!;
        const mine = shape.map((c) => key({ x: c.x - head.x + next.x, y: c.y - head.y + next.y }));
        return mine.every((k) => inside.has(k) && !taken.has(k)) && place(left.filter((_, j) => j !== i), new Set([...taken, ...mine]));
      });
    };
    return place(shapes, new Set());
  });
}

// A picture built from partners with decoys (PRD §4.2.1): every set of
// partners alone that makes the count and takes in a decoy cannot make the
// picture, so a decoy is never a second right answer. (With a spare single
// block standing in for a partner it may; that is a right answer too.)
function assertDecoysMiss(spec: Extract<QuestionSpec, { kind: 'quantity_shape' }>, question: Extract<Question, { kind: 'quantity_shape' }>, groups: ReadonlyArray<Group>): void {
  const handles = [...(spec.handles ?? [])];
  const isDecoy = (g: Group, used: number[]): boolean => {
    const i = used.indexOf(groupSize(g));
    if (i === -1) {
      return true;
    }
    used.splice(i, 1);
    return false;
  };
  const sets = groups.reduce<ReadonlyArray<ReadonlyArray<Group>>>((all, g) => [...all, ...all.map((set) => [...set, g])], [[]]);
  for (const set of sets) {
    const used = [...handles];
    const withDecoy = set.map((g) => isDecoy(g, used)).some(Boolean);
    if (withDecoy && set.reduce((a, g) => a + groupSize(g), 0) === question.target && partnersTile(set.map((g) => g.shape), question.template, question.symmetry ?? DEFAULT_SYMMETRY)) {
      throw new Error(`content: ${set.map(groupSize).join(' + ')} takes in a decoy and makes the picture too`);
    }
  }
}

// A picture's shadow (Phase 23b): on a picture, as written in the middle of
// the mat; and a shadow on the mat from the start comes with a picture.
function assertShadow(spec: Extract<QuestionSpec, { kind: 'quantity_shape' }>, puzzle: Puzzle): void {
  if (spec.shadow === undefined) {
    return;
  }
  if (spec.picture === undefined) {
    throw new Error('content: a shadow comes with a picture');
  }
  if (spec.shadow !== 'always' && spec.shadow.onHelp !== 1 && spec.shadow.onHelp !== 2) {
    throw new Error('content: a shadow comes on the first or second ask for help');
  }
  for (const step of puzzle.steps ?? [puzzle.question]) {
    if (step.kind !== 'quantity_shape' || !fits(step.template.cells, puzzle.initial.bounds)) {
      throw new Error('content: a shadow does not fit the bench as written');
    }
  }
}

// A sum asked several ways: as many allowed pairs as ways, and no other pair
// in the tray makes the sum, so "two ways" means exactly the allowed two.
function assertWays(spec: Extract<QuestionSpec, { kind: 'sum_composition' }>, puzzle: Puzzle, groups: ReadonlyArray<Group>): void {
  const ways = spec.ways ?? 1;
  if (!Number.isInteger(ways) || ways < 1 || (puzzle.ways ?? 1) !== ways) {
    throw new Error(`content: ways must be a positive integer the puzzle carries, got ${spec.ways}`);
  }
  if (spec.allowed.length < ways) {
    throw new Error(`content: ${ways} ways to make ${spec.sum} need at least ${ways} allowed pairs`);
  }
  if (ways === 1) {
    return;
  }
  groups.forEach((a, i) => {
    for (const b of groups.slice(i + 1)) {
      const pair = [groupSize(a), groupSize(b)] as const;
      if (pair[0] + pair[1] === spec.sum && !spec.allowed.some((p) => samePair(p, pair))) {
        throw new Error(`content: ${pair[0]} + ${pair[1]} also make ${spec.sum} but is not one of the ways`);
      }
    }
  });
}

// "Who's missing?": the given partner is the only thing on the mat, the
// allowed pair is exactly it and its other half, and only one partner in the
// tray finishes it.
function assertGiven(spec: Extract<QuestionSpec, { kind: 'sum_composition' }>, puzzle: Puzzle): void {
  const { initial } = puzzle;
  const given = spec.given;
  if (given === undefined) {
    if (puzzle.given !== undefined || (initial.bench.size !== 0 && spec.onMat === undefined)) {
      throw new Error('content: material must start in the tray');
    }
    return;
  }
  const allowed = spec.allowed[0];
  if (spec.allowed.length !== 1 || allowed === undefined || !samePair(allowed, [given, spec.sum - given])) {
    throw new Error(`content: with ${given} given, the only allowed pair is ${given} + ${spec.sum - given}`);
  }
  if ((spec.ways ?? 1) !== 1) {
    throw new Error('content: a given partner is asked one way');
  }
  const group = puzzle.given === undefined ? undefined : initial.groups.get(puzzle.given);
  if (group === undefined || groupSize(group) !== given || initial.bench.size !== given || !group.unitIds.every((u) => initial.bench.has(u))) {
    throw new Error(`content: the given ${given} must be all there is on the mat at the start`);
  }
  const finishers = [...initial.groups.values()].filter((g) => g.id !== group.id && groupSize(g) === spec.sum - given);
  if (finishers.length !== 1) {
    throw new Error(`content: ${finishers.length} partners in the tray finish ${given} + ? = ${spec.sum}`);
  }
}

// "Send the extra away" (Phase 21): the partners on the mat, more than the
// sum, are all there is on the mat, in one joined row; exactly one pair of
// them makes the sum, it is the one allowed pair and its two sit side by side
// (the extras are at the ends, so sending them back is the only move needed);
// and no other two partners anywhere make the sum, so there is one way to
// send back and nothing else to build.
function assertOnMat(spec: Extract<QuestionSpec, { kind: 'sum_composition' }>, puzzle: Puzzle, groups: ReadonlyArray<Group>): void {
  const row = spec.onMat;
  if (row === undefined) {
    if (puzzle.onMat !== undefined) {
      throw new Error('content: partners on the mat come from a sum spec with `onMat`');
    }
    return;
  }
  if (spec.given !== undefined || (spec.ways ?? 1) !== 1) {
    throw new Error('content: partners on the mat are asked alone: no given partner, one way');
  }
  const total = row.reduce((a, b) => a + b, 0);
  if (total <= spec.sum) {
    throw new Error(`content: ${row.join(' + ')} on the mat is not more than ${spec.sum}`);
  }
  const allowed = spec.allowed[0];
  if (spec.allowed.length !== 1 || allowed === undefined) {
    throw new Error('content: with partners on the mat, there is one allowed pair');
  }
  const making: (readonly [number, number])[] = [];
  row.forEach((a, i) => row.forEach((b, j) => {
    if (j > i && a + b === spec.sum) {
      making.push([i, j]);
    }
  }));
  const [only] = making;
  if (making.length !== 1 || only === undefined) {
    throw new Error(`content: ${making.length} pairs on the mat make ${spec.sum}`);
  }
  const [i, j] = only;
  if (!samePair(allowed, [row[i]!, row[j]!])) {
    throw new Error(`content: ${row[i]} + ${row[j]} on the mat is not the allowed ${allowed[0]} + ${allowed[1]}`);
  }
  if (j !== i + 1) {
    throw new Error(`content: ${row[i]} and ${row[j]} are not next to each other on the mat`);
  }
  groups.forEach((a, k) => {
    for (const b of groups.slice(k + 1)) {
      const pair = [groupSize(a), groupSize(b)] as const;
      const isTheOne = puzzle.onMat?.[i] !== undefined && [a.id, b.id].includes(puzzle.onMat[i]!) && [a.id, b.id].includes(puzzle.onMat[j]!);
      if (pair[0] + pair[1] === spec.sum && !isTheOne) {
        throw new Error(`content: ${pair[0]} + ${pair[1]} also make ${spec.sum}`);
      }
    }
  });
  const { initial } = puzzle;
  const ids = puzzle.onMat ?? [];
  const placed = ids.map((id) => initial.groups.get(id));
  if (ids.length !== row.length || initial.bench.size !== total || placed.some((g, k) => g === undefined || groupSize(g) !== row[k] || !g.unitIds.every((u) => initial.bench.has(u)))) {
    throw new Error(`content: ${row.join(', ')} must be all there is on the mat at the start`);
  }
  assertJoinedRow(initial, placed as ReadonlyArray<Group>);
}

// The partners on the mat start in one joined row, left to right.
function assertJoinedRow(initial: BenchState, parts: ReadonlyArray<Group>): void {
  const left = (g: Group) => Math.min(...g.unitIds.map((u) => initial.bench.get(u)!.x));
  if (clusters(initial).length !== 1 || parts.some((g, k) => k > 0 && (!areTouching(initial, parts[k - 1]!, g) || left(parts[k - 1]!) >= left(g)))) {
    throw new Error('content: the partners on the mat must start in one joined row, left to right');
  }
}

// Pull apart (Phase 22): exactly the blocks to split, all on the mat in one
// row, nothing else; two parts this round; no more ways than there are
// different splits (1 + 4 and 4 + 1 are one).
function assertSplit(spec: Extract<QuestionSpec, { kind: 'split' }>, puzzle: Puzzle): void {
  const { question, initial } = puzzle;
  if (question.kind !== 'split' || question.total !== spec.total || question.parts !== spec.parts || question.except !== undefined) {
    throw new Error('content: a split question does not match its spec');
  }
  if (!Number.isInteger(spec.total) || spec.total < 2) {
    throw new Error(`content: a split needs at least 2 blocks, got ${spec.total}`);
  }
  if (spec.parts !== 2) {
    throw new Error(`content: a split is into two parts this round (design §1.1), not ${spec.parts}`);
  }
  const ways = spec.ways ?? 1;
  if (!Number.isInteger(ways) || ways < 1 || (puzzle.ways ?? 1) !== ways) {
    throw new Error(`content: ways must be a positive integer the puzzle carries, got ${spec.ways}`);
  }
  if (ways > Math.floor(spec.total / 2)) {
    throw new Error(`content: ${spec.total} splits in two only ${Math.floor(spec.total / 2)} way(s), not ${ways}`);
  }
  if (initial.units.size !== spec.total || initial.bench.size !== spec.total) {
    throw new Error(`content: a split of ${spec.total} starts with exactly ${spec.total} blocks, all on the mat`);
  }
  if (initial.groups.size > 0) {
    throw new Error('content: a split is of single blocks');
  }
  if (clusters(initial).length !== 1) {
    throw new Error('content: a split starts as one row');
  }
}

// Take away (Phase 22): exactly the blocks it starts with, all on the mat,
// and at least one left when the taking is done (never down to nothing,
// design §1.1). From partners: they make the start, start in one joined row,
// and exactly one set of them (by sizes) adds up to what goes, so there is one
// right thing to send home. A countdown is of single blocks.
function assertTakeAway(spec: Extract<QuestionSpec, { kind: 'take_away' }>, puzzle: Puzzle): void {
  const { question, initial } = puzzle;
  if (!Number.isInteger(spec.start) || !Number.isInteger(spec.take) || spec.take < 1 || spec.start - spec.take < 1) {
    throw new Error(`content: taking ${spec.take} from ${spec.start} leaves nothing to count`);
  }
  if (puzzle.takeAway === undefined || puzzle.takeAway.start !== spec.start || puzzle.takeAway.take !== spec.take) {
    throw new Error('content: a take-away puzzle carries its start and take');
  }
  const first = spec.steps?.[0] ?? spec.take;
  if (question.kind !== 'quantity' || question.target !== spec.start - first) {
    throw new Error(`content: a take-away is judged as the count left, ${spec.start - first}`);
  }
  if (initial.units.size !== spec.start || initial.bench.size !== spec.start) {
    throw new Error(`content: taking away from ${spec.start} starts with exactly ${spec.start} blocks, all on the mat`);
  }
  const row = spec.onMat;
  if (row === undefined) {
    if (initial.groups.size > 0 || puzzle.onMat !== undefined) {
      throw new Error('content: a take-away without `onMat` is of single blocks');
    }
    return;
  }
  if (spec.steps !== undefined) {
    throw new Error('content: a countdown is of single blocks');
  }
  if (row.reduce((a, b) => a + b, 0) !== spec.start) {
    throw new Error(`content: ${row.join(' + ')} on the mat is not ${spec.start}`);
  }
  const ids = puzzle.onMat ?? [];
  const placed = ids.map((id) => initial.groups.get(id));
  if (ids.length !== row.length || initial.groups.size !== row.length || placed.some((g, k) => g === undefined || groupSize(g) !== row[k] || !g.unitIds.every((u) => initial.bench.has(u)))) {
    throw new Error(`content: ${row.join(', ')} must be all there is on the mat at the start`);
  }
  assertJoinedRow(initial, placed as ReadonlyArray<Group>);
  const sets = new Set(
    row
      .reduce<ReadonlyArray<ReadonlyArray<number>>>((all, n) => [...all, ...all.map((set) => [...set, n])], [[]])
      .filter((set) => set.reduce((a, b) => a + b, 0) === spec.take)
      .map((set) => [...set].sort((a, b) => a - b).join('+')),
  );
  if (sets.size !== 1) {
    throw new Error(`content: ${sets.size} ways to take ${spec.take} from ${row.join(' + ')}`);
  }
}

// Compare Island (Phase 23d, PRD §7.1): every side a number a child can count
// (and hear counted) that stands on a phone; partners that make their number;
// a square only for a square number; every round's answer in the tray; the
// rounds the visit asks are the spec's, in some order, and the material is
// the last one's two sides on the mat.
function assertSign(spec: Extract<QuestionSpec, { kind: 'sign' }>, puzzle: Puzzle): void {
  if (spec.rounds.length === 0) {
    throw new Error('content: a sign stop asks at least one round');
  }
  const signs = spec.signs ?? SIGNS;
  if (signs.length === 0 || new Set(signs).size !== signs.length || signs.some((s) => !SIGNS.includes(s))) {
    throw new Error(`content: sign blocks ${signs.join(' ')} are not a set of > < =`);
  }
  for (const r of spec.rounds) {
    for (const side of [r.left, r.right]) {
      const v = roundOf({ left: side, right: side }).left;
      if (!Number.isInteger(v.n) || v.n < 1 || v.n > MAX_NUMBER_WORD) {
        throw new Error(`content: a side of ${v.n} is not a number from 1 to ${MAX_NUMBER_WORD}`);
      }
      if (v.parts !== null) {
        if (v.parts.length < 2 || v.parts.some((p) => !Number.isInteger(p) || p < 1) || v.parts.reduce((a, b) => a + b, 0) !== v.n) {
          throw new Error(`content: partners ${v.parts.join(' + ')} do not make ${v.n}`);
        }
        if (v.layout !== 'tower') {
          throw new Error('content: partners stand as towers, stacked or side by side');
        }
      } else if (v.beside) {
        throw new Error('content: only partners stand side by side');
      }
      if (v.layout === 'square' && (v.n < 4 || !Number.isInteger(Math.sqrt(v.n)))) {
        throw new Error(`content: ${v.n} is not a square number`);
      }
      if (sideShape(v).rows > SIGN_MAX_ROWS) {
        throw new Error(`content: a side of ${v.n} stands more than ${SIGN_MAX_ROWS} blocks high`);
      }
    }
    const answer = signOf(roundOf(r).left.n, roundOf(r).right.n);
    if (!signs.includes(answer)) {
      throw new Error(`content: the tray has no ${answer} for ${roundOf(r).left.n} and ${roundOf(r).right.n}`);
    }
  }
  const asked = puzzle.sign;
  const key = (r: { readonly left: { readonly n: number }; readonly right: { readonly n: number } }) => `${r.left.n}|${r.right.n}`;
  if (asked === undefined || asked.rounds.length !== spec.rounds.length || [...asked.rounds.map(key)].sort().join() !== spec.rounds.map(roundOf).map(key).sort().join()) {
    throw new Error('content: a sign stop asks its own rounds, each once');
  }
  const last = asked.rounds[asked.rounds.length - 1]!;
  if (puzzle.initial.bench.size !== puzzle.initial.units.size || puzzle.initial.units.size !== last.left.n + last.right.n) {
    throw new Error('content: a sign stop\'s material is its last round, on the mat');
  }
}

// Music Island (Phase 25a, PRD §9.2): a phrase is 1 – 8 notes (the score
// shows at most eight digits), every note a digit from 1 to the stop's range,
// the range 3 – 8; saving phrase progress only for a tune of four phrases or
// more; beats, where a tune has them (the bells), one for each note, more
// than none; the puzzle carries the spec's tune as it is; the material is the
// digits it uses, each once, low to high, one block in its colour per column
// along the top row of the mat (fitBench makes that mat exactly the row), all
// on the mat.
export const MELODY_MAX_PHRASE = 8;

function assertMelody(spec: Extract<QuestionSpec, { kind: 'melody' }>, puzzle: Puzzle): void {
  if (!Number.isInteger(spec.range) || spec.range < 3 || spec.range > 8) {
    throw new Error(`content: a tune's range is 3 to 8, not ${spec.range}`);
  }
  if (spec.phrases.length === 0) {
    throw new Error('content: a tune has at least one phrase');
  }
  for (const phrase of spec.phrases) {
    if (phrase.length < 1 || phrase.length > MELODY_MAX_PHRASE) {
      throw new Error(`content: a phrase is 1 to ${MELODY_MAX_PHRASE} notes, not ${phrase.length}`);
    }
    for (const d of phrase) {
      if (!Number.isInteger(d) || d < 1 || d > spec.range) {
        throw new Error(`content: note ${d} is not a digit from 1 to the range ${spec.range}`);
      }
    }
  }
  if (spec.resume === true && spec.phrases.length < 4) {
    throw new Error(`content: only a tune of four phrases or more saves its progress, not ${spec.phrases.length}`);
  }
  const beats = spec.beats;
  if (beats !== undefined && (beats.length !== spec.phrases.length || beats.some((b, i) => b.length !== spec.phrases[i]!.length || b.some((x) => !(x > 0))))) {
    throw new Error('content: a tune has one beat for every note, each longer than nothing');
  }
  const m = puzzle.melody;
  if (m === undefined || m.range !== spec.range || m.cue !== spec.cue || m.phrases !== spec.phrases || m.tune !== (spec.tune ?? null) || m.resume !== (spec.resume === true) || m.instrument !== spec.instrument || m.beats !== spec.beats) {
    throw new Error('content: a melody puzzle carries its spec\'s tune as it is');
  }
  const digits = digitsOf(spec.phrases);
  const { initial } = puzzle;
  const row = [...initial.bench.entries()].sort(([, a], [, b]) => a.x - b.x);
  if (
    initial.bounds.cols < digits.length ||
    initial.units.size !== digits.length ||
    row.length !== digits.length ||
    initial.groups.size !== 0 ||
    row.some(([id, c], i) => c.x !== i || c.y !== 0 || initial.units.get(id)?.hue !== digitHue(digits[i]!) || picturedDigits(initial)?.get(id) !== digits[i])
  ) {
    throw new Error('content: a melody stop\'s material is its digits, one block each, in a row on the mat');
  }
}

// The numbers from 0 or 1 up, each more than the one before, none past the end.
function climbs(list: ReadonlyArray<number>, from: number, to: number): boolean {
  return list.length > 0 && list.every((n, i) => Number.isInteger(n) && n >= from && n <= to && (i === 0 || n > list[i - 1]!));
}

// One round of a Christmas Island string (docs/christmas-island-prd.md §7.1):
// a unit of two or three with at least two kinds in it, going evenly into a
// string or a wreath (a tree may stop part way); empty sockets on the string,
// in the order they are filled; every light the unit uses in the box, none
// too big for the scene; two whole units to see before it asks; and one
// answer only, whichever way the lights that hang are read (settled).
function assertGarlandRound(scene: GarlandScene, r: GarlandRound): void {
  const name = `${r.unit.join(' ')} on a ${scene} of ${r.length}`;
  const u = r.unit.length;
  if ((u !== 2 && u !== 3) || new Set(r.unit).size < 2) {
    throw new Error(`content: ${name}: a unit is two or three lights, at least two kinds`);
  }
  if (!Number.isInteger(r.length) || r.length > GARLAND_MAX[scene] || (scene !== 'tree' && r.length % u !== 0)) {
    throw new Error(`content: ${name}: at most ${GARLAND_MAX[scene]} lights, whole units on a string or a wreath`);
  }
  if (!climbs(r.gaps, 0, r.length - 1)) {
    throw new Error(`content: ${name}: empty sockets ${r.gaps.join(' ')} are not in order on the string`);
  }
  if (!climbs(r.bulbs, 1, GARLAND_TOP[scene]) || r.unit.some((n) => !r.bulbs.includes(n))) {
    throw new Error(`content: ${name}: the box (${r.bulbs.join(' ')}) holds every light of the unit, 1 to ${GARLAND_TOP[scene]}, in order`);
  }
  if (r.answer.length !== r.length || r.answer.some((n, i) => n !== r.unit[i % u])) {
    throw new Error(`content: ${name}: the answer is the unit again and again`);
  }
  if (wholeUnits(r) < GARLAND_WHOLE_UNITS) {
    throw new Error(`content: ${name}: only ${wholeUnits(r)} whole unit(s) to see`);
  }
  if (!settled(r, scene)) {
    throw new Error(`content: ${name}: the lights that hang could be read another way`);
  }
}

// The same round but for its numbers ("play again" swaps them): the sockets,
// how many kinds the box holds, and which places of the unit are alike.
function samePattern(a: GarlandRoundSpec, b: GarlandRoundSpec): boolean {
  const alike = (unit: ReadonlyArray<number>) => unit.map((n) => unit.indexOf(n)).join();
  return a.length === b.length && a.gaps.join() === b.gaps.join() && a.bulbs.length === b.bulbs.length && alike(a.unit) === alike(b.unit);
}

// Christmas Island (2026-12-25): the puzzle's rounds are the spec's, in order
// (the first visit with the spec's own numbers), each a pattern with one
// answer; the material is the last round's string, all on the mat. The free
// stop: one string of nothing but empty sockets, nothing to get right; a light
// of every kind for every socket, all in the tray, and as many asked for on
// the mat as there are sockets.
function assertGarland(spec: Extract<QuestionSpec, { kind: 'garland' }>, puzzle: Puzzle): void {
  const g = puzzle.garland;
  const free = spec.free === true;
  if (g === undefined || g.scene !== spec.scene || g.free !== free || g.rounds.length !== spec.rounds.length || g.rounds.some((r, i) => !samePattern(r, spec.rounds[i]!))) {
    throw new Error('content: a garland puzzle asks its spec\'s rounds, in order');
  }
  if (puzzle.ref.attemptVariant === 0 && g.rounds.some((r, i) => r.unit.join() !== spec.rounds[i]!.unit.join() || r.bulbs.join() !== spec.rounds[i]!.bulbs.join())) {
    throw new Error('content: a garland\'s first visit has its spec\'s own numbers');
  }
  const { initial, question } = puzzle;
  const last = g.rounds[g.rounds.length - 1]!;
  if (question.kind !== 'quantity' || question.target !== last.length || initial.groups.size !== 0) {
    throw new Error(`content: a garland is judged as its ${last.length} lights`);
  }
  if (free) {
    if (spec.scene !== 'string' || g.rounds.length !== 1 || last.unit.length !== 0 || last.answer.length !== 0 || last.length > GARLAND_MAX.string || last.gaps.length !== last.length || !climbs(last.gaps, 0, last.length - 1) || !climbs(last.bulbs, 1, GARLAND_TOP.string)) {
      throw new Error('content: the free string is one row of empty sockets and a box of lights');
    }
    if (initial.bench.size !== 0 || initial.units.size !== last.length * last.bulbs.length) {
      throw new Error('content: the free string deals a light of every kind for every socket, in the tray');
    }
    return;
  }
  g.rounds.forEach((r) => assertGarlandRound(g.scene, r));
  const cells = garlandCells(g.scene, last.length);
  const hung = picturedGarland(initial);
  if (initial.units.size !== last.length || hung === null || hung.length !== last.length || hung.some((b, i) => b.seat !== i || b.n !== last.answer[i] || b.x !== cells[i]!.x || b.y !== cells[i]!.y || initial.units.get(b.id)?.hue !== hueFor(b.n))) {
    throw new Error('content: a garland\'s material is its last round, every light on the mat');
  }
}

// One round of a firework (docs/fireworks-island-prd.md §2, §6.1): one to three
// rows, every row and bar 1 to 5, at most 5 blocks on a side; bars that can
// fill every row and at least one too many; in more than one row, no bar as
// long as the whole side (she might read "the same" as one bar for them all);
// and no way of dropping the bars that leaves her stuck.
function assertFireworkRound(r: FireworkRoundSpec): void {
  const name = `${r.rows.join('/')} from ${r.tray.join(' ')}`;
  const side = r.rows.reduce((a, b) => a + b, 0);
  const small = (n: number) => Number.isInteger(n) && n >= 1 && n <= FIREWORK_MAX.n;
  if (r.rows.length < 1 || r.rows.length > FIREWORK_MAX.rows || !r.rows.every(small) || !r.tray.every(small)) {
    throw new Error(`content: firework ${name}: one to ${FIREWORK_MAX.rows} rows, rows and bars from 1 to ${FIREWORK_MAX.n}`);
  }
  if (side > FIREWORK_MAX.side) {
    throw new Error(`content: firework ${name}: ${side} on a side, at most ${FIREWORK_MAX.side}`);
  }
  if (r.tray.reduce((a, b) => a + b, 0) <= side) {
    throw new Error(`content: firework ${name}: the tray needs a bar too many`);
  }
  if (r.rows.length > 1 && r.tray.includes(side)) {
    throw new Error(`content: firework ${name}: a bar of ${side} is as many as the whole side`);
  }
  const stuck = stuckStates(r);
  if (stuck > 0) {
    throw new Error(`content: firework ${name}: ${stuck} way(s) to get stuck`);
  }
}

// Fireworks Island (2026-12-25): the puzzle asks its spec's rounds as they
// are; the material is the last round's whole firework, both halves on the
// mat, each row in its number's colour. The free stop: no lit half, bars of up
// to five that fill the three rows exactly, all in the tray.
function assertFirework(spec: Extract<QuestionSpec, { kind: 'firework' }>, puzzle: Puzzle): void {
  const f = puzzle.firework;
  const free = spec.free === true;
  if (f === undefined || f.rounds !== spec.rounds || f.free !== free || f.ending !== (spec.ending ?? null) || f.lit !== fireworkLit(puzzle.ref, spec)) {
    throw new Error('content: a firework puzzle asks its spec\'s rounds as they are');
  }
  const { initial, question } = puzzle;
  const last = f.rounds[f.rounds.length - 1]!;
  if (question.kind !== 'quantity' || question.target !== initial.units.size || initial.groups.size !== 0) {
    throw new Error('content: a firework is judged as all its blocks');
  }
  if (free) {
    const room = FIREWORK_FREE.cols * FIREWORK_FREE.rows;
    if (f.rounds.length !== 1 || f.ending !== null || last.rows.length !== 0 || last.tray.some((n) => !Number.isInteger(n) || n < 1 || n > FIREWORK_FREE.cols) || last.tray.reduce((a, b) => a + b, 0) !== room) {
      throw new Error(`content: the free firework is one round of bars that make ${room}, no longer than ${FIREWORK_FREE.cols}`);
    }
    if (initial.bench.size !== 0 || initial.units.size !== room) {
      throw new Error('content: the free firework deals its bars in the tray');
    }
    return;
  }
  f.rounds.forEach(assertFireworkRound);
  const up = picturedFirework(initial);
  const line = initial.bounds.cols / 2;
  const mirrored = [...initial.bench.values()].every((c) => [...initial.bench.values()].some((d) => d.y === c.y && d.x === 2 * line - 1 - c.x));
  if (up === null || up.rows.map((r) => r.join()).join('/') !== last.rows.join('/') || initial.units.size !== 2 * last.rows.reduce((a, b) => a + b, 0) || initial.bench.size !== initial.units.size || !mirrored || [...initial.bench].some(([id, c]) => initial.units.get(id)?.hue !== hueFor(last.rows[c.y]!))) {
    throw new Error('content: a firework\'s material is its last round, both halves on the mat');
  }
}

export function validate(puzzle: Puzzle, spec: QuestionSpec): void {
  const { question, initial, solution } = puzzle;
  assertInvariants(initial);
  // Only a given partner, partners to send back, or a take-away / split / sign
  // / melody / garland / firework stop's blocks start on the mat (each checked
  // with its spec below; the free string's and firework's start in the tray).
  const preset = spec.kind === 'split' || spec.kind === 'take_away' || spec.kind === 'sign' || spec.kind === 'melody' || spec.kind === 'garland' || spec.kind === 'firework';
  if (initial.bench.size !== 0 && !preset && !(spec.kind === 'sum_composition' && (spec.given !== undefined || spec.onMat !== undefined))) {
    throw new Error('content: material must start in the tray');
  }

  switch (question.kind) {
    case 'split': {
      if (spec.kind !== 'split') {
        throw new Error(`content: question ${question.kind} does not match spec ${spec.kind}`);
      }
      assertSplit(spec, puzzle);
      break;
    }
    case 'quantity':
    case 'quantity_shape': {
      if (spec.kind === 'take_away') {
        assertTakeAway(spec, puzzle);
        break;
      }
      if (spec.kind === 'sign') {
        assertSign(spec, puzzle);
        break;
      }
      if (spec.kind === 'melody') {
        assertMelody(spec, puzzle);
        break;
      }
      if (spec.kind === 'garland') {
        assertGarland(spec, puzzle);
        break;
      }
      if (spec.kind === 'firework') {
        assertFirework(spec, puzzle);
        break;
      }
      if (spec.kind !== 'quantity' && spec.kind !== 'quantity_shape') {
        throw new Error(`content: question ${question.kind} does not match spec ${spec.kind}`);
      }
      if (spec.extra < 1) {
        throw new Error('content: extra must be at least 1');
      }
      const decoys = spec.decoys ?? [];
      if (spec.handles === undefined && decoys.length > 0) {
        throw new Error('content: decoys come with handles');
      }
      const expected = question.target + spec.extra + decoys.reduce((a, b) => a + b, 0);
      if (initial.units.size !== expected) {
        throw new Error(`content: expected ${expected} units, got ${initial.units.size}`);
      }
      if (spec.handles !== undefined) {
        if (spec.kind === 'quantity' && spec.targets.length !== 1) {
          throw new Error('content: handles need a single-target pool');
        }
        const sum = spec.handles.reduce((a, b) => a + b, 0);
        if (spec.kind === 'quantity_shape' && sum !== question.target) {
          throw new Error(`content: a shape's handles must make ${question.target}, not ${sum}`);
        }
        assertPartnersFit(initial);
        // Otherwise the tray's partners are exactly the answer and need no thought.
        if (sum === question.target && decoys.length === 0) {
          throw new Error('content: handles need at least one decoy partner');
        }
      }
      if (question.kind === 'quantity_shape') {
        if (question.template.cells.length !== question.target) {
          throw new Error(`content: template has ${question.template.cells.length} cells for target ${question.target}`);
        }
        for (const variant of variants(question.template, question.symmetry ?? DEFAULT_SYMMETRY)) {
          if (!fits(variant, initial.bounds)) {
            throw new Error('content: a template variant does not fit the bench');
          }
        }
        if (spec.kind === 'quantity_shape') {
          if (spec.decoys !== undefined && spec.decoys.length > 0) {
            assertDecoysMiss(spec, question, [...initial.groups.values()]);
          }
          assertShadow(spec, puzzle);
        }
      }
      break;
    }
    case 'addition_exact':
    case 'sum_composition': {
      if (spec.kind !== 'addition_exact' && spec.kind !== 'sum_composition') {
        throw new Error(`content: question ${question.kind} does not match spec ${spec.kind}`);
      }
      assertDistractors(question, spec.distractors);
      assertPartnersFit(initial);
      const groups = [...initial.groups.values()];
      if (question.kind === 'addition_exact') {
        assertDistinctPartners(groups, question.operands);
      } else {
        for (const pair of question.allowed) {
          assertDistinctPartners(groups, pair);
        }
      }
      if (spec.kind === 'sum_composition') {
        assertWays(spec, puzzle, groups);
        assertGiven(spec, puzzle);
        assertOnMat(spec, puzzle, groups);
      }
      break;
    }
  }
  if (puzzle.given !== undefined && !(spec.kind === 'sum_composition' && spec.given !== undefined)) {
    throw new Error('content: a given partner comes from a sum spec with `given`');
  }
  if (puzzle.ways !== undefined && spec.kind !== 'sum_composition' && spec.kind !== 'split') {
    throw new Error('content: ways come from a sum or split spec');
  }
  if (puzzle.onMat !== undefined && spec.kind !== 'sum_composition' && spec.kind !== 'take_away') {
    throw new Error('content: partners on the mat come from a sum or take-away spec');
  }
  if ((puzzle.picture !== undefined || puzzle.shadow !== undefined) && spec.kind !== 'quantity_shape') {
    throw new Error('content: a picture and its shadow come from a shape spec');
  }
  if ((puzzle.takeAway !== undefined) !== (spec.kind === 'take_away')) {
    throw new Error('content: a take-away puzzle comes from a take-away spec');
  }
  if ((puzzle.sign !== undefined) !== (spec.kind === 'sign')) {
    throw new Error('content: a sign puzzle comes from a sign spec');
  }
  if ((puzzle.melody !== undefined) !== (spec.kind === 'melody')) {
    throw new Error('content: a melody puzzle comes from a melody spec');
  }
  if ((puzzle.garland !== undefined) !== (spec.kind === 'garland')) {
    throw new Error('content: a garland puzzle comes from a garland spec');
  }
  if ((puzzle.firework !== undefined) !== (spec.kind === 'firework')) {
    throw new Error('content: a firework puzzle comes from a firework spec');
  }

  // Putting everything out is how a child finds "too many": it must never bounce.
  if (!holdsMaterial(initial)) {
    throw new Error('content: the material does not fit the bench all at once');
  }

  // A sequence: every step is a shape of the same count, and the reference
  // answer passes each one in turn on the way to the last.
  const steps = puzzle.steps ?? [question];
  if (spec.kind === 'quantity_shape' && spec.sequence === true) {
    if (steps.length !== spec.templates.length || steps.length < 2) {
      throw new Error('content: a sequence asks every template, at least two');
    }
    for (const step of steps) {
      if (step.kind !== 'quantity_shape' || step.template.cells.length !== spec.target) {
        throw new Error('content: every step of a sequence is a shape of the same count');
      }
    }
  } else if (spec.kind === 'take_away' && spec.steps !== undefined) {
    // A countdown: the counts left after each amount, at least two, adding up to the take.
    if (steps.length !== spec.steps.length || steps.length < 2) {
      throw new Error('content: a countdown takes away in at least two steps');
    }
    if (spec.steps.some((k) => !Number.isInteger(k) || k < 1) || spec.steps.reduce((a, b) => a + b, 0) !== spec.take) {
      throw new Error(`content: steps ${spec.steps.join(' + ')} do not add up to ${spec.take}`);
    }
    let left = spec.start;
    steps.forEach((step, i) => {
      left -= spec.steps![i]!;
      if (step.kind !== 'quantity' || step.target !== left) {
        throw new Error('content: every step of a countdown is the count left');
      }
    });
  } else if (puzzle.steps !== undefined) {
    throw new Error('content: steps come from a sequence or countdown spec');
  }

  // A sum asked several ways: each way passes once, with a pair the earlier
  // ways did not use.
  const last = stepCount(puzzle) - 1;
  const used: Pair[] = [];
  let state = initial;
  let reached = 0;
  solution.forEach((cmd, index) => {
    const r = apply(state, cmd);
    if (!r.ok) {
      throw new Error(`content: reference solution step ${index} (${cmd.type}) rejected: ${r.reason}`);
    }
    state = r.value;
    if (reached < last && judge(state, questionAt(puzzle, reached, used)).matched) {
      if (puzzle.ways !== undefined) {
        used.push(benchPair(state)!);
      }
      reached += 1;
    }
  });
  const verdict = judge(state, questionAt(puzzle, last, used));
  if (reached !== last || !verdict.matched) {
    throw new Error(`content: reference solution does not pass: ${verdict.matched ? 'a step was skipped' : verdict.reason}`);
  }
}
