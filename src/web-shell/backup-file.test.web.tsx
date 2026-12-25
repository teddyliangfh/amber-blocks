/**
 * Handing the backup file to the phone and getting one back (Phase 29). jsdom
 * stands in for the page; the share sheet is a stub.
 */
import { MAX_BACKUP_BYTES, backupName, handOver, pickFile } from './backup-file';
import type { Phone, PickedFile } from './backup-file';

const TEXT = '{"schemaVersion":1,"language":"zh","note":"数字岛"}';
const NAME = 'amber-blocks-2026-12-25-0907.json';

const named = (name: string) => Object.assign(new Error(name), { name });
function phone(over: Partial<Phone> = {}) {
  return { ios: true, standalone: false, canShare: jest.fn(() => true), share: jest.fn(() => Promise.resolve()), download: jest.fn(), ...over };
}
const read = (file: Blob) =>
  new Promise<string>((done) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.readAsText(file);
  });

test('the name says when, in the phone\'s own time', () => {
  expect(backupName(new Date(2026, 11, 25, 9, 7))).toBe(NAME);
  expect(backupName(new Date(2027, 0, 1, 23, 59))).toBe('amber-blocks-2027-01-01-2359.json');
});

describe('saving', () => {
  test('iPhone: the share sheet is asked for in the tap itself, with the file as it is', async () => {
    const p = phone();
    const done = handOver(NAME, TEXT, p);
    // Before anything is waited for: Safari allows it only during the tap.
    expect(p.share).toHaveBeenCalledTimes(1);
    const file = ((p.share as jest.Mock).mock.calls as [File][])[0]![0];
    expect(p.canShare).toHaveBeenCalledWith(file);
    expect(file.name).toBe(NAME);
    expect(await read(file)).toBe(TEXT);
    expect(await done).toBe('saved');
    expect(p.download).not.toHaveBeenCalled();
  });

  test('iPhone: the parent closes the sheet, or taps again while it is open: nothing is said or done', async () => {
    for (const standalone of [false, true]) {
      for (const name of ['AbortError', 'InvalidStateError']) {
        const p = phone({ standalone, share: jest.fn(() => Promise.reject(named(name))) });
        expect(await handOver(NAME, TEXT, p)).toBe('left');
        expect(p.download).not.toHaveBeenCalled();
      }
    }
  });

  test('iPhone, no sheet or it breaks: Safari downloads; the game on the home screen says it did not work, and never downloads', async () => {
    const broken: Partial<Phone>[] = [
      { canShare: () => false },
      { canShare: () => { throw named('TypeError'); } },
      { share: () => Promise.reject(named('NotAllowedError')) },
      { share: () => { throw named('TypeError'); } },
    ];
    for (const over of broken) {
      const safari = phone(over);
      expect(await handOver(NAME, TEXT, safari)).toBe('saved');
      expect((safari.download as jest.Mock).mock.calls).toEqual([[NAME, TEXT]]);
      const home = phone({ ...over, standalone: true });
      expect(await handOver(NAME, TEXT, home)).toBe('failed');
      expect(home.download).not.toHaveBeenCalled();
    }
  });

  test('any other phone or computer downloads, the share sheet or not', async () => {
    for (const standalone of [false, true]) {
      const p = phone({ ios: false, standalone });
      expect(await handOver(NAME, TEXT, p)).toBe('saved');
      expect(p.share).not.toHaveBeenCalled();
      expect((p.download as jest.Mock).mock.calls).toEqual([[NAME, TEXT]]);
    }
  });

  test('a download that breaks is reported', async () => {
    const p = phone({ ios: false, download: () => { throw named('SecurityError'); } });
    expect(await handOver(NAME, TEXT, p)).toBe('failed');
  });

  test('the real page: a link with the name, the bytes as they are, of a type no browser opens in the tab; the address outlives the tap', async () => {
    jest.useFakeTimers();
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    const clicked: { href: string; download: string; attached: boolean }[] = [];
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download, attached: this.isConnected });
    });
    const url = URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    const before = { ...url };
    url.createObjectURL = (b: Blob) => `blob:x/${blobs.push(b)}`;
    url.revokeObjectURL = (u: string) => revoked.push(u);
    try {
      expect(await handOver(NAME, TEXT)).toBe('saved');
      expect(clicked).toEqual([{ href: 'blob:x/1', download: NAME, attached: true }]);
      expect(blobs[0]!.type).toBe('application/octet-stream');
      expect(document.querySelector('a')).toBeNull();
      jest.advanceTimersByTime(5000);
      expect(revoked).toEqual([]);
      jest.advanceTimersByTime(120000);
      expect(revoked).toEqual(['blob:x/1']);
    } finally {
      jest.useRealTimers();
      Object.assign(url, { createObjectURL: undefined, revokeObjectURL: undefined }, before);
      click.mockRestore();
    }
    expect(await read(blobs[0]!)).toBe(TEXT);
  });
});

describe('choosing a file', () => {
  const inputs = () => [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')];
  let opened: HTMLInputElement[];
  let click: jest.SpyInstance;
  beforeEach(() => {
    opened = [];
    click = jest.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      expect(this.isConnected).toBe(true);
      opened.push(this);
    });
  });
  afterEach(() => {
    click.mockRestore();
    inputs().forEach((i) => i.remove());
  });
  const choose = (input: HTMLInputElement, file: { size?: number } & Blob) => {
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
  };
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 50 && !done(); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
  };

  test('a hidden input on the page, gone once a file is chosen; no kind of file is ruled out', async () => {
    const got: PickedFile[] = [];
    pickFile((f) => got.push(f));
    expect(inputs()).toEqual(opened);
    expect(opened[0]!.hasAttribute('accept')).toBe(false);
    choose(opened[0]!, new File([TEXT], 'renamed.txt'));
    expect(inputs()).toHaveLength(0);
    await until(() => got.length > 0);
    expect(got).toEqual([{ name: 'renamed.txt', text: TEXT }]);
  });

  test('cancelled: gone, nothing said; where the browser does not say so, the next try replaces it', async () => {
    const got: PickedFile[] = [];
    pickFile((f) => got.push(f));
    opened[0]!.dispatchEvent(new Event('cancel'));
    expect(inputs()).toHaveLength(0);
    pickFile((f) => got.push(f)); // an old Safari: no event at all
    pickFile((f) => got.push(f));
    expect(inputs()).toEqual([opened[2]]);
    choose(opened[2]!, new File([TEXT], 'b.json'));
    await until(() => got.length > 0);
    expect(got.map((f) => f.name)).toEqual(['b.json']);
  });

  test('two in a row: only the last one chosen counts, whichever is read first', async () => {
    const got: PickedFile[] = [];
    pickFile((f) => got.push(f));
    choose(opened[0]!, new File([TEXT.repeat(2000)], 'a.json'));
    pickFile((f) => got.push(f));
    choose(opened[1]!, new File([TEXT], 'b.json'));
    await until(() => got.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(got.map((f) => f.name)).toEqual(['b.json']);
  });

  test('too big to be a backup, or it cannot be read: no text', async () => {
    const got: PickedFile[] = [];
    pickFile((f) => got.push(f));
    const readAs = jest.spyOn(FileReader.prototype, 'readAsText');
    choose(opened[0]!, Object.defineProperty(new File(['x'], 'big.json'), 'size', { value: MAX_BACKUP_BYTES + 1 }));
    await until(() => got.length > 0);
    expect(readAs).not.toHaveBeenCalled();
    readAs.mockImplementation(function (this: FileReader) {
      setTimeout(() => this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>), 0);
    });
    pickFile((f) => got.push(f));
    choose(opened[1]!, new File([TEXT], 'gone.json'));
    await until(() => got.length > 1);
    readAs.mockRestore();
    expect(got).toEqual([{ name: 'big.json', text: null }, { name: 'gone.json', text: null }]);
  });
});

test('without a page (native) there is nothing to choose from', () => {
  const got = jest.fn();
  pickFile(got, null);
  expect(got).not.toHaveBeenCalled();
});
