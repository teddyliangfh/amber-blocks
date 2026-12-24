import { apply, cell, createBenchState, unitId } from '../core';
import type { BenchState, Bounds, Cell, Command, Unit, UnitId } from '../core';
import { copyKey } from './copy';
import type { CopyKey } from './ids';
import { hueFor } from './material';
import { fnv1a, mulberry32, seedOf } from './rng';
import type { GarlandRound, GarlandRoundSpec, GarlandScene, Puzzle, PuzzleRef, QuestionSpec } from './schema';

// Christmas Island (2026-12-25, docs/christmas-island-prd.md §2, §7.1): a
// string of lights that repeats one unit, some sockets empty. Every light is a
// number, so a pattern is seen (colour, height) and heard (its note). What
// this file knows: where the lights sit, which numbers a visit asks, when a
// round has one answer only, and the picture a finished string leaves behind.

type GarlandSpecOf = Extract<QuestionSpec, { kind: 'garland' }>;

// The tree's rows, top to bottom; the pattern runs on from the right end of
// one into the left end of the next.
export const GARLAND_TREE_ROWS: ReadonlyArray<number> = [3, 5, 7];

// The most lights a scene holds (PRD §2): 9 across a 360px phone is the
// narrowest a finger can still tell apart; a tree is always full.
export const GARLAND_MAX: Readonly<Record<GarlandScene, number>> = { string: 9, wreath: 9, tree: 15 };

// The biggest number a light may be: on the wreath and the tree the lights
// stand close, so only 1, 2 and 3 fit without overlapping.
export const GARLAND_TOP: Readonly<Record<GarlandScene, number>> = { string: 5, wreath: 3, tree: 3 };

// A round shows at least this many whole units before it asks (PRD §2, prd.md
// AC-23): one unit alone is not yet a pattern.
export const GARLAND_WHOLE_UNITS = 2;

// The longest unit a child could take the string to repeat (settled): a
// round must have the same answer whichever of these she sees.
const LONGEST_READING = 4;

// Clockwise from the top (the wreath's red bow hangs between the last light
// and the first). 8: the border of a 3 × 3. 9: a ring of dots in a 5 × 5.
const RING_8: ReadonlyArray<Cell> = [cell(1, 0), cell(2, 0), cell(2, 1), cell(2, 2), cell(1, 2), cell(0, 2), cell(0, 1), cell(0, 0)];
const RING_9: ReadonlyArray<Cell> = [cell(2, 0), cell(3, 0), cell(4, 2), cell(4, 3), cell(3, 4), cell(1, 4), cell(0, 3), cell(0, 2), cell(1, 0)];

// Each light's cell in the finished picture, in the order the string runs: one
// row; a ring; the tree's rows, each in the middle.
export function garlandCells(scene: GarlandScene, length: number): ReadonlyArray<Cell> {
  if (scene === 'string') {
    return Array.from({ length }, (_, i) => cell(i, 0));
  }
  if (scene === 'wreath') {
    if (length !== 8 && length !== 9) {
      throw new Error(`content: a wreath has 8 or 9 lights, not ${length}`);
    }
    return length === 9 ? RING_9 : RING_8;
  }
  if (length !== GARLAND_MAX.tree) {
    throw new Error(`content: a tree has ${GARLAND_MAX.tree} lights, not ${length}`);
  }
  const wide = Math.max(...GARLAND_TREE_ROWS);
  return GARLAND_TREE_ROWS.flatMap((n, y) => Array.from({ length: n }, (_, i) => cell((wide - n) / 2 + i, y)));
}

// The finished picture's mat: exactly the last round's string (every visit
// keeps the rounds' order and lengths). The free stop deals every light each
// socket could hold, and all of them must fit at once (validate), so its mat
// has a row per kind; the string hangs along the top row.
export function garlandBounds(spec: GarlandSpecOf): Bounds {
  const last = spec.rounds[spec.rounds.length - 1];
  if (last === undefined) {
    throw new Error('content: a garland stop asks at least one round');
  }
  if (spec.free === true) {
    return { cols: last.length, rows: last.bulbs.length };
  }
  const cells = garlandCells(spec.scene, last.length);
  return { cols: Math.max(...cells.map((c) => c.x)) + 1, rows: Math.max(...cells.map((c) => c.y)) + 1 };
}

const answered = (round: GarlandRoundSpec): GarlandRound => ({
  ...round,
  answer: round.unit.length === 0 ? [] : Array.from({ length: round.length }, (_, i) => round.unit[i % round.unit.length]!),
});

// Which numbers a unit of two kinds may use when "play again" picks new ones
// (PRD §2): on a string at least 2 apart (colours and heights a glance tells
// apart); on the wreath and the tree not 1 with 2; and on a wreath of 9 only
// 1 with 3 (a 2 beside a 3 does not fit that ring).
function unitAllowed(scene: GarlandScene, length: number, unit: ReadonlyArray<number>): boolean {
  const kinds = [...new Set(unit)].sort((a, b) => a - b);
  if (scene === 'wreath' && length === 9) {
    return kinds.join() === '1,3';
  }
  if (kinds.length !== 2) {
    return true;
  }
  return scene === 'string' ? kinds[1]! - kinds[0]! >= 2 : kinds.join() !== '1,2';
}

// Every way to give `count` kinds different numbers from 1 to `top`, in order.
function numberings(count: number, top: number): ReadonlyArray<ReadonlyArray<number>> {
  let out: ReadonlyArray<ReadonlyArray<number>> = [[]];
  for (let k = 0; k < count; k += 1) {
    out = out.flatMap((list) => Array.from({ length: top }, (_, i) => i + 1).filter((n) => !list.includes(n)).map((n) => [...list, n]));
  }
  return out;
}

// The same round in every other set of numbers it may have: one number for
// another, through the unit and the box alike, so the pattern, the sockets and
// how many kinds the box holds stay.
function renumbered(round: GarlandRoundSpec, scene: GarlandScene): ReadonlyArray<GarlandRoundSpec> {
  return numberings(round.bulbs.length, GARLAND_TOP[scene])
    .map((numbers) => ({ ...round, unit: round.unit.map((n) => numbers[round.bulbs.indexOf(n)]!), bulbs: [...numbers].sort((a, b) => a - b) }))
    .filter((r) => unitAllowed(scene, round.length, r.unit));
}

const unitKey = (r: GarlandRoundSpec) => r.unit.join();

// One choice per round, the first that works in the order given, no unit twice.
function pickApart(choices: ReadonlyArray<ReadonlyArray<GarlandRoundSpec>>, used: ReadonlyArray<string> = []): ReadonlyArray<GarlandRoundSpec> | null {
  const [first, ...rest] = choices;
  if (first === undefined) {
    return [];
  }
  for (const round of first) {
    if (used.includes(unitKey(round))) {
      continue;
    }
    const others = pickApart(rest, [...used, unitKey(round)]);
    if (others !== null) {
      return [round, ...others];
    }
  }
  return null;
}

// The rounds a visit asks (PRD §2 "再玩一次"): the first visit has the
// catalog's numbers; "play again" keeps the order, the patterns and the
// sockets and picks other numbers from the ref (so a saved ref always deals
// the same): never the same unit twice in one visit, never the unit this round
// had last time. Should a round ever have no other numbers left, the
// catalog's stand. The free stop never changes.
export function garlandRounds(ref: PuzzleRef, spec: GarlandSpecOf): ReadonlyArray<GarlandRound> {
  const { rounds, scene } = spec;
  if (ref.attemptVariant === 0 || spec.free === true) {
    return rounds.map(answered);
  }
  const previous = garlandRounds({ ...ref, attemptVariant: ref.attemptVariant - 1 }, spec);
  const rng = mulberry32(fnv1a(`garland|${seedOf(ref)}`));
  const choices = rounds.map((r, i) => rng.shuffle(renumbered(r, scene).filter((c) => unitKey(c) !== unitKey(previous[i]!))));
  return (pickApart(choices) ?? rounds).map(answered);
}

// How many of the string's units show whole, with no empty socket in them
// (the units the ribbons mark, counted from the first light).
export function wholeUnits(round: GarlandRoundSpec): number {
  const u = round.unit.length;
  if (u === 0) {
    return 0;
  }
  return Array.from({ length: Math.floor(round.length / u) }, (_, k) => k).filter((k) => round.gaps.every((g) => Math.floor(g / u) !== k)).length;
}

// Whether a round has one answer only: for every length a unit could have (up
// to LONGEST_READING, seen at least twice, and going evenly into a wreath,
// which has no end), if the lights that hang agree with it, it must fill every
// empty socket, and with the right light. `1 3 1 _ 1 3 1 _` fails: read as a
// unit of four, anything goes in the gaps.
export function settled(round: GarlandRound, scene: GarlandScene): boolean {
  for (let p = 1; p <= LONGEST_READING && p <= round.length / 2; p += 1) {
    if (scene === 'wreath' && round.length % p !== 0) {
      continue;
    }
    const seen = Array.from({ length: p }, () => new Set<number>());
    round.answer.forEach((n, i) => {
      if (!round.gaps.includes(i)) {
        seen[i % p]!.add(n);
      }
    });
    const agrees = seen.every((s) => s.size <= 1);
    if (agrees && round.gaps.some((g) => !seen[g % p]!.has(round.answer[g]!))) {
      return false;
    }
  }
  return true;
}

// What a round asks: what comes next (every empty socket is at the end of the
// string), which light is missing (more lights hang after a gap, or the string
// is a ring), or anything she likes. Picks its line (`prompt.garland.*`,
// `hint.garland.sing.*`).
export function garlandAsk(scene: GarlandScene, round: GarlandRoundSpec): 'next' | 'missing' | 'free' {
  if (round.unit.length === 0) {
    return 'free';
  }
  const atEnd = round.gaps.every((g, i) => g === round.length - round.gaps.length + i);
  return scene === 'wreath' || !atEnd ? 'missing' : 'next';
}

// What a stop's string is called (its album card, for screen readers).
export function garlandTitleKey(spec: { readonly scene: GarlandScene; readonly free?: boolean }): CopyKey {
  return copyKey(`stop.garland.${spec.free === true ? 'free' : spec.scene}`);
}

// A light's id carries its socket and its number (`…-b12-g3`): the archive
// sorts blocks by id and numbers repeat, so both are needed to read a saved
// string back in order (picturedGarland).
const bulbId = (prefix: string, seat: number, n: number): UnitId => unitId(`${prefix}-b${seat}-g${n}`);

function hang(state: BenchState, commands: ReadonlyArray<Command>): BenchState {
  return commands.reduce((s, cmd) => {
    const r = apply(s, cmd);
    if (!r.ok) {
      throw new Error(`content: could not hang a light: ${r.reason}`);
    }
    return r.value;
  }, state);
}

// The finished picture as material: the last round's whole string on the mat,
// one block a light in its number's colour, its tray beds empty (core
// invariant 1: every unit keeps its home). The free stop: a light of every
// kind for every socket, all in the tray.
export function garlandMaterial(spec: GarlandSpecOf, rounds: ReadonlyArray<GarlandRound>, bounds: Bounds, prefix: string): BenchState {
  const last = rounds[rounds.length - 1]!;
  const light = (seat: number, n: number): Unit => ({ id: bulbId(prefix, seat, n), hue: hueFor(n) });
  if (spec.free === true) {
    return createBenchState({ units: Array.from({ length: last.length }, (_, seat) => last.bulbs.map((n) => light(seat, n))).flat(), bounds });
  }
  const cells = garlandCells(spec.scene, last.length);
  const state = createBenchState({ units: last.answer.map((n, seat) => light(seat, n)), bounds });
  return hang(state, last.answer.map((n, seat) => ({ type: 'take', unitId: bulbId(prefix, seat, n), to: cells[seat]! })));
}

// One light into every socket of the free string, left to right.
function takes(prefix: string, bulbs: ReadonlyArray<number>): ReadonlyArray<Command> {
  return bulbs.map((n, seat) => ({ type: 'take', unitId: bulbId(prefix, seat, n), to: cell(seat, 0) }));
}

// The reference answer: nothing to do where the picture already hangs; on the
// free stop any full string will do, here the box's first two lights in turn.
export function garlandSolution(garland: NonNullable<Puzzle['garland']>, prefix: string): ReadonlyArray<Command> {
  const round = garland.rounds[0]!;
  return garland.free ? takes(prefix, Array.from({ length: round.length }, (_, i) => round.bulbs[i % 2]!)) : [];
}

// The string as the child hung it, as the stop's work: always hung afresh from
// the stop's own material, so changing a light is asking again with the new
// string. The other stops leave their finished picture, which is the material
// itself. Throws for a string that is not full, or a light the box never had.
export function garlandWork(puzzle: Puzzle, bulbs: ReadonlyArray<number>): BenchState {
  const garland = puzzle.garland;
  if (garland === undefined) {
    throw new Error(`content: ${puzzle.ref.nodeId} has no lights to hang`);
  }
  if (!garland.free) {
    return puzzle.initial;
  }
  const round = garland.rounds[0]!;
  if (bulbs.length !== round.length || bulbs.some((n) => !round.bulbs.includes(n))) {
    throw new Error(`content: ${bulbs.join(' ')} is not a full string of ${round.length} lights`);
  }
  return hang(puzzle.initial, takes(`${puzzle.ref.nodeId}-v${puzzle.ref.attemptVariant}`, bulbs));
}

// One light of a saved string. `seat`: its socket, counted from 0 the way the string runs.
export interface PicturedBulb {
  readonly id: UnitId;
  readonly seat: number;
  readonly n: number;
  readonly x: number;
  readonly y: number;
}

// A saved string read back (reopening the free stop, album, island page): its
// lights in the order the string runs, each with its number and its cell; null
// when it is not a string of lights.
export function picturedGarland(work: BenchState): ReadonlyArray<PicturedBulb> | null {
  const out: PicturedBulb[] = [];
  for (const [id, c] of work.bench) {
    const m = /-b(\d+)-g([1-5])$/.exec(id);
    if (m === null) {
      return null;
    }
    out.push({ id, seat: Number(m[1]), n: Number(m[2]), x: c.x, y: c.y });
  }
  return out.length === 0 ? null : out.sort((a, b) => a.seat - b.seat);
}
