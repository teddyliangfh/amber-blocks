/**
 * New Year's Eve's countdown and show in jsdom, with the sounds and the voice
 * recorded and the clocks faked. Touches on the sky go through the screen's own
 * handler (jsdom has no touch layer).
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BLOOM_MS } from '../blocks-ui';
import { AULD_BEAT_MS } from './auld';
import { ONSET_GAP_MS, SHOT_TIMES, STILL_TIMES } from './firework-show';
import type { Shell } from './firework-show';
import { CLOSER_MS, LAMP_HAND_AFTER_MS, NewYearShow, QUIET_MS } from './NewYearShow';
import type { NewYearShowProps } from './NewYearShow';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
let mockReduced = false;
// Every fade asked for, and whether it still runs with reduced motion on.
const mockFades: { to: unknown; ms: number; kept: boolean }[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReduced,
    withTiming: (to: number, config: { duration: number; reduceMotion?: string }, ...rest: unknown[]) => {
      mockFades.push({ to, ms: config.duration, kept: config.reduceMotion === actual.ReduceMotion.Never });
      return actual.withTiming(to, config, ...rest);
    },
  };
});
const mockSaid: string[] = [];
jest.mock('./voice', () => {
  const { format } = jest.requireActual('../content');
  return { say: (lang: 'zh' | 'en', key: string, params = {}) => mockSaid.push(format(key, lang, params)), voice: { stop: () => undefined } };
});
const mockRung: number[] = [];
// The sound awake: a phone puts it to sleep behind another app or a call.
let mockAwake = true;
jest.mock('./sound', () => ({ ring: (n: number) => (mockRung.push(n), () => undefined), warmBells: () => undefined, play: () => undefined, BELL_DO: 72, audioNow: () => (mockAwake ? 1 : null), ringKey: () => () => undefined }));
// The tune: where each start began, and how many were stopped.
const mockTune: { from: number[]; stopped: number } = { from: [], stopped: 0 };
jest.mock('./auld', () => ({
  ...jest.requireActual('./auld'),
  playAuld: (from = 0) => {
    mockTune.from.push(from);
    return { durationMs: 1, cancel: () => (mockTune.stopped += 1) };
  },
}));
// The touch layer's handler, as RNGH would call it.
const mockSky: { down: ((e: unknown, m: unknown) => void) | null } = { down: null };
jest.mock('react-native-gesture-handler', () => {
  const actual = jest.requireActual('react-native-gesture-handler');
  const manual = { onTouchesDown: (f: (e: unknown, m: unknown) => void) => ((mockSky.down = f), manual), onTouchesUp: () => manual, onTouchesCancelled: () => manual };
  return { ...actual, Gesture: { ...actual.Gesture, Manual: () => manual }, GestureDetector: ({ children }: { children: unknown }) => children };
});
jest.mock('react-native-worklets', () => ({ ...jest.requireActual('react-native-worklets'), scheduleOnRN: (f: (...a: unknown[]) => void, ...a: unknown[]) => f(...a) }));

// The fireworks as bare marks: these tests are about when, not how they look
// (Bloom.test), and jsdom draws eight real ones for minutes.
jest.mock('../blocks-ui/Bloom', () => {
  const { createElement } = jest.requireActual('react');
  const actual = jest.requireActual('../blocks-ui/Bloom');
  return {
    ...actual,
    Bloom: ({ rows, size, mine, testID }: { rows: number[][]; size: number; mine: boolean; testID: string }) =>
      createElement('div', { 'data-testid': testID }, actual.bloomHeads(rows, size).map((_: unknown, i: number) => createElement('i', { key: i, 'data-testid': 'bloom-head' })), mine ? createElement('i', { 'data-testid': 'bloom-star' }) : null),
  };
});

const own = (rows: ReadonlyArray<ReadonlyArray<number>>): Shell => ({ rows, mine: true });
const stop = (...rows: number[]): Shell => ({ rows: rows.map((n) => [n]), mine: false });
const SHOW = [stop(4), stop(3, 2), own([[2, 1]]), stop(1, 3, 1), stop(5), stop(2, 3), stop(1, 2, 2), own([[3], [1]])];

let container: HTMLDivElement;
let root: Root;
const base: NewYearShowProps = { lang: 'zh', show: SHOW, paused: false, helpTick: 0, arrives: 'at-once', actions: ({ again }) => <>{again.round}<Text testID="way-on">on</Text></> };

function render(props: Partial<NewYearShowProps> = {}) {
  act(() =>
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <NewYearShow {...base} {...props} />
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    ),
  );
}

function phone(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => void window.dispatchEvent(new Event('resize')));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduced = false;
  mockAwake = true;
  mockSaid.length = 0;
  mockFades.length = 0;
  mockRung.length = 0;
  mockTune.from = [];
  mockTune.stopped = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  phone(375, 812);
});
afterEach(() => {
  away(false);
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

const all = (id: string) => container.querySelectorAll(`[data-testid="${id}"]`);
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const lamp = () => act(() => q('lamp-button')?.click());
const tapSky = (x: number, y: number) => act(() => mockSky.down!({ changedTouches: [{ id: 0, x, y }], allTouches: [] }, { activate: () => undefined }));
const countDown = () => {
  for (let i = 0; i < 10; i += 1) {
    lamp();
    tick(400);
  }
};
// Already in the last tap's 400 ms: the rest of the quiet.
const toShow = () => {
  countDown();
  tick(QUIET_MS - 400);
};

test('ten taps: each says its number, rings, lights one lamp; the number is always the lamps still dark', () => {
  render();
  for (let n = 10; n >= 1; n -= 1) {
    expect([q('show-number')!.textContent, all('lamp-off').length, all('lamp-on').length]).toEqual([String(n), n, 10 - n]);
    lamp();
    // A second finger at once does not swallow a number.
    lamp();
    tick(350);
  }
  expect(mockSaid).toEqual(['十', '九', '八', '七', '六', '五', '四', '三', '二', '一']);
  expect(mockRung).toEqual([1, 1, 2, 2, 3, 4, 5, 6, 7, 8]);
  expect(all('lamp-on')).toHaveLength(10);
  expect(q('lamp-button')).toBeNull();
  // Nothing goes up, and no tune, before the breath is over.
  expect(mockTune.from).toEqual([]);
  tick(QUIET_MS);
  expect(mockTune.from).toEqual([0]);
  expect(q('show-number')).toBeNull();
});

test('from the rounds: the bridge comes with its lamps lit, they go out, and only then is there a button', () => {
  render({ arrives: 'from-rounds' });
  expect([all('lamp-on').length, q('lamp-button'), q('opera-house')]).toEqual([10, null, null]);
  tick(CLOSER_MS);
  expect(all('lamp-off')).toHaveLength(10);
  expect(q('opera-house')).not.toBeNull();
  expect(q('lamp-button')).not.toBeNull();
  expect(mockSaid).toEqual([]);
});

test('the show: eight, each on its beat, three in the sky at most; the last stays with its words, and the way on comes with it', () => {
  render();
  toShow();
  let up = 0;
  let most = 0;
  for (let t = 0; t < SHOT_TIMES[7]!; t += 20) {
    expect(q('way-on')).toBeNull();
    tick(20);
    const now = SHOT_TIMES.filter((ms) => ms <= t + 20).length;
    if (now > up) {
      up = now;
      expect(all('show-bloom')).toHaveLength(Math.min(3, now));
    }
    most = Math.max(most, all('show-bloom').length);
  }
  expect([up, most]).toEqual([8, 3]);
  expect(q('show-greeting')!.textContent).toBe('新年快乐！');
  expect(q('show-mine')!.textContent).toBe('这一朵是你设计的');
  expect(q('way-on')).not.toBeNull();
  tick(20000);
  // It stays; no words were spoken by themselves after "一".
  expect(q('show-mine')).not.toBeNull();
  expect(all('show-bloom')).toHaveLength(3);
  expect(mockSaid).toHaveLength(10);
  expect(mockTune.from).toEqual([0]);
});

test('a firework she never made is not called hers', () => {
  render({ show: SHOW.map((s) => ({ ...s, mine: false })), lang: 'en' });
  toShow();
  tick(SHOT_TIMES[7]!);
  expect(q('show-greeting')!.textContent).toBe('Happy New Year!');
  expect(q('show-mine')).toBeNull();
});

test('safety: however fast she taps the sky, a new firework never comes within 700 ms of another; every tap gives a little light', () => {
  render();
  toShow();
  const onsets: number[] = [];
  let seen = new Set<Element>();
  for (let t = 0; t < SHOT_TIMES[7]! + 6000; t += 50) {
    tapSky(20 + ((t * 7) % 330), 40 + ((t * 3) % 560));
    tick(50);
    const now = new Set([...all('show-bloom')]);
    const fresh = [...now].filter((e) => !seen.has(e)).length;
    onsets.push(...Array.from({ length: fresh }, () => t));
    seen = now;
    expect(now.size).toBeLessThanOrEqual(3);
  }
  expect(onsets.length).toBeGreaterThan(16);
  // One step's reading error either way.
  onsets.slice(1).forEach((t, i) => expect(t - onsets[i]!).toBeGreaterThanOrEqual(ONSET_GAP_MS - 50));
  expect(all('glint').length).toBeGreaterThan(0);
  // Her last one was never sent away.
  expect(q('show-mine')).not.toBeNull();
});

test('the menu open: the show and its tune wait where they are, and go on from there; leaving stops everything', () => {
  render();
  toShow();
  tick(5 * AULD_BEAT_MS + 10);
  expect(all('show-bloom')).toHaveLength(2);
  render({ paused: true });
  expect(mockTune.stopped).toBe(1);
  tick(10000);
  tapSky(100, 100);
  expect(all('show-bloom')).toHaveLength(2);
  render({ paused: false });
  expect(mockTune.from).toEqual([0, 5 * AULD_BEAT_MS + 10]);
  tick(4 * AULD_BEAT_MS - 20);
  expect(all('show-bloom')).toHaveLength(2);
  tick(20);
  expect(all('show-bloom')).toHaveLength(3);
  act(() => root.unmount());
  expect(mockTune.stopped).toBe(2);
  tick(20000);
  expect(mockTune.from).toHaveLength(2);
  root = createRoot(container);
});

// The page left and back, as the phone does it.
function away(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

test('back from another app with the sound still asleep: the tune comes in once it wakes, where the fireworks are by then', () => {
  render();
  toShow();
  tick(3000);
  mockAwake = false;
  away(true);
  expect(mockTune).toEqual({ from: [0], stopped: 1 });
  tick(20000);
  away(false);
  // Asleep a while yet: the fireworks go on, silent.
  tick(1050);
  expect(mockTune.from).toEqual([0]);
  mockAwake = true;
  tick(100);
  // 1,100 ms into the return, looked at every 100; the 20 s away do not count.
  expect(mockTune).toEqual({ from: [0, 4100], stopped: 1 });
  tick(20000);
  expect(mockTune).toEqual({ from: [0, 4100], stopped: 1 });
});

test('away twice, the second time before the sound woke: one tune at a time, never two', () => {
  render();
  toShow();
  const playing = () => mockTune.from.length - mockTune.stopped;
  for (const [asleep, back] of [[true, 60], [true, 700], [false, 60], [false, 700]] as const) {
    mockAwake = !asleep;
    away(true);
    expect(playing()).toBe(0);
    tick(500);
    away(false);
    tick(back);
    expect(playing()).toBe(asleep ? 0 : 1);
  }
  mockAwake = true;
  tick(1000);
  expect(playing()).toBe(1);
  act(() => root.unmount());
  expect(playing()).toBe(0);
  tick(20000);
  expect(playing()).toBe(0);
  root = createRoot(container);
});

test('the sound cut off with the page still there (a call): the tune does not go on late, it comes back in step', () => {
  render();
  toShow();
  tick(2000);
  mockAwake = false;
  tick(100);
  expect(mockTune).toEqual({ from: [0], stopped: 1 });
  tick(1400);
  mockAwake = true;
  tick(100);
  expect(mockTune).toEqual({ from: [0, 3600], stopped: 1 });
});

test('no sound at all: the show goes on without a tune; one that wakes after the end is not played to', () => {
  mockAwake = false;
  render();
  toShow();
  tick(SHOT_TIMES[7]!);
  expect(q('show-greeting')).not.toBeNull();
  tick(3000);
  mockAwake = true;
  tick(5000);
  expect(mockTune).toEqual({ from: [], stopped: 0 });
});

test('timers that all come due at once (a phone waking up) still go up one by one', () => {
  render();
  toShow();
  tick(SHOT_TIMES[0]!);
  // The clock jumps with nothing having run: every timer is late, together.
  jest.setSystemTime(Date.now() + 60000);
  const before = all('show-bloom').length;
  tick(SHOT_TIMES[1]! - SHOT_TIMES[0]!);
  expect(all('show-bloom').length).toBe(before + 1);
});

test('turning the phone in the middle: the tune is not started again', () => {
  render();
  toShow();
  tick(3000);
  phone(812, 375);
  tick(3000);
  phone(375, 812);
  expect(mockTune).toEqual({ from: [0], stopped: 0 });
  expect(all('show-bloom').length).toBeGreaterThan(0);
});

test('once more: from ten again, the sky clear, the lamps out', () => {
  render();
  toShow();
  tick(SHOT_TIMES[7]! + 1000);
  act(() => q('show-again')!.click());
  expect(q('way-on')).toBeNull();
  tick(CLOSER_MS);
  expect([q('show-number')!.textContent, all('lamp-off').length, all('show-bloom').length, q('show-greeting')]).toEqual(['10', 10, 0, null]);
  toShow();
  tick(SHOT_TIMES[7]!);
  expect(mockTune.from).toEqual([0, 0]);
  expect(q('show-greeting')).not.toBeNull();
});

test('help: the card says how, the hand shows where; by itself the hand comes once, and says nothing', () => {
  render();
  tick(LAMP_HAND_AFTER_MS);
  expect(q('show-hand')).not.toBeNull();
  expect(mockSaid).toEqual([]);
  lamp();
  expect(q('show-hand')).toBeNull();
  tick(20000);
  expect(q('show-hand')).toBeNull();
  act(() => q('answer-feedback')!.click());
  expect(mockSaid).toEqual(['十', '按一下，数一个。']);
  expect(q('show-hand')).not.toBeNull();
  tick(4000);
  render({ helpTick: 1 });
  expect(mockSaid.at(-1)).toBe('按一下，数一个。');
  expect(q('show-hand')).not.toBeNull();
});

test('reduced motion: three, one after another, hers in the middle; a tap changes the middle one for her other', () => {
  mockReduced = true;
  render();
  toShow();
  tick(20);
  expect(all('show-bloom')).toHaveLength(1);
  tick(STILL_TIMES[2]!);
  expect(all('show-bloom')).toHaveLength(3);
  expect(q('show-mine')).not.toBeNull();
  // Each fades in, on the sky and on the water: none flashes on.
  expect(mockFades.filter((f) => f.to === BLOOM_MS)).toEqual(Array(6).fill({ to: BLOOM_MS, ms: BLOOM_MS, kept: true }));
  const stars = () => container.querySelectorAll('[data-testid="show-bloom"] [data-testid="bloom-star"]').length;
  const heads = () => container.querySelectorAll('[data-testid="show-bloom"] [data-testid="bloom-head"]').length;
  const [s, h] = [stars(), heads()];
  tick(ONSET_GAP_MS);
  tapSky(50, 50);
  tick(700);
  expect(all('show-bloom')).toHaveLength(3);
  expect(stars()).toBe(s);
  // The one it takes the place of fades out.
  expect(mockFades.filter((f) => f.to === 1 && f.ms === 600)).toEqual(Array(2).fill({ to: 1, ms: 600, kept: true }));
  // Her first has two sparks fewer than her last (3 and 4 a side).
  expect(heads()).toBe(h - 2);
});
