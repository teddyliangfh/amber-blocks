import { apply, cell, createBenchState, unitId } from '../core';
import type { BenchState, Bounds, Unit, UnitId } from '../core';
import { copyKey } from './copy';
import type { CopyKey } from './ids';
import { hueFor } from './material';
import type { JianpuDegree, QuestionSpec, TuneId } from './schema';

// Music Island (Phase 25a, PRD §6.5, §9.2): what a tune leaves behind. The
// stop's "work" is the digits the tune uses, each once, low to high, as one
// row of single blocks (PRD §11 #21 'row', review #6): ≤ 8 columns × 1 row, a
// block in its digit's colour, high do (8) in 1's (it is do again). The
// album and the island page draw the digits over them (MelodyPicture); no
// faces, no number partners (the island keeps "3 is mi here, not three
// blocks" apart). Nothing is built: the row is on the mat from the start.

type MelodySpecOf = Extract<QuestionSpec, { kind: 'melody' }>;

// The digits a tune uses, each once, low to high.
export function digitsOf(phrases: ReadonlyArray<ReadonlyArray<JianpuDegree>>): ReadonlyArray<JianpuDegree> {
  return [...new Set(phrases.flat())].sort((a, b) => a - b);
}

// What a Music Island stop is called (its score, the album; review S5, built
// here only): its song's name (`tune.<id>`), else the stop's own
// (`stop.ch7.n1` for ch7-n1). Throws for a stop with no such copy, which the
// catalog test checks for every stop.
export function melodyTitleKey(id: string, tune: TuneId | null | undefined): CopyKey {
  return copyKey(tune !== null && tune !== undefined ? `tune.${tune}` : `stop.${id.replace('-', '.')}`);
}

// The colour of a digit's block: its own number's, high do as do.
export function digitHue(d: JianpuDegree): string {
  return hueFor(d === 8 ? 1 : d);
}

// The mat: exactly the row, nothing to move on it (bench.ts fitBench).
export function melodyBounds(spec: MelodySpecOf): Bounds {
  return { cols: digitsOf(spec.phrases).length, rows: 1 };
}

// A block's id carries its digit (`…-d8`), so a saved picture can be read
// back on its own, like a Compare Island picture (picturedSides).
const digitId = (prefix: string, d: JianpuDegree): UnitId => unitId(`${prefix}-d${d}`);

// The row on the mat, its blocks' tray beds empty (core invariant 1: every
// unit keeps its home).
export function melodyMaterial(spec: MelodySpecOf, bounds: Bounds, prefix: string): BenchState {
  const digits = digitsOf(spec.phrases);
  const units: Unit[] = digits.map((d) => ({ id: digitId(prefix, d), hue: digitHue(d) }));
  let state = createBenchState({ units, bounds });
  units.forEach((u, x) => {
    const r = apply(state, { type: 'take', unitId: u.id, to: cell(x, 0) });
    if (!r.ok) {
      throw new Error(`content: could not put note block ${u.id} on the mat: ${r.reason}`);
    }
    state = r.value;
  });
  return state;
}

// A saved picture read back (album, island page): the digit each block on the
// mat stands for, by unit id; null when it is not a Music Island picture
// (any block without a digit).
export function picturedDigits(work: BenchState): ReadonlyMap<UnitId, JianpuDegree> | null {
  const out = new Map<UnitId, JianpuDegree>();
  for (const id of work.bench.keys()) {
    const m = /-d([1-8])$/.exec(id);
    if (m === null) {
      return null;
    }
    out.set(id, Number(m[1]) as JianpuDegree);
  }
  return out.size > 0 ? out : null;
}
