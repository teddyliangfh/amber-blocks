/**
 * The store's side of restoring a backup (Phase 29): the whole progress or none
 * of it, once however often it is asked for, and one step back.
 */
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { nodeId } from '../content';
import { RESET_BACKUP_KEY, RESTORE_BACKUP_KEY, STORAGE_KEY, createInitialState, memoryStorage, readBackup, serialize } from '../progress';
import type { Loaded, ProgressState, ProgressStorage } from '../progress';
import v1Ch1Finished from '../progress/__fixtures__/archive-v1-phase11-ch1-finished.json';
import { ProgressProvider, useProgress } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let api: ReturnType<typeof useProgress>;
function Probe() {
  const value = useProgress();
  useEffect(() => {
    api = value;
  });
  return null;
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const settle = async () => {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};
async function mount(storage: ProgressStorage) {
  await act(async () => {
    root.render(
      <ProgressProvider storage={storage}>
        <Probe />
      </ProgressProvider>,
    );
  });
  await settle();
}

const withStops = (seed: number, language: 'zh' | 'en', ...ids: string[]): ProgressState => ({ ...createInitialState(seed), language, completedNodeIds: new Set(ids.map((id) => nodeId(id))) });
const NOW = withStops(1, 'zh', 'ch1-n1', 'ch1-n2');
const THEN = withStops(2, 'en', 'ch1-n1');
const read = (text: string): Loaded => {
  const r = readBackup(text);
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return r.loaded;
};
const full = (base: ProgressStorage, no: (key: string, value: string) => boolean): ProgressStorage => ({ ...base, setItem: (key, value) => (no(key, value) ? Promise.reject(new Error('QuotaExceededError')) : base.setItem(key, value)) });

test('restored: the whole progress, language too, in memory and in storage; what was there is kept aside; one step back', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  await mount(storage);
  expect(api.swaps).toBe(0);
  await act(async () => {
    expect(await api.restore(read(serialize(THEN)))).toBe(true);
  });
  expect(serialize(api.state!)).toBe(serialize(THEN));
  expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
  expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBe(serialize(NOW));
  expect(api.swaps).toBe(1);
  await act(async () => {
    expect(api.undoRestore()).toBe(true);
  });
  await settle();
  expect(serialize(api.state!)).toBe(serialize(NOW));
  expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(NOW));
  expect(api.swaps).toBe(2);
  expect(api.undoRestore()).toBe(false);
});

test('it does not go through: memory, storage and what the parents\' area says about saving are as they were', async () => {
  for (const no of [(key: string) => key === RESTORE_BACKUP_KEY, (_key: string, value: string) => value === serialize(THEN)]) {
    const base = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
    await mount(full(base, no));
    const health = api.health;
    await act(async () => {
      expect(await api.restore(read(serialize(THEN)))).toBe(false);
    });
    await settle();
    expect(serialize(api.state!)).toBe(serialize(NOW));
    expect(await base.getItem(STORAGE_KEY)).toBe(serialize(NOW));
    expect(await base.getItem(RESTORE_BACKUP_KEY)).toBeNull();
    expect(api.health).toBe(health);
    expect(api.swaps).toBe(0);
    expect(api.undoRestore()).toBe(false);
    // She plays on and it is saved.
    await act(async () => void api.dispatch({ type: 'enter', nodeId: nodeId('ch1-n3') }));
    await settle();
    expect(await base.getItem(STORAGE_KEY)).toBe(serialize(api.state!));
    act(() => root.unmount());
    root = createRoot(container);
  }
});

test('asked for twice at once: restored once, and the step back is still what was there first', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  await mount(storage);
  const backup = read(serialize(THEN));
  await act(async () => {
    expect(await Promise.all([api.restore(backup), api.restore(backup)])).toEqual([true, true]);
  });
  expect(api.swaps).toBe(1);
  expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBe(serialize(NOW));
  await act(async () => void api.undoRestore());
  expect(serialize(api.state!)).toBe(serialize(NOW));
});

test('a clear asked for while a restore is still being written comes after it', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  await mount(storage);
  await act(async () => {
    const restored = api.restore(read(serialize(THEN)));
    const cleared = api.reset();
    expect(await restored).toBe(true);
    await cleared;
  });
  expect(api.state!.completedNodeIds.size).toBe(0);
  expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(api.state!));
  await act(async () => void api.undoReset());
  await settle();
  expect(serialize(api.state!)).toBe(serialize(THEN));
  expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
});

test('only the last swap can be taken back: a restore after a clear, a clear after a restore', async () => {
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  await mount(storage);
  await act(async () => api.reset());
  await act(async () => void (await api.restore(read(serialize(THEN)))));
  await act(async () => {
    expect(api.undoReset()).toBe(false);
    expect(api.undoRestore()).toBe(true);
  });
  expect(api.state!.completedNodeIds.size).toBe(0);
  await act(async () => void (await api.restore(read(serialize(THEN)))));
  await act(async () => api.reset());
  await act(async () => {
    expect(api.undoRestore()).toBe(false);
    expect(api.undoReset()).toBe(true);
  });
  await settle();
  expect(serialize(api.state!)).toBe(serialize(THEN));
  expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
  expect(await storage.getItem(RESET_BACKUP_KEY)).toBe(serialize(THEN));
});

test('an old backup is upgraded as at a start and says so; taken back, that notice goes with it', async () => {
  const text = JSON.stringify(v1Ch1Finished);
  // The same file, started on.
  await mount(memoryStorage({ [STORAGE_KEY]: text }));
  const started = { state: serialize(api.state!), health: api.health };
  expect(started.health.issue).toBe('upgraded');
  act(() => root.unmount());
  root = createRoot(container);
  const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  await mount(storage);
  const before = api.health;
  await act(async () => void (await api.restore(read(text))));
  await settle();
  expect(serialize(api.state!)).toBe(started.state);
  expect(await storage.getItem(STORAGE_KEY)).toBe(started.state);
  expect(api.health).toEqual(started.health);
  await act(async () => void api.undoRestore());
  await settle();
  expect(api.health).toEqual(before);
});

test('playing in memory only: there is nothing to restore into', async () => {
  const storage: ProgressStorage = { ...memoryStorage(), getItem: () => Promise.reject(new Error('SecurityError')) };
  await mount(storage);
  expect(api.health.mode).toBe('memory');
  await act(async () => {
    expect(await api.restore(read(serialize(THEN)))).toBe(false);
  });
  expect(api.state!.completedNodeIds.size).toBe(0);
});

test('the saved progress read again counts as a swap, and leaves no older clear to take back over it', async () => {
  const base = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
  let broken = true;
  await mount({ ...base, getItem: (key) => (broken ? Promise.reject(new Error('SecurityError')) : base.getItem(key)) });
  await act(async () => void api.dispatch({ type: 'enter', nodeId: nodeId('ch1-n1') }));
  await act(async () => api.reset());
  await act(async () => {
    expect(await api.retryLoad()).toBe(false);
  });
  expect(api.swaps).toBe(1);
  broken = false;
  await act(async () => {
    expect(await api.retryLoad()).toBe(true);
  });
  expect(api.swaps).toBe(2);
  expect(serialize(api.state!)).toBe(serialize(NOW));
  await act(async () => {
    expect(api.undoReset()).toBe(false);
  });
  await settle();
  expect(await base.getItem(STORAGE_KEY)).toBe(serialize(NOW));
});
