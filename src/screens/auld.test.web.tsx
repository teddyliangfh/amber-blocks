/**
 * New Year's Eve's tune: the score, and playing it on the audio clock.
 */
import { AULD_BEAT_MS, AULD_GAIN, AULD_LANG_SYNE, AULD_MS, playAuld } from './auld';

const mockRung: { key: number; gain: number; when: number; cancelled: boolean }[] = [];
let mockClock: number | null = 10;
jest.mock('./sound', () => ({
  BELL_DO: 72,
  audioNow: () => mockClock,
  ringKey: (key: number, gain: number, when: number) => {
    const note = { key, gain, when, cancelled: false };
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

test('one verse: 32 beats, 13.4 s, an upbeat then full bars of four; from the so below do to the la above, home on do', () => {
  expect(AULD_BEAT_MS).toBe(420);
  expect(AULD_MS).toBe(32 * 420);
  const semis = AULD_LANG_SYNE.map((x) => x.semi);
  expect(semis).toEqual([-5, 0, 0, 0, 4, 2, 0, 2, 4, 0, 0, 4, 7, 9, 9, 7, 4, 4, 0, 2, 0, 2, 4, 0, -3, -3, -5, 0]);
  // Every bar's first beat has a note of its own: the fireworks open on them.
  const starts = new Set<number>();
  let at = 0;
  for (const x of AULD_LANG_SYNE) {
    starts.add(at);
    at += x.beats;
  }
  expect([1, 5, 9, 13, 17, 21, 25, 29].every((b) => starts.has(b))).toBe(true);
});

test('every note goes on the audio clock at its own beat, a little ahead and never all at once', () => {
  const tune = playAuld();
  expect(tune.durationMs).toBe(AULD_MS);
  expect(mockRung).toEqual([{ key: 67, gain: AULD_GAIN, when: 10, cancelled: false }]);
  run(14000);
  expect(mockRung.map((x) => x.key - 72)).toEqual(AULD_LANG_SYNE.map((x) => x.semi));
  let at = 10;
  AULD_LANG_SYNE.forEach((x, i) => {
    expect(mockRung[i]!.when).toBeCloseTo(at, 6);
    at += (x.beats * AULD_BEAT_MS) / 1000;
  });
  expect(jest.getTimerCount()).toBe(0);
  tune.cancel();
});

test('from the middle: the notes still to come, each at its own beat', () => {
  // Half-way through the first bar's long note (beats 1 – 2.5).
  playAuld(2 * AULD_BEAT_MS);
  run(1000);
  expect(mockRung[0]!.when).toBeCloseTo(10 + 0.5 * 0.42, 6);
  run(13000);
  expect(mockRung).toHaveLength(AULD_LANG_SYNE.length - 2);
  // Past its end: silence, and nothing left running.
  mockRung.length = 0;
  expect(playAuld(AULD_MS + 1).durationMs).toBe(0);
  run(1000);
  expect(mockRung).toEqual([]);
  expect(jest.getTimerCount()).toBe(0);
});

test('cancelled, or the page out of sight: not one more note starts and no timer is left; with no sound to play it with, nothing at all', () => {
  const tune = playAuld();
  run(1500);
  tune.cancel();
  const now = mockClock!;
  mockRung.forEach((x) => expect(x.cancelled).toBe(x.when > now));
  const count = mockRung.length;
  run(3000);
  expect(mockRung).toHaveLength(count);
  playAuld();
  run(500);
  hide(true);
  const last = mockRung.length;
  hide(false);
  run(3000);
  expect(mockRung).toHaveLength(last);
  mockClock = null;
  expect(playAuld().durationMs).toBe(0);
  expect(mockRung).toHaveLength(last);
  expect(jest.getTimerCount()).toBe(0);
});
