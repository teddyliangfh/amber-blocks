import { isIOS, isStandalone } from './fullscreen';

// A backup out of the page and back in (Phase 29, D-209). Out: the share sheet
// on an iPhone or iPad ("Save to Files"), a download anywhere else. In: the
// browser's own file chooser. The phone is injectable for tests; nothing throws.

export interface Phone {
  readonly ios: boolean;
  // Opened from the home screen.
  readonly standalone: boolean;
  readonly canShare: (file: File) => boolean;
  readonly share: (file: File) => Promise<void>;
  readonly download: (name: string, text: string) => void;
}

// How long the download's address stays good: Safari starts reading it after the tap.
const KEEP_URL_MS = 60000;

function download(name: string, text: string): void {
  // Not application/json: iOS Safari opens some text types in the tab instead of
  // downloading them (WebKit 263608).
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_URL_MS);
}

function phone(): Phone {
  return {
    ios: isIOS(),
    standalone: isStandalone(),
    canShare: (file) => navigator.canShare?.({ files: [file] }) ?? false,
    share: (file) => navigator.share({ files: [file] }),
    download,
  };
}

// saved: handed to the phone. left: the parent closed the share sheet, or
// tapped again while it was open; nothing to say. failed: say so.
export type HandedOver = 'saved' | 'left' | 'failed';

// Call it in the tap itself: Safari opens the share sheet only there, so
// nothing may be awaited before `share`.
export function handOver(name: string, text: string, p: Phone = phone()): Promise<HandedOver> {
  const byDownload = (): HandedOver => {
    try {
      p.download(name, text);
      return 'saved';
    } catch {
      return 'failed';
    }
  };
  if (!p.ios) {
    return Promise.resolve(byDownload());
  }
  // In the game on the home screen a download link leads to a preview page with
  // no way back (WebKit 236943, 231892, 275288): never there.
  const otherwise = (): HandedOver => (p.standalone ? 'failed' : byDownload());
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (!p.canShare(file)) {
      return Promise.resolve(otherwise());
    }
    return p.share(file).then(
      () => 'saved',
      (error: unknown) => {
        const why = (error as { name?: unknown } | null)?.name;
        return why === 'AbortError' || why === 'InvalidStateError' ? 'left' : otherwise();
      },
    );
  } catch {
    return Promise.resolve(otherwise());
  }
}

// "amber-blocks-2026-12-25-0907.json", the phone's own time.
export function backupName(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `amber-blocks-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}.json`;
}

// Far above any archive; a bigger file is something else and is not read.
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export interface PickedFile {
  readonly name: string;
  // Null when it is too big to be a backup or could not be read.
  readonly text: string | null;
}

function textOf(file: File): Promise<string | null> {
  if (file.size > MAX_BACKUP_BYTES) {
    return Promise.resolve(null);
  }
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => done(null);
    reader.readAsText(file);
  });
}

let chooser: HTMLInputElement | null = null;
let turn = 0;

// Opens the file chooser; `onPicked` hears only about a file, and only about the
// last one asked for. Older Safaris do not say when the chooser is cancelled,
// so nothing waits for it: the input left behind goes when the next one comes.
export function pickFile(onPicked: (file: PickedFile) => void, page: Document | null = globalThis.document ?? null): void {
  if (page === null) {
    return;
  }
  chooser?.remove();
  turn += 1;
  const mine = turn;
  // On the page while it is open: Safari drops one that is not. No `accept`:
  // with it a renamed backup is grey on a phone and cannot be chosen.
  const input = page.createElement('input');
  chooser = input;
  input.type = 'file';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.style.cssText = 'position:fixed;left:50%;top:50%;width:1px;height:1px;opacity:0;pointer-events:none';
  input.addEventListener('cancel', () => input.remove());
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (file === undefined) {
      return;
    }
    void textOf(file).then((text) => {
      if (mine === turn) {
        onPicked({ name: file.name, text });
      }
    });
  });
  page.body.appendChild(input);
  input.click();
}
