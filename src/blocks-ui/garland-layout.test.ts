import { CHAPTERS, garlandRounds } from '../content';
import type { NodeSpec, QuestionSpec } from '../content';
import { PHONES, stageSizeOf } from './devices';
import { BOX_SLOT, GARLAND_CELL, boxHomes, garlandGeometry, lampRect, ribbonOf, seatTouch, seatsOf, socketFor, socketRect } from './garland-layout';
import type { Rect } from './layout';

type GarlandSpec = Extract<QuestionSpec, { kind: 'garland' }>;
const VARIANTS = 12;
const WINDOWS = [...PHONES, { name: '375x812', width: 375, height: 812 }, { name: '375x667', width: 375, height: 667 }, { name: '667x375', width: 667, height: 375 }, { name: '812x375', width: 812, height: 375 }];
const STOPS = CHAPTERS.flatMap((c) => c.nodes).filter((n): n is NodeSpec & { readonly spec: GarlandSpec } => n.spec.kind === 'garland');

const inside = (r: Rect, o: Rect) => r.x >= o.x - 0.01 && r.y >= o.y - 0.01 && r.x + r.width <= o.x + o.width + 0.01 && r.y + r.height <= o.y + o.height + 0.01;
const apart = (a: Rect, b: Rect) => a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01;
const allApart = (list: ReadonlyArray<Rect>) => list.every((a, i) => list.slice(i + 1).every((b) => apart(a, b)));

test('the island has its eight stops of lights', () => {
  expect(STOPS.map((s) => s.id)).toEqual(['ch8-n1', 'ch8-n3', 'ch8-n5', 'ch8-n6', 'ch8-n7', 'ch8-n9', 'ch8-n11', 'ch8-n12']);
});

describe.each(WINDOWS)('$name', (device) => {
  const { width, height } = stageSizeOf(device);
  const stage = { x: 0, y: 0, width, height };
  test.each(STOPS.map((s) => [s.id as string, s] as const))('%s: everything fits, nothing overlaps, in every round of every visit', (_, node) => {
    const cells = new Set<number>();
    for (let attemptVariant = 0; attemptVariant < VARIANTS; attemptVariant += 1) {
      const rounds = garlandRounds({ nodeId: node.id, attemptVariant } as Parameters<typeof garlandRounds>[0], node.spec);
      const geo = garlandGeometry(width, height, node.spec.scene, rounds);
      cells.add(geo.cell);
      expect(allApart([geo.window, geo.box, ...(geo.note === null ? [] : [geo.note])])).toBe(true);
      expect([geo.window, geo.box, ...(geo.note === null ? [] : [geo.note])].every((r) => inside(r, stage))).toBe(true);
      for (const round of rounds) {
        const seats = seatsOf(geo, round.length);
        // The free string can hold the tallest light everywhere.
        const lamps = seats.map((s, i) => lampRect(geo, s, round.answer[i] ?? 5));
        const sockets = seats.map((s) => socketRect(geo, s));
        expect(allApart(lamps)).toBe(true);
        expect(allApart(sockets)).toBe(true);
        expect([...lamps, ...sockets].every((r) => inside(r, geo.glass))).toBe(true);
        const homes = boxHomes(geo, round.bulbs);
        expect(homes.map((h) => h.n)).toEqual(round.bulbs);
        expect(allApart(homes.map((h) => h.slot))).toBe(true);
        expect(homes.every((h) => inside(h.slot, geo.box) && inside(h.lamp, h.slot) && h.slot.width >= BOX_SLOT && h.slot.height >= BOX_SLOT)).toBe(true);
      }
    }
    // One size for every visit, and big enough to tell apart.
    expect(cells.size).toBe(1);
    expect([...cells][0]).toBeGreaterThanOrEqual(GARLAND_CELL.min);
  });
});

const stop = (id: string) => STOPS.find((s) => s.id === id)!.spec;
const roundsOf = (id: string) => garlandRounds({ nodeId: id, attemptVariant: 0 } as unknown as Parameters<typeof garlandRounds>[0], stop(id));

test('an empty socket does not tell its answer: same size, same place, whatever is missing', () => {
  for (const id of ['ch8-n3', 'ch8-n6', 'ch8-n12']) {
    const rounds = roundsOf(id);
    const other = rounds.map((r) => ({ ...r, unit: [...r.unit].reverse(), answer: [...r.answer].reverse() }));
    const a = garlandGeometry(375, 532, stop(id).scene, rounds);
    const b = garlandGeometry(375, 532, stop(id).scene, other);
    const sockets = seatsOf(a, rounds[0]!.length).map((s) => socketRect(a, s));
    expect(seatsOf(b, rounds[0]!.length).map((s) => socketRect(b, s))).toEqual(sockets);
    expect(sockets.every((r) => r.width === a.cell && r.height === sockets[0]!.height)).toBe(true);
  }
});

test('a light let go goes to the nearest empty socket, elsewhere in the window to the one that is up, outside back to the box', () => {
  const rounds = roundsOf('ch8-n1');
  const geo = garlandGeometry(375, 532, 'string', rounds);
  const seats = seatsOf(geo, 8);
  const open = [5, 6, 7];
  const at = lampRect(geo, seats[6]!, 3);
  expect(socketFor(geo, seats, open, 5, 3, at.x + 6, at.y + 10)).toBe(6);
  // Held by its middle over the socket, not by its face.
  expect(socketFor(geo, seats, open, 5, 3, at.x, at.y - geo.cell)).toBe(6);
  const first = lampRect(geo, seats[0]!, 3);
  expect(socketFor(geo, seats, open, 5, 3, first.x, first.y)).toBe(5);
  expect(socketFor(geo, seats, open, null, 3, first.x, first.y)).toBeNull();
  expect(socketFor(geo, seats, open, 5, 3, geo.box.x, geo.box.y + 20)).toBeNull();
});

describe('the ribbons and what a finger may touch', () => {
  const specOf = (id: string) => CHAPTERS.flatMap((c) => c.nodes).find((n) => n.id === id)!.spec as Extract<(typeof CHAPTERS)[number]['nodes'][number]['spec'], { kind: 'garland' }>;
  const at = (id: string, round: number) => {
    const spec = specOf(id);
    const geo = garlandGeometry(375, 532, spec.scene, spec.rounds);
    const r = spec.rounds[round]!;
    return { geo, r, seats: seatsOf(geo, r.length) };
  };

  test('a string: one band a unit, side by side, right under the tallest light, a hole at every empty socket', () => {
    const { geo, r, seats } = at('ch8-n1', 1);
    const units = [0, 1, 2].map((k) => ribbonOf(geo, seats, 2, k, r.gaps, 5));
    expect(units.map((u) => u.bars.length)).toEqual([1, 1, 1]);
    expect(units.map((u) => u.holes.length)).toEqual([0, 0, 2]);
    const ends = units.map(({ bars: [b] }) => [b!.cx - b!.length / 2, b!.cx + b!.length / 2] as const);
    expect(ends[0]![1]).toBeLessThan(ends[1]![0]);
    expect(ends[1]![1]).toBeLessThan(ends[2]![0]);
    const top = (tallest: number) => ribbonOf(geo, seats, 2, 0, [], tallest).bars[0]!.cy - 5;
    for (const tallest of [2, 3, 5]) {
      const foot = Math.max(...seats.map((s) => lampRect(geo, s, tallest).y + lampRect(geo, s, tallest).height));
      expect(top(tallest)).toBeGreaterThanOrEqual(foot);
      expect(top(tallest)).toBeLessThanOrEqual(foot + 10);
    }
    expect(top(5) + 10).toBeLessThanOrEqual(geo.glass.y + geo.glass.height);
  });

  test('a string that stops inside a unit: the last band stops at the last light', () => {
    const { geo, seats } = at('ch8-n5', 0);
    const last = ribbonOf(geo, seats.slice(0, 8), 3, 2, [], 3).bars[0]!;
    expect(last.length).toBeLessThan(2 * (seats[1]!.cx - seats[0]!.cx));
    expect(ribbonOf(geo, seats.slice(0, 6), 3, 2, [], 3)).toEqual({ bars: [], holes: [] });
  });

  test('the tree: a unit that runs on into the next row is drawn on both, open where its socket is empty', () => {
    const { geo, seats } = at('ch8-n12', 1);
    // 3 1 1 | … : lights 2, 3 of the string are on two rows.
    const rowsOf = (k: number, unit: number, empty: number[] = []) => new Set(ribbonOf(geo, seats, unit, k, empty, 3).bars.map((b) => Math.round(b.cy)));
    expect(rowsOf(1, 2).size).toBe(2);
    expect(rowsOf(0, 3).size).toBe(1);
    expect(ribbonOf(geo, seats, 3, 0, [1], 3).bars.every((b) => b.open)).toBe(true);
    expect(ribbonOf(geo, seats, 3, 0, [], 3).bars.some((b) => b.open)).toBe(false);
  });

  test('the wreath: its pieces follow the ring, from the first light of the unit to its last', () => {
    const { geo, seats } = at('ch8-n6', 2);
    const { bars } = ribbonOf(geo, seats, 3, 1, [], 3);
    expect(bars.length).toBeGreaterThan(2);
    for (const b of bars) {
      expect(Math.hypot(b.cx - geo.ring.cx, b.cy - geo.ring.cy)).toBeCloseTo(geo.ring.r, 3);
    }
  });

  test('every socket is a finger tall and as wide as the lights stand apart, never over its neighbour on the same line', () => {
    for (const id of ['ch8-n1', 'ch8-n5', 'ch8-n12']) {
      const { geo, seats, r } = at(id, 0);
      const boxes = seats.map((_, i) => seatTouch(geo, seats, i, r.gaps.includes(i) ? null : 3));
      boxes.forEach((b, i) => {
        expect(b.width).toBeGreaterThanOrEqual(geo.cell);
        expect(b.height).toBeGreaterThanOrEqual(48);
        const next = boxes[i + 1];
        if (next !== undefined && seats[i + 1]!.y === seats[i]!.y) {
          expect(b.x + b.width).toBeLessThanOrEqual(next.x + 0.01);
        }
      });
    }
  });
});
