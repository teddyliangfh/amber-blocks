import { apply, cell, createBenchState, unitId } from '../core';
import type { BenchState, Bounds, Command, Unit, UnitId } from '../core';
import { copyKey } from './copy';
import type { CopyKey } from './ids';
import { hueFor } from './material';
import type { FireworkRoundSpec, Puzzle, PuzzleRef, QuestionSpec } from './schema';

// Fireworks Island (2026-12-25, docs/fireworks-island-prd.md §1 – §3, §6.1): a
// firework is rows of blocks on both sides of a line of light. One half is
// lit; the child puts as many on the other side, bar by bar, and it goes up.
// Only how many counts, never where: every row grows outwards from the line.
// What this file knows: what a dropped bar does, the way to the end from any
// state a child can reach, and the picture a finished firework leaves behind.
//
// A row is counted from the top (the outer ring), a bar in a row from the line
// of light outwards.

type FireworkSpecOf = Extract<QuestionSpec, { kind: 'firework' }>;

// "My firework": three rows of up to five blocks; the tray's bars fill them exactly.
export const FIREWORK_FREE = { cols: 5, rows: 3 } as const;
// The biggest bar and row, the most rows, and (but for the free stop) the most
// blocks on one side: 5 and 5 make 10, as far as the island goes.
export const FIREWORK_MAX = { n: 5, rows: 3, side: 5 } as const;

// "Play again" lights the other half (PRD §2): the numbers and the tray stay,
// so nothing has to be worked out again. A default for Ted (PRD §9); false:
// she always fills in the right side.
export const VARIANT_FLIPS: boolean = true;

const sum = (list: ReadonlyArray<number>) => list.reduce((a, b) => a + b, 0);

// Which half a visit finds lit. The free stop is always built on the left.
export function fireworkLit(ref: PuzzleRef, spec: FireworkSpecOf): 'left' | 'right' {
  return VARIANT_FLIPS && spec.free !== true && ref.attemptVariant % 2 === 1 ? 'right' : 'left';
}

// ---------- one round, as numbers ----------

// Where a round stands. `rows`: the bars on her side, one list per row, from
// the line outwards. `tray`: the bars still in the tray.
export interface RoundState {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly tray: ReadonlyArray<number>;
}
// What a dropped bar did. 'full': the row has as many as the lit side now;
// 'short': it stays, and the row still wants some; 'swapped': it did not fit
// beside the ones there, so they went back to the tray and it stays, still
// short; 'too-long': longer than the whole row, nothing changed. (One rule for
// her: short stays, no room swaps, only too long goes back.)
export type DropResult = 'full' | 'short' | 'swapped' | 'too-long';
export interface Drop {
  readonly state: RoundState;
  readonly result: DropResult;
  // The bars that went back to the tray, now last in `state.tray`. Also on a
  // 'full' that swapped (3 dropped on a 1 where 3 is wanted).
  readonly back: ReadonlyArray<number>;
}

export function startOf(round: FireworkRoundSpec): RoundState {
  return { rows: round.rows.map(() => []), tray: round.tray };
}

// `goal`: the lit side's rows. `bar`: its place in `state.tray`. A full row is
// locked: a bar dropped there changes nothing (the screen never sends one).
export function dropBar(goal: ReadonlyArray<number>, state: RoundState, bar: number, row: number): Drop {
  const n = state.tray[bar];
  const want = goal[row];
  const there = state.rows[row];
  if (n === undefined || want === undefined || there === undefined) {
    throw new Error(`content: no bar ${bar} or no row ${row} in this firework`);
  }
  const have = sum(there);
  if (n > want || have === want) {
    return { state, result: 'too-long', back: [] };
  }
  const back = have + n > want ? there : [];
  const now = back.length > 0 ? [n] : [...there, n];
  return {
    state: { rows: state.rows.map((r, i) => (i === row ? now : r)), tray: [...state.tray.filter((_, i) => i !== bar), ...back] },
    result: sum(now) === want ? 'full' : back.length > 0 ? 'swapped' : 'short',
    back,
  };
}

const done = (goal: ReadonlyArray<number>, state: RoundState) => goal.every((want, i) => sum(state.rows[i]!) === want);

interface Step {
  readonly bar: number;
  readonly row: number;
}

// Every drop that changes something, top row first, then the tray's order.
function steps(goal: ReadonlyArray<number>, state: RoundState): ReadonlyArray<Step & { readonly n: number; readonly next: RoundState }> {
  return goal.flatMap((_, row) =>
    state.tray.flatMap((n, bar) => {
      const drop = dropBar(goal, state, bar, row);
      return drop.result === 'too-long' ? [] : [{ bar, row, n, next: drop.state }];
    }),
  );
}

const sorted = (list: ReadonlyArray<number>) => [...list].sort((a, b) => a - b).join();
// Two states with the same bars in the same rows go on the same way.
const keyOf = (state: RoundState) => `${state.rows.map(sorted).join('/')}|${sorted(state.tray)}`;

// The next bar to bring, for help: the first step of the shortest way to the
// end from here, the top row first where there is a choice. `bar`: its place
// in `state.tray`. `fill`: what still goes into that row, this bar first ([3]:
// "put the 3 on the other side"; [1, 2]: "use 1 and 2"). null: nothing left to
// do, or the free stop, which has no end.
export interface NextMove extends Step {
  readonly fill: ReadonlyArray<number>;
}

export function nextMove(goal: ReadonlyArray<number>, state: RoundState): NextMove | null {
  type Way = { readonly state: RoundState; readonly moves: ReadonlyArray<Step & { readonly n: number }> };
  const seen = new Set([keyOf(state)]);
  let ways: ReadonlyArray<Way> = [{ state, moves: [] }];
  while (ways.length > 0) {
    const end = ways.find((w) => done(goal, w.state));
    if (end !== undefined) {
      const first = end.moves[0];
      return first === undefined ? null : { bar: first.bar, row: first.row, fill: end.moves.filter((m) => m.row === first.row).map((m) => m.n) };
    }
    const further: Way[] = [];
    for (const way of ways) {
      for (const { next, ...move } of steps(goal, way.state)) {
        if (!seen.has(keyOf(next))) {
          seen.add(keyOf(next));
          further.push({ state: next, moves: [...way.moves, move] });
        }
      }
    }
    ways = further;
  }
  return null;
}

// How many of the states a child can reach by dropping bars have no way on to
// the end (dragging a bar back never needed). Must be 0 (validate).
export function stuckStates(round: FireworkRoundSpec): number {
  const start = startOf(round);
  const seen = new Map([[keyOf(start), start]]);
  const queue = [start];
  for (let state = queue.pop(); state !== undefined; state = queue.pop()) {
    for (const { next } of steps(round.rows, state)) {
      if (!seen.has(keyOf(next))) {
        seen.set(keyOf(next), next);
        queue.push(next);
      }
    }
  }
  return [...seen.values()].filter((s) => !done(round.rows, s) && nextMove(round.rows, s) === null).length;
}

// ---------- the finished firework, as material ----------

// The mat: both halves of the last round side by side. The free stop's is her
// own half only; the other is always its mirror.
export function fireworkBounds(spec: FireworkSpecOf): Bounds {
  const last = spec.rounds[spec.rounds.length - 1];
  if (last === undefined) {
    throw new Error('content: a firework stop asks at least one round');
  }
  return spec.free === true ? FIREWORK_FREE : { cols: 2 * Math.max(...last.rows), rows: last.rows.length };
}

// Ids say where a block sits in the firework, not on the mat: the archive
// sorts blocks by id. A finished firework: row, side, place from the line. Her
// own: the bar (its place in the stop's tray), the bar's number, the block.
const sparkId = (prefix: string, row: number, side: 'l' | 'r', i: number): UnitId => unitId(`${prefix}-f${row}-${side}${i}`);
const barId = (prefix: string, bar: number, n: number, k: number): UnitId => unitId(`${prefix}-b${bar}-n${n}-${k}`);

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function put(state: BenchState, commands: ReadonlyArray<Command>): BenchState {
  return commands.reduce((s, cmd) => {
    const r = apply(s, cmd);
    if (!r.ok) {
      throw new Error(`content: could not put a spark up: ${r.reason}`);
    }
    return r.value;
  }, state);
}

// The finished picture: the last round's whole firework on the mat, a row in
// its number's colour whichever bars made it (a 1 and a 2 joined are a 3, as
// on Join Island), its tray beds empty. The free stop: every bar's blocks, all
// in the tray.
export function fireworkMaterial(spec: FireworkSpecOf, bounds: Bounds, prefix: string): BenchState {
  const last = spec.rounds[spec.rounds.length - 1]!;
  if (spec.free === true) {
    const units = last.tray.flatMap((n, bar) => range(n).map((k): Unit => ({ id: barId(prefix, bar, n, k), hue: hueFor(n) })));
    return createBenchState({ units, bounds });
  }
  const line = bounds.cols / 2;
  const sparks = last.rows.flatMap((n, row) =>
    range(n).flatMap((i) => [
      { id: sparkId(prefix, row, 'l', i), hue: hueFor(n), at: cell(line - 1 - i, row) },
      { id: sparkId(prefix, row, 'r', i), hue: hueFor(n), at: cell(line + i, row) },
    ]),
  );
  const state = createBenchState({ units: sparks.map(({ id, hue }): Unit => ({ id, hue })), bounds });
  return put(state, sparks.map(({ id, at }) => ({ type: 'take', unitId: id, to: at })));
}

// Her bars onto the mat, each row from the line (the mat's right edge) outwards.
function takes(prefix: string, tray: ReadonlyArray<number>, rows: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<Command> {
  return rows.flatMap((bars, y) => {
    const blocks = bars.flatMap((bar) => range(tray[bar]!).map((k) => barId(prefix, bar, tray[bar]!, k)));
    return blocks.map((id, i): Command => ({ type: 'take', unitId: id, to: cell(FIREWORK_FREE.cols - 1 - i, y) }));
  });
}

// The free stop's tray laid out in full rows, the biggest bars first: the
// reference answer, and what the show falls back on when there is none of hers
// (a parent who opened the last stop early).
export function fireworkFullRows(tray: ReadonlyArray<number>): ReadonlyArray<ReadonlyArray<number>> {
  const bars = tray.map((n, bar) => ({ n, bar })).sort((a, b) => b.n - a.n || a.bar - b.bar);
  const rows: { n: number; bar: number }[][] = range(FIREWORK_FREE.rows).map(() => []);
  for (const b of bars) {
    const row = rows.find((r) => sum(r.map((x) => x.n)) + b.n <= FIREWORK_FREE.cols);
    if (row === undefined) {
      throw new Error(`content: bars ${tray.join(' ')} do not fill ${FIREWORK_FREE.rows} rows of ${FIREWORK_FREE.cols}`);
    }
    row.push(b);
  }
  return rows.map((r) => r.map((x) => x.bar));
}

// The reference answer: nothing to do where the picture is already up; on the
// free stop any firework will do, here one with every bar on it.
export function fireworkSolution(spec: FireworkSpecOf, prefix: string): ReadonlyArray<Command> {
  const tray = spec.rounds[0]!.tray;
  return spec.free === true ? takes(prefix, tray, fireworkFullRows(tray)) : [];
}

// The firework she lit, as the stop's work. On the free stop, `rows`: the bars
// in each row (their places in the stop's tray), from the line outwards;
// always put up afresh from the stop's own material, so lighting a changed one
// is asking again. The other stops leave their finished picture, which is the
// material itself. Throws for a firework with nothing on it, a bar used twice
// or never dealt, or a row past five.
export function fireworkWork(puzzle: Puzzle, rows: ReadonlyArray<ReadonlyArray<number>>): BenchState {
  const firework = puzzle.firework;
  if (firework === undefined) {
    throw new Error(`content: ${puzzle.ref.nodeId} has no firework to light`);
  }
  if (!firework.free) {
    return puzzle.initial;
  }
  const tray = firework.rounds[0]!.tray;
  const bars = rows.flat();
  if (bars.length === 0 || new Set(bars).size !== bars.length || bars.some((b) => tray[b] === undefined) || rows.length > FIREWORK_FREE.rows || rows.some((r) => sum(r.map((b) => tray[b]!)) > FIREWORK_FREE.cols)) {
    throw new Error(`content: ${rows.map((r) => r.join(' ')).join(' / ')} is not a firework from the bars ${tray.join(' ')}`);
  }
  return put(puzzle.initial, takes(`${puzzle.ref.nodeId}-v${puzzle.ref.attemptVariant}`, tray, rows));
}

// A saved firework read back (reopening the free stop, album, island page, the
// show). `rows`: the numbers of one half, row by row, from the line outwards.
// `bars`: on the free stop, which bars (places in the stop's tray) made them;
// [] on the others. The free stop always has its three rows, [] for one she
// left empty; the others have the rows their last round has.
export interface PicturedFirework {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly bars: ReadonlyArray<ReadonlyArray<number>>;
}

// null when it is not a firework.
export function picturedFirework(work: BenchState): PicturedFirework | null {
  const ids = [...work.bench];
  if (ids.length === 0) {
    return null;
  }
  const lit = ids.map(([id]) => /-f(\d+)-([lr])\d+$/.exec(id));
  if (lit.every((m) => m !== null)) {
    const rows = range(Math.max(...lit.map((m) => Number(m[1]))) + 1).map((row) => lit.filter((m) => Number(m[1]) === row && m[2] === 'l').length);
    return { rows: rows.map((n) => [n]), bars: [] };
  }
  const own = ids.map(([id, at]) => ({ m: /-b(\d+)-n([1-5])-(\d+)$/.exec(id), at }));
  if (own.some(({ m }) => m === null)) {
    return null;
  }
  // The first block of each bar says which bar it is and how far out it starts.
  const firsts = own.map(({ m, at }) => ({ bar: Number(m![1]), n: Number(m![2]), k: Number(m![3]), at })).filter((b) => b.k === 0);
  const rows = range(FIREWORK_FREE.rows).map((y) => firsts.filter((b) => b.at.y === y).sort((a, b) => b.at.x - a.at.x));
  return { rows: rows.map((r) => r.map((b) => b.n)), bars: rows.map((r) => r.map((b) => b.bar)) };
}

// What a stop's firework is called (its album card, for screen readers).
export function fireworkTitleKey(spec: { readonly free?: boolean; readonly ending?: 'bridge' | 'newyear' | null }): CopyKey {
  return copyKey(spec.free === true ? 'stop.firework.free' : spec.ending === 'newyear' ? 'stop.firework.newyear' : 'stop.firework');
}
