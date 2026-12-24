/**
 * Christmas Island's lights (its PRD §3) in jsdom, on the real stops, with
 * fake timers. The stage is wrapped only to hand its props to the test, so a
 * drop or a tap is exactly what the gesture reports; the bells, the effects
 * and the voice are recorded in one log with the (fake) time they happened. A
 * note rung for a time ahead is logged when that time comes, unless it is
 * taken back first, as a real audio clock would play it.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FLY_MS, SUCK_MS, WRONG_HANGS_MS, WRONG_HOME_MS, boxHomes, seatsOf } from '../blocks-ui';
import type { GarlandStageProps } from '../blocks-ui';
import { CONTENT_VERSION, chapterId, garlandWork, materialize, nodeId, picturedGarland } from '../content';
import type { BenchState } from '../core';
import { bossOpeningOf } from './BossOpening';
import { FREE_SING_MS, FULL_SING_MS, GarlandPlay, HAND_AFTER_MS, LISTEN_AGAIN_MS, NEXT_ROUND_MS, OPEN_SING_MS, REHANG_MS, RING_MOVES_MS, ROUND_SING_MS, STAR_ALONE_MS, TAP_AGAIN_MS, TREE_BREATHES_MS, TREE_WARM_MS } from './GarlandPlay';
import type { GarlandHost } from './GarlandPlay';
import { GARLAND_SONG, wholeSong } from './garland-hints';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
const mockFocus = { focused: true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}), useIsFocused: () => mockFocus.focused }));
const mockReduced = { on: false };
jest.mock('react-native-reanimated', () => ({ __esModule: true, ...jest.requireActual('react-native-reanimated'), useReducedMotion: () => mockReduced.on }));
const mockLog: string[] = [];
const mockStart = { at: 0 };
const mockClock = { on: true };
jest.mock('./sound', () => ({
  play: (name: string) => mockLog.push(`${Date.now() - mockStart.at} play ${name}`),
  audioNow: () => (mockClock.on ? (Date.now() - mockStart.at) / 1000 : null),
  warmBells: () => undefined,
  ring: (n: number, _gain?: number, when?: number) => {
    const line = () => mockLog.push(`${Date.now() - mockStart.at} ring ${n}`);
    const ahead = when === undefined ? 0 : Math.round(when * 1000) - (Date.now() - mockStart.at);
    if (ahead <= 0) {
      line();
      return () => undefined;
    }
    const t = setTimeout(line, ahead);
    return () => clearTimeout(t);
  },
  setSoundMuted: () => undefined,
}));
jest.mock('./voice', () => {
  const { format } = jest.requireActual('../content');
  return {
    say: (lang: 'zh' | 'en', key: string, params: Record<string, string | number> = {}) => mockLog.push(`${Date.now() - mockStart.at} say ${format(key, lang, params)}`),
    voice: { say: () => undefined, stop: () => undefined, isSupported: () => false, warm: () => undefined },
  };
});
const mockStage: { current: GarlandStageProps | null } = { current: null };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement: h } = jest.requireActual('react');
  return {
    ...actual,
    GarlandStage: (props: GarlandStageProps) => {
      mockStage.current = props;
      return h(actual.GarlandStage, props);
    },
  };
});

const puzzleOf = (id: string, attemptVariant = 0) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId(id), attemptVariant, seed: 1 });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  jest.useFakeTimers();
  mockStart.at = Date.now();
  mockLog.length = 0;
  mockClock.on = true;
  mockReduced.on = false;
  mockFocus.focused = true;
  mockStage.current = null;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

interface Recorded {
  readonly solved: BenchState[];
  replays: number;
}
let draw: () => void = () => undefined;

function open(id: string, over: Partial<GarlandHost> = {}): Recorded {
  const rec: Recorded = { solved: [], replays: 0 };
  const puzzle = puzzleOf(id);
  const host: GarlandHost = {
    finished: false,
    boss: false,
    hat: true,
    work: null,
    onSolved: (w: BenchState) => rec.solved.push(w),
    onReplay: () => {
      rec.replays += 1;
      return true;
    },
    restartable: false,
    next: () => ({ key: 'feedback.next' as never, params: {} }),
    actions: ({ solved, again }) => (solved ? createElement(View, { testID: 'host-actions' }, again.round, createElement(Text, null, 'next')) : null),
    exit: { title: 'map', icon: 'map', testID: 'menu-map', onPress: () => undefined },
    ...over,
  } as GarlandHost;
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 375 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 812 });
  window.dispatchEvent(new Event('resize'));
  draw = () =>
    act(() => {
      root.render(
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
            <GarlandPlay puzzle={puzzle} lang="zh" host={host} />
          </SafeAreaProvider>
        </GestureHandlerRootView>,
      );
    });
  draw();
  tick(0);
  return rec;
}

const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const now = () => Date.now() - mockStart.at;
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (id: string) => act(() => q(id)!.click());
const stage = () => mockStage.current!;
const lit = () => stage().lights.map((l) => (l === null ? '_' : l.lit ? String(l.n) : '.')).join('');
const mark = () => mockLog.length;
const at = (from: number) => mockLog.slice(from);
const since = (from: number) => at(from).map((l) => l.slice(l.indexOf(' ') + 1));
const rings = (from: number) => since(from).filter((l) => l.startsWith('ring')).map((l) => l.slice(5)).join('');
const title = () => q('feedback-title')!.textContent;
const detail = () => q('feedback-detail')!.textContent;
// A light let go right on a socket.
const drop = (n: number, seat: number) => {
  const { geometry, lights } = stage();
  const s = seatsOf(geometry, lights.length)[seat]!;
  let result = '';
  act(() => {
    stage().onLift(true);
    result = stage().onDropBulb(n, s.cx - geometry.cell / 2, s.hang === 'middle' ? s.y - geometry.cell / 2 : s.y);
  });
  return result;
};
const rounds = (id: string) => puzzleOf(id).garland!.rounds;
// Every light the round misses, one after another; the time of the last is the last thing that happened.
const fill = (id: string, k: number) => {
  const r = rounds(id)[k]!;
  r.gaps.forEach((g, i) => {
    expect(drop(r.answer[g]!, g)).toBe('moved');
    if (i < r.gaps.length - 1) {
      tick(SUCK_MS + RING_MOVES_MS);
    }
  });
};
const songMs = (id: string, k: number) => wholeSong(puzzleOf(id).garland!.scene, rounds(id)[k]!.unit.length, rounds(id)[k]!.answer).length;

const realSize = (['offsetWidth', 'offsetHeight'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 375 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 532 });
});
afterAll(() => realSize.forEach(([k, d]) => Object.defineProperty(HTMLElement.prototype, k, d)));

test('the opening: dark lights come on one by one, each with its note, then the empty socket is up', () => {
  open('ch8-n1');
  expect(since(0)).toEqual(['play arrive', 'play look']);
  expect(lit()).toBe('....._');
  expect(stage().current).toBeNull();
  tick(OPEN_SING_MS);
  expect(lit()).toBe('1...._');
  tick(2 * GARLAND_SONG.listen.step);
  expect(lit()).toBe('131.._');
  tick(3 * GARLAND_SONG.listen.step);
  expect(lit()).toBe('13131_');
  expect(stage().current).toBe(5);
  const step = GARLAND_SONG.listen.step;
  expect(at(2)).toEqual([1, 3, 1, 3, 1].map((n, i) => `${OPEN_SING_MS + i * step} ring ${n}`));
  expect([title(), detail()]).toEqual(['动手试试看', '下一盏是谁？']);
});

test('a gap in the middle: its beat is silent, its ring flashes, the lights after it sing on', () => {
  open('ch8-n3');
  tick(OPEN_SING_MS + 3 * 260);
  expect(stage().current).toBe(3);
  expect(rings(0)).toBe('242');
  tick(260);
  expect(stage().current).toBeNull();
  tick(3 * 260);
  expect(rings(0)).toBe('2422424');
  tick(260);
  expect(stage().current).toBe(3);
  expect(detail()).toBe('少了哪盏灯？');
});

test('the right light: drop, then its note as it sits; the ring moves on 420 ms after', () => {
  open('ch8-n1');
  tick(4000);
  fill('ch8-n1', 0);
  tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n1', 0) + NEXT_ROUND_MS + ROUND_SING_MS + 4 * 260 + 50);
  expect(lit()).toBe('5252__');
  const from = mark();
  const t = now();
  drop(5, 4);
  expect(lit()).toBe('52525_');
  expect(stage().current).toBeNull();
  tick(SUCK_MS + RING_MOVES_MS);
  expect(at(from)).toEqual([`${t} play pickup`, `${t} play drop`, `${t + SUCK_MS} ring 5`]);
  expect(stage().jolt!.seat).toBe(4);
  expect(stage().current).toBe(5);
});

test('a wrong light stays dark and goes home; the card says so, then the part before the gap sings again; nothing else', () => {
  const rec = open('ch8-n1');
  tick(4000);
  const from = mark();
  const t = now();
  expect(drop(1, 5)).toBe('moved');
  expect(stage().wrong).toMatchObject({ seat: 5, n: 1 });
  expect([title(), detail()]).toEqual(['1 号灯还没亮', '听一遍，再换一盏']);
  // Tapping the box while it hangs there does nothing.
  tick(SUCK_MS);
  act(() => stage().onTapBulb(3));
  expect(stage().lights[5]).toBeNull();
  tick(WRONG_HANGS_MS + WRONG_HOME_MS);
  expect(stage().wrong).toBeNull();
  tick(3000);
  // (The first note is handed over on the next turn of the timers, 1 ms here.)
  const again = t + SUCK_MS + LISTEN_AGAIN_MS;
  const [a, b, c, d, e] = [0, 260, 660, 920, 1320];
  expect(at(from)).toEqual([`${t} play pickup`, `${t} play drop`, `${t + SUCK_MS} play adjust`, `${t + SUCK_MS + WRONG_HANGS_MS} play return`, `${again + a + 1} ring 1`, `${again + b} ring 3`, `${again + c} ring 1`, `${again + d} ring 3`, `${again + e} ring 1`]);
  expect(rec.solved).toEqual([]);
  expect(stage().ribbons).toEqual([]);
});

test('two misses at one socket bring the ribbons, three the hand, without a word', () => {
  open('ch8-n1');
  tick(4000);
  const from = mark();
  const miss = () => {
    drop(1, 5);
    tick(SUCK_MS + LISTEN_AGAIN_MS + 1);
  };
  miss();
  expect(stage().ribbons).toEqual([]);
  tick(3000);
  miss();
  expect(stage().ribbons).toEqual([0, 1, 2]);
  expect(title()).toBe('1、3 是一组，一组接一组');
  expect(stage().demo).toBeNull();
  tick(3000);
  miss();
  tick(3000);
  expect(title()).toBe('把 3 挂到这里');
  expect(stage().demo).toMatchObject({ n: 3, seat: 5 });
  expect(stage().bulbHop).toMatchObject({ n: 3 });
  expect(since(from).filter((l) => l.startsWith('say'))).toEqual([]);
});

test('asked for, help says its line, a step more each time', () => {
  open('ch8-n1');
  tick(4000);
  const from = mark();
  click('answer-feedback');
  expect(since(from)).toEqual(['say 跟着唱，下一盏是谁？']);
  tick(6000);
  expect(rings(from)).toBe('13131');
  click('answer-feedback');
  expect(stage().ribbons).toEqual([0, 1, 2]);
  tick(6000);
  click('answer-feedback');
  expect(stage().demo).toMatchObject({ n: 3, seat: 5 });
  expect(since(from).filter((l) => l.startsWith('say'))).toEqual(['say 跟着唱，下一盏是谁？', 'say 1、3 是一组，一组接一组', 'say 把 3 挂到这里']);
});

test('a tapped light flies to the socket that is up; a hung one sings; a tapped socket is up', () => {
  open('ch8-n1');
  tick(4000);
  act(() => stage().onTapBulb(3));
  tick(1);
  const home = boxHomes(stage().geometry, [1, 3]).find((h) => h.n === 3)!;
  expect(stage().lights[5]).toMatchObject({ n: 3, lit: true, from: { x: home.lamp.x, y: home.lamp.y } });
  // Full: a touch goes on once the string has begun to sing, not before.
  act(() => q('garland-skip')!.dispatchEvent(new Event('mousedown', { bubbles: true })));
  tick(2000);
  expect(stage().sing).not.toBeNull();
  tick(songMs('ch8-n1', 0) + 3500);
  expect(lit()).toBe('5252__');
  const from = mark();
  act(() => stage().onTapSeat(1));
  expect(since(from)).toEqual(['ring 2']);
  expect(stage().sing).toMatchObject({ seat: 1 });
  act(() => stage().onTapSeat(5));
  expect(stage().current).toBe(5);
  drop(2, 5);
  tick(SUCK_MS + RING_MOVES_MS);
  expect(stage().current).toBe(4);
});

test('a full string sings itself, a ribbon growing with every unit, then the next one comes in and this one hangs small above', () => {
  const rec = open('ch8-n1');
  tick(4000);
  const from = mark();
  fill('ch8-n1', 0);
  expect(title()).toBe('都亮啦！');
  tick(SUCK_MS + FULL_SING_MS + 210);
  expect(stage().ribbons).toEqual([0]);
  tick(songMs('ch8-n1', 0) - 210 - 1);
  expect(stage().ribbons).toEqual([0, 1, 2]);
  expect(rings(from)).toBe('3131313');
  expect(since(from)).not.toContain('play success');
  tick(NEXT_ROUND_MS + 2);
  expect(stage().strips).toEqual([[1, 3, 1, 3, 1, 3]]);
  expect(lit()).toBe('....__');
  expect(rec.solved).toEqual([]);
});

test('the last string is saved at once and the way on is there while it sings; paper and the success sound after', () => {
  const rec = open('ch8-n1');
  for (const k of [0, 1]) {
    tick(5000);
    fill('ch8-n1', k);
    tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n1', k) + NEXT_ROUND_MS + 1);
  }
  tick(5000);
  const from = mark();
  fill('ch8-n1', 2);
  expect(rec.solved).toEqual([puzzleOf('ch8-n1').initial]);
  expect(q('host-actions')).toBeNull();
  tick(SUCK_MS + FULL_SING_MS);
  expect(q('host-actions')).not.toBeNull();
  tick(songMs('ch8-n1', 2) - 1);
  expect(since(from)).not.toContain('play success');
  tick(1);
  expect(since(from).at(-1)).toBe('play success');
  // Finished, the box is a toy box: a light sings and hops, nothing hangs.
  const done = mark();
  act(() => stage().onTapBulb(1));
  expect(since(done)).toEqual(['ring 1']);
  expect(stage().onDropBulb(1, 100, 100)).toBe('rejected');
  click('again');
  expect(rec.replays).toBe(1);
});

test('a touch while a middle string sings goes to the next round at once, its sound cut', () => {
  open('ch8-n1');
  tick(4000);
  fill('ch8-n1', 0);
  tick(SUCK_MS + FULL_SING_MS + 450);
  const from = mark();
  click('prompt');
  expect(stage().strips).toHaveLength(1);
  tick(ROUND_SING_MS - 1);
  expect(since(from)).toEqual([]);
});

test('she taps fast: a double tap hangs one light, the next tap another; right after a drag a tap counts at once', () => {
  open('ch8-n5');
  tick(6000);
  // 1 3 3 1 3 3 | 1 3 3
  act(() => stage().onTapBulb(1));
  tick(TAP_AGAIN_MS - 50);
  act(() => stage().onTapBulb(1));
  expect(lit()).toBe('1331331__');
  expect(stage().wrong).toBeNull();
  tick(50);
  act(() => stage().onTapBulb(3));
  expect(lit()).toBe('13313313_');
  tick(TAP_AGAIN_MS);
  act(() => stage().onTapBulb(3));
  expect(lit()).toBe('133133133');
  tick(songMs('ch8-n5', 0) + 6000);
  drop(4, 6);
  act(() => stage().onTapBulb(4));
  expect(lit()).toBe('44244244_');
});

test.each([true, false])('two different lights tapped a moment apart both hang and ring; while a wrong one is up, no tap counts (audio clock: %s)', (clock) => {
  mockClock.on = clock;
  const all = rounds('ch8-n1');
  open('ch8-n1');
  tick(4000);
  fill('ch8-n1', 0);
  tick(songMs('ch8-n1', 0) + 6000);
  expect(all[1]!.gaps).toEqual([4, 5]);
  expect(lit()).toBe('5252__');
  const from = mark();
  act(() => stage().onTapBulb(5));
  tick(100);
  act(() => stage().onTapBulb(2));
  expect(lit()).toBe('525252');
  tick(FLY_MS);
  expect(since(from).filter((l) => l.startsWith('ring'))).toEqual(['ring 5', 'ring 2']);
  // The next round, its first light wrong: neither light answers until it is on its way home.
  tick(songMs('ch8-n1', 1) + 6000);
  const { answer, gaps, bulbs } = all[2]!;
  const right = answer[gaps[0]!]!;
  const before = lit();
  act(() => stage().onTapBulb(bulbs.find((n) => n !== right)!));
  tick(100);
  act(() => stage().onTapBulb(right));
  expect(lit()).toBe(before);
  tick(FLY_MS + WRONG_HANGS_MS - 100);
  act(() => stage().onTapBulb(right));
  expect(lit()).not.toBe(before);
});

test('a quick touch, let go before the web counts it as pressed in, goes on too; and only once', () => {
  const { rounds: all } = puzzleOf('ch8-n6').garland!;
  open('ch8-n6');
  tick(6000);
  fill('ch8-n6', 0);
  tick(SUCK_MS + FULL_SING_MS + 100);
  const skip = q('garland-skip')!;
  const touch = (type: string, touches: number) => {
    const at = { identifier: 1, pageX: 40, pageY: 400, clientX: 40, clientY: 400, target: skip, timeStamp: Date.now() };
    skip.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: touches === 0 ? [] : [at], targetTouches: touches === 0 ? [] : [at], changedTouches: [at] }));
  };
  act(() => touch('touchstart', 1));
  tick(20);
  act(() => touch('touchend', 0));
  tick(REHANG_MS + 20);
  expect(stage().roundKey).toMatch(/1$/);
  expect(stage().lights.map((l) => l?.n ?? 0)).toEqual(all[1]!.answer.map((n, i) => (all[1]!.gaps.includes(i) ? 0 : n)));
});

test('the wreath: its lights go out and new ones hang; round dots; the ring sings on into its first two', () => {
  open('ch8-n6', { boss: true });
  expect(since(0)).toEqual(['play boss-arrive', 'play look']);
  tick(5000);
  const from = mark();
  fill('ch8-n6', 0);
  tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n6', 0));
  expect(rings(from)).toBe('31313131313');
  tick(NEXT_ROUND_MS + 1);
  expect(lit()).toBe('........');
  tick(REHANG_MS);
  expect(stage().strips).toEqual([]);
  expect(container.querySelectorAll('[data-testid="round-dot-done"]')).toHaveLength(1);
  expect(stage().lights.filter((l) => l === null)).toHaveLength(3);
});

describe('the big tree', () => {
  test('its opening is its lights coming on (BossOpening)', () => {
    expect([bossOpeningOf(puzzleOf('ch8-n12'), { boss: true, entrance: false }), bossOpeningOf(puzzleOf('ch8-n1'), { boss: false, entrance: false })]).toEqual(['lights', null]);
  });

  const last = () => {
    const rec = open('ch8-n12', { boss: true });
    for (const k of [0, 1]) {
      tick(6000);
      fill('ch8-n12', k);
      tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n12', k) + NEXT_ROUND_MS + REHANG_MS + 1);
    }
    tick(6000);
    fill('ch8-n12', 2);
    return rec;
  };

  test('saved with the last light; the star waits in the box, goes up when touched: tree-lit, the light runs down, warm, breathing', () => {
    const rec = last();
    expect(rec.solved).toHaveLength(1);
    tick(SUCK_MS + FULL_SING_MS);
    expect(stage().star).toEqual({ at: 'box' });
    expect(q('host-actions')).not.toBeNull();
    expect([title(), detail()]).toEqual(['圣诞树亮啦！', '把星星放上树顶']);
    tick(500);
    const from = mark();
    act(() => stage().onStar({ x: 10, y: 20 }));
    expect(stage().star).toEqual({ at: 'top', from: { x: 10, y: 20 } });
    tick(420);
    expect(since(from)).toEqual(['play pickup', 'play tree-lit']);
    expect(stage().sweep).toBeGreaterThan(0);
    expect(stage().warm).toBe(false);
    tick(TREE_WARM_MS);
    expect(stage().warm).toBe(true);
    tick(TREE_BREATHES_MS - TREE_WARM_MS);
    expect(stage().breathing).toBe(true);
    tick(10000);
    expect(since(from).filter((l) => l !== 'play pickup')).toEqual(['play tree-lit']);
  });

  test('left alone, the star goes up by itself 4 s after the song', () => {
    last();
    tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n12', 2) + STAR_ALONE_MS - 1);
    expect(stage().star).toEqual({ at: 'box' });
    tick(1);
    expect(stage().star!.at).toBe('top');
  });

  test('opened again it is lit, warm and breathing, its star on top, and quiet', () => {
    open('ch8-n12', { boss: true, finished: true });
    tick(6000);
    expect(mockLog).toEqual([]);
    expect(stage().star).toEqual({ at: 'top', from: null });
    expect([stage().warm, stage().breathing]).toEqual([true, true]);
    expect(lit()).toBe('123123123123123');
    expect(q('host-actions')).not.toBeNull();
  });
});

describe('her own string', () => {
  const eight = [1, 3, 1, 3, 1, 3, 1, 3];
  const hangAll = (list: ReadonlyArray<number>) =>
    list.forEach((n, i) => {
      drop(n, i);
      tick(SUCK_MS + RING_MOVES_MS);
    });
  const read = (w: BenchState) => picturedGarland(w)!.map((b) => b.n);

  test('any light comes on; two hung bring the note button, which sings them with rests; eight are saved and sing twice', () => {
    const rec = open('ch8-n11');
    tick(1000);
    const from = mark();
    drop(4, 0);
    tick(SUCK_MS + RING_MOVES_MS);
    expect(q('garland-note')).toBeNull();
    drop(2, 2);
    tick(SUCK_MS + RING_MOVES_MS);
    expect(rings(from)).toBe('42');
    expect(stage().current).toBe(1);
    click('garland-note');
    tick(3 * GARLAND_SONG.whole.step);
    expect(rings(from)).toBe('4242');
    expect(stage().beat).toMatchObject({ seat: 1 });
    [1, 3, 4, 5, 6].forEach((seat) => {
      drop(1, seat);
      tick(SUCK_MS + RING_MOVES_MS);
    });
    expect(rec.solved).toEqual([]);
    const full = mark();
    drop(5, 7);
    expect(rec.solved.map(read)).toEqual([[4, 1, 2, 1, 1, 1, 1, 5]]);
    tick(SUCK_MS + FULL_SING_MS);
    expect(q('host-actions')).not.toBeNull();
    tick(8000);
    expect(rings(full)).toBe('54121111541211115');
    expect(stage().ribbons).toEqual([]);
    expect(since(full).at(-1)).toBe('play success');
  });

  test('a string that truly repeats gets its ribbons', () => {
    open('ch8-n11');
    tick(1000);
    hangAll(eight);
    tick(8000);
    expect(stage().ribbons).toEqual([0, 1, 2, 3]);
  });

  test('opened again it is hers to change: a swap saves the new string and sings it 800 ms later; one off is not saved', () => {
    const puzzle = puzzleOf('ch8-n11');
    const rec = open('ch8-n11', { finished: true, work: garlandWork(puzzle, [1, 2, 3, 4, 5, 4, 3, 2]) });
    tick(1000);
    expect(lit()).toBe('12345432');
    expect(q('host-actions')).not.toBeNull();
    const seats = seatsOf(stage().geometry, 8);
    const cell = stage().geometry.cell;
    const from = mark();
    const t = now();
    act(() => void stage().onDropLight(0, seats[4]!.cx - cell / 2, seats[4]!.y));
    expect(lit()).toBe('52341432');
    expect(rec.solved.map(read)).toEqual([[5, 2, 3, 4, 1, 4, 3, 2]]);
    tick(FREE_SING_MS + 1);
    expect(at(from).at(-1)).toBe(`${t + FREE_SING_MS + 1} ring 5`);
    // Out of the window: back to the box.
    act(() => void stage().onDropLight(2, stage().geometry.box.x, stage().geometry.box.y + stage().geometry.box.height - cell));
    expect(lit()).toBe('52_41432');
    expect(rec.solved).toHaveLength(1);
    expect(q('host-actions')).not.toBeNull();
    drop(5, 2);
    expect(rec.solved.map(read).at(-1)).toEqual([5, 2, 5, 4, 1, 4, 3, 2]);
    // Another light onto one that hangs takes its place.
    drop(1, 2);
    expect(rec.solved.map(read).at(-1)).toEqual([5, 2, 1, 4, 1, 4, 3, 2]);
  });
});

// The stage reports a drag as it happens: up, the drop, let go.
const drag = (move: () => unknown) => {
  act(() => stage().onLift(true));
  let result: unknown;
  act(() => {
    result = move();
    stage().onLift(false);
  });
  return result;
};
const count = (from: number, line: string) => since(from).filter((l) => l === line).length;

describe('the ending, touched while the last string sings', () => {
  const toEnd = (id: string, boss = false) => {
    const rec = open(id, { boss });
    const n = rounds(id).length - 1;
    for (let k = 0; k < n; k += 1) {
      tick(6000);
      fill(id, k);
      tick(SUCK_MS + FULL_SING_MS + songMs(id, k) + NEXT_ROUND_MS + REHANG_MS + 1);
    }
    tick(6000);
    return rec;
  };

  test('the last light dragged on does not cut its own song', () => {
    toEnd('ch8-n1');
    const { gaps, answer } = rounds('ch8-n1')[2]!;
    const from = mark();
    gaps.forEach((g) => {
      const s = seatsOf(stage().geometry, answer.length)[g]!;
      const n = answer[g]!;
      expect(drag(() => stage().onDropBulb(n, s.cx - stage().geometry.cell / 2, s.y))).toBe('moved');
      tick(g === gaps.at(-1) ? 0 : SUCK_MS + RING_MOVES_MS);
    });
    tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n1', 2) - 1);
    expect(count(from, 'play success')).toBe(0);
    tick(10000);
    expect(count(from, 'play success')).toBe(1);
  });

  test('a light of the box picked up and let go: the ending comes now, once', () => {
    toEnd('ch8-n1');
    fill('ch8-n1', 2);
    tick(SUCK_MS + FULL_SING_MS + 400);
    const from = mark();
    expect(drag(() => stage().onDropBulb(1, 100, 100))).toBe('rejected');
    expect(count(from, 'play success')).toBe(1);
    const { answer, unit } = rounds('ch8-n1')[2]!;
    expect(stage().ribbons).toHaveLength(Math.ceil(answer.length / unit.length));
    tick(10000);
    drag(() => stage().onDropBulb(1, 100, 100));
    expect(count(from, 'play success')).toBe(1);
    expect(rings(from)).toBe('');
  });

  test('her own string: a light lifted and put back, it sings once more to its end; with one off, not', () => {
    open('ch8-n11');
    tick(1000);
    [1, 3, 1, 3, 1, 3, 1, 3].forEach((n, i) => {
      drop(n, i);
      tick(SUCK_MS + RING_MOVES_MS);
    });
    tick(500);
    const { geometry } = stage();
    const seat = seatsOf(geometry, 8)[0]!;
    const out = mark();
    drag(() => stage().onDropLight(0, geometry.box.x, geometry.box.y + geometry.box.height - geometry.cell));
    tick(10000);
    expect([rings(out), count(out, 'play success')]).toEqual(['', 0]);
    drop(1, 0);
    tick(FREE_SING_MS + 400);
    const from = mark();
    expect(drag(() => stage().onDropLight(0, seat.cx - geometry.cell / 2, seat.y))).toBe('same');
    tick(FREE_SING_MS - 1);
    expect(rings(from)).toBe('');
    tick(10000);
    expect([rings(from), count(from, 'play success')]).toEqual(['13131313', 1]);
  });

  test('her own string sung, another light in it: the old ribbons go at once', () => {
    open('ch8-n11');
    tick(1000);
    [1, 3, 1, 3, 1, 3, 1, 3].forEach((n, i) => {
      drop(n, i);
      tick(SUCK_MS + RING_MOVES_MS);
    });
    tick(10000);
    expect(stage().ribbons).toEqual([0, 1, 2, 3]);
    drop(5, 7);
    expect(stage().ribbons).toEqual([]);
  });

  test('the star, touched with a shaking finger, stays in the box and still goes up by itself', () => {
    toEnd('ch8-n12', true);
    fill('ch8-n12', 2);
    tick(SUCK_MS + FULL_SING_MS + songMs('ch8-n12', 2) + 2000);
    expect(stage().star).toEqual({ at: 'box' });
    drag(() => undefined);
    tick(STAR_ALONE_MS - 1);
    expect(stage().star).toEqual({ at: 'box' });
    const from = mark();
    tick(1);
    expect(stage().star!.at).toBe('top');
    tick(6000);
    expect(count(from, 'play tree-lit')).toBe(1);
  });

  test('a hung light tapped before the star is in the box: it comes, and goes up by itself', () => {
    toEnd('ch8-n12', true);
    fill('ch8-n12', 2);
    tick(100);
    act(() => stage().onTapSeat(0));
    expect(stage().star?.at).not.toBe('top');
    tick(SUCK_MS + FULL_SING_MS);
    expect(stage().star).toEqual({ at: 'box' });
    tick(STAR_ALONE_MS);
    expect(stage().star!.at).toBe('top');
  });
});

test('with reduced motion a tapped light is there at once: its light and its note together', () => {
  mockReduced.on = true;
  open('ch8-n1');
  tick(4000);
  const from = mark();
  act(() => stage().onTapBulb(3));
  expect(stage().lights[5]).toMatchObject({ n: 3, lit: true, from: { ms: 0 } });
  tick(1);
  expect(rings(from)).toBe('3');
});

describe('leaving and coming back', () => {
  test('the menu stops the song, its notes and the hand; back, the round is hers with every light on', () => {
    open('ch8-n1');
    tick(OPEN_SING_MS + 300);
    const from = mark();
    click('menu');
    tick(20000);
    expect(since(from)).toEqual([]);
    expect(stage().demo).toBeNull();
    click('menu-close');
    tick(1);
    expect(lit()).toBe('13131_');
    expect(stage().current).toBe(5);
    tick(HAND_AFTER_MS.firstStop);
    expect(stage().demo).toMatchObject({ n: 3, seat: 5 });
  });

  test('the parents\' area on top in the middle of a full string: silent; back, the next round', () => {
    open('ch8-n1');
    tick(4000);
    fill('ch8-n1', 0);
    tick(SUCK_MS + FULL_SING_MS + 300);
    const from = mark();
    mockFocus.focused = false;
    draw();
    tick(10000);
    expect(since(from)).toEqual([]);
    mockFocus.focused = true;
    draw();
    tick(1);
    expect(stage().strips).toHaveLength(1);
  });

  test('gone while the last string is about to sing: saved already, and nothing sounds after', () => {
    const rec = open('ch8-n11');
    tick(1000);
    [1, 2, 3, 4, 5, 4, 3, 2].forEach((n, i) => {
      drop(n, i);
      tick(i < 7 ? SUCK_MS + RING_MOVES_MS : SUCK_MS);
    });
    act(() => root.unmount());
    const from = mark();
    tick(20000);
    expect(since(from)).toEqual([]);
    expect(rec.solved).toHaveLength(1);
    root = createRoot(container);
  });

  test('without an audio clock every note is rung on its own beat', () => {
    mockClock.on = false;
    open('ch8-n1');
    tick(4000);
    expect(rings(0)).toBe('13131');
    drop(3, 5);
    tick(SUCK_MS + FULL_SING_MS + 1000);
    expect(rings(0).startsWith('131313131')).toBe(true);
  });
});

test('the hand, once, only while nothing was touched', () => {
  open('ch8-n3');
  tick(OPEN_SING_MS + 8 * 260);
  tick(HAND_AFTER_MS.later - 1);
  expect(stage().demo).toBeNull();
  tick(1);
  expect(stage().demo).toMatchObject({ n: 4, seat: 3 });
  tick(20000);
  expect(stage().demo).toBeNull();
});

test('every light, socket and button has its name', () => {
  open('ch8-n1');
  tick(4000);
  expect(q('bulb-3')!.getAttribute('aria-label')).toBe('3 号灯');
  expect(q('socket-0')!.getAttribute('aria-label')).toBe('第 1 个灯座，1 号灯');
  expect(q('socket-5')!.getAttribute('aria-label')).toBe('第 6 个灯座，空的');
  expect(q('amber-hat')).not.toBeNull();
});
