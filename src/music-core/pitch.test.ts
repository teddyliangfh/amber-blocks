import { C4, C5, KEYBOARD_RANGE, PITCH_TABLE, TABLE_RANGE, blackKeysBetween, hzOf, isBlack, jianpuOf, keyOf, noteName, whiteKeys } from './pitch';
import type { Degree } from './pitch';

describe('pitch (Phase 25-0, PRD §6.4)', () => {
  test('equal temperament from A4 = 440: middle C 261.63, high C 523.25', () => {
    expect(hzOf(69)).toBe(440);
    expect(hzOf(C4)).toBeCloseTo(261.63, 2);
    expect(hzOf(C5)).toBeCloseTo(523.25, 2);
    expect(hzOf(C5) / hzOf(C4)).toBeCloseTo(2, 12);
  });

  test('the black keys sound between their neighbours: C#4 277.18, D#4 311.13, F#4 369.99, G#4 415.30, A#4 466.16', () => {
    expect([61, 63, 66, 68, 70].map((k) => Math.round(hzOf(k) * 100) / 100)).toEqual([277.18, 311.13, 369.99, 415.3, 466.16]);
    expect([61, 63, 66, 68, 70].every(isBlack)).toBe(true);
    expect([60, 62, 64, 65, 67, 69, 71, 72].some(isBlack)).toBe(false);
  });

  test('do re mi … high do: degrees 1 – 7 and 1̇ are C4 – C5 in Hz (the counting taps\' scale; sfx.test.ts checks countPitch against hzOf)', () => {
    const table = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88];
    for (let n = 1; n <= 7; n += 1) {
      expect(hzOf({ degree: n as Degree })).toBeCloseTo(table[n - 1]!, 1);
    }
    expect(hzOf({ degree: 1, octave: 1 })).toBeCloseTo(523.25, 1);
    expect(hzOf({ degree: 5, octave: -1 })).toBeCloseTo(196, 1);
  });

  test('jianpu ↔ key: 1 – 7 are C4 – B4, 1̇ is C5, a low 5 is G3; black keys have no degree', () => {
    expect(([1, 2, 3, 4, 5, 6, 7] as const).map((degree) => keyOf({ degree, octave: 0 }))).toEqual([60, 62, 64, 65, 67, 69, 71]);
    expect(keyOf({ degree: 1, octave: 1 })).toBe(72);
    expect(keyOf({ degree: 5, octave: -1 })).toBe(55);
    expect(jianpuOf(72)).toEqual({ degree: 1, octave: 1 });
    expect(jianpuOf(55)).toEqual({ degree: 5, octave: -1 });
    expect(jianpuOf(64)).toEqual({ degree: 3, octave: 0 });
    expect(jianpuOf(61)).toBeNull();
    expect(jianpuOf(84)).toBeNull();
    expect(jianpuOf(43)).toBeNull();
    for (let k = TABLE_RANGE.low; k <= TABLE_RANGE.high; k += 1) {
      const j = jianpuOf(k);
      if (j !== null) {
        expect(keyOf(j)).toBe(k);
      }
    }
  });

  test('the table covers G3 – G5 (the second phase\'s two octaves), named and coloured', () => {
    expect(PITCH_TABLE).toHaveLength(25);
    expect(PITCH_TABLE[0]).toMatchObject({ key: 55, name: 'G3', black: false });
    expect(PITCH_TABLE[24]).toMatchObject({ key: 79, name: 'G5', black: false });
    expect(PITCH_TABLE.filter((r) => r.black)).toHaveLength(10);
    expect(noteName(66)).toBe('F#4');
    expect(noteName(60)).toBe('C4');
  });

  test('whiteKeys(8) is the eight white keys C4 – C5; a range gives its own whites', () => {
    expect(whiteKeys(8)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(whiteKeys(3)).toEqual([60, 62, 64]);
    expect(whiteKeys(KEYBOARD_RANGE)).toEqual(whiteKeys(8));
    expect(whiteKeys(TABLE_RANGE)).toHaveLength(15);
  });

  test('the five black keys sit on the seams 1-2, 2-3, 4-5, 5-6, 6-7', () => {
    expect(blackKeysBetween()).toEqual([
      { key: 61, after: 0 },
      { key: 63, after: 1 },
      { key: 66, after: 3 },
      { key: 68, after: 4 },
      { key: 70, after: 5 },
    ]);
    // No E# / B#: the seams after E and B have none; G3 – G5 has ten.
    expect(blackKeysBetween(TABLE_RANGE)).toHaveLength(10);
    expect(blackKeysBetween(TABLE_RANGE)[0]).toEqual({ key: 56, after: 0 });
  });
});
