/**
 * The level screen on Fireworks Island (its PRD §3, §8): it hands the stop to
 * FireworkPlay, saves with the last match, keeps the free stops' own firework
 * (each new one too), opens finished stops as they should, and "play again"
 * deals new numbers. The real progress provider and storage; the stage wrapped
 * only to put a bar down; sounds and voice silent.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { FireworkStageProps } from '../blocks-ui/FireworkStage';
import { rowTop } from '../blocks-ui/firework-layout';
import { CHAPTERS, chapterId, materialize, nextMove, nodeId, picturedFirework } from '../content';
import { STORAGE_KEY, createInitialState, deserialize, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState, ProgressStorage } from '../progress';
import { LevelScreen } from './LevelScreen';
import { ProgressProvider } from './progress-store';

// Whole stops, frame by frame: more than the usual 5 s when the machine is busy.
jest.setTimeout(30000);
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
jest.mock('./sound', () => ({ play: () => undefined, strike: () => () => undefined, ring: () => () => undefined, warmBells: () => undefined, audioNow: () => null, setSoundMuted: () => undefined, sfx: { isMuted: () => false }, piano: { isMuted: () => false } }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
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
const mockShow: { current: { arrives: string; show: ReadonlyArray<unknown> } | null } = { current: null };
jest.mock('./NewYearShow', () => ({
  NewYearShow: (props: { arrives: string; show: ReadonlyArray<unknown> }) => {
    mockShow.current = props;
    return null;
  },
}));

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
  mockShow.current = null;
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
const click = async (id: string) => {
  await act(async () => q(id)!.click());
  await wait(1);
};
const saved = async (storage: ProgressStorage) => deserialize((await storage.getItem(STORAGE_KEY))!)!;
const stage = () => mockStage.current!;
const nOf = (bar: number) => stage().slots.find((s) => s.bar === bar)!.n;
async function put(bar: number, row: number) {
  const { geometry: geo, count, side } = stage();
  const x = side === 'left' ? geo.edge.left - nOf(bar) * geo.cell : geo.edge.right;
  await act(async () => {
    expect(stage().onDropBar(bar, x, rowTop(geo, count, row))).toBe('moved');
  });
  await wait(700);
}
// The shortest way through a round, then the match.
async function solveRound() {
  for (let moves = 0; moves < 9; moves += 1) {
    const { goal, rows, slots } = stage();
    const left = slots.map((s) => s.bar).filter((bar) => !rows.flat().includes(bar));
    const move = nextMove(goal!, { rows: rows.map((r) => r.map(nOf)), tray: left.map(nOf) });
    if (move === null) {
      break;
    }
    await put(left[move.bar]!, move.row);
  }
  await wait(700);
  await light();
}
async function light() {
  expect(stage().fuse).toBe(true);
  await act(async () => stage().onFuse());
  await wait(1200);
}
const rounds = (id: string) => materialize({ contentVersion: 15, chapterId: chapterId('ch9'), nodeId: nodeId(id), attemptVariant: 0, seed: 3 }).firework!.rounds.length;

test('a round stop: solved round by round, saved with the last match; opened again on its last firework; "again" deals new numbers', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(startedOn('ch9-n1')) });
  await open(storage, 'ch9-n1');
  expect(q('firework-play')).not.toBeNull();
  const first = stage().goal;
  for (let k = 0; k < rounds('ch9-n1'); k += 1) {
    expect((await saved(storage)).completedNodeIds.has(nodeId('ch9-n1'))).toBe(false);
    await solveRound();
    if (k < rounds('ch9-n1') - 1) {
      await click('firework-next');
      await wait(1000);
    }
  }
  const state = await saved(storage);
  expect(state.completedNodeIds.has(nodeId('ch9-n1'))).toBe(true);
  expect(picturedFirework(state.album.get(nodeId('ch9-n1'))!)!.rows).toEqual([[4]]);
  await wait(2000);
  expect(q('next')).not.toBeNull();
  await leave();
  await open(storage, 'ch9-n1');
  expect(q('cloud-total')!.textContent).toBe('8');
  expect(q('next')).not.toBeNull();
  await click('again');
  await wait(50);
  expect(q('cloud-total')).toBeNull();
  // The other side is lit now, or other numbers.
  expect([JSON.stringify(stage().goal), stage().side]).not.toEqual([JSON.stringify(first), 'right']);
});

test('her own: saved with the first match, and every new one after it; opened again as she last lit it', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(startedOn('ch9-n3')) });
  await open(storage, 'ch9-n3');
  await put(4, 0);
  await light();
  expect(picturedFirework((await saved(storage)).album.get(nodeId('ch9-n3'))!)!.rows).toEqual([[5], [], []]);
  await wait(6000);
  await put(1, 1);
  await light();
  expect(picturedFirework((await saved(storage)).album.get(nodeId('ch9-n3'))!)!.rows).toEqual([[5], [2], []]);
  await leave();
  await open(storage, 'ch9-n3');
  expect(stage().rows.map((r) => r.map(nOf))).toEqual([[5], [2], []]);
  expect(stage().fuse).toBe(true);
  expect(q('next')).not.toBeNull();
});

test('New Year\'s Eve: finished with the second match; finished, it opens on the countdown with eight fireworks', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(startedOn('ch9-n9')) });
  await open(storage, 'ch9-n9');
  await wait(3000);
  await solveRound();
  await click('firework-next');
  await wait(1000);
  await solveRound();
  expect((await saved(storage)).completedNodeIds.has(nodeId('ch9-n9'))).toBe(true);
  await click('firework-next');
  await wait(1000);
  expect(mockShow.current).toMatchObject({ arrives: 'from-rounds' });
  await leave();
  mockShow.current = null;
  await open(storage, 'ch9-n9');
  expect(mockShow.current).toMatchObject({ arrives: 'at-once' });
  expect(mockShow.current!.show).toHaveLength(8);
});
