import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { GARLAND_TREE_ROWS, hueFor, picturedGarland } from '../content';
import type { GarlandScene, PicturedBulb } from '../content';
import type { BenchState } from '../core';
import { GARLAND_CAP, GARLAND_GLOW, GARLAND_LEAF, GARLAND_RIBBON } from './garland-look';
import type { SeatTick } from './garland-layout';
import { usePulse } from './juice';
import { FONT, THEME, colorsFor } from './palette';

// Under this a digit is a smudge; the colour alone carries the light.
const DIGIT_FROM = 13;

// The night around the lights, in cells: the wire's bow, the ring's bow, the tree's star.
export const GARLAND_MARGIN: Readonly<Record<GarlandScene, { readonly side: number; readonly top: number; readonly bottom: number }>> = {
  string: { side: 0.5, top: 0.9, bottom: 0.7 },
  wreath: { side: 0.6, top: 0.7, bottom: 0.6 },
  tree: { side: 0.6, top: 1.3, bottom: 0.9 },
};

function Tier({ cx, top, half, foot, height, color }: { readonly cx: number; readonly top: number; readonly half: number; readonly foot: number; readonly height: number; readonly color: string }) {
  return <View style={{ position: 'absolute', left: cx - foot, top, width: 2 * foot, height: 0, borderLeftWidth: foot - half, borderRightWidth: foot - half, borderBottomWidth: height, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;
}

// A finished string of lights to look at (album, island page): every light one
// cell in its number's colour, lit, with its digit, on its wire, wreath or
// tree. (x, y) is where the picture's cell (0, 0) starts. Not a string of
// lights: nothing. `sing`: that light sings now (it hops).
export function PictureGarland({ work, scene, cell, x, y, sing = null }: { readonly work: BenchState; readonly scene: GarlandScene; readonly cell: number; readonly x: number; readonly y: number; readonly sing?: SeatTick | null }) {
  const lights = picturedGarland(work);
  if (lights === null) {
    return null;
  }
  const minX = Math.min(...lights.map((l) => l.x));
  const maxX = Math.max(...lights.map((l) => l.x));
  const maxY = Math.max(...lights.map((l) => l.y));
  const cx = x + ((minX + maxX + 1) / 2) * cell;
  const cy = y + ((maxY + 1) / 2) * cell;
  const thin = Math.max(1.5, cell * 0.09);
  const ring = (maxY + 1) * cell - cell * 0.8;
  const size = cell * 0.86;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="picture-garland">
      {scene === 'string' ? <View style={[styles.wire, { left: x + (minX - 0.4) * cell, top: y - thin, width: (maxX - minX + 1.8) * cell, height: thin }]} /> : null}
      {scene === 'wreath' ? (
        <>
          <View style={{ position: 'absolute', left: cx - ring / 2 - cell * 0.3, top: cy - ring / 2 - cell * 0.3, width: ring + cell * 0.6, height: ring + cell * 0.6, borderRadius: ring, borderWidth: cell * 0.6, borderColor: GARLAND_LEAF.light }} />
          <View style={[styles.bow, { left: cx - cell * 0.42, top: cy - cell * 0.18, width: cell * 0.4, height: cell * 0.36, borderRadius: cell * 0.12, transform: [{ rotate: '12deg' }] }]} />
          <View style={[styles.bow, { left: cx + cell * 0.02, top: cy - cell * 0.18, width: cell * 0.4, height: cell * 0.36, borderRadius: cell * 0.12, transform: [{ rotate: '-12deg' }] }]} />
          <View style={{ position: 'absolute', left: cx - cell * 0.12, top: cy - cell * 0.12, width: cell * 0.24, height: cell * 0.24, borderRadius: cell * 0.12, backgroundColor: GARLAND_RIBBON.deep }} />
        </>
      ) : null}
      {scene === 'tree' ? (
        <>
          <View style={{ position: 'absolute', left: cx - cell * 0.35, top: y + (maxY + 1) * cell, width: cell * 0.7, height: cell * 0.6, backgroundColor: THEME.trunk }} />
          {[...GARLAND_TREE_ROWS.keys()].reverse().map((k) => {
            const n = GARLAND_TREE_ROWS[k]!;
            const tier = { cx, top: y + (k - 0.12) * cell, half: Math.max(0.2, n / 2 - 0.6) * cell, foot: (n / 2 + 0.3) * cell };
            return (
              <View key={k} style={StyleSheet.absoluteFill}>
                <Tier {...tier} height={cell * 1.22} color={GARLAND_LEAF.deep} />
                <Tier {...tier} foot={tier.foot - thin} height={cell * 1.14} color={GARLAND_LEAF.light} />
              </View>
            );
          })}
          <Text style={[styles.star, { left: cx - cell, top: y - cell * 1.25, width: cell * 2, fontSize: cell * 1.2, lineHeight: cell * 1.3 }]}>★</Text>
        </>
      ) : null}
      {lights.map((l) => (
        <PictureBulb key={l.id as string} light={l} cell={cell} size={size} left={x + (l.x + 0.5) * cell - size / 2} top={y + (l.y + 0.5) * cell - size / 2} sings={sing?.seat === l.seat ? sing.tick : 0} />
      ))}
    </View>
  );
}

function PictureBulb({ light, cell, size, left, top, sings }: { readonly light: PicturedBulb; readonly cell: number; readonly size: number; readonly left: number; readonly top: number; readonly sings: number }) {
  const colors = colorsFor(hueFor(light.n));
  const pulse = usePulse(sings);
  // Its glow widens while it sings, with reduced motion too.
  const glow = Math.max(1, size * (sings === 0 ? 0.07 : 0.16));
  return (
    <Animated.View testID={`picture-bulb-${light.seat}`} style={[{ position: 'absolute', left, top, width: size, height: size }, pulse]}>
      <View style={{ position: 'absolute', left: size * 0.3, top: -size * 0.14, width: size * 0.4, height: size * 0.24, borderRadius: 2, backgroundColor: GARLAND_CAP }} />
      <View style={[styles.lamp, { borderRadius: size * 0.32, backgroundColor: colors.fill, boxShadow: `0 0 0 ${glow}px ${GARLAND_GLOW}, 0 0 ${size * 0.3}px ${GARLAND_GLOW}` }]}>
        {cell >= DIGIT_FROM ? <Text style={[styles.digit, { color: colors.text, fontSize: size * 0.62, lineHeight: size * 0.8 }]}>{light.n}</Text> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wire: { position: 'absolute', borderRadius: 4, backgroundColor: GARLAND_LEAF.light },
  bow: { position: 'absolute', backgroundColor: GARLAND_RIBBON.light },
  star: { position: 'absolute', textAlign: 'center', color: THEME.amber },
  lamp: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: FONT.display, textAlign: 'center' },
});
