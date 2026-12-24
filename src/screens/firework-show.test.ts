import { CHAPTERS, CONTENT_VERSION, chapterId, fireworkWork, materialize, nodeId } from '../content';
import type { NodeId } from '../content';
import type { BenchState } from '../core';
import { AULD_BEAT_MS, AULD_LANG_SYNE, AULD_MS } from './auld';
import { COUNTDOWN_FROM, COUNT_BELLS, HERS, ONSET_GAP_MS, SHOT_TIMES, SKY_MAX, STILL_TIMES, makeRoom, mayLaunch, program, showOf, showWaterline, stillProgram, tapShot } from './firework-show';

jest.mock('./sound', () => ({ BELL_DO: 72, audioNow: () => null, ringKey: () => () => undefined }));

const CH9 = CHAPTERS.find((c) => c.id === chapterId('ch9'))!;
const puzzleOf = (id: string) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch9'), nodeId: nodeId(id), attemptVariant: 0, seed: 1 });

// Phones upright and on their side, a tablet, and the smallest windows the stage tests know.
const WINDOWS = [
  { width: 375, height: 812 },
  { width: 360, height: 640 },
  { width: 360, height: 568 },
  { width: 375, height: 553 },
  { width: 440, height: 956 },
  { width: 667, height: 375 },
  { width: 640, height: 304 },
  { width: 874, height: 370 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

// The most onsets inside any one second (both ends counted).
const mostInASecond = (at: ReadonlyArray<number>) => Math.max(0, ...at.map((t) => at.filter((u) => u >= t && u <= t + 1000).length));

test('the eight, in order: the island over again, hers third and last, from the album as she lit them', () => {
  const hers = fireworkWork(puzzleOf('ch9-n7'), [[1], [], [6, 2]]);
  const show = showOf(new Map<NodeId, BenchState>([[nodeId('ch9-n7'), hers]]), CH9);
  expect(show.map((s) => s.rows)).toEqual([
    [[4]],
    [[3], [2]],
    // No picture of the first of hers: the stop's own bars, and not called hers.
    [[5], [4, 1], [3, 2]],
    [[1], [3], [1]],
    [[5]],
    [[2], [3]],
    [[1], [2], [2]],
    // A row she left empty is no ring.
    [[3], [1, 2]],
  ]);
  expect(show.map((s) => s.mine)).toEqual([false, false, false, false, false, false, false, true]);
  expect(HERS).toEqual([2, 7]);
  // Something else in the album (never expected) is not drawn as hers.
  expect(showOf(new Map([[nodeId('ch9-n3'), puzzleOf('ch9-n8').initial]]), CH9)[2]!.mine).toBe(false);
});

test('one to a bar, each on a note, the last while the tune still plays; the sizes and places of PRD §3.6', () => {
  const shots = program({ width: 375, height: 812 });
  expect(shots.map((s) => s.atMs / AULD_BEAT_MS)).toEqual([1, 5, 9, 13, 17, 21, 25, 29]);
  expect(shots.map((s) => s.shell)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(shots.map((s) => s.r)).toEqual([62, 66, 105, 66, 66, 70, 66, 131]);
  const starts = new Set<number>();
  AULD_LANG_SYNE.reduce((at, x) => (starts.add(at * AULD_BEAT_MS), at + x.beats), 0);
  expect(shots.every((s) => starts.has(s.atMs))).toBe(true);
  expect(shots[7]!.atMs).toBeLessThan(AULD_MS);
  expect(shots.map((s) => s.atMs)).toEqual(SHOT_TIMES);
  expect(showWaterline({ width: 375, height: 812 })).toBe(650);
  expect(showWaterline({ width: 667, height: 375 })).toBe(275);
});

test('safety: not one of the show\'s is cut by the edge of the sky, in any window; nor is a tap\'s, wherever she taps', () => {
  for (const win of WINDOWS) {
    const sky = showWaterline(win);
    const whole = ({ x, y, r }: { readonly x: number; readonly y: number; readonly r: number }) => {
      expect([win, x - r >= 0, x + r <= win.width, y - r >= 0, y + r <= sky]).toEqual([win, true, true, true, true]);
    };
    program(win).forEach(whole);
    for (const x of [0, 5, win.width / 2, win.width]) {
      for (const y of [0, 30, sky / 2, sky, win.height]) {
        whole(tapShot(win, { x, y }));
      }
    }
  }
});

test('safety: never more than two new fireworks in any second, however fast she taps, all through the show and after it', () => {
  expect(ONSET_GAP_MS).toBeGreaterThanOrEqual(700);
  const shots = program({ width: 375, height: 812 }).map((s) => s.atMs);
  expect(mostInASecond(shots)).toBe(1);
  // A finger that taps every 10, 90, 333 or 710 ms, starting at different moments.
  for (const every of [10, 90, 333, 710]) {
    for (const from of [0, 7, 411]) {
      const onsets: number[] = [];
      let last = Number.NEGATIVE_INFINITY;
      const up = (t: number) => {
        onsets.push(t);
        last = t;
      };
      const next = [...shots];
      for (let t = from; t < AULD_MS + 6000; t += 1) {
        if (next.length > 0 && t >= next[0]!) {
          up(next.shift()!);
        }
        if ((t - from) % every === 0 && mayLaunch(t, last, next[0] ?? null)) {
          up(t);
        }
      }
      expect(mostInASecond(onsets)).toBeLessThanOrEqual(2);
      expect(onsets.every((t, i) => i === 0 || t - onsets[i - 1]! >= ONSET_GAP_MS)).toBe(true);
      // The show's own are never put off, and hers do go up between them.
      expect(shots.every((t) => onsets.includes(t) || t < from)).toBe(true);
      expect(onsets.length).toBeGreaterThan(shots.length + 6);
    }
  }
});

test('reduced motion: three, hers last and in the middle, one after another and no faster than the others', () => {
  for (const win of WINDOWS) {
    const still = stillProgram(win);
    expect(still.map((s) => s.shell)).toEqual([3, 6, 7]);
    expect(still.map((s) => s.atMs)).toEqual(STILL_TIMES);
    expect(still[2]!.x).toBe(Math.round(win.width / 2));
  }
  expect(mostInASecond(STILL_TIMES)).toBe(2);
});

test('three in the sky at most: the oldest goes first, the show\'s last one never', () => {
  const sky = (stays: ReadonlyArray<boolean>) => stays.map((s, id) => ({ id, stays: s }));
  expect(SKY_MAX).toBe(3);
  expect(makeRoom(sky([false, false]))).toEqual([]);
  expect(makeRoom(sky([false, false, false]))).toEqual([0]);
  expect(makeRoom(sky([true, false, false]))).toEqual([1]);
  expect(makeRoom(sky([false, true, false, false]))).toEqual([0, 2]);
});

test('the countdown: ten taps, a bell each, climbing to high do', () => {
  expect(COUNTDOWN_FROM).toBe(COUNT_BELLS.length);
  expect([...COUNT_BELLS].sort((a, b) => a - b)).toEqual([...COUNT_BELLS]);
  expect(COUNT_BELLS[COUNT_BELLS.length - 1]).toBe(8);
});
