/**
 * Christmas Island's carol: the score, and playing it on the audio clock.
 */
import { CAROL_AHEAD_MS, CAROL_BEAT_MS, CAROL_GAIN, CAROL_TICK_MS, JINGLE_BELLS, playCarol } from './carol';

const mockRung: { n: number; gain: number; when: number; cancelled: boolean }[] = [];
let mockClock: number | null = 10;
jest.mock('./sound', () => ({
  audioNow: () => mockClock,
  ring: (n: number, gain: number, when: number) => {
    const note = { n, gain, when, cancelled: false };
    mockRung.push(note);
    // As the player: only a note still ahead is taken back.
    return () => {
      if (mockClock !== null && mockClock < when) {
        note.cancelled = true;
      }
    };
  },
}));

// The audio clock and the timers, moved on together.
function run(ms: number, clockRuns = true) {
  for (let left = ms; left > 0; left -= 10) {
    if (clockRuns && mockClock !== null) {
      mockClock += 0.01;
    }
    jest.advanceTimersByTime(10);
  }
}

function hide(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockRung.length = 0;
  mockClock = 10;
});
afterEach(() => {
  hide(false);
  jest.useRealTimers();
});

test('the whole chorus: 64 beats, 19.2 s; the second half is the first with an ending that comes home to do', () => {
  expect(CAROL_BEAT_MS).toBe(300);
  const beats = (from: number, to?: number) => JINGLE_BELLS.slice(from, to).reduce((s, x) => s + x.beats, 0);
  expect(JINGLE_BELLS).toHaveLength(51);
  expect(beats(0)).toBe(64);
  expect(beats(0, 26)).toBe(32);
  expect(beats(26)).toBe(32);
  expect(JINGLE_BELLS.slice(26, 44)).toEqual(JINGLE_BELLS.slice(0, 18));
  expect(JINGLE_BELLS.map((x) => x.n).join('')).toBe('333333' + '35123' + '4444433' + '33322325' + '333333' + '35123' + '4444433' + '3355421');
  expect(JINGLE_BELLS.every((x) => x.beats > 0)).toBe(true);
});

test('every note goes on the audio clock at its own beat, a little ahead and never all at once', () => {
  const carol = playCarol();
  expect(carol.durationMs).toBe(19200);
  // The first tick hands over only what is due soon.
  expect(mockRung.length).toBeLessThanOrEqual(2);
  expect(mockRung[0]).toEqual({ n: 3, gain: CAROL_GAIN, when: 10, cancelled: false });
  run(20000);
  expect(mockRung.map((x) => x.n)).toEqual(JINGLE_BELLS.map((x) => x.n));
  let at = 10;
  JINGLE_BELLS.forEach((x, i) => {
    expect(mockRung[i]!.when).toBeCloseTo(at, 6);
    at += (x.beats * CAROL_BEAT_MS) / 1000;
  });
  expect(CAROL_AHEAD_MS).toBeGreaterThan(CAROL_TICK_MS);
  // Nothing left running.
  expect(jest.getTimerCount()).toBe(0);
  carol.cancel();
});

test('after cancel not one more note starts: those handed over ahead are taken back, no timer is left', () => {
  const carol = playCarol();
  run(1450);
  carol.cancel();
  const now = mockClock!;
  const count = mockRung.length;
  for (const x of mockRung) {
    expect(x.cancelled).toBe(x.when > now);
  }
  expect(mockRung.some((x) => x.cancelled)).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
  run(5000);
  expect(mockRung).toHaveLength(count);
  carol.cancel();
});

test('no sound to play it with yet: nothing is scheduled and it lasts 0', () => {
  mockClock = null;
  const carol = playCarol();
  expect(carol.durationMs).toBe(0);
  carol.cancel();
  run(1000);
  expect(mockRung).toEqual([]);
  expect(jest.getTimerCount()).toBe(0);
});

test('the clock standing still (a call) holds it; the page going out of sight ends it', () => {
  playCarol();
  run(1000);
  const before = mockRung.length;
  run(2000, false);
  expect(mockRung.length).toBeLessThanOrEqual(before + 1);
  run(1000);
  const then = mockRung.length;
  expect(then).toBeGreaterThan(before);
  hide(false);
  run(500);
  expect(mockRung.length).toBeGreaterThan(then);
  hide(true);
  const last = mockRung.length;
  hide(false);
  run(3000);
  expect(mockRung).toHaveLength(last);
  expect(jest.getTimerCount()).toBe(0);
});
