import { createBenchState, unitId } from '../core';
import { digitHue, digitsOf, melodyBounds, melodyMaterial, picturedDigits } from './melody';
import { presetMaterial } from './material';

// Music Island's row of notes (Phase 25a, PRD §6.5, §9.2).
describe('melody material', () => {
  const spec = { kind: 'melody', range: 8, cue: 'digit', phrases: [[5, 1, 8], [3, 1]] } as const;

  test('the digits a tune uses, low to high, once each; high do in do\'s colour', () => {
    expect(digitsOf(spec.phrases)).toEqual([1, 3, 5, 8]);
    expect(melodyBounds(spec)).toEqual({ cols: 4, rows: 1 });
    expect([1, 2, 7, 8].map((d) => digitHue(d as 1))).toEqual(['n1', 'n2', 'n7', 'n1']);
  });

  test('the row on the mat, read back from the work alone; not a tune\'s picture: null', () => {
    const row = melodyMaterial(spec, melodyBounds(spec), 'p');
    expect([...picturedDigits(row)!.entries()]).toEqual([
      [unitId('p-d1'), 1],
      [unitId('p-d3'), 3],
      [unitId('p-d5'), 5],
      [unitId('p-d8'), 8],
    ]);
    expect(picturedDigits(presetMaterial(3, { cols: 4, rows: 3 }, 'q'))).toBeNull();
    expect(picturedDigits(createBenchState({ units: [], bounds: { cols: 1, rows: 1 } }))).toBeNull();
  });

  test('a mat too small for the row is a content bug', () => {
    expect(() => melodyMaterial(spec, { cols: 3, rows: 1 }, 'p')).toThrow(/could not put note block p-d8/);
  });
});
