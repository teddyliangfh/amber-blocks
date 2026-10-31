import { StyleSheet, Text, View } from 'react-native';

import type { BenchState } from '../core';
import { digitHue, picturedDigits } from '../content';
import { FONT, colorsFor } from './palette';

// A Music Island picture's digits (Phase 25a, PRD §6.5, review #6): over each
// block of the row the digit it stands for, and over high do's 1 the dot.
// Drawn on top of WorkPicture the way PictureSign draws a Compare Island
// sign: (x, y) is where the work's cell (0, 0) lands, `cell` the block size.
// Read from the work alone (the blocks' ids carry their digits), so an album
// picture draws without its stop. Each digit (and high do's dot) in its
// block's own text colour (review S4: white only on the dark blocks; 2, 3
// and 4 are ink, as their number characters' labels are).
export function MelodyPicture({ work, cell, x, y }: { readonly work: BenchState; readonly cell: number; readonly x: number; readonly y: number }) {
  const digits = picturedDigits(work);
  if (digits === null) {
    return null;
  }
  const size = Math.max(8, Math.round(cell * 0.56));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="melody-picture">
      {[...digits].map(([id, d]) => {
        const c = work.bench.get(id)!;
        const ink = colorsFor(work.units.get(id)?.hue ?? digitHue(d)).text;
        const light = ink.toUpperCase() === '#FFFFFF';
        return (
          <View key={id} style={[styles.cell, { left: x + c.x * cell, top: y + c.y * cell, width: cell, height: cell }]} testID={`melody-digit-${d}`}>
            {d === 8 ? <View style={{ backgroundColor: ink, width: Math.max(2, cell * 0.1), height: Math.max(2, cell * 0.1), borderRadius: cell * 0.05, marginBottom: -cell * 0.02 }} testID="melody-high-dot" /> : null}
            <Text style={[styles.digit, light ? styles.digitShadow : null, { color: ink, fontSize: size, lineHeight: size * 1.05 }]} testID={`melody-ink-${d}`}>
              {d === 8 ? 1 : d}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: FONT.display },
  // White digits keep a soft shadow on the light edges of their blocks.
  digitShadow: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
});
