import { FIREWORK_FREE, copyKey, dropBar, nextMove } from '../content';
import type { DropResult } from '../content';
import type { AnswerFeedback, Line } from './hints';

// Fireworks Island's play (its PRD §3): where her bars are, what the card says
// and what help points at. Pure, like garland-hints.ts; FireworkPlay plays it.

// What a bar too short for its row does (PRD §9, a default for Ted): 'stay',
// and the row shows what is still missing; 'back': it floats home, except where
// two bars have to make the row (no bar in the tray is long enough by itself).
export const SHORT_BAR: 'stay' | 'back' = 'stay';

const sum = (list: ReadonlyArray<number>) => list.reduce((a, b) => a + b, 0);
const line = (key: string, params: Readonly<Record<string, number>> = {}): Line => ({ key: copyKey(key), params });

// Her bars, each by its place in the round's tray (two 2s are two bars): the
// ones in each row, from the line outwards, and the ones still on the barge.
export interface Bars {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly tray: ReadonlyArray<number>;
}

export function freshBars(rows: number, tray: ReadonlyArray<number>): Bars {
  return { rows: Array.from({ length: rows }, () => []), tray: tray.map((_, bar) => bar) };
}

export function rowSum(bars: Bars, tray: ReadonlyArray<number>, row: number): number {
  return sum((bars.rows[row] ?? []).map((bar) => tray[bar]!));
}

// A bar off its row and back among the others; the rest of the row moves up to the line.
export function takeOut(bars: Bars, bar: number): Bars {
  return bars.tray.includes(bar) ? bars : { rows: bars.rows.map((r) => (r.includes(bar) ? r.filter((b) => b !== bar) : r)), tray: [...bars.tray, bar] };
}

export interface Put {
  readonly bars: Bars;
  readonly result: DropResult;
  // The bars it sent home.
  readonly back: ReadonlyArray<number>;
}

// One bar (wherever it was) into a row that asks for `goal[row]`.
export function putBar(goal: ReadonlyArray<number>, tray: ReadonlyArray<number>, was: Bars, bar: number, row: number): Put {
  const bars = takeOut(was, bar);
  const state = { rows: bars.rows.map((r) => r.map((b) => tray[b]!)), tray: bars.tray.map((b) => tray[b]!) };
  const { result } = dropBar(goal, state, bars.tray.indexOf(bar), row);
  if (result === 'too-long') {
    return { bars, result, back: [] };
  }
  if (result === 'short' && SHORT_BAR === 'back' && tray.includes(goal[row]!)) {
    return { bars, result, back: [bar] };
  }
  const there = bars.rows[row]!;
  // What it did not fit beside goes home (dropBar's rule), all of it.
  const back = sum(there.map((b) => tray[b]!)) + tray[bar]! > goal[row]! ? there : [];
  return {
    bars: { rows: bars.rows.map((r, i) => (i === row ? (back.length > 0 ? [bar] : [...there, bar]) : r)), tray: [...bars.tray.filter((b) => b !== bar), ...back] },
    result,
    back,
  };
}

// The rows a bar may still go to: the ones not yet as many. On her own
// firework, the ones with room for it (its own row counts without it).
export function openRows(goal: ReadonlyArray<number> | null, tray: ReadonlyArray<number>, bars: Bars, bar: number | null): ReadonlyArray<number> {
  const without = bar === null ? bars : takeOut(bars, bar);
  const n = bar === null ? 1 : tray[bar]!;
  return bars.rows.flatMap((_, row) => {
    const have = rowSum(without, tray, row);
    return (goal === null ? have + n <= FIREWORK_FREE.cols : have !== goal[row]) ? [row] : [];
  });
}

export function putOwn(tray: ReadonlyArray<number>, was: Bars, bar: number, row: number): Bars {
  const bars = takeOut(was, bar);
  return { rows: bars.rows.map((r, i) => (i === row ? [...r, bar] : r)), tray: bars.tray.filter((b) => b !== bar) };
}

// Her numbers, row by row, from the line outwards (the firework it makes).
export function numbersOf(bars: Bars, tray: ReadonlyArray<number>): ReadonlyArray<ReadonlyArray<number>> {
  return bars.rows.map((r) => r.map((b) => tray[b]!));
}

// ---------- the card ----------

export function fireworkTask(free: boolean): Line {
  return line(free ? 'prompt.firework.free' : 'prompt.firework');
}

export function fireworkStartCard(free: boolean): AnswerFeedback {
  return { tone: 'start', title: fireworkTask(free), detail: line(free ? 'hint.firework.free' : 'hint.firework.drag') };
}

// Never "wrong": how many are still missing, or sticking out.
export function fireworkMoreCard(k: number): AnswerFeedback {
  return { tone: 'adjust', title: line('feedback.firework.more', { k }), detail: line('hint.firework.same') };
}
export function fireworkLongCard(k: number): AnswerFeedback {
  return { tone: 'adjust', title: line('feedback.firework.long', { k }), detail: line('hint.firework.same') };
}

export function fireworkReadyCard(free: boolean): AnswerFeedback {
  return free ? { tone: 'start', title: line('hint.firework.light'), detail: line('hint.firework.free') } : { tone: 'success', title: line('hint.firework.light'), detail: line('feedback.firework.same') };
}

// The firework is open: n and n make 2n. The last one says the way on; the
// bridge's boss that its lamps are lit.
export function fireworkRightCard({ side, free, bridge, next }: { readonly side: number; readonly free: boolean; readonly bridge: boolean; readonly next: Line | null }): AnswerFeedback {
  const title = free ? line('feedback.firework.free') : bridge ? line('feedback.firework.bridge') : line('feedback.firework.double', { n: side, t: 2 * side });
  return { tone: 'success', title, detail: next ?? line('feedback.firework.same') };
}

// ---------- help ----------

export type HelpStep = 1 | 2 | 3;

export interface FireworkHelp {
  readonly card: AnswerFeedback;
  readonly said: ReadonlyArray<Line>;
  readonly row: number;
  // The lit row counts itself, one block after another.
  readonly count: boolean;
  // Her side shows how many, as empty places.
  readonly ghosts: boolean;
  // The hand carries this bar over.
  readonly bar: number | null;
}

// The three steps (PRD §3.2), for the row the next bar goes to. 1: the lit
// half's row counts itself. 2: as many empty places opposite. 3: the hand
// brings a bar, the first of the shortest way from where she is now, so there
// is always one. null: every row is done.
export function fireworkHelp(goal: ReadonlyArray<number>, tray: ReadonlyArray<number>, bars: Bars, step: HelpStep): FireworkHelp | null {
  const { rows, tray: left } = { rows: numbersOf(bars, tray), tray: bars.tray.map((b) => tray[b]!) };
  const move = nextMove(goal, { rows, tray: left });
  if (move === null) {
    return null;
  }
  const counted = line('hint.firework.row', { n: goal[move.row]! });
  const same = line('hint.firework.same');
  if (step === 1) {
    return { card: { tone: 'start', title: fireworkTask(false), detail: counted }, said: [fireworkTask(false), counted], row: move.row, count: true, ghosts: false, bar: null };
  }
  if (step === 2) {
    return { card: { tone: 'adjust', title: counted, detail: same }, said: [counted], row: move.row, count: false, ghosts: true, bar: null };
  }
  const [a, b] = move.fill;
  const use = move.fill.length === 2 ? line('hint.firework.use.two', { a: a!, b: b! }) : line('hint.firework.use', { n: a! });
  return { card: { tone: 'adjust', title: use, detail: same }, said: [use], row: move.row, count: false, ghosts: true, bar: bars.tray[move.bar]! };
}
