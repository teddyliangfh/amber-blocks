import * as fc from 'fast-check';
import { START, degreesUsed, finished, glowOf, heard, helped, isDone, keyOfNote, noteOfKey, notesOf, press, resume, targetOf } from './melody';
import type { MelodyNote, MelodySpec, MelodyState } from './melody';

// Fixed seed so a failure reproduces.
const RUNS = { numRuns: 300, seed: 20261101 } as const;

const BUNS: MelodySpec = { range: 3, cue: 'digit', phrases: [[3, 2, 1], [3, 2, 1], [1, 1, 1, 1, 2, 2, 2, 2], [3, 2, 1]], tune: 'hotcrossbuns' };
const ONE: MelodySpec = { range: 3, cue: 'glow', phrases: [[1], [2], [3]] };
const C4 = 60;
const CS4 = 61;

const play = (spec: MelodySpec, keys: ReadonlyArray<number | null>, from: MelodyState = START) =>
  keys.reduce<{ state: MelodyState; events: string[] }>(
    (acc, k) => {
      const r = press(spec, acc.state, k);
      return { state: r.state, events: [...acc.events, r.event] };
    },
    { state: from, events: [] },
  );

describe('melody (Phase 25a, PRD §4.1)', () => {
  test('digits ↔ keys on the C4 – C5 keyboard: 1 – 7 are C4 – B4, 8 (high do) is C5; black keys and other octaves have none', () => {
    expect(([1, 2, 3, 4, 5, 6, 7, 8] as const).map((n) => keyOfNote(n))).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect([60, 62, 64, 65, 67, 69, 71, 72].map((k) => noteOfKey(k))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([61, 63, 66, 68, 70, 59, 55, 74, 84].map((k) => noteOfKey(k))).toEqual([null, null, null, null, null, null, null, null, null]);
  });

  test('notes, the digits used (each once, low to high), the target and the end', () => {
    expect(notesOf(BUNS)).toHaveLength(17);
    expect(degreesUsed(BUNS)).toEqual([1, 2, 3]);
    expect(degreesUsed({ range: 8, cue: 'digit', phrases: [[8, 7, 6, 4, 7, 5, 8]] })).toEqual([4, 5, 6, 7, 8]);
    expect(targetOf(BUNS, START)).toBe(3);
    expect(isDone(BUNS, START)).toBe(false);
    expect(isDone(BUNS, finished(BUNS))).toBe(true);
    expect(targetOf(BUNS, finished(BUNS))).toBeNull();
    expect(finished(BUNS).listened).toBe(true);
  });

  test('a right key moves on, a wrong white key is a miss that changes only `wrong`; a black key or the wrist strip is ignored', () => {
    const r1 = press(BUNS, START, keyOfNote(3));
    expect(r1).toEqual({ state: { ...START, note: 1 }, event: 'hit' });
    const miss = press(BUNS, r1.state, keyOfNote(5));
    expect(miss).toEqual({ state: { ...r1.state, wrong: 1 }, event: 'miss' });
    expect(press(BUNS, miss.state, CS4)).toEqual({ state: miss.state, event: 'ignored' });
    expect(press(BUNS, miss.state, null)).toEqual({ state: miss.state, event: 'ignored' });
    // BLACK_KEY_MISS 'miss': a black key counts as a wrong key.
    expect(press(BUNS, miss.state, CS4, 'miss')).toEqual({ state: { ...miss.state, wrong: 2 }, event: 'miss' });
    // A key off the keyboard is never judged, whatever the rule.
    expect(press(BUNS, miss.state, 55, 'miss').event).toBe('ignored');
    const hit = press(BUNS, { ...miss.state, help: 2 }, keyOfNote(2));
    expect(hit.state).toEqual({ phrase: 0, note: 2, wrong: 0, help: 0, listened: false });
  });

  test('the last note of a phrase finishes it (listened again from the start); the last of the last finishes the tune; after that nothing is judged', () => {
    const one = play(ONE, [C4, 64, 62]);
    expect(one.events).toEqual(['phrase-done', 'miss', 'phrase-done']);
    expect(one.state).toEqual({ phrase: 2, note: 0, wrong: 0, help: 0, listened: false });
    const end = press(ONE, heard(one.state), 64);
    expect(end).toEqual({ state: { phrase: 3, note: 0, wrong: 0, help: 0, listened: false }, event: 'done' });
    expect(press(ONE, end.state, 64)).toEqual({ state: end.state, event: 'ignored' });
    const buns = play(BUNS, notesOf(BUNS).map((n) => keyOfNote(n)));
    expect(buns.events.filter((e) => e === 'phrase-done')).toHaveLength(3);
    expect(buns.events[buns.events.length - 1]).toBe('done');
    expect(isDone(BUNS, buns.state)).toBe(true);
  });

  test('glow: a glow stop always; a digit stop after GLOW_AFTER_WRONG misses (0 = never) or any help; nothing once done', () => {
    expect(glowOf(ONE, START, 1)).toBe(1);
    expect(glowOf(BUNS, START, 1)).toBeNull();
    expect(glowOf(BUNS, { ...START, wrong: 1 }, 1)).toBe(3);
    expect(glowOf(BUNS, { ...START, wrong: 1 }, 2)).toBeNull();
    expect(glowOf(BUNS, { ...START, wrong: 5 }, 0)).toBeNull();
    expect(glowOf(BUNS, helped(START), 0)).toBe(3);
    expect(glowOf(ONE, finished(ONE), 1)).toBeNull();
  });

  test('heard and helped: listened once per phrase, help up to 3', () => {
    const h = heard(START);
    expect(h.listened).toBe(true);
    expect(heard(h)).toBe(h);
    expect(helped(helped(helped(helped(START)))).help).toBe(3);
  });

  test('resume: the start of the next phrase; anything that is not a phrase to carry on from starts over', () => {
    expect(resume(BUNS, 2)).toEqual({ ...START, phrase: 2 });
    expect(resume(BUNS, 3)).toEqual({ ...START, phrase: 3 });
    for (const k of [0, -1, 1.5, 4, 9, Number.NaN]) {
      expect(resume(BUNS, k)).toBe(START);
    }
  });

  const noteArb = fc.integer({ min: 1, max: 8 }).map((n) => n as MelodyNote);
  const specArb: fc.Arbitrary<MelodySpec> = fc.record({
    range: fc.constant(8),
    cue: fc.constantFrom('glow' as const, 'digit' as const),
    phrases: fc.array(fc.array(noteArb, { minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 6 }),
  });
  // Keys from below the keyboard to above it, black ones included, and the wrist strip (null).
  const keyArb = fc.oneof(fc.integer({ min: 55, max: 76 }), fc.constant(null));
  // Mostly the right key, so the walks get far.
  const walkArb = specArb.chain((spec) => fc.tuple(fc.constant(spec), fc.array(fc.oneof({ weight: 3, arbitrary: fc.constant('right' as const) }, { weight: 2, arbitrary: keyArb }), { maxLength: 80 })));

  test('property: no press skips a phrase or a note; done only after the last note of the last phrase; a hit clears `wrong`', () => {
    fc.assert(
      fc.property(walkArb, ([spec, moves]) => {
        let state = START;
        let rights = 0;
        for (const move of moves) {
          const target = targetOf(spec, state);
          const key = move === 'right' ? (target === null ? 60 : keyOfNote(target)) : move;
          const before = state;
          const { state: after, event } = press(spec, before, key);
          if (event === 'hit' || event === 'phrase-done' || event === 'done') {
            rights += 1;
            expect(key).toBe(keyOfNote(target!));
            expect(after.wrong).toBe(0);
            expect(after.help).toBe(0);
          }
          if (event === 'hit') {
            expect(after.phrase).toBe(before.phrase);
            expect(after.note).toBe(before.note + 1);
          } else if (event === 'phrase-done' || event === 'done') {
            expect(before.note).toBe(spec.phrases[before.phrase]!.length - 1);
            expect(after).toEqual({ phrase: before.phrase + 1, note: 0, wrong: 0, help: 0, listened: false });
            expect(event === 'done').toBe(before.phrase === spec.phrases.length - 1);
          } else if (event === 'miss') {
            expect(after).toEqual({ ...before, wrong: before.wrong + 1 });
          } else {
            expect(after).toBe(before);
          }
          state = after;
        }
        // Every right key so far is exactly the notes played, in order.
        const played = spec.phrases.slice(0, state.phrase).reduce((n, p) => n + p.length, 0) + state.note;
        expect(played).toBe(rights);
      }),
      RUNS,
    );
  });
});
