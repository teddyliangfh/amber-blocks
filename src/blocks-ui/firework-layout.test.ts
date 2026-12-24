import { PHONES, stageSizeOf } from './devices';
import { FIREWORK_TOUCH, FUSE, barRect, fireworkGeometry, rowFor, rowTop } from './firework-layout';
import type { FireworkRoundShape, FireworkStop } from './firework-layout';
import type { Rect } from './layout';

const r = (rows: ReadonlyArray<number>, tray: ReadonlyArray<number>): FireworkRoundShape => ({ rows, tray });
const stop = (...rounds: ReadonlyArray<FireworkRoundShape>): FireworkStop => ({ rounds, free: null });
const free = (tray: ReadonlyArray<number>): FireworkStop => ({ rounds: [r([], tray)], free: { cols: 5, rows: 3 } });
// The island's seven firework stops (PRD §2).
const STOPS: Readonly<Record<string, FireworkStop>> = {
  n1: stop(r([3], [3, 1]), r([2], [2, 4]), r([4], [2, 4, 5])),
  n2: stop(r([1, 3], [1, 3, 5]), r([2, 1], [1, 2, 4]), r([3, 2], [2, 3, 4])),
  n3: free([1, 2, 3, 4, 5]),
  n4: stop(r([2, 1, 2], [1, 2, 2, 3]), r([1, 3, 1], [1, 1, 3, 4])),
  n6: stop(r([3], [1, 2, 4]), r([4], [2, 2, 3]), r([5], [2, 3, 4])),
  n7: free([5, 3, 2, 2, 1, 1, 1]),
  n9: stop(r([2, 3], [1, 1, 3, 4]), r([1, 2, 2], [1, 1, 1, 2, 3])),
};
// The nine stages the PRD's sums were done on, and every phone of the layout tests.
const STAGES: ReadonlyArray<readonly [string, number, number]> = [
  ['375x812', 375, 532],
  ['375x667', 375, 471],
  ['360x640', 360, 444],
  ['375x553', 375, 357],
  ['360x568', 360, 372],
  ['667x375', 499, 375],
  ['812x375', 644, 375],
  ['667x331', 499, 331],
  ['640x304', 472, 304],
  ...PHONES.map((d) => [d.name, stageSizeOf(d).width, stageSizeOf(d).height] as const),
];
// PRD §8 #1: a block no smaller than this anywhere (its own sums say 33).
const SMALLEST_CELL = 30;

const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.width <= b.x + b.width + 0.01 && a.y + a.height <= b.y + b.height + 0.01;
const apart = (a: Rect, b: Rect) => a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01;
const allApart = (list: ReadonlyArray<Rect>) => list.every((a, i) => list.slice(i + 1).every((b) => apart(a, b)));

describe.each(STAGES)('%s', (_, width, height) => {
  const stage: Rect = { x: 0, y: 0, width, height };
  test.each(Object.entries(STOPS))('%s: everything fits, nothing overlaps, every bar a finger wide', (_id, s) => {
    const geo = fireworkGeometry({ width, height }, s);
    const fuse: Rect = { x: geo.fuse.x - FUSE / 2, y: geo.fuse.y - FUSE / 2, width: FUSE, height: FUSE };
    expect(geo.cell).toBeGreaterThanOrEqual(SMALLEST_CELL);
    expect(inside(geo.barge, stage)).toBe(true);
    expect(inside(fuse, stage)).toBe(true);
    expect(geo.cell + geo.gapY).toBeGreaterThanOrEqual(FIREWORK_TOUCH);
    s.rounds.forEach((round, i) => {
      const count = s.free?.rows ?? round.rows.length;
      const longest = Math.max(geo.cols, ...round.tray);
      const rows = Array.from({ length: count }, (__, row) => (['left', 'right'] as const).map((side) => barRect(geo, count, row, side, 0, longest))).flat();
      expect(rows.every((x) => inside(x, stage))).toBe(true);
      expect(allApart([...rows, geo.barge, ...(geo.beside ? [] : [fuse])])).toBe(true);
      const tray = geo.trays[i]!;
      expect([...tray].sort((a, b) => a.bar - b.bar).map((t) => t.n)).toEqual(round.tray);
      expect(tray.every((t) => t.slot.width >= FIREWORK_TOUCH && t.slot.height >= FIREWORK_TOUCH && inside(t.slot, geo.barge))).toBe(true);
      expect(tray.every((t) => inside({ ...t.at, width: t.n * geo.cell, height: geo.cell }, t.slot))).toBe(true);
      expect(allApart([...tray.map((t) => t.slot), ...(geo.beside ? [fuse] : [])])).toBe(true);
    });
    // The whole firework opens above the water.
    expect(geo.bloom.y - geo.bloom.r).toBeGreaterThanOrEqual(0);
    expect(geo.bloom.y + geo.bloom.r).toBeLessThanOrEqual(geo.waterline);
    // Where the sky is high enough, clear of the bridge too (its arch is .27 of
    // its span), but for the rim of the lowest spark on a phone in between.
    if (height >= 500) {
      expect(geo.bloom.y + 1.14 * geo.bloom.r).toBeLessThanOrEqual(geo.waterline - 0.27 * geo.bridge + 0.1 * geo.bloom.r);
    }
  });
});

const geo = fireworkGeometry({ width: 375, height: 532 }, STOPS.n4!);

test('a row grows from the line outwards, the same on both sides', () => {
  const [left, right] = [barRect(geo, 3, 1, 'left', 0, 2), barRect(geo, 3, 1, 'right', 0, 2)];
  expect(left.x + left.width).toBeCloseTo(geo.edge.left);
  expect(right.x).toBeCloseTo(geo.edge.right);
  expect(left.x + left.width - 375 / 2).toBeCloseTo(-(right.x - 375 / 2));
  // The next bar starts where this one ends.
  expect(barRect(geo, 3, 1, 'right', 2, 1).x).toBeCloseTo(right.x + right.width);
  expect(barRect(geo, 3, 1, 'left', 2, 1).x + geo.cell).toBeCloseTo(left.x);
});

test('fewer rows than the fullest round sit in the middle of the same room', () => {
  const step = geo.cell + geo.gapY;
  expect(rowTop(geo, 3, 1)).toBeCloseTo(rowTop(geo, 1, 0));
  expect(rowTop(geo, 2, 0)).toBeCloseTo(rowTop(geo, 3, 0) + step / 2);
  expect(rowTop(geo, 2, 1) - rowTop(geo, 2, 0)).toBeCloseTo(step);
});

test('let go anywhere in the sky it goes to the nearest open row; over the barge it goes home', () => {
  const middle = (row: number) => rowTop(geo, 3, row) + geo.cell / 2;
  expect(rowFor(geo, 3, [0, 1, 2], middle(1) + 5)).toBe(1);
  // That one is done: the nearest of the others.
  expect(rowFor(geo, 3, [0, 2], middle(1) + 5)).toBe(2);
  expect(rowFor(geo, 3, [0, 2], -200)).toBe(0);
  // Down by the bridge, just off the barge: still the sky.
  expect(rowFor(geo, 3, [0, 1], geo.barge.y - 1)).toBe(1);
  expect(rowFor(geo, 3, [0, 1], geo.barge.y)).toBeNull();
  expect(rowFor(geo, 3, [], middle(1))).toBeNull();
});
