import type { CancelStrike } from '../audio-i18n';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { CAROL_AHEAD_MS, CAROL_TICK_MS } from './carol';
import type { Carol } from './carol';
import { BELL_DO, audioNow, ringKey } from './sound';

// "Auld Lang Syne" (a traditional Scots tune; the words are Burns's, 1788:
// public domain), one verse on the bells: New Year's Eve's fireworks go up to
// it, and it is Fireworks Island's done page's (its PRD §6.3).

export const AULD_BEAT_MS = 420;
// Like the carol, under a bell the child strikes herself (1).
export const AULD_GAIN = 0.7;

export interface AuldNote {
  // Semitones from the bells' do: it starts on the so below.
  readonly semi: number;
  readonly beats: number;
}

const bar = (...notes: ReadonlyArray<readonly [number, number]>): ReadonlyArray<AuldNote> => notes.map(([semi, beats]) => ({ semi, beats }));

// 32 beats, 13.4 s. Beat 0 is the upbeat, so the bars start on beats 1, 5, 9 …
export const AULD_LANG_SYNE: ReadonlyArray<AuldNote> = [
  ...bar([-5, 1]),
  ...bar([0, 1.5], [0, 0.5], [0, 1], [4, 1]),
  ...bar([2, 1.5], [0, 0.5], [2, 1], [4, 1]),
  ...bar([0, 1.5], [0, 0.5], [4, 1], [7, 1]),
  ...bar([9, 3], [9, 1]),
  ...bar([7, 1.5], [4, 0.5], [4, 1], [0, 1]),
  ...bar([2, 1.5], [0, 0.5], [2, 1], [4, 1]),
  ...bar([0, 1.5], [-3, 0.5], [-3, 1], [-5, 1]),
  ...bar([0, 3]),
];

export const AULD_MS = AULD_LANG_SYNE.reduce((sum, x) => sum + x.beats, 0) * AULD_BEAT_MS;

// Plays it from now on the audio clock, the way playCarol does (a little
// ahead at a time; the page going out of sight ends it). `fromMs`: from that
// far into it, for the show coming back from the menu; a note already under
// way there is left out.
export function playAuld(fromMs = 0): Carol {
  const start = audioNow();
  if (start === null) {
    return { cancel: () => undefined, durationMs: 0 };
  }
  let next = 0;
  let at = 0;
  while (next < AULD_LANG_SYNE.length && at < fromMs) {
    at += AULD_LANG_SYNE[next]!.beats * AULD_BEAT_MS;
    next += 1;
  }
  let due = start + (at - fromMs) / 1000;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let handed: CancelStrike[] = [];
  let off: () => void = () => undefined;
  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    handed.forEach((c) => c());
    handed = [];
    off();
  };
  const tick = () => {
    timer = null;
    // The clock stands still while the context sleeps (a call): wait with it.
    const now = audioNow();
    while (now !== null && next < AULD_LANG_SYNE.length && due <= now + CAROL_AHEAD_MS / 1000) {
      const { semi, beats } = AULD_LANG_SYNE[next]!;
      handed.push(ringKey(BELL_DO + semi, AULD_GAIN, due));
      due += (beats * AULD_BEAT_MS) / 1000;
      next += 1;
    }
    if (next < AULD_LANG_SYNE.length) {
      timer = setTimeout(tick, CAROL_TICK_MS);
    }
  };
  tick();
  off = onVisibilityChange(() => {
    if (!isPageVisible()) {
      cancel();
    }
  });
  return { cancel, durationMs: Math.max(0, AULD_MS - fromMs) };
}
