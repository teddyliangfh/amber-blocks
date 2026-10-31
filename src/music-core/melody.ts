import { C4, isBlack, jianpuOf, keyOf } from './pitch';
import type { Key } from './pitch';

// Playing along (Music Island, PRD §4.1, §9.1; Phase 25a): a stop is a tune
// cut into phrases of score digits; the child presses the key of the digit
// that is "now", and a right key moves on. Nothing is timed and nothing is
// scored: a wrong key only counts towards lighting the right one (the host's
// GLOW_AFTER_WRONG). Pure: the host (screens/MusicPlay.tsx) owns the state,
// the timers, the sound and the drawing; this file only judges a press.

// A digit on the score: 1 – 7 are do … ti in the middle octave, 8 is high do
// (1̇, the keyboard's eighth white key, C5). Phase one has no low notes, no
// rests and no lengths.
export type MelodyNote = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const HIGH_DO: MelodyNote = 8;

export interface MelodySpec {
  // The highest digit the tune uses (3 – 8); only the tune, never the keyboard.
  readonly range: number;
  // 'glow': the key to press lights by itself (a stop that brings in a new
  // note); 'digit': read the score, the key lights only after a miss or help.
  readonly cue: 'glow' | 'digit';
  readonly phrases: ReadonlyArray<ReadonlyArray<MelodyNote>>;
  // The song's name (null or left out: a stop without one).
  readonly tune?: string | null;
  // Phrase progress is saved when the child leaves (progress `melody`).
  readonly resume?: boolean;
}

export interface MelodyState {
  // The phrase being played; phrases.length once the tune is done.
  readonly phrase: number;
  // The note of that phrase that is "now".
  readonly note: number;
  // Wrong white keys since the last right one (black keys never count).
  readonly wrong: number;
  // The help level asked for on this note (0 – 3); a right key clears it.
  readonly help: number;
  // Whether Amber has played this phrase through once (listen first).
  readonly listened: boolean;
}

export type MelodyEvent = 'hit' | 'miss' | 'phrase-done' | 'done' | 'ignored';

export interface Pressed {
  readonly state: MelodyState;
  readonly event: MelodyEvent;
}

// What a black key is (PRD §11 #3 `BLACK_KEY_MISS`, the host's constant):
// 'ignore' sounds and is never judged; 'miss' counts as a wrong key.
export type BlackKeyRule = 'ignore' | 'miss';

export const START: MelodyState = { phrase: 0, note: 0, wrong: 0, help: 0, listened: false };

// The key a digit plays: 1 – 7 from C4, 8 is C5.
export function keyOfNote(note: MelodyNote, tonic: Key = C4): Key {
  return note === HIGH_DO ? keyOf({ degree: 1, octave: 1 }, tonic) : keyOf({ degree: note as 1 | 2 | 3 | 4 | 5 | 6 | 7, octave: 0 }, tonic);
}

// The digit a white key plays on the C4 – C5 keyboard, or null (a black key,
// or a key off that octave).
export function noteOfKey(key: Key, tonic: Key = C4): MelodyNote | null {
  const j = jianpuOf(key, tonic);
  if (j === null || j.octave < 0 || (j.octave === 1 && j.degree !== 1)) {
    return null;
  }
  return (j.octave === 1 ? HIGH_DO : j.degree) as MelodyNote;
}

// Every note of the tune, in order.
export function notesOf(spec: MelodySpec): ReadonlyArray<MelodyNote> {
  return spec.phrases.flat();
}

// The digits the tune uses, each once, low to high (its "work": one block each).
export function degreesUsed(spec: MelodySpec): ReadonlyArray<MelodyNote> {
  return [...new Set(notesOf(spec))].sort((a, b) => a - b);
}

export function isDone(spec: MelodySpec, state: MelodyState): boolean {
  return state.phrase >= spec.phrases.length;
}

// The digit that is "now", or null once the tune is done.
export function targetOf(spec: MelodySpec, state: MelodyState): MelodyNote | null {
  return spec.phrases[state.phrase]?.[state.note] ?? null;
}

// The key that glows (PRD §4.3 level 0 – 1): on a 'glow' stop always; on a
// 'digit' stop once `afterWrong` wrong keys were pressed on this note (never
// when it is 0, the host's "off"), or once help was asked for.
export function glowOf(spec: MelodySpec, state: MelodyState, afterWrong: number): MelodyNote | null {
  const target = targetOf(spec, state);
  if (target === null) {
    return null;
  }
  const lit = spec.cue === 'glow' || state.help >= 1 || (afterWrong > 0 && state.wrong >= afterWrong);
  return lit ? target : null;
}

// One press (the first finger only: the host sends the others to the piano
// and never here). `key` null: a touch the host does not judge (the wrist
// strip). A black key is 'ignored' (or a miss, by `blackKeys`); a press on a
// finished tune is 'ignored'. The right key moves on: to the next note
// ('hit'), the next phrase ('phrase-done', listened again from the start) or
// past the last phrase ('done'). A wrong white key is a 'miss' and changes
// nothing but `wrong`.
export function press(spec: MelodySpec, state: MelodyState, key: Key | null, blackKeys: BlackKeyRule = 'ignore'): Pressed {
  const target = targetOf(spec, state);
  if (key === null || target === null) {
    return { state, event: 'ignored' };
  }
  const note = noteOfKey(key);
  if (note === null && (blackKeys === 'ignore' || !isBlack(key))) {
    return { state, event: 'ignored' };
  }
  if (note !== target) {
    return { state: { ...state, wrong: state.wrong + 1 }, event: 'miss' };
  }
  const phrase = spec.phrases[state.phrase]!;
  if (state.note + 1 < phrase.length) {
    return { state: { ...state, note: state.note + 1, wrong: 0, help: 0 }, event: 'hit' };
  }
  const next = state.phrase + 1;
  return { state: { phrase: next, note: 0, wrong: 0, help: 0, listened: false }, event: next >= spec.phrases.length ? 'done' : 'phrase-done' };
}

// Amber has played the phrase through (or was interrupted): the host's timers start now.
export function heard(state: MelodyState): MelodyState {
  return state.listened ? state : { ...state, listened: true };
}

// One more help level on this note (the bulb), up to 3.
export function helped(state: MelodyState): MelodyState {
  return { ...state, help: Math.min(3, state.help + 1) };
}

// Where a stop opens with `phrasesDone` phrases saved (progress `melody`):
// the start of the next phrase. Anything that is not a phrase this tune can
// carry on from (0, negative, a fraction, the whole tune or more) starts over.
export function resume(spec: MelodySpec, phrasesDone: number): MelodyState {
  if (!Number.isInteger(phrasesDone) || phrasesDone < 1 || phrasesDone >= spec.phrases.length) {
    return START;
  }
  return { ...START, phrase: phrasesDone };
}

// The finished tune (a stop already solved opens on it).
export function finished(spec: MelodySpec): MelodyState {
  return { ...START, phrase: spec.phrases.length, listened: true };
}
