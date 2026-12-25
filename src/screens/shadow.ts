import type { BenchState, Bounds, Cell, ShapeTemplate } from '../core';

// A Shape Island picture's shadow on the mat (Phase 23b, PRD §4.2.3): where it
// lies and which of its cells are filled. Pure: the level session keeps the
// shadow's place (ShadowState) and moves it by these rules; the screen draws
// it (blocks-ui ShadowOutline). Scenery only: the judge never sees it, so a
// picture built anywhere else is just as right.

// Which cells light up (PRD §4.2.3, §8 #19): 'covered', every cell a block is
// on, a decoy too ("covered", not "right"); 'solution', only cells under a
// single block or a partner the reference answer uses (closer to Building
// Blocks' "a piece that does not fit fades"). A default for Ted.
export const SHADOW_LIT: 'covered' | 'solution' = 'covered';

export interface ShadowState {
  // Where the picture's top-left corner (as written) lies on the mat.
  readonly origin: Cell;
  // Drawn now: from the start, or once help has brought it (ShadowSpec).
  readonly shown: boolean;
}

const key = (c: Cell): string => `${c.x},${c.y}`;
const readingOrder = (a: Cell, b: Cell): number => a.y - b.y || a.x - b.x;

// The picture's cells, as written, with its corner at `origin`.
export function shadowCells(template: ShapeTemplate, origin: Cell): ReadonlyArray<Cell> {
  return template.cells.map((c) => ({ x: c.x + origin.x, y: c.y + origin.y }));
}

function inside(bounds: Bounds, cells: ReadonlyArray<Cell>): boolean {
  return cells.every((c) => c.x >= 0 && c.y >= 0 && c.x < bounds.cols && c.y < bounds.rows);
}

// Where a shadow first lies: in the middle of the mat (rounded up and left).
export function centred(bounds: Bounds, template: ShapeTemplate): Cell {
  const w = Math.max(...template.cells.map((c) => c.x)) + 1;
  const h = Math.max(...template.cells.map((c) => c.y)) + 1;
  return { x: Math.max(0, Math.floor((bounds.cols - w) / 2)), y: Math.max(0, Math.floor((bounds.rows - h) / 2)) };
}

// The first piece goes down outside the shadow (PRD §3.4, §4.2.3): the shadow
// moves to take it in, if it still fits on the mat there. Of the places where
// the piece lies wholly inside the shadow, the one that puts the piece's first
// cell on the shadow's earliest (top-left first; a lone block on the head
// cell, as the PRD has it); with none, the piece's first cell on the shadow's
// first. A piece already inside, or a shadow that would leave the mat, stays.
export function follow(bounds: Bounds, template: ShapeTemplate, origin: Cell, piece: ReadonlyArray<Cell>): Cell {
  if (piece.length === 0) {
    return origin;
  }
  const here = new Set(shadowCells(template, origin).map(key));
  if (piece.every((c) => here.has(key(c)))) {
    return origin;
  }
  const head = [...piece].sort(readingOrder)[0]!;
  const written = [...template.cells].sort(readingOrder);
  const fits = (at: Cell) => inside(bounds, shadowCells(template, at));
  const covers = (at: Cell) => {
    const cells = new Set(shadowCells(template, at).map(key));
    return piece.every((c) => cells.has(key(c)));
  };
  const candidates = written.map((t) => ({ x: head.x - t.x, y: head.y - t.y }));
  return candidates.find((at) => fits(at) && covers(at)) ?? [candidates[0]!].find(fits) ?? origin;
}

// The next picture of a stop in steps (n6: the corner, then the boat) lies
// with its corner on the top-left of what was built, not in the middle again;
// null on an empty mat.
export function cornerOf(state: BenchState): Cell | null {
  const cells = [...state.bench.values()];
  return cells.length === 0 ? null : { x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)) };
}

// That, if the whole picture lies on the mat there; by the edge, or with
// nothing built, where it goes to take in what is on the mat (follow).
export function onCorner(state: BenchState, template: ShapeTemplate, origin: Cell): Cell {
  const corner = cornerOf(state);
  return corner !== null && inside(state.bounds, shadowCells(template, corner)) ? corner : follow(state.bounds, template, origin, [...state.bench.values()]);
}

// Where the shadow comes to when she calls it with pieces down (Phase 28):
// where the nearest way to the picture takes the fewest steps (each piece
// moved, sent back or brought is one), so what she has built rightly stays,
// also with a piece astray; where it was laid when nowhere takes fewer. (Laid
// by her first piece alone, it would have her move what is right.)
export function comesTo(state: BenchState, template: ShapeTemplate, laid: Cell): Cell {
  const { bounds } = state;
  if (state.bench.size === 0) {
    return laid;
  }
  const pieces = piecesOf(state);
  let best = laid;
  let fewest = Infinity;
  const places = Array.from({ length: bounds.cols * bounds.rows }, (_, i) => ({ x: i % bounds.cols, y: Math.floor(i / bounds.cols) }));
  for (const place of [laid, ...places]) {
    const cells = shadowCells(template, place);
    const way = inside(bounds, cells) ? nearestWay(cells, pieces) : null;
    const steps = way === null ? Infinity : stepsOf(way, pieces);
    if (steps < fewest) {
      best = place;
      fewest = steps;
    }
  }
  return best;
}

// Every piece, on the mat and in the tray: partners whole, single blocks one by
// one. (A shape's own corner need not be 0,0: a lone block dealt as the head of
// its row.)
function piecesOf(state: BenchState): ReadonlyArray<PieceAt> {
  const inGroup = new Set([...state.groups.values()].flatMap((g) => g.unitIds));
  const least = (cells: ReadonlyArray<Cell>, axis: 'x' | 'y') => Math.min(...cells.map((c) => c[axis]));
  const one = [{ x: 0, y: 0 }];
  return [
    ...[...state.groups.values()].map((g) => {
      const on = g.unitIds.flatMap((u) => state.bench.get(u) ?? []);
      return { id: g.id, shape: g.shape, at: on.length === 0 ? null : { x: least(on, 'x') - least(g.shape, 'x'), y: least(on, 'y') - least(g.shape, 'y') } };
    }),
    ...[...state.bench.entries()].flatMap(([u, c]) => (inGroup.has(u) ? [] : [{ id: u, shape: one, at: c }])),
    ...state.tray.flatMap((t) => (t.unitId === null || inGroup.has(t.unitId) ? [] : [{ id: t.unitId, shape: one, at: null }])),
  ];
}

// The steps a way takes: each piece it brings or moves, and each on the mat it leaves out.
function stepsOf(way: ReadonlyArray<Placement>, pieces: ReadonlyArray<PieceAt>): number {
  const goes = new Map(way.map((p) => [p.id, key(p.origin)]));
  return pieces.filter((p) => (p.at === null ? goes.has(p.id) : goes.get(p.id) !== key(p.at))).length;
}

// Which of `cells` a block is on (`by`: whether that block counts, SHADOW_LIT).
export function litCells(cells: ReadonlyArray<Cell>, state: BenchState, by: (unitId: string) => boolean = () => true): ReadonlyArray<boolean> {
  const at = new Map([...state.bench.entries()].map(([u, c]) => [key(c), u as string]));
  return cells.map((c) => {
    const u = at.get(key(c));
    return u !== undefined && by(u);
  });
}

// Something to put into the shadow: a partner (its id and its shape, offsets
// from its top-left) or a single block (one cell).
export interface Piece {
  readonly id: string;
  readonly shape: ReadonlyArray<Cell>;
}

export interface Placement {
  readonly id: string;
  // The piece's top-left corner on the mat (a partner's origin; a block's cell).
  readonly origin: Cell;
  readonly cells: ReadonlyArray<Cell>;
}

function at(piece: Piece, origin: Cell): ReadonlyArray<Cell> {
  return piece.shape.map((c) => ({ x: c.x + origin.x, y: c.y + origin.y }));
}

function cornerFor(head: Cell, onto: Cell): Cell {
  return { x: onto.x - head.x, y: onto.y - head.y };
}

// Fill `gap` exactly with some of `pieces`, each put down whole and never
// turned: from the gap's first cell (top-left first), a partner whose first
// block fits there and whose body stays in the gap (bigger ones first), else a
// single block. The placements in order, or null when they cannot fill it.
// `first`: a piece that must be one of them, tried before anything else.
export function fill(gap: ReadonlyArray<Cell>, pieces: ReadonlyArray<Piece>, first?: Piece): ReadonlyArray<Placement> | null {
  const free = new Set(gap.map(key));
  const order = [...gap].sort(readingOrder);
  const sorted = [...pieces].sort((a, b) => b.shape.length - a.shape.length);
  const place = (left: ReadonlyArray<Piece>, taken: ReadonlySet<string>): ReadonlyArray<Placement> | null => {
    const next = order.find((c) => !taken.has(key(c)));
    if (next === undefined) {
      return [];
    }
    // (Pieces of the same shape are tried once: two spare blocks are the same move.)
    const tried = new Set<string>();
    for (const p of left) {
      const shape = p.shape.map(key).join(' ');
      if (tried.has(shape)) {
        continue;
      }
      tried.add(shape);
      const head = [...p.shape].sort(readingOrder)[0]!;
      const origin = cornerFor(head, next);
      const mine = at(p, origin);
      if (mine.every((c) => free.has(key(c)) && !taken.has(key(c)))) {
        const rest = place(
          left.filter((x) => x !== p),
          new Set([...taken, ...mine.map(key)]),
        );
        if (rest !== null) {
          return [{ id: p.id, origin, cells: mine }, ...rest];
        }
      }
    }
    return null;
  };
  if (first === undefined) {
    return place(sorted, new Set());
  }
  // The piece that must go in: every place for it in the gap, then the rest.
  for (const onto of order) {
    for (const head of first.shape) {
      const origin = cornerFor(head, onto);
      const mine = at(first, origin);
      if (mine.every((c) => free.has(key(c)))) {
        const rest = place(sorted, new Set(mine.map(key)));
        if (rest !== null) {
          return [{ id: first.id, origin, cells: mine }, ...rest];
        }
      }
    }
  }
  return null;
}

// A piece and where its top-left corner lies on the mat now (null: in the tray).
export interface PieceAt extends Piece {
  readonly at: Cell | null;
}

// What it costs to bring a piece from the tray, to move or send back one with
// a block outside the picture, and to disturb one that lies inside it: as few
// steps as can be, and what already lies in the shadow stays if it can. As many
// steps either way: rather moved than sent back.
const BRING = 1;
const STRAY = 2;
const DISTURB = 100;
const SENT_BACK = 0.01;

// The nearest way to cover `cells` exactly from what is where now (each piece
// whole, never turned): the pieces it takes and where each goes. A piece on the
// mat that is not among them is in the way. Null when no way is left.
// (Sets of the picture's cells are bits of a number, in reading order; no
// picture comes near 31 cells. comesTo asks this of every place on the mat,
// while a finger waits.)
export function nearestWay(cells: ReadonlyArray<Cell>, pieces: ReadonlyArray<PieceAt>): ReadonlyArray<Placement> | null {
  const order = [...cells].sort(readingOrder);
  const bitOf = new Map(order.map((c, i) => [key(c), 1 << i]));
  const full = (1 << order.length) - 1;
  // Null with a block outside the picture.
  const bitsOf = (list: ReadonlyArray<Cell>) => list.reduce<number | null>((all, c) => {
    const bit = bitOf.get(key(c));
    return all === null || bit === undefined ? null : all | bit;
  }, 0);
  const sorted = [...pieces].sort((a, b) => b.shape.length - a.shape.length).map((p) => {
    const shape = p.shape.map(key).join(' ');
    const head = [...p.shape].sort(readingOrder)[0]!;
    const now = p.at === null ? null : bitsOf(at(p, p.at));
    return {
      id: p.id,
      shape,
      isOn: p.at !== null,
      from: p.at === null ? `${shape} tray` : `${shape} ${key(p.at)}`,
      now,
      price: p.at === null ? BRING : now === null ? STRAY : DISTURB,
      // Its first block on each cell of the picture in turn.
      goes: order.map((c) => {
        const origin = cornerFor(head, c);
        const mine = at(p, origin);
        return { origin, cells: mine, bits: bitsOf(mine) };
      }),
    };
  });
  type Known = (typeof sorted)[number];
  let best: ReadonlyArray<Placement> | null = null;
  let least = Infinity;
  const place = (left: ReadonlyArray<Known>, taken: number, cost: number, sofar: ReadonlyArray<Placement>): void => {
    // Still to be moved or sent back, whatever comes: outside, or another is on its cells.
    const due = left.filter((p) => p.isOn && (p.now === null || (p.now & taken) !== 0));
    const total = due.reduce((sum, p) => sum + p.price, cost);
    if (total >= least) {
      return;
    }
    if (taken === full) {
      if (total + due.length * SENT_BACK < least) {
        least = total + due.length * SENT_BACK;
        best = sofar;
      }
      return;
    }
    const next = order.findIndex((_, i) => (taken & (1 << i)) === 0);
    const tried = new Set<string>();
    for (const p of left) {
      const { origin, cells: mine, bits } = p.goes[next]!;
      if (bits === null || (bits & taken) !== 0) {
        continue;
      }
      // One of this shape lies right here already: that one, and no other.
      const here = left.find((x) => x.now === bits && x.shape === p.shape);
      const from = here === undefined ? p.from : p.shape;
      if (tried.has(from)) {
        continue;
      }
      tried.add(from);
      const one = here ?? p;
      place(left.filter((x) => x !== one), taken | bits, cost + (here === undefined ? p.price : 0), [...sofar, { id: one.id, origin, cells: mine }]);
    }
  };
  place(sorted, 0, 0, []);
  return best;
}
