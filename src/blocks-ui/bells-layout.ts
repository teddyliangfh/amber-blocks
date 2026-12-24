import type { Rect } from './layout';

// Christmas Island's bells (its PRD §4): where everything on the bells' stage
// is, for any phone, upright or on its side. Pure: Bells draws from it, its
// one gesture hit-tests with it, the tests check it without a renderer.
//
// A night window; across its top a string of little lamps (one a note) and a
// beam; five bells hang from the beam, do to so, left to right, the lower the
// note the bigger the bell. They hang in one row or, where that makes them
// bigger (a phone upright is narrow), by turns high and low.

// Each bell's width (its dome) against bell 1's.
export const BELL_SHARES: ReadonlyArray<number> = [1, 0.93, 0.86, 0.79, 0.72];
// A bell drawn `w` wide: its lip is wider than its dome, and it stands this
// tall from the loop it hangs by to the clapper's foot.
export const BELL_LIP = 1.16;
export const BELL_TALL = 1.2;
// The least a finger gets (PRD §4: every bell ≥ 56 px on a 360 px phone), and
// how far off a bell a finger still rings it.
export const BELL_MIN_TOUCH = 56;
export const BELL_SLOP = 10;
// Bell 1 is never wider than this, however big the screen.
const BELL_MAX = 112;
const BELL_MIN = 40;

export const BELLS_FRAME = 8;
const MARGIN = { x: 10, top: 4, bottom: 8 } as const;
export const LAMP = 14;
const LAMPS_H = 40;
export const BEAM_H = 12;
// Room at the window's sides and between two bells side by side; a bell that
// hangs low has its cord pass between the two above it.
const SIDE = 8;
const APART = 6;
const CORD_ROOM = 14;
const CORD_MIN = 12;
const FOOT = 10;

export interface BellPlace {
  // The bell's note: 1 – 5.
  readonly n: number;
  // Its dome's width, the point it hangs from and swings about, its cord's length.
  readonly w: number;
  readonly cx: number;
  readonly top: number;
  readonly cord: number;
  // What a finger can hit.
  readonly touch: Rect;
}

export interface BellsGeometry {
  // The window's frame and its glass.
  readonly frame: Rect;
  readonly glass: Rect;
  readonly lampsY: number;
  readonly beam: Rect;
  readonly rows: 1 | 2;
  readonly bells: ReadonlyArray<BellPlace>;
}

export function bellsGeometry(width: number, height: number): BellsGeometry {
  const frame = { x: MARGIN.x, y: MARGIN.top, width: Math.max(0, width - 2 * MARGIN.x), height: Math.max(0, height - MARGIN.top - MARGIN.bottom) };
  const glass = { x: frame.x + BELLS_FRAME, y: frame.y + BELLS_FRAME, width: Math.max(0, frame.width - 2 * BELLS_FRAME), height: Math.max(0, frame.height - 2 * BELLS_FRAME) };
  const beam = { x: glass.x, y: glass.y + LAMPS_H, width: glass.width, height: BEAM_H };
  const from = beam.y + beam.height;
  const room = glass.y + glass.height - FOOT - from;
  const centres = (size: number): ReadonlyArray<number> => {
    const first = glass.x + SIDE + (BELL_LIP * size * BELL_SHARES[0]!) / 2;
    const last = glass.x + glass.width - SIDE - (BELL_LIP * size * BELL_SHARES[4]!) / 2;
    return BELL_SHARES.map((_, i) => first + ((last - first) * i) / 4);
  };
  // Does bell 1 `size` wide fit, the five in `rows` rows?
  const fits = (size: number, rows: 1 | 2): boolean => {
    const cx = centres(size);
    const wide = BELL_SHARES.every((s, i) => {
      const next = i + rows;
      return next >= BELL_SHARES.length || cx[next]! - cx[i]! >= (BELL_LIP * size * (s + BELL_SHARES[next]!)) / 2 + (rows === 1 ? APART : CORD_ROOM);
    });
    const tall = rows === 1 ? BELL_TALL * size : BELL_TALL * size * (1 + BELL_SHARES[1]!) + APART;
    return wide && tall + CORD_MIN <= room;
  };
  const biggest = (rows: 1 | 2): number => {
    let size = BELL_MAX;
    while (size > BELL_MIN && !fits(size, rows)) {
      size -= 1;
    }
    return size;
  };
  const one = biggest(1);
  const two = biggest(2);
  const rows = two > one ? 2 : 1;
  const size = Math.max(one, two);
  const cx = centres(size);
  // The room left over: some of it cord, some between the rows, the rest night below.
  const spare = Math.max(0, room - CORD_MIN - (rows === 1 ? BELL_TALL * size : BELL_TALL * size * (1 + BELL_SHARES[1]!) + APART));
  const high = from + CORD_MIN + Math.min(rows === 1 ? 90 : 72, spare * (rows === 1 ? 0.4 : 0.3));
  const low = high + BELL_TALL * size + APART + Math.min(80, spare * 0.35);
  const bells = BELL_SHARES.map((s, i) => {
    const w = size * s;
    const top = rows === 2 && i % 2 === 1 ? low : high;
    const tw = Math.max(BELL_MIN_TOUCH, BELL_LIP * w);
    const th = Math.max(BELL_MIN_TOUCH, BELL_TALL * w);
    return { n: i + 1, w, cx: cx[i]!, top, cord: top - from, touch: { x: cx[i]! - tw / 2, y: top + (BELL_TALL * w - th) / 2, width: tw, height: th } };
  });
  return { frame, glass, lampsY: glass.y + 12, beam, rows, bells };
}

// Where each of a phrase's `count` lamps hangs (its middle), across the glass.
export function lampXs(g: BellsGeometry, count: number): ReadonlyArray<number> {
  const pitch = Math.min(34, (g.glass.width - 24 - LAMP) / Math.max(1, count - 1));
  const mid = g.glass.x + g.glass.width / 2;
  return Array.from({ length: count }, (_, i) => mid + (i - (count - 1) / 2) * pitch);
}

// The bell under a finger (null: none): of those within BELL_SLOP of it, the
// one whose middle is nearest.
export function bellAt(g: BellsGeometry, x: number, y: number): number | null {
  'worklet';
  let best: number | null = null;
  let near = Number.POSITIVE_INFINITY;
  for (const b of g.bells) {
    const r = b.touch;
    if (x < r.x - BELL_SLOP || x > r.x + r.width + BELL_SLOP || y < r.y - BELL_SLOP || y > r.y + r.height + BELL_SLOP) {
      continue;
    }
    const d = (x - r.x - r.width / 2) ** 2 + (y - r.y - r.height / 2) ** 2;
    if (d < near) {
      near = d;
      best = b.n;
    }
  }
  return best;
}
