/**
 * The level screen on a Music Island stop (Phase 25a, PRD §9.1, §9.3): it
 * hands the stop to MusicPlay, saves phrases on a stop that keeps them,
 * completes the stop with its row of notes, and "play again" starts the tune
 * over on a fresh MusicPlay. The real progress provider and storage; the
 * keyboard wrapped only to reach its onDown; sounds and voice recorded.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { KeyboardProps } from '../blocks-ui';
import { CHAPTERS, materialize, nodeId } from '../content';
import { STORAGE_KEY, createInitialState, deserialize, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState, ProgressStorage } from '../progress';
import { LevelScreen } from './LevelScreen';
import { PASS_CARD_AFTER_MS, TUNE_PLAYBACK_AFTER_MS } from './melody-hints';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
const mockPlayed: string[] = [];
jest.mock('./sound', () => ({ play: (name: string) => mockPlayed.push(name), strike: () => () => undefined, audioNow: () => null, setSoundMuted: () => undefined, sfx: { isMuted: () => false }, piano: { isMuted: () => false } }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
const mockOrientation = { releases: 0 };
jest.mock('../web-shell/orientation', () => ({
  ...jest.requireActual('../web-shell/orientation'),
  tryLockLandscape: async () => false,
  release: async () => {
    mockOrientation.releases += 1;
  },
}));
const mockKeyboard: { current: KeyboardProps | null } = { current: null };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement: h } = jest.requireActual('react');
  return {
    ...actual,
    Keyboard: (props: KeyboardProps) => {
      mockKeyboard.current = props;
      return h(actual.Keyboard, props);
    },
  };
});

const KEY: Readonly<Record<number, number>> = { 1: 60, 2: 62, 3: 64, 4: 65, 5: 67, 6: 69, 7: 71, 8: 72 };
const ok = { matched: true, benchCount: 1, reason: 'matched' } as const;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: 1 });
  mockPlayed.length = 0;
  mockOrientation.releases = 0;
  mockKeyboard.current = null;
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 667 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 331 });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

// Number Island finished (it opens Music Island), and Music Island up to `upTo`.
function numberIslandDone(upTo = 0): ProgressState {
  let s = createInitialState(3);
  const ids = [...CHAPTERS.find((c) => c.id === 'ch1')!.nodes.map((n) => n.id), ...Array.from({ length: upTo }, (_, i) => nodeId(`ch7-n${i + 1}`))];
  for (const id of ids) {
    const e = reduce(s, { type: 'enter', nodeId: id });
    const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: id, verdict: ok }) : e;
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}

async function settle() {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function open(storage: ProgressStorage, id: string) {
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 667, height: 331 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <ProgressProvider storage={storage}>
            <LevelScreen nodeId={id} />
          </ProgressProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
  await settle();
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const saved = async (storage: ProgressStorage) => deserialize((await storage.getItem(STORAGE_KEY))!)!;
async function playPhrase(digits: ReadonlyArray<number>) {
  // Amber's listen first is over (or cut short by the first key).
  await act(async () => {
    jest.advanceTimersByTime(6000);
  });
  for (const d of digits) {
    await act(async () => {
      mockKeyboard.current!.onDown(KEY[d]!, 'down');
      mockKeyboard.current!.onUp(KEY[d]!);
    });
  }
  await settle();
}

describe('LevelScreen on Music Island (Phase 25a)', () => {
  test('a tune that saves its phrases: each one done is saved; coming back carries on; the last one completes the stop with its row of notes and clears them; "play again" starts over on a fresh tune, saves no phrases (review S9) and keeps the landscape lock (review I3)', async () => {
    // A parent started play there (the stop is open to enter).
    const storage = memoryStorage({ [STORAGE_KEY]: serialize({ ...numberIslandDone(), current: nodeId('ch7-n15') }) });
    await open(storage, 'ch7-n15');
    expect(q('music-play')).not.toBeNull();
    expect(q('stage')).toBeNull();
    const phrases = materialize((await saved(storage)).nodes.get(nodeId('ch7-n15'))!.ref).melody!.phrases;
    await playPhrase(phrases[0]!);
    expect((await saved(storage)).melody).toEqual(new Map([[nodeId('ch7-n15'), 1]]));
    // Away and back: on from the second phrase. Leaving gives the lock back.
    expect(mockOrientation.releases).toBe(0);
    act(() => root.unmount());
    expect(mockOrientation.releases).toBe(1);
    root = createRoot(container);
    await open(storage, 'ch7-n15');
    expect(q('score-caption')?.textContent).toBe('接着上次弹');
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(1);
    for (const p of phrases.slice(1)) {
      await playPhrase(p);
    }
    const done = await saved(storage);
    expect(done.completedNodeIds.has(nodeId('ch7-n15'))).toBe(true);
    expect(done.melody).toBeUndefined();
    expect(done.album.get(nodeId('ch7-n15'))!.bench.size).toBe(6);
    // The card comes down once the tune's playback is under way (Phase 25b).
    await act(async () => {
      jest.advanceTimersByTime(TUNE_PLAYBACK_AFTER_MS + PASS_CARD_AFTER_MS);
    });
    expect(q('pass-card')).not.toBeNull();
    // After the tune's playback, the way on and "play again".
    await act(async () => {
      jest.advanceTimersByTime(40_000);
    });
    await settle();
    expect(q('next')).not.toBeNull();
    expect(mockPlayed).toContain('success');
    await act(async () => q('again')!.click());
    await settle();
    expect(q('pass-card')).toBeNull();
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(0);
    await playPhrase(phrases[0]!);
    expect((await saved(storage)).melody).toBeUndefined();
    expect((await saved(storage)).completedNodeIds.has(nodeId('ch7-n15'))).toBe(true);
    expect(mockOrientation.releases).toBe(1);
  });

  test('a finished stop opens finished; a stop that saves nothing saves nothing; a boss opens with its star popping (review I1)', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(numberIslandDone(3)) });
    await open(storage, 'ch7-n2');
    expect(q('pass-card')).not.toBeNull();
    expect(q('next')).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    await open(storage, 'ch7-n4');
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(mockPlayed.slice(0, 2)).toEqual(['boss-arrive', 'look']);
    expect(q('score-star-1')).not.toBeNull();
    await playPhrase([3, 2, 1]);
    expect((await saved(storage)).melody).toBeUndefined();
  });
});
