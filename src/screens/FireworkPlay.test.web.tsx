/**
 * Fireworks Island (its PRD §3) in jsdom, on the real stops, with fake timers.
 * The stage is wrapped only to hand its props to the test, so a drop or a tap
 * is exactly what the gesture reports; the bells, the effects and the voice
 * are recorded in one log with the (fake) time they happened. A note rung for
 * a time ahead is logged when that time comes, unless it is taken back first,
 * as a real audio clock would play it.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BLOOM_MS, bloomHeads } from '../blocks-ui';
import { BAR_FLY_MS, BAR_HOME_MS, FLIGHT, OVER_MS, PAIR_AT_MS, PAIR_MS, SNAP_MS, stageInMs } from '../blocks-ui/FireworkStage';
import type { FireworkStageProps } from '../blocks-ui/FireworkStage';
import { rowTop } from '../blocks-ui/firework-layout';
import { CONTENT_VERSION, chapterId, fireworkWork, materialize, nodeId, picturedFirework } from '../content';
import type { BenchState } from '../core';
import { bossOpeningOf } from './BossOpening';
import { BLOOM_BELL_MS, COUNT_STEP_MS, FALL_MS, FUSE_AFTER_MS, FireworkPlay, HAND_AFTER_MS, LAMP_PAIR_MS, NEXT_IN_MS, OWN_STAYS_MS, SHOW_AFTER_MS, TAP_AGAIN_MS, TOLD_AT_MS, WAY_AT_MS, lampsAtMs } from './FireworkPlay';
import type { FireworkHost } from './FireworkPlay';

// Whole stops, frame by frame: more than the usual 5 s when the machine is busy.
jest.setTimeout(30000);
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
  play: (name: string, n?: number) => mockLog.push(`${Date.now() - mockStart.at} play ${name}${name === 'count' || name === 'counted' ? ` ${n}` : ''}`),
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
const mockStage: { current: FireworkStageProps | null } = { current: null };
jest.mock('../blocks-ui/FireworkStage', () => {
  const actual = jest.requireActual('../blocks-ui/FireworkStage');
  const { createElement: h } = jest.requireActual('react');
  return {
    ...actual,
    FireworkStage: (props: FireworkStageProps) => {
      mockStage.current = props;
      return h(actual.FireworkStage, props);
    },
  };
});
// The firework's own clock, as it is handed over: ms since it opened, under 0 before.
const mockBloom: { at: { get: () => number } | null } = { at: null };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement: h } = jest.requireActual('react');
  return {
    ...actual,
    Bloom: (props: { at: { get: () => number } }) => {
      mockBloom.at = props.at;
      return h(actual.Bloom, props);
    },
  };
});
// New Year's Eve's countdown and show have their own tests: here only what they are handed.
const mockShow: { current: { paused: boolean; helpTick: number; arrives: string } | null } = { current: null };
jest.mock('./NewYearShow', () => ({
  NewYearShow: (props: { paused: boolean; helpTick: number; arrives: string }) => {
    mockShow.current = props;
    return jest.requireActual('react').createElement('div', { 'data-testid': 'newyear-show' });
  },
}));

const puzzleOf = (id: string, attemptVariant = 0) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch9'), nodeId: nodeId(id), attemptVariant, seed: 1 });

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
  mockShow.current = null;
  mockBloom.at = null;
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

function open(id: string, over: Partial<FireworkHost> = {}, variant = 0): Recorded {
  const rec: Recorded = { solved: [], replays: 0 };
  const puzzle = puzzleOf(id, variant);
  const base = {
    finished: false,
    boss: false,
    work: null,
    bridgeLit: false,
    show: [],
    onReplay: () => {
      rec.replays += 1;
      return true;
    },
    restartable: false,
    next: () => ({ key: 'feedback.next' as never, params: {} }),
    actions: ({ solved, again }: { solved: boolean; again: { round: React.ReactNode } }) => (solved ? createElement(View, { testID: 'host-actions' }, again.round, createElement(Text, null, 'next')) : null),
    exit: { title: 'map', icon: 'map', testID: 'menu-map', onPress: () => undefined },
    ...over,
  };
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 375 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 812 });
  window.dispatchEvent(new Event('resize'));
  draw = () =>
    act(() => {
      // A new host object every time, as the level screen makes one.
      const host = { ...base, onSolved: (w: BenchState) => { rec.solved.push(w); } } as unknown as FireworkHost;
      root.render(
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
            <FireworkPlay puzzle={puzzle} lang="zh" host={host} />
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
const all = (id: string) => [...container.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
const click = (id: string) => act(() => q(id)!.click());
const stage = () => mockStage.current!;
const mark = () => mockLog.length;
const since = (from: number) => mockLog.slice(from).map((l) => l.slice(l.indexOf(' ') + 1));
const rings = (from: number) => since(from).filter((l) => l.startsWith('ring')).map((l) => l.slice(5)).join('');
const title = () => q('feedback-title')!.textContent;
const nOf = (bar: number) => stage().slots.find((s) => s.bar === bar)!.n;
const rowsNow = () => stage().rows.map((r) => r.map(nOf).join('+')).join(' | ');
const homeOf = (bar: number) => stage().slots.find((s) => s.bar === bar)!.at;
const tapBar = (bar: number) => act(() => stage().onTapBar(bar, homeOf(bar)));
// A bar let go right by the line, in a row; or somewhere else.
const drop = (bar: number, row: number) => {
  const { geometry: geo, count, side } = stage();
  const x = side === 'left' ? geo.edge.left - nOf(bar) * geo.cell : geo.edge.right;
  return letGo(bar, x, rowTop(geo, count, row));
};
const letGo = (bar: number, x: number, y: number) => {
  let result = '';
  act(() => {
    stage().onLift(bar, true);
    result = stage().onDropBar(bar, x, y);
    stage().onLift(bar, false);
  });
  return result;
};
const fuse = () => act(() => stage().onFuse());
// The bars by the numbers they carry: `[[3], [1, 1]]`, row by row.
const fill = (rows: ReadonlyArray<ReadonlyArray<number>>) => {
  const used = new Set<number>();
  rows.forEach((ns, row) =>
    ns.forEach((n) => {
      const s = stage().slots.find((x) => x.n === n && !used.has(x.bar))!;
      used.add(s.bar);
      expect(drop(s.bar, row)).toBe('moved');
    }),
  );
};
const ready = () => tick(SNAP_MS + FUSE_AFTER_MS);
const lightUp = (rows: ReadonlyArray<ReadonlyArray<number>>) => {
  fill(rows);
  ready();
  expect(stage().fuse).toBe(true);
  fuse();
};
// Answers with whole bars and pairs, round by round.
const ANSWERS: Readonly<Record<string, ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>>> = {
  'ch9-n1': [[[3]], [[2]], [[4]]],
  'ch9-n2': [[[1], [3]], [[2], [1]], [[3], [2]]],
  'ch9-n4': [[[2], [1], [2]], [[1], [3], [1]]],
  'ch9-n6': [[[2, 1]], [[2, 2]], [[2, 3]]],
  'ch9-n9': [[[1, 1], [3]], [[1], [2], [1, 1]]],
};
const toLast = (id: string) => {
  const list = ANSWERS[id]!;
  list.slice(0, -1).forEach((rows) => {
    lightUp(rows);
    tick(WAY_AT_MS);
    click('firework-next');
    tick(FALL_MS + 100);
  });
  return list.at(-1)!;
};

const realSize = (['offsetWidth', 'offsetHeight'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 375 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 532 });
});
afterAll(() => realSize.forEach(([k, d]) => Object.defineProperty(HTMLElement.prototype, k, d)));

describe('a bar goes to the line', () => {
  test('let go near a row: it snaps there in 120 ms and the line glows where they touch; as many: the pairs light with 1 to n, then the match comes up', () => {
    open('ch9-n1');
    expect(since(0)).toEqual(['play arrive', 'play look']);
    tick(stageInMs(1));
    const from = mark();
    expect(drop(0, 0)).toBe('moved');
    const t0 = now();
    expect(rowsNow()).toBe('3');
    expect(stage().trips[0]!.from!.ms).toBe(SNAP_MS);
    expect(stage().kiss).toMatchObject({ row: 0, ms: SNAP_MS });
    expect(stage().pairs).toMatchObject({ row: 0, n: 3, ms: SNAP_MS });
    expect(stage().closed).toEqual([]);
    tick(SNAP_MS + PAIR_AT_MS + 3 * PAIR_MS);
    expect(stage().closed).toEqual([0]);
    expect(mockLog.slice(from).filter((l) => l.includes('ring'))).toEqual([1, 2, 3].map((n, i) => `${t0 + SNAP_MS + PAIR_AT_MS + i * PAIR_MS} ring ${n}`));
    expect(stage().fuse).toBe(false);
    tick(FUSE_AFTER_MS);
    expect(stage().fuse).toBe(true);
    expect(title()).toBe('点火！');
    expect(since(from).filter((l) => l.startsWith('play'))).toEqual(['play pickup', 'play drop', 'play look']);
  });

  test('short: it stays, the missing places show, and the next bar goes beside it; no room: they swap', () => {
    open('ch9-n6');
    drop(0, 0);
    tick(400);
    expect(rowsNow()).toBe('1');
    expect(title()).toBe('还差 2 个');
    expect(all('ghost')).toHaveLength(2);
    expect(stage().hot).toBe(0);
    tapBar(1);
    expect(rowsNow()).toBe('1+2');
    tick(BAR_FLY_MS + FUSE_AFTER_MS);
    expect(stage().fuse).toBe(true);
    // Out of its row, by hand? A full row does not move; the swap is on the way there.
    act(() => root.unmount());
    root = createRoot(container);
    open('ch9-n1');
    drop(1, 0);
    tick(300);
    tapBar(0);
    expect(rowsNow()).toBe('3');
    expect(stage().trips[1]!.from!.ms).toBe(BAR_HOME_MS);
    expect(since(0)).not.toContain('say');
  });

  test('too long: it sits at the line with what is over sticking out, wobbles, and floats home by itself; nothing sounds like a mistake', () => {
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    click('firework-next');
    tick(1000);
    const from = mark();
    expect(drop(1, 0)).toBe('moved');
    expect(stage().over).toMatchObject({ bar: 1, row: 0, k: 2 });
    expect(q('bar-over')).not.toBeNull();
    expect(title()).toBe('多了 2 个');
    expect(rowsNow()).toBe('');
    tick(SNAP_MS + OVER_MS - 10);
    expect(stage().over).not.toBeNull();
    tick(20);
    expect(stage().over).toBeNull();
    expect(stage().trips[1]!.from!.ms).toBe(BAR_HOME_MS);
    expect(since(from)).toEqual(['play pickup', 'play drop', 'play adjust', 'play return']);
  });

  test('picked up while it wobbles: it does not jump out of her hand; it goes home when she lets go', () => {
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    click('firework-next');
    tick(1000);
    drop(1, 0);
    tick(300);
    const id = stage().trips[1]!.id;
    act(() => stage().onLift(1, true));
    tick(OVER_MS + 500);
    expect(stage().trips[1]!.id).toBe(id);
    act(() => stage().onLift(1, false));
    expect(stage().over).toBeNull();
  });

  test('picked up while it wobbles and put where it fits: straight there, it never goes home; put too long again, it wobbles its whole time again', () => {
    open('ch9-n2');
    tick(1000);
    drop(1, 0);
    tick(300);
    const from = mark();
    act(() => stage().onLift(1, true));
    tick(OVER_MS + 200);
    expect(drop(1, 1)).toBe('moved');
    expect(rowsNow()).toBe(' | 3');
    expect(since(from)).not.toContain('play return');
    act(() => root.unmount());
    root = createRoot(container);
    open('ch9-n2');
    tick(1000);
    drop(2, 0);
    act(() => stage().onLift(2, true));
    tick(OVER_MS + 500);
    expect(drop(2, 1)).toBe('moved');
    expect(stage().over).toMatchObject({ bar: 2, row: 1, k: 2 });
    tick(SNAP_MS + OVER_MS - 20);
    expect(stage().over).not.toBeNull();
    tick(40);
    expect(stage().over).toBeNull();
  });

  test('in the water, or nowhere: it goes back by itself; out of its row: back to the barge', () => {
    open('ch9-n6');
    const { geometry: geo } = stage();
    expect(letGo(0, 10, geo.barge.y + 10)).toBe('rejected');
    drop(0, 0);
    tick(300);
    expect(drop(0, 0)).toBe('same');
    expect(letGo(0, homeOf(0).x, homeOf(0).y)).toBe('moved');
    expect(rowsNow()).toBe('');
    expect(title()).toBe('对面放一样多的。');
  });

  test('a full row stands: nothing more goes in, its bars only count', () => {
    open('ch9-n2');
    drop(1, 1);
    tick(800);
    expect(rowsNow()).toBe(' | 3');
    expect(stage().hot).toBe(0);
    drop(0, 1);
    // Aimed at the full one, it goes to the row that is open.
    expect(['1 | 3', ' | 3']).toContain(rowsNow());
    expect(q('count-mine-1')).not.toBeNull();
  });

  test('a row she taps is the next one: the gold rail moves there, and a tapped bar flies there', () => {
    open('ch9-n2');
    expect(stage().hot).toBe(0);
    act(() => stage().onTapRow(1));
    expect(stage().hot).toBe(1);
    expect(all('rail-hot')).toHaveLength(1);
    tapBar(0);
    expect(rowsNow()).toBe(' | 1');
  });
});

describe('quick fingers (Christmas Island\'s four traps)', () => {
  test('two different bars tapped at once: both go; the same one twice: once', () => {
    open('ch9-n2');
    tick(1000);
    tapBar(0);
    tick(30);
    tapBar(1);
    expect(rowsNow()).toBe('1 | 3');
    tick(BAR_FLY_MS + FUSE_AFTER_MS);
    expect(stage().fuse).toBe(true);
    act(() => root.unmount());
    root = createRoot(container);
    open('ch9-n6');
    tapBar(0);
    tick(60);
    const id = stage().trips[0]!.id;
    tapBar(0);
    expect(stage().trips[0]!.id).toBe(id);
    expect(rowsNow()).toBe('1');
    tick(TAP_AGAIN_MS);
  });

  test('a second bar while a too-long one wobbles: taken, and the long one goes home at once', () => {
    open('ch9-n2');
    drop(1, 0);
    expect(stage().over).not.toBeNull();
    tick(200);
    tapBar(0);
    expect(stage().over).toBeNull();
    expect(rowsNow()).toBe('1 | ');
    tick(2000);
    expect(rowsNow()).toBe('1 | ');
  });

  test('the last match finishes the stop at the press; drawing the screen again takes no bell and no step back', () => {
    const rec = open('ch9-n1');
    const last = toLast('ch9-n1');
    fill(last);
    ready();
    const from = mark();
    fuse();
    expect(rec.solved).toHaveLength(1);
    const t0 = now();
    // The level screen draws again with a new host, right away and later.
    draw();
    tick(300);
    draw();
    tick(FLIGHT.open);
    draw();
    tick(1500);
    expect(rings(from)).toBe('44');
    expect(mockLog.slice(from).filter((l) => l.includes('ring'))).toEqual([0, 1].map((i) => `${t0 + FLIGHT.open + i * BLOOM_BELL_MS} ring 4`));
    expect(since(from)).toContain('play success');
    expect(q('host-actions')).not.toBeNull();
  });

  test('touches all over while the firework flies and opens: the number, the bells, the success and the way on still come', () => {
    open('ch9-n1');
    fill(toLast('ch9-n1'));
    ready();
    const from = mark();
    fuse();
    for (let i = 0; i < 24; i += 1) {
      tick(60);
      act(() => {
        stage().onTapBar(0, homeOf(0));
        stage().onTapSky(20 + i * 12, 200);
        stage().onLift(0, true);
        stage().onLift(0, false);
        stage().onTapRow(0);
        stage().onFuse();
      });
    }
    tick(1000);
    expect(rings(from)).toBe('44');
    expect(since(from).filter((l) => l === 'play success')).toHaveLength(1);
    expect(since(from).filter((l) => l === 'play whoosh')).toHaveLength(1);
    expect(q('cloud-total')!.textContent).toBe('8');
    expect(q('host-actions')).not.toBeNull();
  });

  test('a finger that only fidgets does not lose the hand: it comes after the last touch', () => {
    open('ch9-n1');
    const wait = stageInMs(1) + HAND_AFTER_MS.firstStop;
    tick(wait - 200);
    act(() => stage().onLift(1, true));
    letGo(1, 10, stage().geometry.barge.y);
    tick(300);
    expect(stage().demo).toBeNull();
    act(() => stage().onTapCell('left', 0, 0));
    tick(HAND_AFTER_MS.firstStop - 50);
    expect(stage().demo).toBeNull();
    tick(100);
    expect(stage().demo).toMatchObject({ kind: 'bar', bar: 0, row: 0 });
    // Once a visit.
    act(() => stage().onTapRow(0));
    expect(stage().demo).toBeNull();
    tick(30000);
    expect(stage().demo).toBeNull();
  });

  test('a first bar tapped, not dragged, and then a long think: she has shown she can, so no hand comes', () => {
    open('ch9-n1');
    tick(stageInMs(1));
    tapBar(1);
    expect(rowsNow()).toBe('1');
    // Looked at all the way: the hand goes by itself again.
    for (let t = 0; t < 2 * HAND_AFTER_MS.later; t += 250) {
      tick(250);
      expect(stage().demo).toBeNull();
    }
  });

  test('a match nobody presses never lights itself; the hand presses it once', () => {
    const rec = open('ch9-n1');
    fill([[3]]);
    ready();
    tick(HAND_AFTER_MS.fuse - 50);
    expect(stage().demo).toBeNull();
    tick(100);
    expect(stage().demo).toMatchObject({ kind: 'fuse' });
    tick(20000);
    expect(stage().demo).toBeNull();
    expect(stage().flying).toBe(false);
    expect(rec.solved).toHaveLength(0);
  });
});

describe('the match and the firework', () => {
  test('the press: every row rings twice as it opens, the cloud says 2n, the way on comes, and it waits for her', () => {
    open('ch9-n2');
    lightUp([[1], [3]]);
    const t0 = now();
    const from = mark();
    expect(stage().flying).toBe(true);
    expect(q('spark')).not.toBeNull();
    expect(q('cloud-total')).toBeNull();
    tick(TOLD_AT_MS);
    expect(q('cloud-total')!.textContent).toBe('8');
    expect(title()).toBe('4 和 4 是 8');
    expect(q('firework-next')).toBeNull();
    tick(WAY_AT_MS - TOLD_AT_MS);
    expect(q('firework-next')).not.toBeNull();
    expect(mockLog.slice(from).filter((l) => l.includes('ring'))).toEqual([1, 1, 3, 3].map((n, i) => `${t0 + FLIGHT.open + i * BLOOM_BELL_MS} ring ${n}`));
    tick(15000);
    expect(q('bloom')).not.toBeNull();
    expect(stage().roundKey.startsWith('0-')).toBe(true);
    click('firework-next');
    tick(NEXT_IN_MS);
    expect(stage().roundKey.startsWith('1-')).toBe(true);
    expect(stage().goal).toEqual([2, 1]);
    tick(FALL_MS);
    expect(q('bloom')).toBeNull();
    expect(all('round-mini-done')).toHaveLength(1);
  });

  test('going on: the number, the card and the round\'s small firework stay while it falls, and never blink back to the match', () => {
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    click('firework-next');
    for (let t = 0; t < NEXT_IN_MS - 20; t += 20) {
      expect([title(), q('cloud-total')?.textContent, all('round-mini-done').length]).toEqual(['3 和 3 是 6', '6', 1]);
      tick(20);
    }
    tick(40);
    expect([title(), q('cloud-total'), all('round-mini-done').length]).toEqual(['对面放一样多的。', null, 1]);
  });

  test('going on to the countdown: the same, until it is there', () => {
    open('ch9-n9', { boss: true });
    tick(3000);
    lightUp(toLast('ch9-n9'));
    tick(WAY_AT_MS);
    click('firework-next');
    for (let t = 0; t < SHOW_AFTER_MS - 20; t += 40) {
      expect([title(), q('cloud-total')?.textContent, all('round-mini-done').length]).toEqual(['5 和 5 是 10', '10', 2]);
      tick(40);
    }
  });

  test('the sparks count one by one, each once; the last says n and n; and again from one', () => {
    open('ch9-n2');
    lightUp([[1], [3]]);
    tick(FLIGHT.open + BLOOM_MS);
    const { geometry: geo } = stage();
    const heads = bloomHeads([[1], [3]], geo.bloom.r);
    expect(heads).toHaveLength(8);
    const from = mark();
    const touch = (i: number) => act(() => stage().onTapSky(geo.bloom.x + heads[i]!.x, geo.bloom.y + heads[i]!.y));
    touch(0);
    touch(0);
    expect(since(from)).toEqual(['play count 1', 'say 一']);
    heads.slice(1).forEach((_, i) => touch(i + 1));
    expect(since(from).slice(-3)).toEqual(['play counted 8', 'say 八', 'say 4 和 4 是 8']);
    touch(3);
    expect(since(from).slice(-2)).toEqual(['play count 1', 'say 一']);
    // Empty sky: nothing.
    const quiet = mark();
    act(() => stage().onTapSky(2, 2));
    expect(since(quiet)).toEqual([]);
  });

  test('the bridge: its lamps run up once as the boss arrives, then come on for good behind the last firework, with 1 to 5', () => {
    const rec = open('ch9-n4', { boss: true });
    expect(since(0)).toEqual(['play boss-arrive', 'play look']);
    tick(1300);
    expect(all('lamp-on')).toHaveLength(10);
    tick(1000);
    expect(all('lamp-on')).toHaveLength(0);
    fill(toLast('ch9-n4'));
    ready();
    const from = mark();
    fuse();
    expect(rec.solved).toHaveLength(1);
    tick(lampsAtMs(FLIGHT.open) - 10);
    expect(all('lamp-on')).toHaveLength(0);
    expect(q('host-actions')).toBeNull();
    tick(5 * LAMP_PAIR_MS + 300);
    expect(all('lamp-on')).toHaveLength(10);
    expect(rings(from)).toBe('11331112345');
    expect(since(from).at(-1)).toBe('play fanfare');
    expect(title()).toBe('大桥亮灯啦！');
    expect(q('host-actions')).not.toBeNull();
  });

  test('the bridge stays lit on the stops after it', () => {
    open('ch9-n6', { bridgeLit: true });
    expect(all('lamp-on')).toHaveLength(10);
  });

  test('New Year\'s Eve: finished with the second match; the countdown comes when she goes on; Amber and the menu are over it', () => {
    const rec = open('ch9-n9', { boss: true });
    tick(3000);
    fill(toLast('ch9-n9'));
    ready();
    const from = mark();
    fuse();
    expect(rec.solved).toHaveLength(1);
    tick(4000);
    expect(since(from)).not.toContain('play success');
    expect(q('host-actions')).toBeNull();
    click('firework-next');
    tick(SHOW_AFTER_MS - 20);
    expect(q('newyear-show')).toBeNull();
    tick(40);
    expect(mockShow.current).toMatchObject({ paused: false, arrives: 'from-rounds', helpTick: 0 });
    click('show-amber');
    expect(mockShow.current!.helpTick).toBe(1);
    click('menu');
    expect(mockShow.current!.paused).toBe(true);
    click('menu-help');
    expect(mockShow.current).toMatchObject({ paused: false, helpTick: 2 });
  });
});

describe('her own firework', () => {
  test('one bar is enough: the match comes up; lit, it is saved, stays a while, and her bars are back to be changed and lit again', () => {
    const rec = open('ch9-n3');
    expect(stage().goal).toBeNull();
    const from = mark();
    drop(3, 0);
    tick(SNAP_MS + 100);
    expect(rings(from)).toBe('4');
    expect(stage().fuse).toBe(true);
    expect(q('mirror-0')).not.toBeNull();
    drop(0, 0);
    drop(1, 2);
    tick(300);
    expect(rowsNow()).toBe('4+1 |  | 2');
    fuse();
    expect(picturedFirework(rec.solved[0]!)!.rows).toEqual([[4, 1], [], [2]]);
    tick(WAY_AT_MS);
    expect(title()).toBe('这是你设计的！');
    expect(q('host-actions')).not.toBeNull();
    tick(FLIGHT.open + BLOOM_MS + OWN_STAYS_MS - WAY_AT_MS - 20);
    expect(stage().flying).toBe(true);
    tick(40);
    expect(stage().flying).toBe(false);
    expect(rowsNow()).toBe('4+1 |  | 2');
    expect(stage().fuse).toBe(true);
    expect(q('host-actions')).not.toBeNull();
    // Every bar still moves: out of the first row, a new one in, lit again.
    expect(drop(0, 1)).toBe('moved');
    tick(400);
    fuse();
    expect(rec.solved).toHaveLength(2);
    expect(picturedFirework(rec.solved[1]!)!.rows).toEqual([[4], [1], [2]]);
  });

  test('a spark she counts keeps it up longer', () => {
    open('ch9-n3');
    drop(1, 0);
    tick(400);
    fuse();
    tick(FLIGHT.open + BLOOM_MS + OWN_STAYS_MS - 100);
    const { geometry: geo } = stage();
    const head = bloomHeads([[2]], geo.bloom.r)[0]!;
    act(() => stage().onTapSky(geo.bloom.x + head.x, geo.bloom.y + head.y));
    tick(OWN_STAYS_MS - 50);
    expect(stage().flying).toBe(true);
    tick(100);
    expect(stage().flying).toBe(false);
  });

  test('the last bar taken out: the match goes; more than five in a row never', () => {
    open('ch9-n3');
    drop(4, 0);
    tick(400);
    expect(stage().fuse).toBe(true);
    // A 5 fills its row: the next goes to another.
    drop(0, 0);
    expect(rowsNow()).toBe('5 | 1 | ');
    letGo(4, homeOf(4).x, homeOf(4).y);
    letGo(0, homeOf(0).x, homeOf(0).y);
    expect(stage().fuse).toBe(false);
  });

  test('opened again: as she last lit it, the match up, the way on out', () => {
    const puzzle = puzzleOf('ch9-n7');
    open('ch9-n7', { finished: true, work: fireworkWork(puzzle, [[0], [2, 3], []]) });
    expect(rowsNow()).toBe('5 | 2+2 | ');
    expect(stage().fuse).toBe(true);
    expect(q('host-actions')).not.toBeNull();
    expect(since(0)).toEqual([]);
  });
});

describe('help, leaving and coming back', () => {
  test('help: the lit row counts itself, then its places show, then the hand brings a bar', () => {
    open('ch9-n1');
    tick(1000);
    const from = mark();
    click('feedback-speaker');
    expect(since(from)).toEqual(['say 对面放一样多的。', 'say 这一排是 3']);
    tick(3 * COUNT_STEP_MS);
    expect(since(from).slice(2)).toEqual(['play count 1', 'play count 2', 'play count 3']);
    expect(stage().counts.size).toBe(3);
    click('feedback-speaker');
    expect(all('ghost')).toHaveLength(3);
    click('feedback-speaker');
    expect(since(from).at(-1)).toBe('say 把 3 放到对面');
    expect(stage().demo).toMatchObject({ kind: 'bar', bar: 0, row: 0 });
  });

  test('the menu while the last firework flies: quiet at once; back: it is open, told, the way on out', () => {
    const rec = open('ch9-n1');
    fill(toLast('ch9-n1'));
    ready();
    fuse();
    tick(200);
    click('menu');
    const from = mark();
    tick(5000);
    expect(since(from)).toEqual([]);
    click('menu-close');
    tick(10);
    expect(rec.solved).toHaveLength(1);
    expect(q('cloud-total')!.textContent).toBe('8');
    expect(q('host-actions')).not.toBeNull();
  });

  // PRD §3.7: nothing bright comes in under 250 ms.
  describe.each([
    ['the menu', () => click('menu'), () => click('menu-close')],
    [
      'another page',
      () => {
        mockFocus.focused = false;
        draw();
      },
      () => {
        mockFocus.focused = true;
        draw();
      },
    ],
  ] as const)('%s over a firework that is not open yet', (_, away, back) => {
    test.each([
      ['before it opens', 270],
      ['as it opens', FLIGHT.open + 100],
    ])('%s: it waits, then opens from where it was, never all at once', (_when, ms) => {
      open('ch9-n1');
      lightUp([[3]]);
      tick(ms);
      away();
      const left = mockBloom.at!.get();
      expect(left).toBeLessThan(200);
      tick(5000);
      back();
      tick(20);
      expect(mockBloom.at!.get()).toBeLessThan(Math.max(0, left) + 60);
      tick(200);
      expect(mockBloom.at!.get()).toBeGreaterThan(150);
      expect(mockBloom.at!.get()).toBeLessThan(Math.max(0, left) + 260);
      tick(BLOOM_MS);
      expect(mockBloom.at!.get()).toBe(BLOOM_MS);
      expect(q('cloud-total')!.textContent).toBe('6');
      expect(q('firework-next')).not.toBeNull();
    });
  });

  test('the menu over her own firework before it opens: it still stays its whole time once open', () => {
    open('ch9-n3');
    drop(1, 0);
    tick(400);
    fuse();
    tick(200);
    click('menu');
    tick(2000);
    click('menu-close');
    tick(BLOOM_MS + OWN_STAYS_MS - 60);
    expect(stage().flying).toBe(true);
    tick(150);
    expect(stage().flying).toBe(false);
  });

  test('the menu with a bar on its way and the match due: back, the row is full and the match is up', () => {
    open('ch9-n1');
    drop(0, 0);
    click('menu');
    tick(3000);
    expect(stage().fuse).toBe(false);
    click('menu-close');
    tick(10);
    expect(stage().fuse).toBe(true);
    expect(stage().closed).toEqual([0]);
  });

  test('the menu between two rounds: back, the next round is there', () => {
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    click('firework-next');
    tick(100);
    click('menu');
    tick(3000);
    click('menu-close');
    tick(10);
    expect(stage().goal).toEqual([2]);
    expect(q('bloom')).toBeNull();
  });

  test('the menu opened and shut within the change of rounds: the row before does not glow on the new one', () => {
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    // What is left of the last row put right, still there until the round goes.
    expect([stage().kiss?.row, stage().pairs?.n]).toEqual([0, 3]);
    click('firework-next');
    tick(60);
    click('menu');
    tick(60);
    click('menu-close');
    tick(10);
    expect(stage().goal).toEqual([2]);
    expect([stage().kiss, stage().pairs]).toEqual([null, null]);
  });

  test('a finished stop opens on its last firework, open and quiet, the way on out; "again" starts over', () => {
    const rec = open('ch9-n1', { finished: true });
    expect(q('cloud-total')!.textContent).toBe('8');
    expect(q('host-actions')).not.toBeNull();
    tick(20000);
    expect(since(0)).toEqual([]);
    click('again');
    expect(rec.replays).toBe(1);
  });

  test('New Year\'s Eve finished opens on its countdown', () => {
    open('ch9-n9', { finished: true, boss: true });
    expect(mockShow.current).toMatchObject({ arrives: 'at-once', paused: false });
  });

  test('reduced motion: nothing flies, everything is told', () => {
    mockReduced.on = true;
    const rec = open('ch9-n1');
    fill(toLast('ch9-n1'));
    expect(stage().trips[2 - 1]?.from?.ms ?? 0).toBe(0);
    tick(FUSE_AFTER_MS + 50);
    fuse();
    tick(2500);
    expect(rec.solved).toHaveLength(1);
    expect(q('cloud-total')!.textContent).toBe('8');
    expect(q('host-actions')).not.toBeNull();
  });

  test('no audio clock (sound off, an old phone): everything still happens', () => {
    mockClock.on = false;
    open('ch9-n1');
    lightUp([[3]]);
    tick(WAY_AT_MS);
    expect(q('firework-next')).not.toBeNull();
  });
});

test('nothing is said that she did not ask for', () => {
  open('ch9-n1');
  drop(1, 0);
  tick(500);
  drop(0, 0);
  ready();
  fuse();
  tick(20000);
  expect(since(0).filter((l) => l.startsWith('say'))).toEqual([]);
});

test('the bosses open with the night: BossOpening leaves them to this screen', () => {
  expect(bossOpeningOf(puzzleOf('ch9-n4'), { boss: true, entrance: false })).toBe('night');
  expect(bossOpeningOf(puzzleOf('ch9-n9'), { boss: true, entrance: false })).toBe('night');
  expect(bossOpeningOf(puzzleOf('ch9-n6'), { boss: false, entrance: false })).toBeNull();
});
