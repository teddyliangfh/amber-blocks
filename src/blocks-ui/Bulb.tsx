import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { hueFor } from '../content';
import { blockMetrics } from './Block';
import { Face } from './Face';
import type { Mood } from './Face';
import { GARLAND_CAP, GARLAND_GLOW } from './garland-look';
import { BULB_CAP } from './garland-layout';
import { NumberBadge } from './PartnerView';
import { colorsFor } from './palette';

// One of Christmas Island's lights (PRD §3.3): a number partner hanging by a
// cap, one cell wide and its number of cells tall, its number on a badge. Its
// looks never differ by colour alone:
// 'lit': its colour, a smile, a ring of light round it;
// 'dark': a deeper shade with a pale outline, eyes shut, no light ('puzzled':
//   the wrong light, wide awake and wondering);
// 'box': its colour, awake, no light.
export type BulbLook = 'lit' | 'dark' | 'box';

// The light round a lit bulb: this far out (PRD §3.3), then a soft glow.
const HALO = 4;

// Toy plastic, as a block's (Block.tsx).
function toyShadow(cell: number): string {
  const lip = Math.max(2, Math.round(cell * 0.08));
  const rim = Math.max(1, Math.round(cell * 0.05));
  return `inset 0 -${lip}px 0 rgba(0,0,0,0.16), inset 0 ${rim}px 0 rgba(255,255,255,0.42)`;
}

// A face in the pale outline's colour: the block face's ink does not show on a dark light.
function DarkFace({ size: s, color, puzzled }: { readonly size: number; readonly color: string; readonly puzzled: boolean }) {
  const line = Math.max(1.5, s * 0.05);
  const eyeY = s * 0.42;
  const dx = s * 0.17;
  const arc = Math.max(5, s * 0.19);
  const bean = { w: Math.max(3, s * 0.12), h: Math.max(4, s * 0.16) };
  const o = Math.max(3, s * 0.12);
  const eye = (cx: number, side: -1 | 1) =>
    puzzled ? (
      <View key={side}>
        <View style={{ position: 'absolute', left: cx - bean.w / 2, top: eyeY - bean.h / 2, width: bean.w, height: bean.h, borderRadius: bean.w / 2, backgroundColor: color }} />
        <View style={{ position: 'absolute', left: cx - s * 0.08, top: eyeY - bean.h / 2 - s * (side < 0 ? 0.17 : 0.11), width: s * 0.16, height: line, borderRadius: line / 2, backgroundColor: color, transform: [{ rotate: side < 0 ? '-16deg' : '8deg' }] }} />
      </View>
    ) : (
      <View key={side} style={{ position: 'absolute', left: cx - arc / 2, top: eyeY - arc * 0.75, width: arc, height: arc, borderRadius: arc / 2, borderWidth: line, borderColor: 'transparent', borderBottomColor: color }} />
    );
  return (
    <View style={StyleSheet.absoluteFill} testID={puzzled ? 'bulb-face-puzzled' : 'bulb-face-asleep'}>
      {eye(s / 2 - dx, -1)}
      {eye(s / 2 + dx, 1)}
      <View style={{ position: 'absolute', left: s / 2 - o / 2, top: s * 0.58, width: o, height: puzzled ? o * 1.1 : o * 0.5, borderWidth: line, borderTopWidth: puzzled ? line : 0, borderColor: color, borderRadius: puzzled ? o / 2 : 0, borderBottomLeftRadius: o / 2, borderBottomRightRadius: o / 2 }} />
    </View>
  );
}

// The cap a light or an empty socket hangs by, centred in a cell.
export function BulbCap({ cell }: { readonly cell: number }) {
  const width = Math.round(cell * 0.44);
  return <View style={[styles.cap, { left: (cell - width) / 2, width, height: BULB_CAP + 2 }]} />;
}

// The whole light, drawn from its cap's top left corner. It never moves by
// itself: GarlandStage moves the views round it.
export const Bulb = memo(function Bulb({ n, cell, look, mood = 'calm', puzzled = false }: { readonly n: number; readonly cell: number; readonly look: BulbLook; readonly mood?: Mood; readonly puzzled?: boolean }) {
  const colors = colorsFor(hueFor(n));
  const { inset, side, border, radius } = blockMetrics(cell);
  const dark = look === 'dark';
  const edge = dark ? 2 : border;
  const inner = side - 2 * edge;
  const badge = Math.max(14, Math.round(cell * 0.42));
  const height = BULB_CAP + n * cell;
  return (
    <View pointerEvents="none" testID={`bulb-${look}`} style={{ position: 'absolute', left: 0, top: 0, width: cell, height }}>
      {/* One plate behind the blocks: they hang together, and the light sits round it. */}
      <View
        style={{
          position: 'absolute',
          left: inset,
          top: BULB_CAP + inset,
          width: side,
          height: n * cell - 2 * inset,
          borderRadius: radius,
          backgroundColor: dark ? colors.deep : colors.edge,
          ...(look === 'lit' ? { boxShadow: `0 0 0 ${HALO}px ${GARLAND_GLOW}, 0 0 ${Math.round(cell * 0.5)}px ${Math.round(cell * 0.2)}px rgba(255,243,196,0.5)` } : {}),
        }}
      />
      <BulbCap cell={cell} />
      {Array.from({ length: n }, (_, i) => (
        <View
          key={i}
          style={[
            styles.block,
            { left: inset, top: BULB_CAP + i * cell + inset, width: side, height: side, borderRadius: radius, borderWidth: edge, backgroundColor: dark ? colors.deep : colors.fill, borderColor: dark ? colors.pale : colors.edge },
            dark ? null : { boxShadow: toyShadow(cell) },
          ]}>
          {dark ? null : <View style={[styles.shine, { left: inner * 0.12, top: inner * 0.1, width: inner * 0.24, height: Math.max(2, inner * 0.09), borderRadius: inner * 0.05 }]} />}
          {i > 0 ? null : dark ? <DarkFace size={inner} color={colors.pale} puzzled={puzzled} /> : <Face size={inner} mood={look === 'lit' ? 'happy' : mood} blush={colors.blush} />}
        </View>
      ))}
      <NumberBadge badge={{ left: cell - badge + 2, top: height - badge + 3, size: badge, n }} color={colors.deep} testID="bulb-number" />
    </View>
  );
});

const styles = StyleSheet.create({
  cap: { position: 'absolute', top: 0, borderRadius: 3, backgroundColor: GARLAND_CAP, boxShadow: 'inset 0 3px 0 rgba(255,255,255,0.45)' },
  block: { position: 'absolute', overflow: 'hidden' },
  shine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.55)', transform: [{ rotate: '-16deg' }] },
});
