/**
 * Her place on the map as the real level screen keeps it (2026-12-25 review
 * replay-1): the stop she goes to while it is not finished, once per visit,
 * and never one she has finished. The gesture layer (Stage) is left out.
 */
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { nodeId } from '../content';
import { STORAGE_KEY, createInitialState, defaultCurrent, deserialize, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressCommand, ProgressState, ProgressStorage } from '../progress';
import { LevelScreen } from './LevelScreen';
import { ProgressProvider, useProgress } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
jest.mock('../blocks-ui', () => ({ ...jest.requireActual('../blocks-ui'), Stage: () => null }));

const ok = { matched: true, benchCount: 1, reason: 'matched' } as const;
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  mockRouter.replace.mockClear();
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
const finish = (id: string): ReadonlyArray<ProgressCommand> => [{ type: 'enter', nodeId: nodeId(id) }, { type: 'complete', nodeId: nodeId(id), verdict: ok }];

const live: { state: ProgressState | null; dispatch: ((cmd: ProgressCommand) => void) | null } = { state: null, dispatch: null };
function Probe() {
  const { state, dispatch } = useProgress();
  useEffect(() => {
    live.state = state;
    live.dispatch = dispatch;
  }, [state, dispatch]);
  return null;
}

async function settle() {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// Opens a stop as the route does: a screen of its own per stop, the store staying.
async function open(storage: ProgressStorage, id: string) {
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ProgressProvider storage={storage}>
          <LevelScreen key={id} nodeId={id} />
          <Probe />
        </ProgressProvider>
      </SafeAreaProvider>,
    );
  });
  await settle();
}

async function press(testID: string) {
  const el = container.querySelector(`[data-testid="${testID}"]`) as HTMLElement | null;
  if (el === null) {
    throw new Error(`no ${testID}`);
  }
  await act(async () => el.click());
  await settle();
}

// What is on disk, read as the next start reads it.
const saved = async (storage: ProgressStorage) => deserialize((await storage.getItem(STORAGE_KEY))!)!;

// Numbers 1 – 3 finished, on the fourth stop now, half way.
const onFour = () => run(createInitialState(5), ...finish('ch1-n1'), ...finish('ch1-n2'), ...finish('ch1-n3'), { type: 'enter', nodeId: nodeId('ch1-n4') });

describe('her place on the map (replay-1)', () => {
  test('an old stop opened and played again leaves it alone, on disk too', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch1-n2');
    expect(live.state!.current).toBe('ch1-n4');
    await press('menu');
    await press('menu-restart');
    expect(live.state!.nodes.get(nodeId('ch1-n2'))!.work).toBeNull();
    expect(live.state!.current).toBe('ch1-n4');
    expect((await saved(storage)).current).toBe('ch1-n4');
  });

  test('an archive an older build left on an old stop: going back to the stop she is on puts it right', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize({ ...onFour(), current: nodeId('ch1-n1') }) });
    await open(storage, 'ch1-n4');
    expect(live.state!.current).toBe('ch1-n4');
    expect((await saved(storage)).current).toBe('ch1-n4');
  });

  test('a look at Christmas Island and back to a stop she has been on: that one again', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch8-n1');
    expect(live.state!.current).toBe('ch8-n1');
    await open(storage, 'ch1-n4');
    expect(live.state!.current).toBe('ch1-n4');
  });

  test('a parent picks another stop in the area opened over the level: the level behind it does not take it back', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch1-n4');
    await act(async () => live.dispatch!({ type: 'startAt', nodeId: nodeId('ch2-n3') }));
    await settle();
    expect(live.state!.current).toBe('ch2-n3');
    // Finishing the stop she went back to does not either.
    await act(async () => live.dispatch!({ type: 'complete', nodeId: nodeId('ch1-n4'), verdict: ok }));
    await settle();
    expect(defaultCurrent(live.state!)).toBe('ch2-n3');
    expect((await saved(storage)).current).toBe('ch2-n3');
  });

  test('a parent picks a stop still locked: her half-done one, opened from the map or loaded again, does not close it', async () => {
    const picked = run(onFour(), { type: 'startAt', nodeId: nodeId('ch3-n1') });
    // Loaded again on the level the parents' area was opened over.
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(picked) });
    await open(storage, 'ch1-n4');
    expect(live.state!.current).toBe('ch3-n1');
    // Off to the picked one: it opens.
    await open(storage, 'ch3-n1');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(live.state!.current).toBe('ch3-n1');
    expect((await saved(storage)).nodes.has(nodeId('ch3-n1'))).toBe(true);
  });

  test('the same without loading again: picked on the map, then her half-done stop, then the picked one', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch1-n2');
    await act(async () => live.dispatch!({ type: 'startAt', nodeId: nodeId('ch3-n1') }));
    await open(storage, 'ch1-n4');
    expect(defaultCurrent(live.state!)).toBe('ch3-n1');
    await open(storage, 'ch3-n1');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(live.state!.nodes.has(nodeId('ch3-n1'))).toBe(true);
  });

  test('a parent picks an old stop: opening it and looking keeps the choice (D-200)', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch1-n4');
    await act(async () => live.dispatch!({ type: 'startAt', nodeId: nodeId('ch1-n1') }));
    await open(storage, 'ch1-n1');
    expect(defaultCurrent(live.state!)).toBe('ch1-n1');
    await open(storage, 'ch1-n4');
    expect(defaultCurrent(live.state!)).toBe('ch1-n4');
  });

  test('back on the stop she is on: nothing written', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    const write = jest.spyOn(storage, 'setItem');
    await open(storage, 'ch1-n4');
    expect(write).not.toHaveBeenCalled();
  });

  test('progress cleared under an open level: the first stop is entered again, a locked one goes back to the map', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(onFour()) });
    await open(storage, 'ch1-n4');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    await act(async () => live.dispatch!({ type: 'resetNode', nodeId: nodeId('ch1-n4') }));
    await settle();
    expect(live.state!.nodes.has(nodeId('ch1-n4'))).toBe(true);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});
