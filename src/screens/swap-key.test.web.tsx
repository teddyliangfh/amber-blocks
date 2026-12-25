/**
 * The whole progress is swapped (cleared, restored, taken back, read again) in
 * the parents' area while the map or a stop is under it (Phase 29, D-210): what
 * is under does nothing at all, and is drawn afresh on the new progress when
 * the parent comes back to it. The real routes, screens and store.
 */
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MapRoute from '../app/index';
import PlayRoute from '../app/play/[nodeId]';
import { nodeId } from '../content';
import { STORAGE_KEY, createInitialState, memoryStorage, readBackup, reduce, serialize } from '../progress';
import type { Loaded, ProgressCommand, ProgressState, ProgressStorage } from '../progress';
import { ProgressProvider, useProgress } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
const mockNav = { focused: true, params: {} as Record<string, string> };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockNav.params, useIsFocused: () => mockNav.focused }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
jest.mock('../blocks-ui', () => ({ ...jest.requireActual('../blocks-ui'), Stage: () => null }));

const ok = { matched: true, benchCount: 1, reason: 'matched' } as const;
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  mockRouter.replace.mockClear();
  mockNav.focused = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function run(state: ProgressState, ...cmds: ReadonlyArray<ProgressCommand>): ProgressState {
  return cmds.reduce((s, cmd) => {
    const r = reduce(s, cmd);
    if (!r.ok) {
      throw new Error(r.reason);
    }
    return r.value;
  }, state);
}
const finish = (...ids: string[]): ReadonlyArray<ProgressCommand> => ids.flatMap((id) => [{ type: 'enter', nodeId: nodeId(id) }, { type: 'complete', nodeId: nodeId(id), verdict: ok }] as const);
const FIRST_FOUR = ['ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4'];
const onFive = () => run(createInitialState(5), ...finish(...FIRST_FOUR), { type: 'enter', nodeId: nodeId('ch1-n5') });
// Another child's: only the first two stops, resting on the third.
const onThree = () => run(createInitialState(6), ...finish('ch1-n1', 'ch1-n2'), { type: 'enter', nodeId: nodeId('ch1-n3') });

let api: ReturnType<typeof useProgress>;
function Probe() {
  const value = useProgress();
  useEffect(() => {
    api = value;
  });
  return null;
}

let page: () => React.ReactNode;
async function draw(storage: ProgressStorage) {
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ProgressProvider storage={storage}>
          {page()}
          <Probe />
        </ProgressProvider>
      </SafeAreaProvider>,
    );
  });
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}
const loadedOf = (s: ProgressState): Loaded => {
  const r = readBackup(serialize(s));
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return r.loaded;
};
const shown = (id: string) => container.querySelector(`[data-testid="${id}"]`) !== null;

describe('a stop under the parents\' area', () => {
  beforeEach(() => {
    mockNav.params = { nodeId: 'ch1-n5' };
    page = () => <PlayRoute />;
  });

  test('cleared, and taken back: it neither leaves nor sends anything', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
    await draw(storage);
    expect(shown('menu')).toBe(true);
    mockNav.focused = false;
    await draw(storage);
    // Merely covered, it stays as it is.
    expect(shown('menu')).toBe(true);
    await act(async () => api.reset());
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect([api.state!.current, api.state!.nodes.size]).toEqual([null, 0]);
    expect(shown('menu')).toBe(false);
    await act(async () => void api.undoReset());
    await draw(storage);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(serialize(api.state!)).toBe(serialize(onFive()));
    // Back on it: open again, on the progress brought back.
    mockNav.focused = true;
    await draw(storage);
    expect(shown('menu')).toBe(true);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(serialize(api.state!)).toBe(serialize(onFive()));
  });

  test('cleared, then back on it: locked now, so off to the map', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
    await draw(storage);
    mockNav.focused = false;
    await draw(storage);
    await act(async () => api.reset());
    expect(mockRouter.replace).not.toHaveBeenCalled();
    mockNav.focused = true;
    await draw(storage);
    expect(mockRouter.replace.mock.calls).toEqual([['/']]);
    expect(api.state!.nodes.size).toBe(0);
  });

  test('a backup restored: her place is the backup\'s, untouched until the parent goes back', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
    await draw(storage);
    mockNav.focused = false;
    await draw(storage);
    await act(async () => {
      expect(await api.restore(loadedOf(onThree()))).toBe(true);
    });
    await draw(storage);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(serialize(api.state!)).toBe(serialize(onThree()));
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(onThree()));
  });

  test('the first stop, which a clear leaves open, is not entered behind the parent\'s back', async () => {
    mockNav.params = { nodeId: 'ch1-n1' };
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(run(createInitialState(5), { type: 'enter', nodeId: nodeId('ch1-n1') })) });
    await draw(storage);
    mockNav.focused = false;
    await draw(storage);
    await act(async () => api.reset());
    await draw(storage);
    expect([api.state!.current, api.state!.nodes.size]).toEqual([null, 0]);
    mockNav.focused = true;
    await draw(storage);
    expect([api.state!.current, api.state!.nodes.size]).toEqual(['ch1-n1', 1]);
    expect(shown('menu')).toBe(true);
  });

  test('an ordinary change under it (a parent\'s pick, the language) does not open it again', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
    await draw(storage);
    const before = container.querySelector('[data-testid="menu"]');
    mockNav.focused = false;
    await draw(storage);
    await act(async () => {
      api.dispatch({ type: 'startAt', nodeId: nodeId('ch2-n3') });
      api.dispatch({ type: 'setLanguage', language: 'en' });
    });
    mockNav.focused = true;
    await draw(storage);
    expect(container.querySelector('[data-testid="menu"]')).toBe(before);
    expect(api.state!.current).toBe('ch2-n3');
  });
});

describe('the map under the parents\' area', () => {
  test('is drawn afresh on the way back, so it opens on her new place, not where it was scrolled', async () => {
    mockNav.params = {};
    page = () => <MapRoute />;
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
    await draw(storage);
    const before = container.querySelector('[data-testid="play"]');
    expect(before).not.toBeNull();
    mockNav.focused = false;
    await draw(storage);
    await act(async () => {
      expect(await api.restore(loadedOf(onThree()))).toBe(true);
    });
    // Not while it is hidden: nothing can be measured there.
    expect(shown('play')).toBe(false);
    mockNav.focused = true;
    await draw(storage);
    const after = container.querySelector('[data-testid="play"]');
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
    // Coming back again with nothing swapped in between leaves it alone.
    mockNav.focused = false;
    await draw(storage);
    mockNav.focused = true;
    await draw(storage);
    expect(container.querySelector('[data-testid="play"]')).toBe(after);
  });
});

test('the parent is already back when a slow restore lands: the map starts over on the spot', async () => {
  mockNav.params = {};
  page = () => <MapRoute />;
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFive()) });
  await draw(storage);
  const before = container.querySelector('[data-testid="play"]');
  await act(async () => {
    expect(await api.restore(loadedOf(onThree()))).toBe(true);
  });
  await draw(storage);
  const after = container.querySelector('[data-testid="play"]');
  expect(after).not.toBeNull();
  expect(after).not.toBe(before);
});
