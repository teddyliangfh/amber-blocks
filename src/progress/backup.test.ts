/**
 * A backup file (Phase 29): the archive itself, read exactly as the game reads
 * the saved one when it starts, or refused with the reason a parent is told.
 */
import { CONTENT_VERSION, nodeId } from '../content';
import v1Ch1Finished from './__fixtures__/archive-v1-phase11-ch1-finished.json';
import v1N10Unfinished from './__fixtures__/archive-v1-phase11-n10-unfinished.json';
import v10AllFinished from './__fixtures__/archive-v10-phase23b-all-finished.json';
import v10Ch1Half from './__fixtures__/archive-v10-phase23b-ch1-half.json';
import v10Ch2Half from './__fixtures__/archive-v10-phase23b-ch2-half.json';
import v11AllFinished from './__fixtures__/archive-v11-phase23c-all-finished.json';
import v11Ch2Half from './__fixtures__/archive-v11-phase23c-ch2-half.json';
import v11Ch4Half from './__fixtures__/archive-v11-phase23c-ch4-half.json';
import v12All from './__fixtures__/archive-v12-phase23d-all.json';
import v12Ch1Half from './__fixtures__/archive-v12-phase23d-ch1-half.json';
import v12Ch5Half from './__fixtures__/archive-v12-phase23d-ch5-half.json';
import v13All from './__fixtures__/archive-v13-phase25-all.json';
import v13Ch1Half from './__fixtures__/archive-v13-phase25-ch1-half.json';
import v13Ch7Half from './__fixtures__/archive-v13-phase25-ch7-half.json';
import v14All from './__fixtures__/archive-v14-phase26-all.json';
import v14Ch1Half from './__fixtures__/archive-v14-phase26-ch1-half.json';
import v14Ch8Half from './__fixtures__/archive-v14-phase26-ch8-half.json';
import v6AllFinished from './__fixtures__/archive-v6-phase20-all-finished.json';
import v6Ch1Half from './__fixtures__/archive-v6-phase20-ch1-half.json';
import v6Ch2Half from './__fixtures__/archive-v6-phase20-ch2-half.json';
import v7AllFinished from './__fixtures__/archive-v7-phase21-all-finished.json';
import v7Ch1Half from './__fixtures__/archive-v7-phase21-ch1-half.json';
import v7Ch2Half from './__fixtures__/archive-v7-phase21-ch2-half.json';
import v8AllFinished from './__fixtures__/archive-v8-phase22-all-finished.json';
import v8Ch1Half from './__fixtures__/archive-v8-phase22-ch1-half.json';
import v8Ch2Half from './__fixtures__/archive-v8-phase22-ch2-half.json';
import v9AllFinished from './__fixtures__/archive-v9-phase23a-all-finished.json';
import v9Ch1Half from './__fixtures__/archive-v9-phase23a-ch1-half.json';
import v9Ch2Half from './__fixtures__/archive-v9-phase23a-ch2-half.json';
import { readBackup } from './backup';
import { serialize } from './codec';
import { createInitialState } from './migrate';
import { reduce } from './reducer';
import type { ProgressState } from './schema';
import { STORAGE_KEY, loadArchive, memoryStorage } from './store';

const OLD: Readonly<Record<string, unknown>> = {
  v1Ch1Finished,
  v1N10Unfinished,
  v10AllFinished,
  v10Ch1Half,
  v10Ch2Half,
  v11AllFinished,
  v11Ch2Half,
  v11Ch4Half,
  v12All,
  v12Ch1Half,
  v12Ch5Half,
  v13All,
  v13Ch1Half,
  v13Ch7Half,
  v14All,
  v14Ch1Half,
  v14Ch8Half,
  v6AllFinished,
  v6Ch1Half,
  v6Ch2Half,
  v7AllFinished,
  v7Ch1Half,
  v7Ch2Half,
  v8AllFinished,
  v8Ch1Half,
  v8Ch2Half,
  v9AllFinished,
  v9Ch1Half,
  v9Ch2Half,
};

function played(): ProgressState {
  let s = createInitialState(11);
  for (const cmd of [
    { type: 'enter', nodeId: nodeId('ch1-n1') },
    { type: 'complete', nodeId: nodeId('ch1-n1'), verdict: { matched: true, benchCount: 1, reason: 'matched' } },
    { type: 'enter', nodeId: nodeId('ch1-n2') },
    { type: 'setLanguage', language: 'en' },
  ] as const) {
    const r = reduce(s, cmd);
    if (!r.ok) {
      throw new Error(r.reason);
    }
    s = r.value;
  }
  return s;
}

describe('reading a backup', () => {
  test.each(Object.keys(OLD))('%s: the same progress, issue and list of stops as starting the game on it', async (name) => {
    const text = JSON.stringify(OLD[name]);
    const started = await loadArchive(memoryStorage({ [STORAGE_KEY]: text }), 1);
    const read = readBackup(text);
    expect(read).toEqual({ ok: true, loaded: started });
    // Written back, the two are the same bytes.
    expect(read.ok && serialize(read.loaded.state)).toBe(serialize(started.state));
  });

  test('a backup of this version comes back byte for byte', () => {
    const text = serialize(played());
    const read = readBackup(text);
    expect(read.ok && serialize(read.loaded.state)).toBe(text);
    expect(read.ok && [read.loaded.issue, read.loaded.upgraded, read.loaded.repairs]).toEqual([null, [], []]);
  });

  test('a damaged stop loses only itself, and the parent is told, as at a start', async () => {
    const json = JSON.parse(serialize(played()));
    json.album = 'x';
    json.nodes.push(['ch1-n3', { ref: {} }]);
    const text = JSON.stringify(json);
    const read = readBackup(text);
    expect(read).toEqual({ ok: true, loaded: await loadArchive(memoryStorage({ [STORAGE_KEY]: text }), 1) });
    expect(read.ok && read.loaded.issue).toBe('repaired');
    expect(read.ok && read.loaded.state.completedNodeIds.size).toBe(1);
  });

  test('what no longer fits this build (a stop that does not exist, another stop\'s ref) is left out, as at a start', async () => {
    const json = JSON.parse(serialize(played()));
    json.completedNodeIds.push('ch1-n99');
    json.nodes[1][1].ref.nodeId = 'ch1-n3';
    const text = JSON.stringify(json);
    const read = readBackup(text);
    expect(read).toEqual({ ok: true, loaded: await loadArchive(memoryStorage({ [STORAGE_KEY]: text }), 1) });
    expect(read.ok && [read.loaded.issue, read.loaded.repairs]).toEqual(['repaired', ['completed', 'ref:ch1-n2']]);
    expect(read.ok && [...read.loaded.state.completedNodeIds]).toEqual(['ch1-n1']);
  });

  test('cut short anywhere, empty, another JSON or a picture: unreadable, never a throw', () => {
    const text = JSON.stringify(v14Ch8Half);
    for (let i = 0; i < text.length; i += Math.ceil(text.length / 200)) {
      expect(readBackup(text.slice(0, i))).toEqual({ ok: false, reason: 'unreadable' });
    }
    for (const other of ['', ' ', 'null', '[]', '7', '"x"', '{}', '{"schemaVersion":1}', '{"name":"amber-blocks","version":"1.0.0"}', '\u0089PNG\r\n\u001a\n\u0000\u0000', '{"schemaVersion":1,"contentVersion":15}', '{"schemaVersion":"2"}', '{"schemaVersion":0,"contentVersion":15,"seed":1}']) {
      expect(readBackup(other)).toEqual({ ok: false, reason: 'unreadable' });
    }
  });

  test('from a newer game: said so, not taken for damage', () => {
    const json = JSON.parse(serialize(played()));
    expect(readBackup(JSON.stringify({ ...json, contentVersion: CONTENT_VERSION + 1 }))).toEqual({ ok: false, reason: 'newer' });
    expect(readBackup(JSON.stringify({ ...json, schemaVersion: 2 }))).toEqual({ ok: false, reason: 'newer' });
    // Its shape is anyone's guess: only the format number is looked at.
    expect(readBackup('{"schemaVersion":2,"stops":{}}')).toEqual({ ok: false, reason: 'newer' });
    expect(readBackup(JSON.stringify({ ...json, contentVersion: CONTENT_VERSION })).ok).toBe(true);
  });
});
