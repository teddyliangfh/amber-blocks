import { CHAPTERS, CONTENT_CHANGES, CONTENT_VERSION, RETIRED_STOPS, materialize, nodeId } from '../content';
import type { Chapter } from '../content';
import { decodeArchive, deserialize, serialize } from './codec';
import { filterPhrases, keepsPhrases, savedPhrasesOf, withPhrases } from './melody';
import { createInitialState, migrate } from './migrate';
import { reduce } from './reducer';
import { sanitize } from './sanitize';
import type { ProgressState } from './schema';
import { BACKUP_KEY, STORAGE_KEY, UPGRADE_BACKUP_KEY, loadArchive, memoryStorage, save } from './store';
import { mapOrder } from './unlock';

// Music Island's saved phrases (Phase 25a, PRD §9.3): ProgressState.melody end
// to end: the rule, the reducer, the archive format, sanitize, migrate, the store.

const ok = { matched: true, benchCount: 1, reason: 'matched' } as const;

function must(r: ReturnType<typeof reduce>): ProgressState {
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return r.value;
}

// Number Island finished (it opens Music Island), then these stops entered.
function at(...ids: ReadonlyArray<string>): ProgressState {
  let s = createInitialState(7);
  for (const e of mapOrder().filter((m) => m.chapterId === 'ch1')) {
    s = must(reduce(s, { type: 'enter', nodeId: e.nodeId }));
    s = must(reduce(s, { type: 'complete', nodeId: e.nodeId, verdict: ok }));
  }
  for (const id of ids) {
    s = must(reduce({ ...s, current: nodeId(id) }, { type: 'enter', nodeId: nodeId(id) }));
  }
  return s;
}

const N12 = nodeId('ch7-n12');
const N17 = nodeId('ch7-n17');

describe('saved phrases: the rule (Phase 25a)', () => {
  test('only the four stops whose tune saves them (★12, n15, n16, ★17), 1 ≤ k < phrases', () => {
    const saving = mapOrder().filter((e) => savedPhrasesOf(e.nodeId) !== null).map((e) => [e.nodeId, savedPhrasesOf(e.nodeId)]);
    expect(saving).toEqual([
      ['ch7-n12', 6],
      ['ch7-n15', 4],
      ['ch7-n16', 4],
      ['ch7-n17', 8],
    ]);
    expect(savedPhrasesOf(nodeId('ch7-n4'))).toBeNull();
    expect(savedPhrasesOf(nodeId('ch1-n1'))).toBeNull();
    expect(savedPhrasesOf(nodeId('nope'))).toBeNull();
    expect([0, 1, 7, 8, 1.5, -1].map((k) => keepsPhrases(N17, k))).toEqual([false, true, true, false, false, false]);
    expect(keepsPhrases(nodeId('ch7-n4'), 1)).toBe(false);
  });

  test('withPhrases / filterPhrases: the field is left out when nothing is saved; unchanged is the same state', () => {
    const s = createInitialState(1);
    expect(s.melody).toBeUndefined();
    const one = withPhrases(s, N17, 3);
    expect(one.melody).toEqual(new Map([[N17, 3]]));
    expect(withPhrases(one, N17, 3)).toBe(one);
    const two = withPhrases(one, N12, 2);
    expect(two.melody!.size).toBe(2);
    expect(withPhrases(two, N12, null).melody).toEqual(new Map([[N17, 3]]));
    const none = withPhrases(one, N17, null);
    expect('melody' in none).toBe(false);
    expect(withPhrases(s, N17, null)).toBe(s);
    expect(filterPhrases(s, () => false)).toBe(s);
    expect(filterPhrases(two, () => true)).toBe(two);
    expect(filterPhrases(two, (id) => id === N12).melody).toEqual(new Map([[N12, 2]]));
    expect('melody' in filterPhrases(two, () => false)).toBe(false);
  });
});

describe('saved phrases: the reducer', () => {
  test('phraseDone keeps k on a saving stop; anything else writes nothing; a stop not entered is refused', () => {
    const s = at('ch7-n1', 'ch7-n17');
    const three = must(reduce(s, { type: 'phraseDone', nodeId: N17, phrases: 3 }));
    expect(three.melody).toEqual(new Map([[N17, 3]]));
    expect(must(reduce(three, { type: 'phraseDone', nodeId: N17, phrases: 3 }))).toBe(three);
    expect(must(reduce(three, { type: 'phraseDone', nodeId: N17, phrases: 4 })).melody!.get(N17)).toBe(4);
    // The whole tune, nothing, a stop that saves nothing: no write.
    expect(must(reduce(three, { type: 'phraseDone', nodeId: N17, phrases: 8 }))).toBe(three);
    expect(must(reduce(three, { type: 'phraseDone', nodeId: N17, phrases: 0 }))).toBe(three);
    expect(must(reduce(three, { type: 'phraseDone', nodeId: nodeId('ch7-n1'), phrases: 2 }))).toBe(three);
    expect(reduce(three, { type: 'phraseDone', nodeId: N12, phrases: 2 })).toEqual({ ok: false, reason: 'not-entered' });
    expect(reduce(three, { type: 'phraseDone', nodeId: nodeId('nope'), phrases: 2 })).toEqual({ ok: false, reason: 'unknown-node' });
  });

  test('finishing the tune, "play again" and resetting the stop clear its entry; other stops keep theirs; a finish already counted with nothing to clear writes nothing', () => {
    let s = at('ch7-n12', 'ch7-n17');
    s = must(reduce(s, { type: 'phraseDone', nodeId: N12, phrases: 2 }));
    s = must(reduce(s, { type: 'phraseDone', nodeId: N17, phrases: 5 }));
    const work = materialize(s.nodes.get(N17)!.ref).initial;
    const done = must(reduce(s, { type: 'complete', nodeId: N17, verdict: ok, work }));
    expect(done.melody).toEqual(new Map([[N12, 2]]));
    expect(done.completedNodeIds.has(N17)).toBe(true);
    expect(must(reduce(done, { type: 'complete', nodeId: N17, verdict: ok, work }))).toBe(done);
    // Finished, played again, two phrases in, played again: nothing saved.
    const again = must(reduce(must(reduce(done, { type: 'phraseDone', nodeId: N17, phrases: 2 })), { type: 'replay', nodeId: N17 }));
    expect(again.melody).toEqual(new Map([[N12, 2]]));
    // A finished stop played again saves no phrases (25a review S9).
    expect(must(reduce(done, { type: 'phraseDone', nodeId: N17, phrases: 6 }))).toBe(done);
    // An entry on a finished stop all the same (written before S9): finishing again clears it.
    const left = withPhrases(done, N17, 6);
    expect(must(reduce(left, { type: 'complete', nodeId: N17, verdict: ok, work })).melody!.has(N17)).toBe(false);
    const reset = must(reduce(s, { type: 'resetNode', nodeId: N12 }));
    expect(reset.melody).toEqual(new Map([[N17, 5]]));
  });
});

describe('saved phrases: the archive format', () => {
  test('round-trips deterministically as the last field, after the sandbox; left out when there are none (every other archive reads and writes as before)', () => {
    let s = at('ch7-n17', 'ch7-n12');
    s = must(reduce(s, { type: 'phraseDone', nodeId: N17, phrases: 3 }));
    s = must(reduce(s, { type: 'phraseDone', nodeId: N12, phrases: 1 }));
    const json = serialize(s);
    const back = deserialize(json)!;
    expect(back).toEqual(s);
    expect(back.melody).toEqual(new Map([[N12, 1], [N17, 3]]));
    expect(serialize(back)).toBe(json);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(Object.keys(parsed).slice(-3)).toEqual(['album', 'sandbox', 'melody']);
    expect(parsed['melody']).toEqual([['ch7-n12', 1], ['ch7-n17', 3]]);
    const none = at('ch7-n17');
    expect(serialize(none)).not.toContain('"melody"');
    expect(deserialize(serialize(none))).toEqual(none);
    expect('melody' in deserialize(serialize(none))!).toBe(false);
    // What an older build sees: the rest of the archive, as it was.
    const { melody: _melody, ...older } = parsed;
    const decoded = decodeArchive(JSON.stringify(older))!;
    expect(decoded.repairs).toEqual([]);
    expect(decoded.state).toEqual(withPhrases(withPhrases(s, N12, null), N17, null));
  });

  test('damage stays local: a broken field or entry is dropped on its own and reported', () => {
    const s = must(reduce(at('ch7-n17'), { type: 'phraseDone', nodeId: N17, phrases: 3 }));
    const raw = JSON.parse(serialize(s)) as Record<string, unknown>;
    const bad = decodeArchive(JSON.stringify({ ...raw, melody: 'oops' }))!;
    expect(bad.repairs).toEqual(['melody']);
    expect(bad.state.melody).toBeUndefined();
    const mixed = decodeArchive(JSON.stringify({ ...raw, melody: [['ch7-n17', 3], ['ch7-n12'], [5, 2], 'x', ['ch7-n16', 'two']] }))!;
    expect(mixed.repairs).toEqual(['melody#1', 'melody#2', 'melody#3', 'melody#4']);
    expect(mixed.state.melody).toEqual(new Map([[N17, 3]]));
    expect(mixed.state.completedNodeIds).toEqual(s.completedNodeIds);
  });
});

describe('saved phrases: sanitize and migrate', () => {
  test('sanitize drops an entry on an unknown stop, a stop that saves nothing, or past the tune; the rest stay', () => {
    const s = must(reduce(at('ch7-n17'), { type: 'phraseDone', nodeId: N17, phrases: 3 }));
    expect(sanitize(s)).toEqual({ state: s, repairs: [] });
    const wrong: ProgressState = { ...s, melody: new Map([[N17, 3], [nodeId('ch7-n4'), 2], [nodeId('ch99-n1'), 1], [N12, 6], [nodeId('ch7-n15'), 0], [nodeId('ch7-n16'), 2.5]]) };
    const r = sanitize(wrong);
    expect(r.repairs).toEqual(['melody:ch7-n4', 'melody:ch99-n1', 'melody:ch7-n12', 'melody:ch7-n15', 'melody:ch7-n16']);
    expect(r.state.melody).toEqual(new Map([[N17, 3]]));
    expect('melody' in sanitize({ ...s, melody: new Map([[N12, 9]]) }).state).toBe(false);
  });

  test('migrate keeps an entry on a stop that did not change; drops it with a stop that changed, went or is unknown; a version it cannot place starts every tune fresh', () => {
    const s = must(reduce(at('ch7-n17', 'ch7-n12'), { type: 'phraseDone', nodeId: N17, phrases: 3 }));
    const withTwo = must(reduce(s, { type: 'phraseDone', nodeId: N12, phrases: 2 }));
    const older = { ...withTwo, contentVersion: CONTENT_VERSION - 1, nodes: new Map([...withTwo.nodes].map(([id, n]) => [id, { ...n, ref: { ...n.ref, contentVersion: CONTENT_VERSION - 1 } }])) };
    const plain = migrate(older);
    expect(plain.state.melody).toEqual(new Map([[N12, 2], [N17, 3]]));
    // The new version changed ★12's tune: its entry goes, ★17's stays.
    const changed = migrate(older, CONTENT_VERSION, CHAPTERS, { ...CONTENT_CHANGES, [CONTENT_VERSION]: [N12] });
    expect(changed.state.melody).toEqual(new Map([[N17, 3]]));
    // ...or retired ★17.
    const retired = migrate(older, CONTENT_VERSION, CHAPTERS, CONTENT_CHANGES, { ...RETIRED_STOPS, [CONTENT_VERSION]: [N17] });
    expect(retired.state.melody).toEqual(new Map([[N12, 2]]));
    // A map without Music Island knows neither stop.
    const noMusic: ReadonlyArray<Chapter> = CHAPTERS.filter((c) => c.id !== 'ch7');
    expect('melody' in migrate(older, CONTENT_VERSION, noMusic).state).toBe(false);
    // A version step nobody listed: every stop and every tune starts fresh.
    const unplaced = migrate(older, CONTENT_VERSION + 1);
    expect(unplaced.state.nodes.size).toBe(0);
    expect('melody' in unplaced.state).toBe(false);
    // Same version: as it is.
    expect(migrate(withTwo).state).toBe(withTwo);
  });
});

describe('saved phrases: the store', () => {
  test('saved and loaded as they were: no repair, no upgrade, no backup', async () => {
    const s = must(reduce(at('ch7-n17'), { type: 'phraseDone', nodeId: N17, phrases: 5 }));
    const storage = memoryStorage();
    await save(storage, s);
    const loaded = await loadArchive(storage, 1);
    expect(loaded.issue).toBeNull();
    expect(loaded.repairs).toEqual([]);
    expect(loaded.state).toEqual(s);
    expect(loaded.state.melody!.get(N17)).toBe(5);
    expect(await storage.getItem(BACKUP_KEY)).toBeNull();
    expect(await storage.getItem(UPGRADE_BACKUP_KEY)).toBeNull();
  });

  test('reliability: an archive with a bad entry loads everything else, reports the repair, and keeps the bytes as a backup', async () => {
    const s = must(reduce(at('ch7-n17'), { type: 'phraseDone', nodeId: N17, phrases: 5 }));
    const raw = JSON.stringify({ ...(JSON.parse(serialize(s)) as object), melody: [['ch7-n17', 5], ['ch7-n4', 1]] });
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    const loaded = await loadArchive(storage, 1);
    expect(loaded.issue).toBe('repaired');
    expect(loaded.repairs).toEqual(['melody:ch7-n4']);
    expect(loaded.state.melody).toEqual(new Map([[N17, 5]]));
    expect(loaded.state.completedNodeIds).toEqual(s.completedNodeIds);
    expect(await storage.getItem(BACKUP_KEY)).toBe(raw);
  });
});
