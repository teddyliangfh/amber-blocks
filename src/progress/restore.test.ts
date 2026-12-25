/**
 * Putting a backup in place of the saved progress (Phase 29). A child's
 * progress is at stake: what is there now is kept aside first or nothing is
 * changed, a failed write leaves it as it was, and no older write lands after.
 */
import { nodeId } from '../content';
import { serialize } from './codec';
import { createInitialState } from './migrate';
import type { ProgressState, ProgressStorage } from './schema';
import { RESTORE_BACKUP_KEY, STORAGE_KEY, createSaver, memoryStorage } from './store';
import type { SaveResult } from './store';

const withStops = (seed: number, ...ids: string[]): ProgressState => ({ ...createInitialState(seed), completedNodeIds: new Set(ids.map((id) => nodeId(id))) });
const NOW = withStops(1, 'ch1-n1');
const NEXT = withStops(2, 'ch1-n1', 'ch1-n2', 'ch1-n3');

// Every key and value, and every call in order. `fail` refuses a write as a full store does.
function watched(initial: Record<string, string>, fail: (key: string, value: string) => boolean = () => false) {
  const items = new Map(Object.entries(initial));
  const calls: string[] = [];
  const storage: ProgressStorage = {
    getItem: (key) => Promise.resolve(items.get(key) ?? null),
    setItem: (key, value) => {
      calls.push(`set ${key}`);
      if (fail(key, value)) {
        return Promise.reject(new Error('QuotaExceededError'));
      }
      items.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key) => {
      calls.push(`remove ${key}`);
      items.delete(key);
      return Promise.resolve();
    },
  };
  return { storage, calls, all: () => Object.fromEntries(items) };
}

// The memory side: what the game plays on, swapped by the saver.
function game(state: ProgressState) {
  const g = { state, swaps: 0, before: () => g.state, swapTo: (next: ProgressState) => () => { g.state = next; g.swaps += 1; } };
  return g;
}

describe('restore', () => {
  test('what is there now is kept aside first, then written over without being removed', async () => {
    const { storage, calls, all } = watched({ [STORAGE_KEY]: serialize(NOW) });
    const g = game(NOW);
    const results: SaveResult[] = [];
    const saver = createSaver(storage, (r) => results.push(r));
    expect(await saver.restore(g.before, NEXT, g.swapTo(NEXT))).toEqual({ ok: true });
    expect(calls).toEqual([`set ${RESTORE_BACKUP_KEY}`, `set ${STORAGE_KEY}`]);
    expect(all()).toEqual({ [STORAGE_KEY]: serialize(NEXT), [RESTORE_BACKUP_KEY]: serialize(NOW) });
    expect([g.state, g.swaps]).toEqual([NEXT, 1]);
    // The parents' area says how it went; the running "last save" line is not touched.
    expect(results).toEqual([]);
  });

  test('it cannot be kept aside: nothing is changed, not even tried', async () => {
    const { storage, calls, all } = watched({ [STORAGE_KEY]: serialize(NOW) }, (key) => key === RESTORE_BACKUP_KEY);
    const g = game(NOW);
    expect((await createSaver(storage).restore(g.before, NEXT, g.swapTo(NEXT))).ok).toBe(false);
    expect(calls).toEqual([`set ${RESTORE_BACKUP_KEY}`]);
    expect(all()).toEqual({ [STORAGE_KEY]: serialize(NOW) });
    expect([g.state, g.swaps]).toEqual([NOW, 0]);
  });

  test('the backup does not fit: the progress is as it was, and so is everything else in storage', async () => {
    const now: Record<string, string> = { [STORAGE_KEY]: serialize(NOW) };
    for (const before of [now, { ...now, [RESTORE_BACKUP_KEY]: 'from an earlier restore' }]) {
      const { storage, all } = watched(before, (key, value) => key === STORAGE_KEY && value === serialize(NEXT));
      const g = game(NOW);
      const saver = createSaver(storage);
      expect((await saver.restore(g.before, NEXT, g.swapTo(NEXT))).ok).toBe(false);
      expect(all()).toEqual(before);
      expect([g.state, g.swaps]).toEqual([NOW, 0]);
      // Saving goes on as before.
      const on = withStops(1, 'ch1-n1', 'ch1-n2');
      saver.save(on);
      await saver.idle();
      expect(all()[STORAGE_KEY]).toBe(serialize(on));
    }
  });

  test('storage that cannot be read either: nothing is changed', async () => {
    const { storage, calls } = watched({ [STORAGE_KEY]: serialize(NOW) });
    const g = game(NOW);
    const r = await createSaver({ ...storage, getItem: () => Promise.reject(new Error('SecurityError')) }).restore(g.before, NEXT, g.swapTo(NEXT));
    expect(r.ok).toBe(false);
    expect(calls).toEqual([]);
    expect(g.state).toBe(NOW);
  });

  // Every write waits until the test lets it through, one at a time.
  function gated(initial: Record<string, string>) {
    const items = new Map(Object.entries(initial));
    const waiting: { readonly key: string; readonly go: (ok?: boolean) => void }[] = [];
    const storage: ProgressStorage = {
      getItem: (key) => Promise.resolve(items.get(key) ?? null),
      setItem: (key, value) =>
        new Promise<void>((resolve, refuse) => {
          waiting.push({
            key,
            go: (ok = true) => {
              if (ok) {
                items.set(key, value);
                resolve();
              } else {
                refuse(new Error('QuotaExceededError'));
              }
            },
          });
        }),
      removeItem: (key) => {
        items.delete(key);
        return Promise.resolve();
      },
    };
    const settle = async () => {
      for (let i = 0; i < 10; i += 1) {
        await Promise.resolve();
      }
    };
    const step = async (ok = true) => {
      const next = waiting.shift();
      next?.go(ok);
      await settle();
      return next?.key;
    };
    return { storage, waiting, settle, step, get: (key: string) => items.get(key) };
  }

  test('older writes, before it or while it runs, never land after it', async () => {
    const { storage, waiting, settle, step, get } = gated({ [STORAGE_KEY]: serialize(NOW) });
    const g = game(NOW);
    const saver = createSaver(storage);
    const move = (seed: number) => {
      g.state = withStops(seed, 'ch1-n1');
      saver.save(g.state);
    };
    move(21); // in flight
    move(22); // queued
    const done = saver.restore(g.before, NEXT, g.swapTo(NEXT));
    move(23); // after the tap, before its turn
    expect(await step()).toBe(STORAGE_KEY); // 21
    expect(await step()).toBe(STORAGE_KEY); // the newest of the queued
    move(24);
    expect(await step()).toBe(RESTORE_BACKUP_KEY);
    move(25); // while the backup itself is being written
    expect(await step()).toBe(STORAGE_KEY); // the backup
    expect(await done).toEqual({ ok: true });
    await settle();
    expect(waiting).toHaveLength(0);
    expect(get(STORAGE_KEY)).toBe(serialize(NEXT));
    expect(g.state).toBe(NEXT);
    // The next move is saved on top of it.
    const on = withStops(2, 'ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4');
    saver.save(on);
    await step();
    expect(get(STORAGE_KEY)).toBe(serialize(on));
  });

  test('it fails while she plays on: her last move is still written', async () => {
    const { storage, step, get } = gated({ [STORAGE_KEY]: serialize(NOW) });
    const g = game(NOW);
    const saver = createSaver(storage);
    const done = saver.restore(g.before, NEXT, g.swapTo(NEXT));
    await Promise.resolve();
    await Promise.resolve();
    g.state = withStops(26, 'ch1-n1', 'ch1-n2');
    saver.save(g.state);
    expect(await step()).toBe(RESTORE_BACKUP_KEY);
    expect(await step(false)).toBe(STORAGE_KEY);
    expect((await done).ok).toBe(false);
    await step();
    expect(get(STORAGE_KEY)).toBe(serialize(withStops(26, 'ch1-n1', 'ch1-n2')));
    expect(get(RESTORE_BACKUP_KEY)).toBeUndefined();
  });

  test('a clear still running finishes first', async () => {
    const storage = memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
    const fresh = createInitialState(9);
    const g = game(fresh);
    const saver = createSaver(storage);
    const cleared = saver.reset(fresh);
    const restored = saver.restore(g.before, NEXT, g.swapTo(NEXT));
    expect([await cleared, await restored]).toEqual([{ ok: true }, { ok: true }]);
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(NEXT));
    expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBe(serialize(fresh));
  });
});
