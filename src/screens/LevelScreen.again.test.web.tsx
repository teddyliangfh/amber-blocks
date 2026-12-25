/**
 * "Play again" beside the way on (Phase 30, replay-2): always the round arrow,
 * for a child who cannot read the words; on a stop opened already finished it
 * is the main button (orange, breathing, bigger) and the way on is the quiet
 * one, until the stop is done again on this visit. The real screens, progress
 * provider and storage, one stop of each play; only the block stage is a probe.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { StageProps } from '../blocks-ui';
import { CHAPTERS, materialize, nodeId } from '../content';
import { apply } from '../core';
import type { BenchState, Command } from '../core';
import { STORAGE_KEY, createInitialState, mapOrder, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState } from '../progress';
import { LevelScreen, REPLAY_FIRST, SOLVE_SETTLE_MS } from './LevelScreen';
import type { PlayActionParts } from './LevelScreen';
import { ProgressProvider } from './progress-store';

jest.setTimeout(30000);
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
jest.mock('./sound', () => ({ play: () => undefined, strike: () => () => undefined, ring: () => () => undefined, warmBells: () => undefined, warmPiano: () => undefined, audioNow: () => null, setSoundMuted: () => undefined, sfx: { isMuted: () => false }, piano: { isMuted: () => false, subscribe: () => () => undefined } }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
const mockStage: { current: StageProps | null } = { current: null };
// The breathing shows as a z-index, so a test can see which button has it.
const mockBreath = 77;
jest.mock('../blocks-ui', () => ({
  ...jest.requireActual('../blocks-ui'),
  useBreathe: (on: boolean) => (on ? { zIndex: mockBreath } : null),
  Stage: (props: StageProps) => {
    mockStage.current = props;
    return null;
  },
}));
// New Year's Eve's show, at its end: the host's buttons.
jest.mock('./NewYearShow', () => ({
  NewYearShow: ({ actions }: { actions: (parts: PlayActionParts) => React.ReactNode }) => {
    const { RoundButton } = jest.requireActual('./ui');
    const { createElement: h } = jest.requireActual('react');
    const round = h(RoundButton, { label: 'r', accessibilityLabel: 'Once more', onPress: () => undefined, testID: 'again' });
    return actions({ solved: true, compact: false, landscape: false, breathe: { zIndex: mockBreath } as never, again: { round } });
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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  phone(0, 0);
  jest.useRealTimers();
});

function phone(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => void window.dispatchEvent(new Event('resize')));
}

function solved(ref: Parameters<typeof materialize>[0]): BenchState {
  const p = materialize(ref);
  return p.solution.reduce<BenchState>((w, cmd) => {
    const r = apply(w, cmd);
    return r.ok ? r.value : w;
  }, p.initial);
}

// Every stop finished, the stops made of blocks with a right answer on the mat.
function everything(language: 'zh' | 'en'): ProgressState {
  let s: ProgressState = { ...createInitialState(5), language };
  for (const { nodeId: id, chapterId } of mapOrder(CHAPTERS)) {
    const e = reduce(s, { type: 'enter', nodeId: id });
    if (!e.ok) {
      throw new Error(e.reason);
    }
    const work = ['ch1', 'ch5', 'ch2', 'ch3'].includes(chapterId) ? solved(e.value.nodes.get(id)!.ref) : undefined;
    const c = reduce(e.value, { type: 'complete', nodeId: id, verdict: { matched: true, benchCount: 1, reason: 'matched' }, work });
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}
const ALL = { zh: everything('zh'), en: everything('en') };

const wait = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });
};

async function open(state: ProgressState, id: string, width = 375, height = 812) {
  phone(width, height);
  await act(async () => {
    root.render(
      createElement(
        GestureHandlerRootView,
        null,
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width, height }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: serialize(state) })}>
            <LevelScreen nodeId={id} />
          </ProgressProvider>
        </SafeAreaProvider>,
      ),
    );
  });
  for (let i = 0; i < 4; i += 1) {
    await wait(1);
  }
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
async function press(id: string) {
  await act(async () => q(id)!.click());
  await wait(1);
}
async function command(cmd: Command) {
  await act(async () => {
    expect(mockStage.current!.onCommand(cmd)).toBe(true);
  });
  await wait(SOLVE_SETTLE_MS);
}

const AMBER = 'rgb(255, 184, 61)';
const WHITE = 'rgb(255, 255, 255)';
// What a button looks like: its colour, whether it breathes, its drawn width.
function look(id: string) {
  const button = q(id)!;
  const face = id === 'again' ? (button.firstElementChild as HTMLElement) : button;
  let breathes = false;
  for (let e: HTMLElement | null = button; e !== null && e !== container; e = e.parentElement) {
    breathes = breathes || getComputedStyle(e).zIndex === String(mockBreath);
  }
  return { color: getComputedStyle(face).backgroundColor, breathes, size: parseFloat(getComputedStyle(face).width) };
}
const before = (a: string, b: string) => (q(a)!.compareDocumentPosition(q(b)!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
// The round arrow: no words on it, the words for a screen reader.
function expectArrow(label: string) {
  expect(q('again')!.textContent).toBe('');
  expect(q('again')!.getAttribute('aria-label')).toBe(label);
  expect(look('again').size).toBeGreaterThanOrEqual(44);
}

// One stop of each play, and an island's last one.
const STOPS = [
  ['blocks', 'ch5-n3'],
  ['an island\'s last stop', 'ch1-n12'],
  ['signs', 'ch6-n1'],
  ['lights', 'ch8-n1'],
  ['bells', 'ch8-n4'],
  ['fireworks', 'ch9-n1'],
] as const;

describe('a stop opened already finished', () => {
  test('REPLAY_FIRST is on', () => expect(REPLAY_FIRST).toBe(true));

  test.each(STOPS)('%s (%s): the round arrow is the main button, the way on is quiet; same order', async (_, id) => {
    for (const [lang, width, height, label] of [['zh', 375, 812, '再玩一次'], ['en', 360, 640, 'Play again'], ['en', 667, 375, 'Play again']] as const) {
      await open(ALL[lang], id, width, height);
      await wait(4000);
      expectArrow(label);
      expect(look('again')).toMatchObject({ color: AMBER, breathes: true });
      expect(look('again').size).toBeGreaterThan(48);
      expect(look('next')).toMatchObject({ color: WHITE, breathes: false });
      expect(before('again', 'next')).toBe(true);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  test('the piano (ch7-n4), on its pass card: the same', async () => {
    await open(ALL.zh, 'ch7-n4', 667, 375);
    for (let i = 0; i < 30 && q('again') === null; i += 1) {
      await wait(1000);
    }
    expectArrow('再弹一次');
    expect(look('again')).toMatchObject({ color: AMBER, breathes: true });
    expect(look('next')).toMatchObject({ color: WHITE, breathes: false });
    expect(before('again', 'next')).toBe(true);
  });

  test('New Year\'s Eve opens on the countdown, which she has just done: the way on stays the main one', async () => {
    await open(ALL.zh, 'ch9-n9');
    expect(look('next')).toMatchObject({ color: AMBER, breathes: true });
    expect(look('again')).toMatchObject({ color: WHITE, breathes: false });
  });
});

describe('done on this visit', () => {
  const swapped = async (yes: boolean) => {
    expect(look('again')).toMatchObject({ color: yes ? AMBER : WHITE, breathes: yes });
    expect(look('next')).toMatchObject({ color: yes ? WHITE : AMBER, breathes: !yes });
  };

  test('the first time: the round arrow beside the bright way on, upright too', async () => {
    await open({ ...createInitialState(5), language: 'zh' }, 'ch1-n1');
    const [u] = [...mockStage.current!.state.units.keys()];
    await command({ type: 'take', unitId: u!, to: { x: 2, y: 2 } });
    expectArrow('再玩一次');
    expect(look('again').size).toBe(48);
    await swapped(false);
  });

  test('played again and done again: back to the bright way on', async () => {
    await open(ALL.zh, 'ch1-n1');
    await swapped(true);
    await press('again');
    expect(q('again')).toBeNull();
    const [u] = [...mockStage.current!.state.units.keys()];
    await command({ type: 'take', unitId: u!, to: { x: 2, y: 2 } });
    await swapped(false);
  });

  test('taken apart and put right again counts as done again', async () => {
    await open(ALL.zh, 'ch1-n1');
    const [u] = [...mockStage.current!.state.units.keys()];
    await command({ type: 'return', unitId: u! });
    expect([q('again'), look('next').color]).toEqual([null, WHITE]);
    await command({ type: 'take', unitId: u!, to: { x: 2, y: 2 } });
    await swapped(false);
  });

  test('only moved, still right: nothing changes under her finger', async () => {
    await open(ALL.zh, 'ch1-n1');
    const [u] = [...mockStage.current!.state.units.keys()];
    await command({ type: 'move', unitId: u!, to: { x: 0, y: 0 } });
    await swapped(true);
  });

  test('left wrong last time, put right now: the bright way on', async () => {
    const id = nodeId('ch1-n1');
    const wrong = reduce(ALL.zh, { type: 'replay', nodeId: id });
    await open(wrong.ok ? wrong.value : ALL.zh, 'ch1-n1');
    expect(q('again')).toBeNull();
    const [u] = [...mockStage.current!.state.units.keys()];
    await command({ type: 'take', unitId: u!, to: { x: 2, y: 2 } });
    await swapped(false);
  });
});
