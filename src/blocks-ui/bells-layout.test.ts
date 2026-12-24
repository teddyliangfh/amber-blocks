import { BELLS_FRAME, BELL_LIP, BELL_MIN_TOUCH, BELL_SHARES, BELL_TALL, LAMP, bellAt, bellsGeometry, lampXs } from './bells-layout';
import { PHONES, stageSizeOf } from './devices';
import type { DeviceCase } from './devices';

const EXTRA: ReadonlyArray<DeviceCase> = [
  { name: '375x812', width: 375, height: 812 },
  { name: '375x667', width: 375, height: 667 },
  { name: '667x375', width: 667, height: 375 },
  { name: '812x375', width: 812, height: 375 },
  { name: 'tablet', width: 1024, height: 768 },
];

describe('the bells\' stage (Christmas Island PRD §4)', () => {
  for (const d of [...PHONES, ...EXTRA]) {
    test(`${d.name}: five bells inside the window, clear of each other, of the beam and of the cords beside them, each ≥ 56 px to a finger`, () => {
      const { width, height } = stageSizeOf(d);
      const g = bellsGeometry(width, height);
      expect(g.bells.map((b) => b.n)).toEqual([1, 2, 3, 4, 5]);
      const box = (b: (typeof g.bells)[number]) => ({ l: b.cx - (BELL_LIP * b.w) / 2, r: b.cx + (BELL_LIP * b.w) / 2, t: b.top, b: b.top + BELL_TALL * b.w });
      for (const b of g.bells) {
        const x = box(b);
        expect(x.l).toBeGreaterThanOrEqual(g.glass.x);
        expect(x.r).toBeLessThanOrEqual(g.glass.x + g.glass.width);
        expect(x.t).toBeGreaterThan(g.beam.y + g.beam.height);
        expect(x.b).toBeLessThanOrEqual(g.glass.y + g.glass.height);
        expect(b.cord).toBeCloseTo(b.top - g.beam.y - g.beam.height);
        expect(Math.min(b.touch.width, b.touch.height)).toBeGreaterThanOrEqual(BELL_MIN_TOUCH);
        // Its middle is its own.
        expect(bellAt(g, b.touch.x + b.touch.width / 2, b.touch.y + b.touch.height / 2)).toBe(b.n);
        for (const o of g.bells) {
          if (o === b) {
            continue;
          }
          const y = box(o);
          expect(x.r <= y.l || y.r <= x.l || x.b <= y.t || y.b <= x.t).toBe(true);
          // o's cord hangs from the beam to its top: past b only where b is not.
          expect(y.t <= x.t || o.cx < x.l - 1.5 || o.cx > x.r + 1.5).toBe(true);
        }
      }
      // Low notes big, high notes small, left to right.
      for (let i = 1; i < 5; i += 1) {
        expect(g.bells[i]!.w).toBeLessThan(g.bells[i - 1]!.w);
        expect(g.bells[i]!.cx).toBeGreaterThan(g.bells[i - 1]!.cx);
      }
      // The longest phrase (seven notes): its lamps in the glass, over the beam, apart.
      const xs = lampXs(g, 7);
      expect(xs[0]! - LAMP / 2).toBeGreaterThan(g.glass.x);
      expect(xs[6]! + LAMP / 2).toBeLessThan(g.glass.x + g.glass.width);
      expect(xs[1]! - xs[0]!).toBeGreaterThan(LAMP + 4);
      expect(g.lampsY + LAMP).toBeLessThan(g.beam.y);
    });
  }

  test('upright they hang by turns high and low, which makes them bigger; a stage with next to no room still answers', () => {
    const g = bellsGeometry(375, 532);
    expect(g.rows).toBe(2);
    expect(g.bells[0]!.w).toBeGreaterThan(75);
    expect(g.bells[1]!.top).toBeGreaterThan(g.bells[0]!.top);
    expect(g.glass.x - g.frame.x).toBe(BELLS_FRAME);
    expect(BELL_SHARES[0]).toBe(1);
    expect(bellsGeometry(0, 0).bells).toHaveLength(5);
    expect(lampXs(g, 1)).toEqual([g.glass.x + g.glass.width / 2]);
  });

  test('a finger just off a bell still rings it, between two the nearer one, on the night nothing', () => {
    const g = bellsGeometry(375, 532);
    const [one, two] = g.bells;
    expect(bellAt(g, one!.touch.x - 6, one!.touch.y + 20)).toBe(1);
    expect(bellAt(g, two!.cx, two!.touch.y - 4)).toBe(2);
    expect(bellAt(g, 187, g.beam.y)).toBeNull();
    expect(bellAt(g, -100, -100)).toBeNull();
  });
});
