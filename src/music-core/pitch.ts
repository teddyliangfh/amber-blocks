// Pitch for Music Island (PRD §6.4, §9.1): numbered notation (jianpu) ↔ an
// absolute piano key (MIDI number) ↔ Hz. Pure TS: no React, no audio.
//
// A key is its MIDI number, so the keyboard's range is data (a prop), not a
// layout: phase one plays C4–C5 (60–72, eight white keys and five black), the
// table already covers G3–G5 (55–79) for the second phase's two-octave view.

// A piano key: its MIDI number. Middle C (C4) is 60, A4 is 69.
export type Key = number;

// Numbered notation in C major: degree 1 – 7 is do … ti, octave 0 the middle
// one; { degree: 1, octave: 1 } is high do (1̇), the keyboard's eighth white key.
export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Octave = -1 | 0 | 1;
export interface Jianpu {
  readonly degree: Degree;
  readonly octave: Octave;
}

export interface KeyRange {
  readonly low: Key;
  readonly high: Key;
}

// Twelve-tone equal temperament, A4 = 440 Hz: C4 = 261.63, the same do as the
// counting taps (sfx.ts countPitch).
export const A4: Key = 69;
export const A4_HZ = 440;
export const C4: Key = 60;
export const C5: Key = 72;

// Phase one's keyboard (PRD §11 #19 `KEYBOARD_RANGE`): 'C4-C5', the same eight
// white and five black keys on every stop. The second phase's view moves
// across TABLE_RANGE ('G3-G5').
export const KEYBOARD_RANGE: KeyRange = { low: C4, high: C5 };
export const TABLE_RANGE: KeyRange = { low: 55, high: 79 };

// Semitones above C of each degree of the major scale.
const MAJOR_STEPS: ReadonlyArray<number> = [0, 2, 4, 5, 7, 9, 11];
const NAMES: ReadonlyArray<string> = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const pc = (key: Key) => ((key % 12) + 12) % 12;

export function isBlack(key: Key): boolean {
  return NAMES[pc(key)]!.length === 2;
}

// 'C4', 'F#4', 'G3'.
export function noteName(key: Key): string {
  return `${NAMES[pc(key)]!}${Math.floor(key / 12) - 1}`;
}

export function keyOf(note: Jianpu, tonic: Key = C4): Key {
  return tonic + MAJOR_STEPS[note.degree - 1]! + 12 * note.octave;
}

// The degree a white key plays in C major (relative to C4); black keys and
// keys more than an octave away have none.
export function jianpuOf(key: Key, tonic: Key = C4): Jianpu | null {
  const d = key - tonic;
  const octave = Math.floor(d / 12);
  const step = MAJOR_STEPS.indexOf(d - 12 * octave);
  if (step < 0 || octave < -1 || octave > 1) {
    return null;
  }
  return { degree: (step + 1) as Degree, octave: octave as Octave };
}

// Hz of a key, or of a jianpu note (its octave 0 when left out).
export function hzOf(note: Key | { readonly degree: Degree; readonly octave?: Octave }): number {
  const key = typeof note === 'number' ? note : keyOf({ degree: note.degree, octave: note.octave ?? 0 });
  return A4_HZ * 2 ** ((key - A4) / 12);
}

export interface PitchRow {
  readonly key: Key;
  readonly name: string;
  readonly hz: number;
  readonly black: boolean;
  readonly jianpu: Jianpu | null;
}

// Every key of TABLE_RANGE, low to high.
export const PITCH_TABLE: ReadonlyArray<PitchRow> = Array.from({ length: TABLE_RANGE.high - TABLE_RANGE.low + 1 }, (_, i) => {
  const key = TABLE_RANGE.low + i;
  return { key, name: noteName(key), hz: hzOf(key), black: isBlack(key), jianpu: jianpuOf(key) };
});

// The white keys of a range, low to high; a number n is the first n white keys
// from C4 (whiteKeys(8) = C4 … C5, the eight of a melody's `range`).
export function whiteKeys(range: KeyRange | number): ReadonlyArray<Key> {
  const r = typeof range === 'number' ? { low: C4, high: Number.POSITIVE_INFINITY } : range;
  const out: Key[] = [];
  for (let k = r.low; k <= r.high && (typeof range !== 'number' || out.length < range); k += 1) {
    if (!isBlack(k)) {
      out.push(k);
    }
  }
  return out;
}

export interface BlackKey {
  readonly key: Key;
  // The index (in whiteKeys(range)) of the white key on its left: a black key
  // sits on the seam between white keys `after` and `after + 1`.
  readonly after: number;
}

// The black keys whose both neighbours are in the range: for C4–C5, C# D# F#
// G# A# on the seams after white keys 0, 1, 3, 4, 5 (between 1-2, 2-3, 4-5,
// 5-6 and 6-7 in jianpu).
export function blackKeysBetween(range: KeyRange = KEYBOARD_RANGE): ReadonlyArray<BlackKey> {
  const whites = whiteKeys(range);
  const out: BlackKey[] = [];
  for (let i = 0; i + 1 < whites.length; i += 1) {
    if (whites[i + 1]! - whites[i]! === 2) {
      out.push({ key: whites[i]! + 1, after: i });
    }
  }
  return out;
}
