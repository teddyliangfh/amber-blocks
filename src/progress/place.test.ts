/**
 * Her place on the map (`current`, 2026-12-25 review replay-1): a stop she has
 * not finished takes it when she goes there, a finished one never does. Over
 * the archives earlier versions wrote themselves, and beside a parent's choice
 * of where to start (D-200), which stays as it was.
 */
import { CONTENT_VERSION, nodeId } from '../content';
import type { NodeId } from '../content';
import v1Ch1Finished from './__fixtures__/archive-v1-phase11-ch1-finished.json';
import v1N10Unfinished from './__fixtures__/archive-v1-phase11-n10-unfinished.json';
import v8AllFinished from './__fixtures__/archive-v8-phase22-all-finished.json';
import v8Ch1Half from './__fixtures__/archive-v8-phase22-ch1-half.json';
import v8Ch2Half from './__fixtures__/archive-v8-phase22-ch2-half.json';
import v11AllFinished from './__fixtures__/archive-v11-phase23c-all-finished.json';
import v11Ch2Half from './__fixtures__/archive-v11-phase23c-ch2-half.json';
import v11Ch4Half from './__fixtures__/archive-v11-phase23c-ch4-half.json';
import v13All from './__fixtures__/archive-v13-phase25-all.json';
import v13Ch1Half from './__fixtures__/archive-v13-phase25-ch1-half.json';
import v13Ch7Half from './__fixtures__/archive-v13-phase25-ch7-half.json';
import v14All from './__fixtures__/archive-v14-phase26-all.json';
import v14Ch1Half from './__fixtures__/archive-v14-phase26-ch1-half.json';
import v14Ch8Half from './__fixtures__/archive-v14-phase26-ch8-half.json';
import { serialize } from './codec';
import { createInitialState } from './migrate';
import { reduce } from './reducer';
import type { ProgressCommand } from './reducer';
import type { ProgressState } from './schema';
import { STORAGE_KEY, load, memoryStorage } from './store';
import { defaultCurrent, isUnlocked, mapOrder, statusOf } from './unlock';

const ok = { matched: true, benchCount: 1, reason: 'matched' } as const;
const ARCHIVES = { v1Ch1Finished, v1N10Unfinished, v8AllFinished, v8Ch1Half, v8Ch2Half, v11AllFinished, v11Ch2Half, v11Ch4Half, v13All, v13Ch1Half, v13Ch7Half, v14All, v14Ch1Half, v14Ch8Half };

function run(state: ProgressState, ...cmds: ReadonlyArray<ProgressCommand>): ProgressState {
  return cmds.reduce((s, cmd) => {
    const r = reduce(s, cmd);
    if (!r.ok) {
      throw new Error(`${cmd.type} ${'nodeId' in cmd ? cmd.nodeId : ''}: ${r.reason}`);
    }
    return r.value;
  }, state);
}

const opened = (name: keyof typeof ARCHIVES) => load(memoryStorage({ [STORAGE_KEY]: JSON.stringify(ARCHIVES[name]) }), 1);
const place = (s: ProgressState) => `${s.current} ${defaultCurrent(s)}`;
const finished = (s: ProgressState) => mapOrder().map((e) => e.nodeId).filter((id) => s.completedNodeIds.has(id));
// Open and not finished, whether she has been there before or not.
const toPlay = (s: ProgressState) => mapOrder().map((e) => e.nodeId).filter((id) => !s.completedNodeIds.has(id) && isUnlocked(s, id));
const again = (s: ProgressState, id: NodeId): ReadonlyArray<ProgressState> => [
  run(s, { type: 'enter', nodeId: id }),
  run(s, { type: 'enter', nodeId: id }, { type: 'replay', nodeId: id }),
  run(s, { type: 'enter', nodeId: id }, { type: 'replay', nodeId: id }, { type: 'complete', nodeId: id, verdict: ok }),
  run(s, { type: 'enter', nodeId: id }, { type: 'newVariant', nodeId: id }, { type: 'complete', nodeId: id, verdict: ok }),
];

describe.each(Object.keys(ARCHIVES) as ReadonlyArray<keyof typeof ARCHIVES>)('archive %s', (name) => {
  test('opening or playing again any finished stop leaves her place where it was; nothing finished is lost', async () => {
    const s = await opened(name);
    expect(s.contentVersion).toBe(CONTENT_VERSION);
    for (const id of finished(s)) {
      for (const after of again(s, id)) {
        expect(`${id} ${place(after)}`).toBe(`${id} ${place(s)}`);
        expect(after.completedNodeIds.size).toBe(s.completedNodeIds.size);
      }
    }
  });

  test('going to any stop still to play takes her place there, one she has been on before too', async () => {
    const s = await opened(name);
    expect(toPlay(s).length).toBeGreaterThan(0);
    for (const id of toPlay(s)) {
      const there = run(s, { type: 'enter', nodeId: id });
      expect(place(there)).toBe(`${id} ${id}`);
      // Off to a finished stop, or a look at another island, and back: the same.
      const old = finished(s)[0]!;
      const elsewhere = toPlay(there).find((other) => other !== id);
      const back = run(there, { type: 'enter', nodeId: old }, { type: 'replay', nodeId: old }, ...(elsewhere === undefined ? [] : [{ type: 'enter', nodeId: elsewhere } as const]), { type: 'enter', nodeId: id });
      expect(place(back)).toBe(`${id} ${id}`);
    }
  });

  test('a parent picks any stop at all: play starts there, whatever finished stop she plays again first', async () => {
    const s = await opened(name);
    const old = [finished(s)[0]!, finished(s).at(-1)!];
    for (const { nodeId: id } of mapOrder()) {
      const picked = run(s, { type: 'startAt', nodeId: id });
      expect(place(picked)).toBe(`${id} ${id}`);
      expect(statusOf(picked, id)).not.toBe('locked');
      for (const other of old.filter((o) => o !== id)) {
        for (const after of again(picked, other)) {
          expect(place(after)).toBe(`${id} ${id}`);
          expect(after.chosen).toBe(true);
        }
      }
    }
  });
});

// Open only because a parent picked them: the pick is all that keeps them so.
const locked = (s: ProgressState) => mapOrder().map((e) => e.nodeId).filter((id) => statusOf(s, id) === 'locked');
const begun = (s: ProgressState) => toPlay(s).filter((id) => s.nodes.has(id));
const reloaded = (s: ProgressState) => load(memoryStorage({ [STORAGE_KEY]: serialize(s) }), 1);

describe.each(['v8Ch1Half', 'v8Ch2Half', 'v11Ch2Half', 'v13Ch1Half', 'v13Ch7Half', 'v14Ch1Half', 'v14Ch8Half'] as const)('archive %s, a parent picks a stop further on than she has got', (name) => {
  test('a stop she had begun before takes nothing from it, page loaded again or not: still open, still where play starts', async () => {
    const s = await opened(name);
    expect(begun(s).length).toBeGreaterThan(0);
    expect(locked(s).length).toBeGreaterThan(0);
    for (const id of locked(s)) {
      const picked = run(s, { type: 'startAt', nodeId: id });
      const again = await reloaded(picked);
      for (const other of begun(s)) {
        for (const from of [picked, again]) {
          const after = run(from, { type: 'enter', nodeId: other });
          expect(`${other} ${place(after)}`).toBe(`${other} ${id} ${id}`);
          expect(statusOf(after, id)).toBe('available');
        }
      }
      // Once she has been there it needs no holding open, and her place is hers again.
      const there = run(picked, { type: 'enter', nodeId: id }, { type: 'enter', nodeId: begun(s)[0]! });
      expect(place(there)).toBe(`${begun(s)[0]} ${begun(s)[0]}`);
      expect(statusOf(there, id)).toBe('in-progress');
    }
  });
});

describe('her place and a parent\'s choice', () => {
  const N = (id: string) => nodeId(id);
  const played = (...ids: ReadonlyArray<string>) =>
    run(createInitialState(1), ...ids.flatMap((id): ReadonlyArray<ProgressCommand> => [{ type: 'enter', nodeId: N(id) }, { type: 'complete', nodeId: N(id), verdict: ok }]));

  test('replay-1: an old stop played again, then the one she is on finished: play goes on from there', () => {
    const on = run(played('ch1-n1', 'ch1-n2', 'ch1-n3'), { type: 'enter', nodeId: N('ch1-n4') });
    const replayed = run(on, { type: 'replay', nodeId: N('ch1-n1') });
    expect(replayed.current).toBe('ch1-n4');
    // Left half way through, she finds her place on the map as it was.
    expect(statusOf(replayed, N('ch1-n1'))).toBe('completed');
    const done = run(replayed, { type: 'complete', nodeId: N('ch1-n1'), verdict: ok }, { type: 'enter', nodeId: N('ch1-n4') }, { type: 'complete', nodeId: N('ch1-n4'), verdict: ok });
    expect(done.current).toBe('ch1-n4');
  });

  test('a look at a holiday island and back: her own stop again', () => {
    const on = run(played('ch1-n1', 'ch1-n2'), { type: 'enter', nodeId: N('ch1-n3') });
    const look = run(on, { type: 'enter', nodeId: N('ch8-n1') });
    expect(look.current).toBe('ch8-n1');
    expect(run(look, { type: 'enter', nodeId: N('ch1-n3') }).current).toBe('ch1-n3');
  });

  test('a stop picked further on: her half-done one leaves it, a stop she has never been on ends it, as ever', () => {
    const on = run(played('ch1-n1', 'ch1-n2', 'ch1-n3'), { type: 'enter', nodeId: N('ch1-n4') });
    const picked = run(on, { type: 'startAt', nodeId: N('ch3-n1') });
    expect(statusOf(on, N('ch3-n1'))).toBe('locked');
    const back = run(picked, { type: 'enter', nodeId: N('ch1-n4') });
    // Nothing to change, nothing to write.
    expect(back).toBe(picked);
    expect(run(back, { type: 'enter', nodeId: N('ch3-n1') }).current).toBe('ch3-n1');
    const first = run(picked, { type: 'enter', nodeId: N('ch8-n1') });
    expect(first.current).toBe('ch8-n1');
    expect(statusOf(first, N('ch3-n1'))).toBe('locked');
    // One that was open without the pick holds nothing.
    const open = run(on, { type: 'startAt', nodeId: N('ch8-n1') });
    expect(run(open, { type: 'enter', nodeId: N('ch1-n4') }).current).toBe('ch1-n4');
  });

  test('a finished stop with no saved start (damaged, or started afresh) opens without taking her place', () => {
    const on = run(played('ch1-n1', 'ch1-n2'), { type: 'enter', nodeId: N('ch1-n3') });
    const lost = run(on, { type: 'resetNode', nodeId: N('ch1-n1') });
    const opens = run(lost, { type: 'enter', nodeId: N('ch1-n1') });
    expect(opens.nodes.get(N('ch1-n1'))?.work).toBeNull();
    expect(opens.current).toBe('ch1-n3');
    // Nothing to change, nothing to write.
    expect(run(opens, { type: 'enter', nodeId: N('ch1-n1') })).toBe(opens);
  });

  test('the choice ends when she plays the picked stop again, or goes to one still to play; not by playing another finished one', () => {
    const NEW_YEAR = Array.from({ length: 9 }, (_, i) => `ch9-n${i + 1}`);
    const s = run(played('ch1-n1', 'ch1-n2', ...NEW_YEAR), { type: 'enter', nodeId: N('ch1-n3') });
    const picked = run(s, { type: 'startAt', nodeId: N('ch9-n4') });
    const other = run(picked, { type: 'replay', nodeId: N('ch1-n1') });
    expect(place(other)).toBe('ch9-n4 ch9-n4');
    expect(defaultCurrent(run(other, { type: 'replay', nodeId: N('ch9-n4') }))).toBe('ch1-n3');
    expect(place(run(other, { type: 'enter', nodeId: N('ch1-n3') }))).toBe('ch1-n3 ch1-n3');
    expect(serialize(other)).not.toContain('chosen');
  });
});
