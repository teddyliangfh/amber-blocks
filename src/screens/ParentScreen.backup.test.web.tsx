/**
 * Saving a backup and restoring from one in the parents' area (Phase 29,
 * D-209, D-211). The phone's side (share sheet, download, file chooser) is
 * tested in web-shell/backup-file; here it is a stub.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CONTENT_VERSION, materialize, nodeId } from '../content';
import { RESTORE_BACKUP_KEY, STORAGE_KEY, createInitialState, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState, ProgressStorage } from '../progress';
import v1Ch1Finished from '../progress/__fixtures__/archive-v1-phase11-ch1-finished.json';
import type { PickedFile } from '../web-shell/backup-file';
import { ParentScreen, UNDO_AFTER_MS } from './ParentScreen';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('./voice', () => ({ say: () => undefined, voice: { say: () => undefined, stop: () => undefined, isSupported: () => false } }));
const mockPhone = {
  ios: false,
  home: false,
  how: 'saved' as 'saved' | 'left' | 'failed',
  saved: [] as [string, string][],
  picked: null as ((file: PickedFile) => void) | null,
};
jest.mock('../web-shell/backup-file', () => ({
  backupName: () => 'amber-blocks-2026-12-25-0907.json',
  handOver: (name: string, text: string) => {
    mockPhone.saved.push([name, text]);
    return Promise.resolve(mockPhone.how);
  },
  pickFile: (onPicked: (file: PickedFile) => void) => {
    mockPhone.picked = onPicked;
  },
}));
jest.mock('../web-shell/fullscreen', () => ({ ...jest.requireActual('../web-shell/fullscreen'), isIOS: () => mockPhone.ios, isStandalone: () => mockPhone.home }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
let container: HTMLDivElement;
let root: Root;
let now = 0;
beforeEach(() => {
  Object.assign(mockPhone, { ios: false, home: false, how: 'saved', saved: [], picked: null });
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const settle = async () => {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
};
async function open(storage: ProgressStorage) {
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ProgressProvider storage={storage}>
          <ParentScreen />
        </ProgressProvider>
      </SafeAreaProvider>,
    );
  });
  await settle();
}
const el = (id: string) => container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const text = (id: string) => el(id)?.textContent ?? null;
const press = async (id: string) => {
  const target = el(id);
  if (target === null) {
    throw new Error(`no ${id}`);
  }
  await act(async () => target.click());
  await settle();
};
const choose = async (name: string, content: string | null) => {
  await press('backup-restore');
  await act(async () => mockPhone.picked!({ name, text: content }));
  await settle();
};

// `stops` of the first ones done, `pictures` of them with their album picture.
function done(seed: number, language: 'zh' | 'en', stops: number, pictures: number): ProgressState {
  let s: ProgressState = { ...createInitialState(seed), language };
  for (let i = 1; i <= stops; i += 1) {
    const id = nodeId(`ch1-n${i}`);
    const e = reduce(s, { type: 'enter', nodeId: id });
    if (!e.ok) {
      throw new Error(e.reason);
    }
    const p = materialize(e.value.nodes.get(id)!.ref);
    const [u] = [...p.initial.units.keys()];
    const group = [...p.initial.groups.values()].find((g) => g.unitIds.includes(u!));
    const on = group === undefined ? [[u!, { x: 1, y: 1 }] as const] : group.unitIds.map((id2, k) => [id2, group.shape[k]!] as const);
    const work = { ...p.initial, bench: new Map(on), tray: p.initial.tray.map((t) => (on.some(([o]) => o === t.unitId) ? { ...t, unitId: null } : t)) };
    const c = reduce(e.value, { type: 'complete', nodeId: id, verdict: { matched: true, benchCount: 1, reason: 'matched' }, ...(i <= pictures ? { work } : {}) });
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}
const NOW = done(1, 'zh', 2, 1);
const THEN = done(2, 'en', 4, 3);
const stored = () => memoryStorage({ [STORAGE_KEY]: serialize(NOW) });
const bg = (id: string) => getComputedStyle(el(id)!).backgroundColor;

test('"saved progress" comes before the stops, "reset" stays last; inside it: status, the backup, two buttons', async () => {
  mockPhone.ios = true;
  await open(stored());
  const ids = ['lang-zh', 'home-tip', 'storage-status', 'safari-tip', 'backup-tip', 'backup-save', 'backup-restore', 'start-ch1', 'sound', 'music-guide', 'reset', 'back'];
  const all = [...container.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid'));
  expect(all.filter((id) => ids.includes(id!))).toEqual(ids);
  for (const id of ['restore-confirm', 'restore-done', 'restore-undo', 'backup-saved', 'backup-problem', 'restore-problem']) {
    expect(el(id)).toBeNull();
  }
});

test('where it says progress is kept: this browser, or the game on the home screen; the seven days and "Files" only on an iPhone', async () => {
  await open(stored());
  expect(text('storage-status')).toBe('进度会自动保存在这台设备的这个浏览器里，只有这一份。');
  expect(el('safari-tip')).toBeNull();
  expect(el('home-tip')).toBeNull();
  expect(text('backup-tip')).not.toContain('iPhone');
  act(() => root.unmount());
  root = createRoot(container);
  mockPhone.ios = true;
  await open(memoryStorage({ [STORAGE_KEY]: serialize({ ...NOW, language: 'en' }) }));
  expect(text('safari-tip')).toMatch(/^If you use Safari for seven days/);
  expect(text('home-tip')).toContain('save a backup under "Saved progress" below');
  expect(text('backup-tip')).toContain('Save a new one now and then. On iPhone: choose "Save to Files"');
  act(() => root.unmount());
  root = createRoot(container);
  mockPhone.home = true;
  await open(stored());
  expect(text('storage-status')).toBe('进度会自动保存在主屏幕上的这个游戏里，只有这一份，和 Safari 里的是分开的。之前在 Safari 里玩过的，先在那边存一份备份，再在这里恢复。');
  expect(el('safari-tip')).toBeNull();
  expect(el('home-tip')).toBeNull();
  expect(text('backup-tip')).toContain('隔一阵存一份新的。iPhone 上：存的时候选"存储到\'文件\'"');
});

test('on the home screen of an Android phone it is the browser\'s own copy: said as in the browser, nothing about a second one', async () => {
  mockPhone.home = true;
  await open(stored());
  expect(text('storage-status')).toBe('进度会自动保存在这台设备的这个浏览器里，只有这一份。');
  expect(text('backup-tip')).toBe('备份是一个文件，里面有做完的站、作品册和自由玩的积木。换手机，或者进度没了，都用它恢复。隔一阵存一份新的。');
  expect(el('home-tip')).toBeNull();
  await press('lang-en');
  expect(text('storage-status')).toBe('Progress is saved automatically in this browser on this device. It is the only copy.');
  expect(text('backup-tip')).toBe('A backup is a file with the finished stops, the album and the free-play blocks. Use it on a new phone, or if progress is ever lost. Save a new one now and then.');
});

describe('saving a backup', () => {
  test('hands over the archive as it is saved, in the tap itself, and says the name', async () => {
    const storage = stored();
    await open(storage);
    act(() => {
      el('backup-save')!.click();
      expect(mockPhone.saved).toEqual([['amber-blocks-2026-12-25-0907.json', serialize(NOW)]]);
    });
    await settle();
    expect(mockPhone.saved[0]![1]).toBe(await storage.getItem(STORAGE_KEY));
    expect(text('backup-saved')).toBe('已存成文件：amber-blocks-2026-12-25-0907.json（做完 2 站，作品册 1 张）。请去看一眼，确认它在。');
    await press('lang-en');
    expect(text('backup-saved')).toBe('Saved as a file: amber-blocks-2026-12-25-0907.json (finished stops 2, album pictures 1). Please check that it is there.');
  });

  test('what is in the file is counted when it is saved: an empty one says so, and later changes leave the words alone', async () => {
    await open(stored());
    await press('backup-save');
    await press('reset');
    await press('reset-yes');
    expect(text('backup-saved')).toContain('（做完 2 站，作品册 1 张）');
    await press('backup-save');
    expect(text('backup-saved')).toContain('（做完 0 站，作品册 0 张）');
    await press('reset-undo');
    expect(text('backup-saved')).toContain('（做完 0 站，作品册 0 张）');
  });

  test('the sheet stays open while progress changes: the count is of what was handed over', async () => {
    await open(stored());
    await act(async () => {
      el('backup-save')!.click();
      el('reset')!.click();
    });
    await press('reset-yes');
    expect(JSON.parse(mockPhone.saved[0]![1]).completedNodeIds).toHaveLength(2);
    expect(text('backup-saved')).toContain('（做完 2 站，作品册 1 张）');
  });

  test('the sheet closed: nothing said; it did not work: said so', async () => {
    await open(stored());
    mockPhone.how = 'left';
    await press('backup-save');
    expect([el('backup-saved'), el('backup-problem')]).toEqual([null, null]);
    mockPhone.how = 'failed';
    await press('backup-save');
    expect(text('backup-problem')).toBe('备份没有存成，请再试一次。');
    mockPhone.how = 'saved';
    await press('backup-save');
    expect(el('backup-problem')).toBeNull();
    expect(el('backup-saved')).not.toBeNull();
  });
});

describe('restoring from a backup', () => {
  test('the parent sees what is in it and what is here first; cancel is the bright one and changes nothing', async () => {
    const storage = stored();
    await open(storage);
    await choose('给奶奶的备份.json', serialize(THEN));
    expect([...el('restore-preview')!.children].map((c) => c.textContent)).toEqual(['给奶奶的备份.json', '备份里：做完 4 站，作品册 3 张。', '现在：做完 2 站，作品册 1 张。']);
    expect(text('restore-confirm')).toContain('恢复后，现在的进度会整个换成备份里的。取消恢复');
    expect(bg('restore-no')).not.toBe(bg('restore-yes'));
    expect(bg('restore-yes')).toBe('rgb(255, 255, 255)');
    // In place of the two buttons.
    expect([el('backup-save'), el('backup-restore')]).toEqual([null, null]);
    await press('restore-no');
    expect(el('restore-confirm')).toBeNull();
    expect(el('backup-restore')).not.toBeNull();
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(NOW));
    expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBeNull();
    expect(el('restore-done')).toBeNull();
  });

  test('restored, in the backup\'s language; taken back, all as before', async () => {
    const storage = stored();
    await open(storage);
    await choose('a.json', serialize(THEN));
    await press('restore-yes');
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
    expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBe(serialize(NOW));
    expect(el('restore-confirm')).toBeNull();
    expect(text('restore-done')).toBe('Restored. You can still undo it until you leave the parents\' area.');
    now += UNDO_AFTER_MS;
    await press('restore-undo');
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(NOW));
    expect([el('restore-done'), el('restore-undo')]).toEqual([null, null]);
    expect(text('storage-status')).toBe('进度会自动保存在这台设备的这个浏览器里，只有这一份。');
  });

  test('"restore" tapped twice restores once, and the second tap never lands on "undo"', async () => {
    const storage = stored();
    await open(storage);
    await choose('a.json', serialize(THEN));
    const yes = el('restore-yes')!;
    await act(async () => {
      yes.click();
      yes.click();
    });
    await settle();
    expect(await storage.getItem(RESTORE_BACKUP_KEY)).toBe(serialize(NOW));
    now += UNDO_AFTER_MS - 1;
    await press('restore-undo');
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
    expect(el('restore-undo')).not.toBeNull();
    now += 1;
    await press('restore-undo');
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(NOW));
  });

  test('a file that is no backup, one from a newer game, and full storage: each says why, in the language now, and nothing changes', async () => {
    let refuse = false;
    const base = stored();
    await open({ ...base, setItem: (k, v) => (refuse ? Promise.reject(new Error('QuotaExceededError')) : base.setItem(k, v)) });
    for (const content of [null, '', '{"a":1}', serialize(THEN).slice(0, 300)]) {
      await choose('x.json', content);
      expect(text('restore-problem')).toBe('这个文件读不了。它可能不是这个游戏的备份，或者已经损坏。现在的进度没有变。');
      expect(el('restore-confirm')).toBeNull();
    }
    await choose('x.json', serialize({ ...THEN, contentVersion: CONTENT_VERSION + 1 }));
    expect(text('restore-problem')).toMatch(/^这份备份是更新的版本存的/);
    await press('lang-en');
    expect(text('restore-problem')).toMatch(/^This backup was saved by a newer version/);
    await press('lang-zh');
    // A good one next: the message goes, and comes back only for its own trouble.
    await choose('a.json', serialize(THEN));
    expect(el('restore-problem')).toBeNull();
    refuse = true;
    await press('restore-yes');
    expect(text('restore-problem')).toBe('没有恢复成，可能是存储已满。现在的进度没有变。');
    expect([el('restore-confirm'), el('restore-done'), el('restore-undo')]).toEqual([null, null, null]);
    expect(await base.getItem(STORAGE_KEY)).toBe(serialize(NOW));
    expect(text('storage-status')).toBe('进度会自动保存在这台设备的这个浏览器里，只有这一份。');
  });

  test('an old backup says what the upgrade put away, as at a start; the undo takes the notice with it', async () => {
    await open(stored());
    await choose('old.json', JSON.stringify(v1Ch1Finished));
    await press('restore-yes');
    expect(text('storage-status')).toBe('题库更新过，存档已自动升级，完成记录和语言都保留。');
    expect(text('storage-upgraded')).toContain('数字岛 第 14 站、数字岛 第 17 站');
    now += UNDO_AFTER_MS;
    await press('restore-undo');
    expect(el('storage-upgraded')).toBeNull();
    expect(text('storage-status')).toBe('进度会自动保存在这台设备的这个浏览器里，只有这一份。');
  });

  test('only the last of a clear and a restore can be taken back', async () => {
    const storage = stored();
    await open(storage);
    await press('reset');
    await press('reset-yes');
    expect(el('reset-undo')).not.toBeNull();
    await choose('a.json', serialize(THEN));
    await press('restore-yes');
    expect([el('reset-undo'), el('reset-cleared')]).toEqual([null, null]);
    expect(el('restore-undo')).not.toBeNull();
    await press('reset');
    await press('reset-yes');
    expect([el('restore-undo'), el('restore-done')]).toEqual([null, null]);
    await press('reset-undo');
    expect(await storage.getItem(STORAGE_KEY)).toBe(serialize(THEN));
  });
});

test('playing in memory only: a backup can still be saved, but not restored; read again, and an older clear is no longer offered back', async () => {
  const base = stored();
  let broken = true;
  await open({ ...base, getItem: (key) => (broken ? Promise.reject(new Error('SecurityError')) : base.getItem(key)) });
  expect(el('backup-restore')).toBeNull();
  await press('backup-save');
  expect(JSON.parse(mockPhone.saved[0]![1]).schemaVersion).toBe(1);
  await press('reset');
  await press('reset-yes');
  await press('storage-retry');
  expect(el('reset-undo')).not.toBeNull();
  broken = false;
  await press('storage-retry');
  expect(el('reset-undo')).toBeNull();
  expect(el('backup-restore')).not.toBeNull();
  expect(await base.getItem(STORAGE_KEY)).toBe(serialize(NOW));
});

test('an unreadable save points to the backup just below', async () => {
  await open(memoryStorage({ [STORAGE_KEY]: '{oops' }));
  expect(text('storage-status')).toBe('原来的存档读不出来，已经重新开始（原内容另留了一份）。如果存过备份，可以在下面恢复。');
  await choose('a.json', serialize(THEN));
  await press('restore-yes');
  expect(text('storage-status')).toBe('Progress is saved automatically in this browser on this device. It is the only copy.');
});

test('the phone app has neither button', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios' as typeof Platform.OS);
  await open(stored());
  expect(el('storage-status')).not.toBeNull();
  expect([el('backup-tip'), el('backup-save'), el('backup-restore')]).toEqual([null, null, null]);
});
