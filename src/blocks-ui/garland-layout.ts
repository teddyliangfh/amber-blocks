import { GARLAND_TOP, GARLAND_TREE_ROWS } from '../content';
import type { GarlandRoundSpec, GarlandScene } from '../content';
import type { Rect } from './layout';

// Christmas Island's lights (2026-12-25, docs/christmas-island-prd.md §3.3):
// where the night window, the string (or wreath, or tree) and the box of
// lights go. Everything here is px in the stage area LevelScreen measures. A
// light is a column of blocks one `cell` wide under a cap; one `cell` serves
// the whole stop, every round and every set of numbers "play again" can deal,
// so nothing changes size between rounds.

export const BULB_CAP = 10;
// An empty socket is a cap and one cell, whatever light belongs there: its
// size must never tell the answer.
export const SOCKET_CELLS = 1;
export const GARLAND_CELL = { max: 48, min: 20 } as const;
// The least a box slot measures each way (a finger, 48 px).
export const BOX_SLOT = 48;
// The wire's sag, and the finished rounds' little strings above it (PRD §3.1 step 7).
export const WIRE_SAG = 14;
export const STRIP_HEIGHT = 14;
export const RIBBON_HEIGHT = 10;
// The free stop's "sing it" button (PRD §3.4).
export const NOTE_BUTTON = 56;

const EDGE = 3;
const FRAME = 5;
const GAP = 6;
const BOX_PAD = 6;
const ROW_GAP = 8;
// From the stage's edge to the first light's place on the string (PRD §3.3).
const STRING_END = 12;
// Between two lights, so neither covers the other's edge.
const CLEAR = 4;
// A short round's lights spread out this much at most, in cells.
const LOOSE = 1.35;
// The tree: room for its star above the first row, its trunk, and a row's
// thread and air under the tallest light.
const STAR_ROOM = 32;
const TRUNK = 14;
const TREE_ROW_AIR = 8;

// Where the wreath's lights hang, in degrees clockwise from the red bow at the
// top, the same left and right. Not evenly: at the sides one light hangs under
// another and needs its whole height, at the top and bottom they stand side by
// side. Even steps would need a ring a third bigger, and smaller lights.
const WREATH_ANGLES: Readonly<Record<8 | 9, ReadonlyArray<number>>> = {
  8: [22, 60, 120, 157, 203, 240, 300, 338],
  9: [20, 46, 113, 146, 180, 214, 247, 314, 340],
};
// Every unit a visit can hang on each ring (content/garland.ts unitAllowed):
// the ring is sized for all of them.
const WREATH_UNITS: Readonly<Record<8 | 9, ReadonlyArray<ReadonlyArray<number>>>> = {
  8: [[1, 3], [3, 1], [2, 3], [3, 2]],
  9: [[1, 3, 3], [3, 1, 1]],
};

export interface GarlandGeometry {
  readonly scene: GarlandScene;
  readonly cell: number;
  // The window's wooden frame, and the night inside it.
  readonly window: Rect;
  readonly glass: Rect;
  readonly box: Rect;
  // How many lights each row of the box holds, small numbers first.
  readonly boxRows: ReadonlyArray<number>;
  // The tallest light each row holds in this visit, in cells.
  readonly boxTall: ReadonlyArray<number>;
  readonly note: Rect | null;
  // string: the wire's ends and its height there; the ribbons' top; the little strings' tops.
  readonly wire: { readonly x0: number; readonly x1: number; readonly top: number };
  readonly ribbonTop: number;
  readonly strips: ReadonlyArray<number>;
  // wreath
  readonly ring: { readonly cx: number; readonly cy: number; readonly r: number; readonly thick: number };
  // tree: its rows' threads, the place of the star, the distance between lights.
  readonly tree: { readonly cx: number; readonly rows: ReadonlyArray<number>; readonly rowHeight: number; readonly pitch: number; readonly star: { readonly cx: number; readonly cy: number; readonly size: number } };
}

// A socket's place: `top`, lights hang down from it; `middle`, they are centred on it (wreath).
export interface Seat {
  readonly cx: number;
  readonly y: number;
  readonly hang: 'top' | 'middle';
}

export interface BoxHome {
  readonly n: number;
  // What a finger may touch, and where the light stands in it.
  readonly slot: Rect;
  readonly lamp: Rect;
}

const bulbHeight = (n: number, cell: number) => BULB_CAP + n * cell;
const slotWidth = (cell: number) => Math.max(BOX_SLOT, cell + 6);
const slotHeight = (n: number, cell: number) => Math.max(BOX_SLOT, bulbHeight(n, cell));
const sum = (list: ReadonlyArray<number>) => list.reduce((a, b) => a + b, 0);

// How the box may stand: one row, two rows (the small ones above), one column.
function boxShapes(kinds: number): ReadonlyArray<ReadonlyArray<number>> {
  const shapes: (ReadonlyArray<number>)[] = [[kinds]];
  for (let above = 1; above <= kinds / 2; above += 1) {
    shapes.push([above, kinds - above]);
  }
  if (kinds > 2) {
    shapes.push(Array.from({ length: kinds }, () => 1));
  }
  return shapes;
}

// Each row's tallest light: its last, the kinds going up.
function rowsTall(rows: ReadonlyArray<number>, kinds: ReadonlyArray<number>): ReadonlyArray<number> {
  let end = 0;
  return rows.map((n) => {
    end += n;
    return kinds[end - 1]!;
  });
}

function boxSize(rows: ReadonlyArray<number>, tall: ReadonlyArray<number>, cell: number): { readonly width: number; readonly height: number } {
  return { width: Math.max(...rows) * slotWidth(cell) + 2 * BOX_PAD, height: sum(tall.map((n) => slotHeight(n, cell))) + (rows.length - 1) * ROW_GAP + 2 * BOX_PAD };
}

// The kinds in the box, place by place the tallest any of the rounds has (a
// round with fewer kinds uses the last places).
function tallestKinds(rounds: ReadonlyArray<GarlandRoundSpec>, kinds: number): ReadonlyArray<number> {
  return Array.from({ length: kinds }, (_, i) => Math.max(1, ...rounds.map((r) => r.bulbs[r.bulbs.length - kinds + i] ?? 0)));
}

const wreathLength = (length: number): 8 | 9 => (length === 9 ? 9 : 8);

function ringPoints(length: number, r: number): ReadonlyArray<{ readonly x: number; readonly y: number }> {
  return WREATH_ANGLES[wreathLength(length)].map((deg) => ({ x: r * Math.sin((deg * Math.PI) / 180), y: -r * Math.cos((deg * Math.PI) / 180) }));
}

function ringClear(length: number, unit: ReadonlyArray<number>, r: number, cell: number): boolean {
  const at = ringPoints(length, r);
  const tall = (i: number) => bulbHeight(unit[i % unit.length]!, cell);
  return at.every((p, i) => at.slice(i + 1).every((q, k) => Math.abs(p.x - q.x) >= cell + CLEAR || Math.abs(p.y - q.y) >= (tall(i) + tall(i + 1 + k)) / 2 + CLEAR));
}

// The smallest ring on which no two lights touch, and how far they reach around its middle.
function ringFor(lengths: ReadonlyArray<number>, cell: number): { readonly r: number; readonly side: number; readonly up: number; readonly down: number } {
  let r = 2 * cell;
  while (r < 8 * cell && !lengths.every((n) => WREATH_UNITS[wreathLength(n)].every((u) => ringClear(n, u, r, cell)))) {
    r += 1;
  }
  const reach = lengths.flatMap((n) => ringPoints(n, r).flatMap((p, i) => WREATH_UNITS[wreathLength(n)].map((u) => ({ side: Math.abs(p.x) + cell / 2, up: bulbHeight(u[i % u.length]!, cell) / 2 - p.y, down: bulbHeight(u[i % u.length]!, cell) / 2 + p.y }))));
  const most = (key: 'side' | 'up' | 'down') => Math.max(...reach.map((p) => p[key]), r + (key === 'up' ? 0.62 * cell : 0.31 * cell));
  return { r, side: most('side'), up: most('up'), down: most('down') };
}

const stringNeeds = (cell: number, strips: number) => 2 * FRAME + 2 + strips * STRIP_HEIGHT + WIRE_SAG + bulbHeight(GARLAND_TOP.string, cell) + 6 + RIBBON_HEIGHT + 4;
const treeRow = (cell: number) => bulbHeight(GARLAND_TOP.tree, cell) + TREE_ROW_AIR;
const widestRow = Math.max(...GARLAND_TREE_ROWS);

// The stage for a whole stop: the biggest cell for which the scene and the box
// fit, trying the box under the window or right of it and each way it can
// stand. The wreath and the tree always have it on the right.
export function garlandGeometry(width: number, height: number, scene: GarlandScene, rounds: ReadonlyArray<GarlandRoundSpec>): GarlandGeometry {
  const kinds = Math.max(...rounds.map((r) => r.bulbs.length));
  const longest = Math.max(...rounds.map((r) => r.length));
  const lengths = [...new Set(rounds.map((r) => r.length))];
  const free = rounds.every((r) => r.unit.length === 0);
  const strips = scene === 'string' ? rounds.length - 1 : 0;
  // "Play again" may deal the biggest numbers there are.
  const worst = Array.from({ length: kinds }, (_, i) => GARLAND_TOP[scene] - (kinds - 1 - i));
  const portrait = height > width;
  const shapes = scene === 'string' ? boxShapes(kinds) : [portrait ? Array.from({ length: kinds }, () => 1) : [kinds]];
  const sides = scene === 'string' ? (['below', 'right'] as const) : (['right'] as const);

  const fits = (cell: number, side: 'below' | 'right', rows: ReadonlyArray<number>): boolean => {
    const box = boxSize(rows, rowsTall(rows, worst), cell);
    const beside = side === 'right';
    const noteWide = free && !beside ? GAP + NOTE_BUTTON : 0;
    const noteHigh = free && beside ? GAP + NOTE_BUTTON : 0;
    const wide = width - 2 * EDGE - (beside ? box.width + GAP : 0);
    const high = height - 2 * EDGE - (beside ? 0 : box.height + GAP);
    if (box.width + noteWide > width - 2 * EDGE || box.height + noteHigh > height - 2 * EDGE) {
      return false;
    }
    if (scene === 'string') {
      return cell + CLEAR <= (wide + 2 * EDGE - 2 * STRING_END) / longest && stringNeeds(cell, strips) <= high;
    }
    const glass = { width: wide - 2 * FRAME, height: high - 2 * FRAME };
    if (scene === 'wreath') {
      const ring = ringFor(lengths, cell);
      return 2 * ring.side + 2 * CLEAR <= glass.width && ring.up + ring.down + 2 * CLEAR <= glass.height;
    }
    return cell + CLEAR <= (glass.width - 20) / widestRow && STAR_ROOM + GARLAND_TREE_ROWS.length * treeRow(cell) + TRUNK <= glass.height;
  };

  let cell: number = GARLAND_CELL.max;
  let pick: { readonly side: 'below' | 'right'; readonly rows: ReadonlyArray<number> } | undefined;
  for (; pick === undefined; cell -= 1) {
    pick = sides.flatMap((side) => shapes.map((rows) => ({ side, rows }))).find((p) => fits(cell, p.side, p.rows));
    if (pick !== undefined || cell <= 8) {
      break;
    }
  }
  const { side, rows } = pick ?? { side: sides[0], rows: shapes[0]! };

  const tall = rowsTall(rows, tallestKinds(rounds, kinds));
  const size = boxSize(rows, tall, cell);
  const beside = side === 'right';
  const noteHigh = free && beside ? GAP + NOTE_BUTTON : 0;
  const noteWide = free && !beside ? GAP + NOTE_BUTTON : 0;
  const box: Rect = beside
    ? { x: width - EDGE - size.width, y: Math.round((height - size.height - noteHigh) / 2), ...size }
    : { x: Math.round((width - size.width - noteWide) / 2), y: height - EDGE - size.height, ...size };
  const note: Rect | null = !free
    ? null
    : beside
      ? { x: box.x + (box.width - NOTE_BUTTON) / 2, y: box.y + box.height + GAP, width: NOTE_BUTTON, height: NOTE_BUTTON }
      : { x: box.x + box.width + GAP, y: box.y + (box.height - NOTE_BUTTON) / 2, width: NOTE_BUTTON, height: NOTE_BUTTON };
  const window: Rect = { x: EDGE, y: EDGE, width: (beside ? box.x - GAP : width - EDGE) - EDGE, height: (beside ? height - EDGE : box.y - GAP) - EDGE };
  const glass: Rect = { x: window.x + FRAME, y: window.y + FRAME, width: window.width - 2 * FRAME, height: window.height - 2 * FRAME };
  const midX = glass.x + glass.width / 2;

  // What is left over goes above the string and more of it under: the night's sill.
  const spare = Math.max(0, window.height - stringNeeds(cell, strips));
  const wireTop = glass.y + 2 + strips * STRIP_HEIGHT + Math.min(30, Math.round(spare / 3));
  const reach = scene === 'wreath' ? ringFor(lengths, cell) : { r: 0, up: 0, down: 0 };
  const rowHeight = treeRow(cell);
  const foot = glass.y + glass.height - TRUNK;
  const threads = GARLAND_TREE_ROWS.map((_, k) => foot - (GARLAND_TREE_ROWS.length - k) * rowHeight);
  return {
    scene,
    cell,
    window,
    glass,
    box,
    boxRows: rows,
    boxTall: tall,
    note,
    wire: { x0: glass.x, x1: glass.x + glass.width, top: wireTop },
    ribbonTop: wireTop + WIRE_SAG + bulbHeight(GARLAND_TOP.string, cell) + 6,
    strips: Array.from({ length: strips }, (_, i) => glass.y + 2 + i * STRIP_HEIGHT),
    ring: { cx: midX, cy: glass.y + (glass.height + reach.up - reach.down) / 2, r: reach.r, thick: 0.62 * cell },
    tree: { cx: midX, rows: threads, rowHeight, pitch: Math.min((glass.width - 20) / widestRow, cell + 12), star: { cx: midX, cy: threads[0]! - STAR_ROOM / 2, size: STAR_ROOM } },
  };
}

// The wire's height at x: a shallow bow between its two ends.
export function wireY(geo: GarlandGeometry, x: number): number {
  const t = (x - geo.wire.x0) / (geo.wire.x1 - geo.wire.x0);
  return geo.wire.top + WIRE_SAG * (1 - (2 * t - 1) ** 2);
}

// Every socket of a round, in the order the string runs. Only the length
// counts: nothing here may depend on the answer.
export function seatsOf(geo: GarlandGeometry, length: number): ReadonlyArray<Seat> {
  if (geo.scene === 'string') {
    const pitch = Math.min((geo.wire.x1 - geo.wire.x0 - 2 * (STRING_END - EDGE - FRAME)) / length, LOOSE * Math.max(geo.cell, BOX_SLOT / LOOSE));
    const mid = (geo.wire.x0 + geo.wire.x1) / 2;
    return Array.from({ length }, (_, i) => {
      const cx = mid + (i - (length - 1) / 2) * pitch;
      return { cx, y: wireY(geo, cx), hang: 'top' };
    });
  }
  if (geo.scene === 'wreath') {
    return ringPoints(length, geo.ring.r).map((p) => ({ cx: geo.ring.cx + p.x, y: geo.ring.cy + p.y, hang: 'middle' }));
  }
  return GARLAND_TREE_ROWS.flatMap((n, k) => Array.from({ length: n }, (_, i): Seat => ({ cx: geo.tree.cx + (i - (n - 1) / 2) * geo.tree.pitch, y: geo.tree.rows[k]!, hang: 'top' })));
}

// A light of n on a socket: its cap and its blocks.
export function lampRect(geo: GarlandGeometry, seat: Seat, n: number): Rect {
  const height = bulbHeight(n, geo.cell);
  return { x: seat.cx - geo.cell / 2, y: seat.hang === 'top' ? seat.y : seat.y - height / 2, width: geo.cell, height };
}

export function socketRect(geo: GarlandGeometry, seat: Seat): Rect {
  return lampRect(geo, seat, SOCKET_CELLS);
}

// Where the box's lights stand in a round: small to big, standing on their
// row's floor. A round with fewer kinds leaves the first places out.
export function boxHomes(geo: GarlandGeometry, bulbs: ReadonlyArray<number>): ReadonlyArray<BoxHome> {
  const wide = slotWidth(geo.cell);
  let skip = sum(geo.boxRows) - bulbs.length;
  let next = 0;
  const rows = geo.boxRows.map((places, k) => {
    const gone = Math.min(skip, places);
    skip -= gone;
    const kinds = bulbs.slice(next, next + places - gone);
    next += kinds.length;
    return { kinds, height: slotHeight(geo.boxTall[k]!, geo.cell) };
  }).filter((row) => row.kinds.length > 0);
  let y = geo.box.y + (geo.box.height - sum(rows.map((r) => r.height)) - (rows.length - 1) * ROW_GAP) / 2;
  return rows.flatMap(({ kinds, height }) => {
    const left = geo.box.x + (geo.box.width - kinds.length * wide) / 2;
    const floor = y + height;
    y = floor + ROW_GAP;
    return kinds.map((n, i): BoxHome => {
      const tall = slotHeight(n, geo.cell);
      return {
        n,
        slot: { x: left + i * wide, y: floor - tall, width: wide, height: tall },
        lamp: { x: left + (i + 0.5) * wide - geo.cell / 2, y: floor - (tall + bulbHeight(n, geo.cell)) / 2, width: geo.cell, height: bulbHeight(n, geo.cell) },
      };
    });
  });
}

// Which socket a light let go at (x, y) goes to: the nearest of `open` within
// a cell and a half; else, anywhere in the window, the one that is up
// (`current`); else none, and it goes back to the box. She aims with the
// light's face or with its middle, so whichever of the two is nearer counts.
export function socketFor(geo: GarlandGeometry, seats: ReadonlyArray<Seat>, open: ReadonlyArray<number>, current: number | null, n: number, x: number, y: number): number | null {
  const cx = x + geo.cell / 2;
  const face = y + BULB_CAP + geo.cell / 2;
  const middle = y + bulbHeight(n, geo.cell) / 2;
  let best: { readonly seat: number; readonly d: number } | null = null;
  for (const i of open) {
    const at = socketRect(geo, seats[i]!);
    const ty = at.y + BULB_CAP + geo.cell / 2;
    const d = Math.min(Math.hypot(cx - seats[i]!.cx, face - ty), Math.hypot(cx - seats[i]!.cx, middle - ty) + geo.cell / 4);
    if (best === null || d < best.d) {
      best = { seat: i, d };
    }
  }
  if (best !== null && best.d <= 1.5 * geo.cell) {
    return best.seat;
  }
  const w = geo.window;
  const inside = cx >= w.x && cx <= w.x + w.width && middle >= w.y && middle <= w.y + w.height;
  return inside ? current : null;
}

// Something happening at a socket (its light sings, its beat goes by): `tick` is new each time.
export interface SeatTick {
  readonly seat: number;
  readonly tick: number;
}

// What a finger may touch for a socket (its light's too): as wide as the
// lights stand apart (34 to 48 px on a phone, never 48 everywhere; a drop is
// judged by the nearest instead), and at least a finger tall.
export function seatTouch(geo: GarlandGeometry, seats: ReadonlyArray<Seat>, i: number, n: number | null): Rect {
  const at = lampRect(geo, seats[i]!, n ?? SOCKET_CELLS);
  const wide = geo.scene === 'wreath' ? geo.cell + 2 * CLEAR : Math.min(...seats.flatMap((s, k) => (k !== i && s.y === seats[i]!.y && geo.scene === 'tree' ? [Math.abs(s.cx - seats[i]!.cx)] : [])), geo.scene === 'string' && seats.length > 1 ? seats[1]!.cx - seats[0]!.cx : BOX_SLOT + CLEAR);
  const tall = Math.max(at.height + CLEAR, geo.scene === 'wreath' ? 0 : BOX_SLOT);
  return { x: seats[i]!.cx - wide / 2, y: seats[i]!.hang === 'top' ? at.y - CLEAR : at.y - CLEAR / 2, width: wide, height: tall };
}

// One straight piece of red ribbon, by its middle. `open`: beside an empty
// socket, drawn hollow (the notch help's second step shows).
export interface RibbonBar {
  readonly cx: number;
  readonly cy: number;
  readonly length: number;
  readonly thick: number;
  readonly deg: number;
  readonly open: boolean;
}

// The ribbon round one unit of the pattern: right under a string's `tallest` light, one band from its
// first light to its last with a hole at every empty socket; on the wreath
// along the ring and on the tree along the row's thread, from light to light.
// A unit that runs on into the tree's next row is two pieces, and the last one,
// if the string ends inside it, stops at the last light.
export function ribbonOf(geo: GarlandGeometry, seats: ReadonlyArray<Seat>, unit: number, k: number, empty: ReadonlyArray<number>, tallest: number): { readonly bars: ReadonlyArray<RibbonBar>; readonly holes: ReadonlyArray<Rect> } {
  const mine = seats.map((_, i) => i).filter((i) => Math.floor(i / unit) === k);
  if (mine.length === 0) {
    return { bars: [], holes: [] };
  }
  const isEmpty = (i: number) => empty.includes(i);
  if (geo.scene === 'string') {
    const pitch = seats.length > 1 ? seats[1]!.cx - seats[0]!.cx : geo.cell;
    const x0 = seats[mine[0]!]!.cx - pitch / 2 + 3;
    const x1 = seats[mine[mine.length - 1]!]!.cx + pitch / 2 - 3;
    const cy = geo.ribbonTop - (GARLAND_TOP.string - tallest) * geo.cell + RIBBON_HEIGHT / 2;
    const wide = pitch * 0.62;
    return {
      bars: [{ cx: (x0 + x1) / 2, cy, length: x1 - x0, thick: RIBBON_HEIGHT, deg: 0, open: false }],
      holes: mine.filter(isEmpty).map((i) => ({ x: seats[i]!.cx - wide / 2, y: cy - RIBBON_HEIGHT / 2, width: wide, height: RIBBON_HEIGHT })),
    };
  }
  const thick = RIBBON_HEIGHT - 2;
  if (geo.scene === 'tree') {
    const cy = (i: number) => seats[i]!.y + BULB_CAP / 2;
    const stub = geo.tree.pitch * 0.34;
    const bars: RibbonBar[] = [];
    for (const i of mine) {
      const next = i + 1;
      const joins = mine.includes(next) && seats[next]!.y === seats[i]!.y;
      const before = mine.includes(i - 1) && seats[i - 1]!.y === seats[i]!.y;
      if (joins) {
        const span = geo.tree.pitch;
        bars.push({ cx: seats[i]!.cx + span / 2, cy: cy(i), length: span, thick, deg: 0, open: isEmpty(i) || isEmpty(next) });
      } else if (!before) {
        // Alone on its row: a short piece either side of its cap.
        bars.push({ cx: seats[i]!.cx, cy: cy(i), length: 2 * stub, thick, deg: 0, open: isEmpty(i) });
      }
      // On round the back into the next row, and out from behind at its start.
      if (mine.includes(next) && !joins) {
        bars.push({ cx: seats[i]!.cx + stub, cy: cy(i), length: stub, thick, deg: 0, open: isEmpty(i) });
        bars.push({ cx: seats[next]!.cx - stub, cy: cy(next), length: stub, thick, deg: 0, open: isEmpty(next) });
      }
    }
    return { bars, holes: [] };
  }
  // The wreath: short pieces that follow the ring's bend.
  const { cx, cy, r } = geo.ring;
  const angle = (i: number) => (WREATH_ANGLES[wreathLength(seats.length)][i]! * Math.PI) / 180;
  const bars: RibbonBar[] = [];
  for (const i of mine) {
    if (!mine.includes(i + 1)) {
      continue;
    }
    const a = angle(i);
    const b = angle(i + 1);
    const pieces = Math.max(1, Math.ceil((b - a) / 0.24));
    const step = (b - a) / pieces;
    for (let p = 0; p < pieces; p += 1) {
      const mid = a + (p + 0.5) * step;
      bars.push({ cx: cx + r * Math.sin(mid), cy: cy - r * Math.cos(mid), length: 2 * r * Math.sin(step / 2) + thick * 0.5, thick, deg: (mid * 180) / Math.PI, open: isEmpty(i) || isEmpty(i + 1) });
    }
  }
  return { bars, holes: [] };
}
