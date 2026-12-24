/**
 * The level screen on Christmas Island's lights (its PRD §3, §8): it hands the
 * stop to GarlandPlay with Amber's hat on, saves the string with the last
 * light, keeps the free stop's own string (each swap too) and "play again"
 * deals new numbers. The real progress provider and storage; the stage wrapped
 * only to hang a light; sounds and voice silent.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { seatsOf } from '../blocks-ui';
import type { GarlandStageProps } from '../blocks-ui';
import { CHAPTERS, materialize, nodeId, picturedGarland } from '../content';
import { STORAGE_KEY, createInitialState, deserialize, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState, ProgressStorage } from '../progress';
import { LevelScreen } from './LevelScreen';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
jest.mock('./sound', () => ({ play: () => undefined, strike: () => () => undefined, ring: () => () => undefined, warmBells: () => undefined, audioNow: () => null, setSoundMuted: () => undefined, sfx: { isMuted: () => false }, piano: { isMuted: () => false } }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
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

let container: HTMLDivElement;
let root: Root;

const realSize = (['offsetWidth', 'offsetHeight'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 375 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 532 });
});
afterAll(() => realSize.forEach(([k, d]) => Object.defineProperty(HTMLElement.prototype, k, d)));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: 1 });
  mockStage.current = null;
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 375 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 812 });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

// Number Island finished, and a parent started play on `id`.
function startedOn(id: string): ProgressState {
  let s = createInitialState(3);
  for (const node of CHAPTERS.find((c) => c.id === 'ch1')!.nodes) {
    const e = reduce(s, { type: 'enter', nodeId: node.id });
    const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: node.id, verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return { ...s, current: nodeId(id) };
}

const wait = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
};

async function open(storage: ProgressStorage, id: string) {
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <ProgressProvider storage={storage}>
            <LevelScreen nodeId={id} />
          </ProgressProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
  for (let i = 0; i < 4; i += 1) {
    await wait(1);
  }
}

async function leave() {
  act(() => root.unmount());
  root = createRoot(container);
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const saved = async (storage: ProgressStorage) => deserialize((await storage.getItem(STORAGE_KEY))!)!;
const shown = () => mockStage.current!.lights.map((l) => l?.n ?? null);
async function hang(n: number, seat: number) {
  const { geometry, lights } = mockStage.current!;
  const s = seatsOf(geometry, lights.length)[seat]!;
  await act(async () => {
    mockStage.current!.onLift(true);
    expect(mockStage.current!.onDropBulb(n, s.cx - geometry.cell / 2, s.hang === 'middle' ? s.y - geometry.cell / 2 : s.y)).toBe('moved');
  });
  await wait(500);
}

test('a lights stop is GarlandPlay, Amber in her hat; its last light saves the string; opened again it is finished; "play again" deals other numbers', async () => {
  const id = nodeId('ch8-n1');
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(startedOn('ch8-n1')) });
  await open(storage, 'ch8-n1');
  expect(q('garland-play')).not.toBeNull();
  expect(q('amber-hat')).not.toBeNull();
  const { rounds } = materialize((await saved(storage)).nodes.get(id)!.ref).garland!;
  for (const r of rounds) {
    await wait(6000);
    for (const g of r.gaps) {
      await hang(r.answer[g]!, g);
    }
  }
  const last = rounds[rounds.length - 1]!.answer;
  const done = await saved(storage);
  expect(done.completedNodeIds.has(id)).toBe(true);
  expect(picturedGarland(done.album.get(id)!)!.map((b) => b.n)).toEqual(last);
  await leave();
  await open(storage, 'ch8-n1');
  expect(q('next')).not.toBeNull();
  expect(shown()).toEqual(last);
  await act(async () => q('again')!.click());
  await wait(1);
  const again = materialize((await saved(storage)).nodes.get(id)!.ref).garland!.rounds;
  expect(again.map((r) => r.bulbs)).not.toEqual(rounds.map((r) => r.bulbs));
  expect(shown().filter((n) => n === null)).toHaveLength(again[0]!.gaps.length);
  // Not solved again yet: the way on is home, as on every finished stop played again.
  expect(q('next')?.textContent).toBe('回地图');
});

test('her own string is saved when it is full and with every swap; it is there when she comes back; "play again" starts it empty', async () => {
  const id = nodeId('ch8-n11');
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(startedOn('ch8-n11')) });
  await open(storage, 'ch8-n11');
  const mine = [5, 1, 2, 5, 1, 2, 4, 3];
  for (const [i, n] of mine.slice(0, 7).entries()) {
    await hang(n, i);
  }
  expect((await saved(storage)).completedNodeIds.has(id)).toBe(false);
  await hang(3, 7);
  const kept = async () => picturedGarland((await saved(storage)).album.get(id)!)!.map((b) => b.n);
  expect(await kept()).toEqual(mine);
  await hang(4, 0);
  expect(await kept()).toEqual([4, ...mine.slice(1)]);
  await leave();
  await open(storage, 'ch8-n11');
  expect(shown()).toEqual([4, ...mine.slice(1)]);
  await act(async () => q('again')!.click());
  await wait(1);
  expect(shown()).toEqual(mine.map(() => null));
});
