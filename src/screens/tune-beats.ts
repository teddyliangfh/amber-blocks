import type { TuneId } from '../content';
import type { MelodyNote, MelodySpec } from '../music-core';
import { LIT_MS, PLAYBACK_STEP_MS } from './melody-hints';

// The songs' own rhythm (Phase 30, review audio-1): how long each note lasts
// when what she played is played back, a phrase just done or the whole tune.
// Only there: Amber plays a phrase first a note every LISTEN_STEP_MS, to sing
// its names, and the child's own playing is never timed. Not in the catalog:
// what a stop deals (its fingerprint) does not change with how it is played
// back.

export interface Rhythm {
  // How long one beat is.
  readonly beatMs: number;
  // The length of every note in beats, phrase by phrase.
  readonly beats: ReadonlyArray<ReadonlyArray<number>>;
}

// Do-Re-Mi line by line, each known by its notes: the stops that practise a
// few of its lines have no song's name.
export const DO_RE_MI_LINES: ReadonlyArray<{ readonly notes: ReadonlyArray<MelodyNote>; readonly beats: ReadonlyArray<number> }> = [
  { notes: [1, 2, 3, 1, 3, 1, 3], beats: [1.5, 0.5, 1.5, 0.5, 1, 1, 2] },
  { notes: [2, 3, 4, 4, 3, 2, 4], beats: [1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 4] },
  { notes: [3, 4, 5, 3, 5, 3, 5], beats: [1.5, 0.5, 1.5, 0.5, 1, 1, 2] },
  { notes: [4, 5, 6, 6, 5, 4, 6], beats: [1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 4] },
  { notes: [5, 1, 2, 3, 4, 5, 6], beats: [1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 4] },
  { notes: [6, 2, 3, 4, 5, 6, 7], beats: [1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 4] },
  // Runs straight on into the last line.
  { notes: [7, 3, 4, 5, 6, 7, 8], beats: [1.5, 0.5, 0.5, 0.5, 0.5, 0.5, 2] },
  { notes: [8, 7, 6, 4, 7, 5, 8], beats: [1, 1, 1, 1, 1, 1, 4] },
];

const TWINKLE_LINE = [1, 1, 1, 1, 1, 1, 2];

// Music Island's five songs. A beat is as long as a note of an exercise; the
// painter's song is a quick one.
export const TUNE_BEATS: Readonly<Partial<Record<TuneId, Rhythm>>> = {
  hotcrossbuns: { beatMs: PLAYBACK_STEP_MS, beats: [[1, 1, 2], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], [1, 1, 2]] },
  mary: { beatMs: PLAYBACK_STEP_MS, beats: [[1, 1, 1, 1, 1, 1, 2], [1, 1, 2, 1, 1, 2], [1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 4]] },
  painter: { beatMs: 300, beats: [[1, 1, 1, 1, 1, 1, 2], [1, 1, 1, 1, 4], [1, 1, 1, 1, 1, 1, 2], [1, 1, 1, 1, 4]] },
  twinkle: { beatMs: PLAYBACK_STEP_MS, beats: [TWINKLE_LINE, TWINKLE_LINE, TWINKLE_LINE, TWINKLE_LINE, TWINKLE_LINE, TWINKLE_LINE] },
  doremi: { beatMs: PLAYBACK_STEP_MS, beats: DO_RE_MI_LINES.map((l) => l.beats) },
};

// The rhythm a stop is played back in: its song's; without a song's name,
// Do-Re-Mi's when every phrase is one of its lines; else (an exercise, or a
// table that no longer fits the notes) a beat a note, PLAYBACK_STEP_MS.
export function rhythmOf({ tune, phrases }: Pick<MelodySpec, 'tune' | 'phrases'>): Rhythm {
  const song = TUNE_BEATS[(tune ?? '') as TuneId];
  if (song !== undefined && phrases.every((p, i) => song.beats[i]?.length === p.length)) {
    return { beatMs: song.beatMs, beats: song.beats.slice(0, phrases.length) };
  }
  const lines = phrases.map((p) => DO_RE_MI_LINES.find((l) => l.notes.join() === p.join())?.beats);
  if (lines.every((l) => l !== undefined)) {
    return { beatMs: PLAYBACK_STEP_MS, beats: lines };
  }
  return { beatMs: PLAYBACK_STEP_MS, beats: phrases.map((p) => p.map(() => 1)) };
}

// When each note starts, in ms from the first, all phrases in one row.
export function noteTimes({ beatMs, beats }: Rhythm): ReadonlyArray<number> {
  let at = 0;
  return beats.flat().map((b) => {
    const start = at;
    at += b * beatMs;
    return start;
  });
}

// How long before the next note a key Amber plays is up again: the same key
// twice is seen to be pressed twice.
export const KEY_UP_MS = 80;
// How long a played-back key shows down, `next` ms before the next note
// (null: the last): LIT_MS, or less before a short one (half a beat is 210).
export function litFor(next: number | null): number {
  return next === null ? LIT_MS : Math.min(LIT_MS, next - KEY_UP_MS);
}
