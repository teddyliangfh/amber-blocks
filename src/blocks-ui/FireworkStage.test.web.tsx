/**
 * Fireworks Island's real stage (its PRD §3.1 – §3.3) in jsdom: the two halves
 * at the line, the bar that is too long, a row that is full, the flight, her
 * own firework's other half, what is left once it is open; and its times,
 * asked for with and without reduced motion.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';

import { CONTENT_VERSION, chapterId, materialize, nodeId } from '../content';
import { bloomHeads } from './Bloom';
import { BAR_FLY_MS, FireworkStage, SNAP_MS } from './FireworkStage';
import type { FireworkStageProps } from './FireworkStage';
import { barRect, fireworkGeometry } from './firework-layout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockReduced = { on: false };
// Every wait and every length asked for, and whether it is kept with reduced motion on.
const mockWaits: { readonly ms: number; readonly kept: boolean }[] = [];
const mockMoves: number[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReduced.on,
    withDelay: (ms: number, next: unknown, reduceMotion?: string) => {
      mockWaits.push({ ms, kept: reduceMotion === actual.ReduceMotion.Never });
      return actual.withDelay(ms, next, reduceMotion);
    },
    withTiming: (to: unknown, config?: { duration?: number }, done?: unknown) => {
      mockMoves.push(config?.duration ?? 300);
      return actual.withTiming(to, config, done);
    },
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockReduced.on = false;
  mockWaits.length = 0;
  mockMoves.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const all = (testID: string) => [...container.querySelectorAll(`[data-testid="${testID}"]`)] as HTMLElement[];
const q = (testID: string) => all(testID)[0] ?? null;
const px = (e: HTMLElement) => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top), width: parseFloat(e.style.width), height: parseFloat(e.style.height) });
const numbers = (e: HTMLElement) => ([...e.querySelectorAll('[data-testid="bar-number"]')] as HTMLElement[]).map((x) => x.textContent);
const fireworkOf = (id: string) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch9'), nodeId: nodeId(id), attemptVariant: 0, seed: 1 }).firework!;

function render(id: string, k: number, extra: Partial<FireworkStageProps> = {}) {
  const { rounds, free, lit } = fireworkOf(id);
  const round = rounds[k]!;
  const geometry = fireworkGeometry({ width: 375, height: 532 }, { rounds, free: free ? { cols: 5, rows: 3 } : null });
  const calls: string[] = [];
  const count = free ? 3 : round.rows.length;
  const props: FireworkStageProps = {
    geometry,
    roundKey: `${k}`,
    enters: false,
    slots: geometry.trays[k]!,
    count,
    goal: free ? null : round.rows,
    side: free || lit === 'right' ? 'left' : 'right',
    rows: Array.from({ length: count }, () => []),
    trips: {},
    over: null,
    closed: [],
    ghosts: [],
    hot: 0,
    counts: new Map(),
    kiss: null,
    pairs: null,
    hop: null,
    fuse: false,
    flying: false,
    fly: makeMutable(0),
    flown: false,
    open: false,
    demo: null,
    enabled: true,
    labels: { bar: (n) => `bar ${n}`, row: (i) => `row ${i}`, lit: (n) => `lit ${n}`, fuse: 'light', sky: 'sky' },
    onTapBar: (bar) => calls.push(`bar ${bar}`),
    onTapCell: (side, row, i) => calls.push(`cell ${side} ${row} ${i}`),
    onTapRow: (row) => calls.push(`row ${row}`),
    onDropBar: () => 'rejected',
    onAim: () => undefined,
    onLift: () => undefined,
    onFuse: () => calls.push('fuse'),
    onTapSky: () => calls.push('sky'),
    ...extra,
  };
  act(() => {
    root.render(
      <GestureHandlerRootView>
        <FireworkStage {...props} />
      </GestureHandlerRootView>,
    );
  });
  return { geometry, calls, props };
}

test('a round: the lit half on one side with its numbers, empty rails on the other, one of them gold; the bars on the barge', () => {
  const { calls } = render('ch9-n2', 0);
  expect(numbers(q('lit-0')!)).toEqual(['1']);
  expect(numbers(q('lit-1')!)).toEqual(['3']);
  expect(all('rail-hot')).toHaveLength(1);
  expect(all('rail')).toHaveLength(1);
  expect([0, 1, 2].map((bar) => q(`bar-${bar}`)!.getAttribute('aria-label'))).toEqual(['bar 1', 'bar 3', 'bar 5']);
  expect(q('fuse')).toBeNull();
  act(() => q('row-1')!.click());
  expect(calls).toEqual(['row 1']);
});

test('a dragged bar is no button to a screen reader, and never smaller than a finger', () => {
  render('ch9-n2', 0);
  [0, 1, 2].forEach((bar) => {
    expect(q(`bar-${bar}`)!.getAttribute('role')).toBe('img');
    const { width, height } = px(q(`bar-${bar}`)!);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48);
  });
});

test('short: what is there and the empty places after it, right behind the bar', () => {
  const { geometry: geo } = render('ch9-n1', 0, { rows: [[1]], ghosts: [0] });
  const places = all('ghost').map((e) => px(e).x);
  expect(places).toHaveLength(2);
  expect(places[0]).toBeCloseTo(barRect(geo, 1, 0, 'right', 1, 1).x + 2);
});

test('too long: at the line, the spare blocks apart from the others; it is the only one that wobbles', () => {
  render('ch9-n1', 2, { over: { bar: 2, row: 0, k: 1 } });
  expect(all('bar-over')).toHaveLength(1);
  expect(q('bar-2')!.contains(q('bar-over'))).toBe(true);
});

test('a full row: its bars are one now, with one number; it is framed and counted, not dragged', () => {
  render('ch9-n6', 0, { rows: [[0, 1]], closed: [0], hot: null });
  expect([...numbers(q('bar-0')!), ...numbers(q('bar-1')!)]).toEqual(['3']);
  expect(all('row-frame')).toHaveLength(2);
  expect(q('count-mine-0')).not.toBeNull();
  expect(q('row-0')).toBeNull();
});

test('a bar let go snaps in 120 ms, a tapped one flies, and both are pressed flat at the line; with reduced motion they are simply there', () => {
  render('ch9-n1', 0, { rows: [[0]], trips: { 0: { id: 1, from: { x: 40, y: 400, ms: SNAP_MS } } } });
  expect(mockMoves).toContain(SNAP_MS);
  expect(mockWaits.map((w) => w.ms)).toContain(SNAP_MS - 20);
  render('ch9-n1', 0, { rows: [[0]], trips: { 0: { id: 2, from: { x: 40, y: 400, ms: BAR_FLY_MS } } } });
  expect(mockMoves).toContain(BAR_FLY_MS);
  mockReduced.on = true;
  mockMoves.length = 0;
  render('ch9-n1', 0, { rows: [[0]], trips: { 0: { id: 3, from: { x: 40, y: 400, ms: SNAP_MS } } } });
  expect(mockMoves).not.toContain(SNAP_MS);
});

test('the light where they touch and the pairs keep their waits with reduced motion: they are the message', () => {
  mockReduced.on = true;
  render('ch9-n1', 0, { rows: [[0]], kiss: { row: 0, tick: 1, ms: 0 }, pairs: { row: 0, n: 3, tick: 1, ms: 0 } });
  expect(all('pair-light')).toHaveLength(6);
  expect(all('line-kiss')).toHaveLength(1);
  expect(mockWaits.filter((w) => w.kept)).toHaveLength(7);
});

test('the match: one press, a finger wide; while everything flies it takes none, and nothing can be dragged', () => {
  const { calls } = render('ch9-n1', 0, { rows: [[0]], closed: [0], fuse: true });
  act(() => q('fuse')!.click());
  expect(calls).toEqual(['fuse']);
  render('ch9-n1', 0, { rows: [[0]], closed: [0], fuse: true, flying: true });
  expect(q('fuse')!.getAttribute('aria-disabled')).toBe('true');
  expect(q('bar-0')).toBeNull();
  expect(all('spark')).toHaveLength(4);
  // Both halves are inside what is drawn into the spark.
  expect(numbers(q('halves')!)).toEqual(['3', '3']);
});

test('open: nothing of the round is left, only the sky to count in', () => {
  render('ch9-n1', 0, { rows: [[0]], closed: [0], fuse: true, flying: true, flown: true, open: true });
  expect(q('count-sky')).not.toBeNull();
  expect(['halves', 'barge', 'fuse', 'light-line', 'spark', 'lit-0', 'bar-1'].filter((id) => q(id) !== null)).toEqual([]);
});

test('her own: the other half grows see-through, without numbers, as many and in the same order from the line', () => {
  const { geometry: geo } = render('ch9-n3', 0, { rows: [[3, 0], [], []], fuse: true });
  const mirror = q('mirror-0')!;
  expect(numbers(mirror)).toEqual([]);
  const right = barRect(geo, 3, 0, 'right', 0, 4);
  const first = [...mirror.querySelectorAll('div')].find((e) => parseFloat(e.style.width) === right.width)!;
  expect(px(first).x).toBeCloseTo(right.x);
  expect(q('mirror-1')).toBeNull();
  // Three rows to build in, all still open.
  expect([0, 1, 2].map((row) => q(`row-${row}`) !== null)).toEqual([true, true, true]);
});

test.each(['ch9-n1', 'ch9-n2', 'ch9-n3', 'ch9-n4', 'ch9-n6', 'ch9-n7', 'ch9-n9'])('%s: every big spark of every round is on the screen, over the water, on every phone', (id) => {
  const { rounds, free } = fireworkOf(id);
  const fireworks = free ? [[[5], [4, 1], [3, 2]], [[5]], [[1]], [[5], [5]]] : rounds.map((r) => r.rows.map((n) => [n]));
  [[375, 532], [360, 444], [499, 375], [375, 357], [472, 304]].forEach(([width, height]) => {
    const geo = fireworkGeometry({ width: width!, height: height! }, { rounds, free: free ? { cols: 5, rows: 3 } : null });
    fireworks.flatMap((rows) => bloomHeads(rows, geo.bloom.r)).forEach((h) => {
      expect(geo.bloom.y + h.y - h.r).toBeGreaterThanOrEqual(0);
      expect(geo.bloom.y + h.y + h.r).toBeLessThanOrEqual(geo.waterline);
      expect(Math.abs(h.x) + h.r).toBeLessThanOrEqual(width! / 2);
    });
  });
});
