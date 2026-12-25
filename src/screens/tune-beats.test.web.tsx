import { CHAPTERS } from '../content';
import type { MelodySpec } from '../music-core';
import { LIT_MS, PLAYBACK_STEP_MS } from './melody-hints';
import { DO_RE_MI_LINES, KEY_UP_MS, TUNE_BEATS, litFor, noteTimes, rhythmOf } from './tune-beats';

const melody = (n: number) => {
  const spec = CHAPTERS.find((c) => c.id === 'ch7')!.nodes[n - 1]!.spec;
  if (spec.kind !== 'melody') {
    throw new Error(`ch7-n${n} is not a melody`);
  }
  return spec;
};
const PLAIN = [1, 2, 3, 5, 6, 7, 10, 13, 14];
const SONGS = [4, 8, 11, 12, 17];
const sum = (xs: ReadonlyArray<number>) => xs.reduce((a, b) => a + b, 0);

describe('the songs\' own rhythm (review audio-1)', () => {
  test.each(SONGS)('stop %i, a song: a length for every note, every phrase a whole number of 4-beat bars', (n) => {
    const { beats } = rhythmOf(melody(n));
    expect(beats.map((p) => p.length)).toEqual(melody(n).phrases.map((p) => p.length));
    expect(beats.map((p) => sum(p) % 4)).toEqual(
      // The seventh line of Do-Re-Mi runs on into the eighth: 6 beats, then 10.
      n === 17 ? [0, 0, 0, 0, 0, 0, 2, 2] : beats.map(() => 0),
    );
  });

  test('a beat is as long as a note was, but the painter\'s song is a quick one', () => {
    expect(SONGS.map((n) => rhythmOf(melody(n)).beatMs)).toEqual([PLAYBACK_STEP_MS, PLAYBACK_STEP_MS, 300, PLAYBACK_STEP_MS, PLAYBACK_STEP_MS]);
  });

  test('Do-Re-Mi: every line known by its notes is the line of the stop with the whole song', () => {
    expect(DO_RE_MI_LINES.map((l) => l.notes)).toEqual(melody(17).phrases);
    expect(TUNE_BEATS.doremi!.beats).toEqual(DO_RE_MI_LINES.map((l) => l.beats));
  });

  test('stops 9, 15 and 16 have no song\'s name but only Do-Re-Mi\'s lines: its rhythm, line by line', () => {
    const whole = rhythmOf(melody(17));
    expect(rhythmOf(melody(9))).toEqual({ beatMs: whole.beatMs, beats: whole.beats.slice(0, 2) });
    expect(rhythmOf(melody(15))).toEqual({ beatMs: whole.beatMs, beats: whole.beats.slice(0, 4) });
    expect(rhythmOf(melody(16))).toEqual({ beatMs: whole.beatMs, beats: whole.beats.slice(4) });
  });

  test.each(PLAIN)('stop %i, an exercise (a line of the song among others included): a beat a note, to the millisecond as before', (n) => {
    const { phrases } = melody(n);
    const rhythm = rhythmOf(melody(n));
    expect(noteTimes(rhythm)).toEqual(phrases.flat().map((_, i) => i * PLAYBACK_STEP_MS));
  });

  test('a song cut short, or changed so that its table no longer fits: the lines it has, or a beat a note', () => {
    const twinkle = melody(12);
    expect(rhythmOf({ ...twinkle, phrases: twinkle.phrases.slice(0, 2) }).beats).toHaveLength(2);
    const changed: MelodySpec = { ...twinkle, phrases: [[1, 1, 5]] };
    expect(rhythmOf(changed)).toEqual({ beatMs: PLAYBACK_STEP_MS, beats: [[1, 1, 1]] });
  });

  test('when each note starts: the lengths before it, over the phrases', () => {
    expect(noteTimes({ beatMs: 420, beats: [[1.5, 0.5, 1], [2, 1]] })).toEqual([0, 630, 840, 1260, 2100]);
    expect(noteTimes(rhythmOf(melody(4))).slice(0, 8)).toEqual([0, 420, 840, 1680, 2100, 2520, 3360, 3570]);
  });

  test('a key Amber plays is up again before the next note, however short: LIT_MS, or KEY_UP_MS less than the time to it', () => {
    expect([litFor(null), litFor(420), litFor(630), litFor(300), litFor(210)]).toEqual([LIT_MS, LIT_MS, LIT_MS, 300 - KEY_UP_MS, 210 - KEY_UP_MS]);
    expect(KEY_UP_MS).toBeGreaterThanOrEqual(50);
    // The quickest note of all still shows its key down for a good moment.
    const shortest = Math.min(...SONGS.flatMap((n) => { const { beats, beatMs } = rhythmOf(melody(n)); return beats.flat().map((b) => b * beatMs); }));
    expect(litFor(shortest)).toBeGreaterThanOrEqual(120);
  });
});
