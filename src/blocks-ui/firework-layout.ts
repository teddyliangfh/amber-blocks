import type { Rect } from './layout';

// Fireworks Island's stage (its PRD §3.3): one line of light down the middle of
// the night, the lit half on one side of it, the child's half on the other, and
// the bars waiting on a barge on the water. A row always grows from the line
// outwards, so "how many" is the only thing she chooses. Everything here is px
// in the stage area FireworkPlay measures (the space between the card and the
// footer, or right of the side column).

// One round as the layout sees it (content/firework.ts FireworkRoundSpec).
export interface FireworkRoundShape {
  readonly rows: ReadonlyArray<number>;
  readonly tray: ReadonlyArray<number>;
}
export interface FireworkStop {
  readonly rounds: ReadonlyArray<FireworkRoundShape>;
  // Her own firework: `cols` × `rows` empty places instead of rows to match.
  readonly free: { readonly cols: number; readonly rows: number } | null;
}
export type FireworkSide = 'left' | 'right';

export const FIREWORK_CELL = { max: 44, min: 20 } as const;
// The match button, and the line of light it lights.
export const FUSE = 64;
export const LINE = 8;
// The smallest thing a finger has to find: a bar in the barge, and row to row.
export const FIREWORK_TOUCH = 48;
// Shorter than this and the match has no room in the sky: it goes to the barge's right end.
export const FUSE_BESIDE_BELOW = 340;
const BESIDE_ROOM = 76;
const TRAY_LINES = 2;
const SLOT_GAP = 4;
const TOP = 14;
// The rows sit above the middle of the room they have, nearer the cloud than the water.
const RISE = 0.42;
// The barge: its rim either side of the bars, above them, and the water under it.
const RIM = 14;
const TRAY_PAD = 12;
const UNDER = 14;

export interface TraySlot {
  // The bar's place in the round's own tray, and its number.
  readonly bar: number;
  readonly n: number;
  // What a finger can take it by, and where the bar's top left rests in it.
  readonly slot: Rect;
  readonly at: { readonly x: number; readonly y: number };
}

export interface FireworkGeometry {
  readonly width: number;
  readonly height: number;
  // A block's side: one for the whole stop, by its hardest round.
  readonly cell: number;
  // The most rows a round has, the longest row to match.
  readonly rows: number;
  readonly cols: number;
  readonly gapY: number;
  readonly top: number;
  // Where the rows meet the line, on either side.
  readonly edge: Readonly<Record<FireworkSide, number>>;
  readonly line: Rect;
  readonly barge: Rect;
  // The match's centre; `beside`: on the barge's right end, not in the sky.
  readonly fuse: { readonly x: number; readonly y: number };
  readonly beside: boolean;
  readonly waterline: number;
  readonly bridge: number;
  readonly bloom: { readonly x: number; readonly y: number; readonly r: number };
  // Every round's bars in the barge, big to small, in the order of its tray.
  readonly trays: ReadonlyArray<ReadonlyArray<TraySlot>>;
}

const slotWidth = (n: number, cell: number) => Math.max(FIREWORK_TOUCH, n * cell + 8);
const lineWidth = (bars: ReadonlyArray<{ readonly n: number }>, cell: number) => bars.reduce((sum, b) => sum + slotWidth(b.n, cell), 0) + Math.max(0, bars.length - 1) * SLOT_GAP;

// The arch's height, in its span (Harbour's Bridge); how far the big sparks
// reach above and below the firework's heart, in its radius (Bloom's
// bloomHeads, five to a side: the farthest); the room left around it.
const BRIDGE_RISE = 0.27;
const HEADS_UP = 1.05;
const HEADS_DOWN = 1.14;
const BLOOM_GAP = 4;

// The bars big to small, a new line whenever the next one has no room.
function trayLines(tray: ReadonlyArray<number>, cell: number, room: number) {
  const lines: { readonly bar: number; readonly n: number }[][] = [[]];
  const bars = tray.map((n, bar) => ({ bar, n })).sort((a, b) => b.n - a.n || a.bar - b.bar);
  for (const b of bars) {
    const line = lines[lines.length - 1]!;
    if (line.length > 0 && lineWidth([...line, b], cell) > room) {
      lines.push([b]);
    } else {
      line.push(b);
    }
  }
  return lines;
}

// The stage for a whole stop: the biggest blocks with which every round fits.
export function fireworkGeometry(stage: { readonly width: number; readonly height: number }, stop: FireworkStop): FireworkGeometry {
  const { width, height } = stage;
  const { rounds, free } = stop;
  const cols = free?.cols ?? Math.max(...rounds.flatMap((r) => r.rows));
  const rows = free?.rows ?? Math.max(...rounds.map((r) => r.rows.length));
  // A bar that is too long still has to be seen, sticking out.
  const long = Math.max(cols, ...rounds.flatMap((r) => r.tray));
  const beside = height < FUSE_BESIDE_BELOW;
  const room = width - 2 * RIM - 8 - (beside ? BESIDE_ROOM : 0);

  const measure = (cell: number) => {
    const lines = rounds.map((r) => trayLines(r.tray, cell, room));
    const count = Math.max(...lines.map((l) => l.length));
    const slot = Math.max(FIREWORK_TOUCH, cell + 8);
    const tray = count * slot + TRAY_PAD;
    const barge = height - tray - UNDER;
    const gapY = Math.max(8, Math.round(cell * 0.3), FIREWORK_TOUCH - cell);
    const need = TOP + rows * cell + (rows - 1) * gapY + 8 + (beside ? 0 : FUSE + 8);
    const fits = need <= barge && count <= TRAY_LINES && lines.flat().every((l) => lineWidth(l, cell) <= room);
    return { cell, lines, slot, tray, barge, gapY, need, fits };
  };
  let m = measure(Math.min(FIREWORK_CELL.max, Math.floor((width / 2 - 9) / long)));
  while (!m.fits && m.cell > FIREWORK_CELL.min) {
    m = measure(m.cell - 1);
  }

  const { cell, lines, slot, gapY } = m;
  const widest = Math.max(...lines.flat().map((l) => lineWidth(l, cell)));
  const extra = beside ? BESIDE_ROOM : 0;
  const bargeWidth = Math.min(width - 8, Math.max(widest + extra + 2 * RIM, Math.min(width - 20, 220)));
  const barge = { x: (width - bargeWidth) / 2, y: m.barge, width: bargeWidth, height: m.tray };
  const waterline = barge.y - 6;
  const middle = width / 2;
  const fuse = beside ? { x: barge.x + barge.width - 38, y: barge.y + barge.height / 2 } : { x: middle, y: barge.y - 8 - FUSE / 2 };
  // The firework: as big as the sky has room for, and clear of the bridge, so
  // that every spark can be counted. A short screen has not that much sky:
  // there it keeps nine tenths of its size and hangs a little before the arch.
  const bridge = Math.min(0.66 * width, 330);
  const most = Math.min(0.42 * width, 0.3 * height, 170, waterline / 2.3);
  const sky = waterline - BRIDGE_RISE * bridge - 2 * BLOOM_GAP;
  const r = Math.max(0.9 * most, Math.min(most, sky / (HEADS_UP + HEADS_DOWN)));
  const bloomY = BLOOM_GAP + HEADS_UP * r + Math.max(0, sky - (HEADS_UP + HEADS_DOWN) * r) / 2;
  return {
    width,
    height,
    cell,
    rows,
    cols,
    gapY,
    top: TOP + RISE * Math.max(0, barge.y - m.need),
    edge: { left: middle - LINE / 2 - 1, right: middle + LINE / 2 + 1 },
    line: { x: middle - LINE / 2, y: 0, width: LINE, height: (beside ? waterline : fuse.y - FUSE / 2) - 2 },
    barge,
    fuse,
    beside,
    waterline,
    bridge,
    bloom: { x: middle, y: bloomY, r },
    trays: lines.map((round) =>
      round.flatMap((bars, i) => {
        const left = barge.x + RIM + (barge.width - 2 * RIM - extra - lineWidth(bars, cell)) / 2;
        // Fewer lines than the fullest round: in the middle of the barge.
        const y = barge.y + (barge.height - round.length * slot) / 2 + i * slot;
        return bars.map((b, k): TraySlot => {
          const box = { x: left + lineWidth(bars.slice(0, k), cell) + (k > 0 ? SLOT_GAP : 0), y, width: slotWidth(b.n, cell), height: slot };
          return { ...b, slot: box, at: { x: box.x + (box.width - b.n * cell) / 2, y: box.y + (box.height - cell) / 2 } };
        });
      }),
    ),
  };
}

// The top of row `row` of a round with `count` of them. Fewer rows than the
// stop's fullest round: in the middle of the same room.
export function rowTop(geo: FireworkGeometry, count: number, row: number): number {
  return geo.top + ((geo.rows - count) / 2 + row) * (geo.cell + geo.gapY);
}

// A bar of `n` in a row, `from` blocks out from the line.
export function barRect(geo: FireworkGeometry, count: number, row: number, side: FireworkSide, from: number, n: number): Rect {
  const { cell, edge } = geo;
  return { x: side === 'left' ? edge.left - (from + n) * cell : edge.right + from * cell, y: rowTop(geo, count, row), width: n * cell, height: cell };
}

// Where a bar let go with its middle at height `y` goes: the nearest of the
// rows still open, on whichever side of the line she let it go. Over the barge
// or the water: nowhere, it goes home.
export function rowFor(geo: FireworkGeometry, count: number, open: ReadonlyArray<number>, y: number): number | null {
  if (y >= geo.barge.y || open.length === 0) {
    return null;
  }
  const off = (row: number) => Math.abs(rowTop(geo, count, row) + geo.cell / 2 - y);
  return open.reduce((best, row) => (off(row) < off(best) ? row : best));
}
