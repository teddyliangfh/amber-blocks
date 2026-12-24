import type { CancelStrike } from '../audio-i18n';
import type { MelodyNote } from '../music-core';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { audioNow, ring } from './sound';

// "Jingle Bells" (James Pierpont, 1857: public domain), the whole chorus on
// Christmas Island's bells, for its done page (PRD §2, §7.3).

// One beat. The bells' stop plays its phrases back at the same pace.
export const CAROL_BEAT_MS = 300;
// How loud it plays: under a bell the child strikes herself (1).
export const CAROL_GAIN = 0.8;
// The scheduler: every CAROL_TICK_MS it hands the audio clock the notes due
// within CAROL_AHEAD_MS. Not all 19 seconds at once: a mute switched on in the
// middle then holds from the next note. Late by less than the gap between the
// two, a timer is never heard.
export const CAROL_TICK_MS = 100;
export const CAROL_AHEAD_MS = 300;

export interface CarolNote {
  readonly n: MelodyNote;
  readonly beats: number;
}

const line = (notes: ReadonlyArray<MelodyNote>, beats: ReadonlyArray<number>): ReadonlyArray<CarolNote> => notes.map((n, i) => ({ n, beats: beats[i]! }));

const ONE = line([3, 3, 3, 3, 3, 3], [1, 1, 2, 1, 1, 2]);
const TWO = line([3, 5, 1, 2, 3], [1, 1, 1.5, 0.5, 4]);
// 7 beats: the fourth line's first two half-beats are its upbeat.
const THREE = line([4, 4, 4, 4, 4, 3, 3], [1, 1, 1.5, 0.5, 1, 1, 1]);
// "…one-horse open sleigh, hey!": the first half ends up in the air, the second at home.
const FOUR_A = line([3, 3, 3, 2, 2, 3, 2, 5], [0.5, 0.5, 1, 1, 1, 1, 2, 2]);
const FOUR = line([3, 3, 5, 5, 4, 2, 1], [0.5, 0.5, 1, 1, 1, 1, 4]);

// 64 beats, 19.2 s.
export const JINGLE_BELLS: ReadonlyArray<CarolNote> = [...ONE, ...TWO, ...THREE, ...FOUR_A, ...ONE, ...TWO, ...THREE, ...FOUR];

export interface Carol {
  // No note starts after it (the one sounding fades by itself, within a
  // second or so). Safe to call twice, and after the end.
  readonly cancel: () => void;
  // 0: there is no sound to play it with (nothing touched yet, or native).
  readonly durationMs: number;
}

// Plays it from now, on the audio clock. It stops by itself when the page goes
// out of sight: a hidden page's timers come about once a second, and music
// from a page nobody sees is a nuisance.
export function playCarol(): Carol {
  const start = audioNow();
  if (start === null) {
    return { cancel: () => undefined, durationMs: 0 };
  }
  const beat = CAROL_BEAT_MS / 1000;
  let next = 0;
  let due = start;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let handed: CancelStrike[] = [];
  let off: () => void = () => undefined;
  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    // The ones not sounded yet are taken back; for the others this does nothing.
    handed.forEach((c) => c());
    handed = [];
    off();
  };
  const tick = () => {
    timer = null;
    // The clock stands still while the context sleeps (a call): wait with it.
    const now = audioNow();
    while (now !== null && next < JINGLE_BELLS.length && due <= now + CAROL_AHEAD_MS / 1000) {
      const { n, beats } = JINGLE_BELLS[next]!;
      handed.push(ring(n, CAROL_GAIN, due));
      due += beats * beat;
      next += 1;
    }
    if (next < JINGLE_BELLS.length) {
      timer = setTimeout(tick, CAROL_TICK_MS);
    }
  };
  tick();
  off = onVisibilityChange(() => {
    if (!isPageVisible()) {
      cancel();
    }
  });
  return { cancel, durationMs: JINGLE_BELLS.reduce((sum, x) => sum + x.beats, 0) * CAROL_BEAT_MS };
}
