import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { BLOOM_LIGHT, BLOOM_MS, BRIDGE_LAMPS, Bloom, Bridge, NIGHT, OperaHouse, Rosette, Water, bloomHeads, colorsFor, openBloom, usePop } from '../blocks-ui';
import type { BloomRows } from '../blocks-ui';
import { hueFor } from '../content';
import type { NodeSpec } from '../content';

// Fireworks Island on the map (firework PRD §4): the harbour under its night
// dome, the scenery, the trail of sparks, a stop's window, the sign's picture
// and the way there. Plain Views; nothing here takes a touch.

// ---------------------------------------------------------------------------
// The harbour behind the island's last boss: a night of its own on a map in
// daylight. The bridge's lamps come on with the little boss, a firework opens
// over it with the last one. That firework is this island's flag (no pole
// beside the dome), so it answers to the flag's test ids.

export const HARBOUR_DOME = { width: 150, height: 176 } as const;
const DOME_STARS = [[30, 40], [70, 24], [110, 44], [50, 70], [96, 74]] as const;

export function HarbourDome({ lamps, firework, celebrate }: { readonly lamps: boolean; readonly firework: boolean; readonly celebrate: boolean }) {
  // Open already, or opening now (the ceremony after the boss).
  const at = useSharedValue(firework && !celebrate ? BLOOM_MS : -1);
  useEffect(() => {
    if (firework && celebrate) {
      openBloom(at);
    }
  }, [firework, celebrate, at]);
  return (
    <View style={styles.dome} testID={`flag-${firework ? 'up' : 'down'}`}>
      <View style={[styles.hill, { left: -24, top: 30, width: 190, height: 140, backgroundColor: NIGHT.sky2 }]} />
      <View style={[styles.hill, { left: 4, top: 56, width: 126, height: 90, backgroundColor: NIGHT.sky3 }]} />
      {firework ? <Bloom rows={[[3], [2]]} size={33} x={40} y={46} lite at={at} /> : DOME_STARS.map(([x, y]) => <View key={x} style={[styles.star, { left: x - 5.6, top: y - 5.6 }]} />)}
      {/* Its deck level with the top of the boss's stop: the lamps show in the gap
          between that stop and the one before it, which stand in front. */}
      <Bridge x={96} y={94} width={84} lamps={lamps ? BRIDGE_LAMPS : 0} lamp={2} />
      <OperaHouse x={0} y={99} width={48} />
      <Water width={HARBOUR_DOME.width} top={97} height={75} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// A stop's picture instead of a number: a little night window with its first
// round in it, one half lit and the other only outlines. Her own are whole.

export interface FireworkWindow {
  readonly rows: BloomRows;
  readonly free: boolean;
}

export function fireworkWindowOf(node: NodeSpec): FireworkWindow | null {
  const s = node.spec;
  if (s.kind !== 'firework') {
    return null;
  }
  // Nothing is lit in hers yet: a small one, and for the longer tray a big one.
  return s.free === true ? { rows: s.rounds[0]!.tray.length > 5 ? [[2], [3], [1]] : [[2], [1]], free: true } : { rows: s.rounds[0]!.rows.map((n) => [n]), free: false };
}

// `size`: the stop's; its border (3) is outside the window's (0, 0).
export function StopFirework({ window: { rows, free }, size, asleep }: { readonly window: FireworkWindow; readonly size: number; readonly asleep: boolean }) {
  const w = size * 0.6;
  const h = size * 0.38;
  const dot = Math.max(2.1, size * 0.031);
  // A little wider than high, as the window is.
  return (
    <View pointerEvents="none" testID="stop-firework" style={{ position: 'absolute', left: size * 0.2 - 3, top: size * 0.48 - 2, width: w, height: h, borderRadius: size * 0.1, backgroundColor: NIGHT.sky1, opacity: asleep ? 0.8 : 1 }}>
      <View style={{ position: 'absolute', left: w / 2 - 0.6, top: 3, width: 1.2, height: h - 6, backgroundColor: BLOOM_LIGHT }} />
      {bloomHeads(rows, h * 0.37).map((head, i) => {
        const on = free || head.x < 0;
        return <View key={i} testID={on ? 'window-on' : 'window-off'} style={[{ position: 'absolute', left: w / 2 + head.x * 1.3 - dot, top: h / 2 + head.y - dot, width: 2 * dot, height: 2 * dot, borderRadius: dot }, on ? { backgroundColor: colorsFor(hueFor(head.n)).fill } : styles.ghost]} />;
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// The way there and the island's sign: a small firework against the night.

const SMALL: BloomRows = [[3], [2]];
const TWINKLE_MS = 900;

// `twinkle`: it glows softly until the child has been to the island ("come and
// see"); still with reduced motion. `arrived`: a stop's light has just come in.
export function FireworkGlyph({ twinkle = false, arrived = 0 }: { readonly twinkle?: boolean; readonly arrived?: number }) {
  const pop = usePop(arrived, 1.24);
  return (
    <Animated.View pointerEvents="none" testID="firework-glyph" style={[styles.glyph, pop]}>
      {twinkle ? <Twinkle /> : null}
      <Rosette rows={SMALL} size={16} dot={3.6} line={false} x={24} y={24} />
      <View style={styles.heart} />
    </Animated.View>
  );
}

function Twinkle() {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    const ease = { duration: TWINKLE_MS, easing: Easing.inOut(Easing.quad) } as const;
    v.set(withRepeat(withSequence(withTiming(1, ease), withTiming(0, ease)), -1, false));
    return () => cancelAnimation(v);
  }, [reduced, v]);
  const glow = useAnimatedStyle(() => ({ opacity: v.get() }));
  return <Animated.View testID="firework-twinkle" style={[styles.twinkle, glow]} />;
}

export function FireworkSign() {
  return (
    <View testID="sign-glyph-firework" style={styles.sign}>
      <Rosette rows={SMALL} size={8.6} dot={1.9} line={false} x={12} y={12} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// The scenery kit: the harbour's ferry, a buoy, a picnic for the evening, a
// cockatoo who came to watch.

const GREEN = '#2F7D5B';
const GREEN_DEEP = '#1F5C41';
const CREAM = '#FFF1C9';
const CREAM_DEEP = '#C9A25A';
const SEA = '#8FA0D4';
const FEATHER = '#A9B5DF';
const CREST = '#F9D23C';

export function Ferry({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 66, height: 46 }}>
      <View style={{ position: 'absolute', left: 29, top: -7, width: 9, height: 11, borderRadius: 2, borderWidth: 1.5, backgroundColor: GREEN, borderColor: GREEN_DEEP }} />
      <View style={{ position: 'absolute', left: 17, top: 3, width: 32, height: 10, borderRadius: 4, borderWidth: 2, backgroundColor: CREAM, borderColor: CREAM_DEEP }} />
      <View style={{ position: 'absolute', left: 9, top: 12, width: 48, height: 13, borderRadius: 4, borderWidth: 2, backgroundColor: CREAM, borderColor: CREAM_DEEP }} />
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={{ position: 'absolute', left: 14 + i * 10, top: 16, width: 6, height: 5, borderRadius: 1, backgroundColor: '#5FA8C8' }} />
      ))}
      <View style={{ position: 'absolute', left: 4, top: 24, width: 58, height: 13, borderWidth: 2, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 15, borderBottomRightRadius: 15, backgroundColor: GREEN, borderColor: GREEN_DEEP }} />
      <View style={{ position: 'absolute', left: 0, top: 37, width: 66, height: 4, borderRadius: 2, backgroundColor: SEA }} />
    </View>
  );
}

export function Buoy({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 34, height: 46 }}>
      <View style={{ position: 'absolute', left: 7, top: 8, width: 20, height: 0, borderBottomWidth: 19, borderBottomColor: '#E2574A', borderLeftWidth: 5, borderRightWidth: 5, borderLeftColor: 'transparent', borderRightColor: 'transparent' }} />
      <View style={{ position: 'absolute', left: 9, top: 17, width: 16, height: 5, backgroundColor: '#FFFFFF' }} />
      <View style={{ position: 'absolute', left: 12, top: 1, width: 10, height: 10, borderRadius: 5, borderWidth: 2, backgroundColor: NIGHT.lamp, borderColor: '#C97F00' }} />
      <View style={{ position: 'absolute', left: 4, top: 26, width: 26, height: 14, borderWidth: 2, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#E2574A', borderColor: '#B63724' }} />
      <View style={{ position: 'absolute', left: 0, top: 39, width: 34, height: 4, borderRadius: 2, backgroundColor: SEA }} />
    </View>
  );
}

export function Picnic({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 58, height: 40 }}>
      <View style={{ position: 'absolute', left: 0, top: 24, width: 58, height: 14, borderRadius: 6, borderWidth: 2, backgroundColor: '#F9BAB1', borderColor: '#C26A6A', transform: [{ skewX: '-14deg' }] }} />
      <View style={{ position: 'absolute', left: 6, top: 29, width: 46, height: 4, backgroundColor: '#FFFFFF', opacity: 0.8, transform: [{ skewX: '-14deg' }] }} />
      <View style={{ position: 'absolute', left: 17, top: 1, width: 20, height: 18, borderRadius: 10, borderWidth: 3, borderColor: '#8A5F2B', borderBottomColor: 'transparent' }} />
      <View style={{ position: 'absolute', left: 14, top: 10, width: 26, height: 17, borderWidth: 2, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: '#C9944F', borderColor: '#8A5F2B' }} />
      <View style={{ position: 'absolute', left: 42, top: 15, width: 9, height: 11, borderRadius: 2, backgroundColor: '#5FA8C8' }} />
    </View>
  );
}

export function Cockatoo({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" testID="cockatoo" style={{ position: 'absolute', left: x, top: y, width: 46, height: 58 }}>
      {[18, 26].map((left) => (
        <View key={left} style={{ position: 'absolute', left, top: 51, width: 3, height: 6, backgroundColor: '#5F6D7E' }} />
      ))}
      {([[14, 2, -32], [20, -2, -14], [26, -1, 8]] as const).map(([left, top, deg]) => (
        <View key={left} style={{ position: 'absolute', left, top, width: 5, height: 14, borderRadius: 3, backgroundColor: CREST, transform: [{ rotate: `${deg}deg` }] }} />
      ))}
      <View style={{ position: 'absolute', left: 9, top: 18, width: 29, height: 35, borderWidth: 2, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#FFFFFF', borderColor: FEATHER }} />
      <View style={{ position: 'absolute', left: 8, top: 30, width: 12, height: 20, borderWidth: 2, borderTopLeftRadius: 6, borderTopRightRadius: 8, borderBottomLeftRadius: 10, borderBottomRightRadius: 12, backgroundColor: '#EEF1FB', borderColor: FEATHER }} />
      <View style={{ position: 'absolute', left: 12, top: 8, width: 24, height: 23, borderRadius: 12, borderWidth: 2, backgroundColor: '#FFFFFF', borderColor: FEATHER }} />
      <View style={{ position: 'absolute', left: 14, top: 18, width: 20, height: 12, backgroundColor: '#FFFFFF' }} />
      <View style={{ position: 'absolute', left: 26, top: 16, width: 4, height: 4, borderRadius: 2, backgroundColor: '#3A2620' }} />
      <View style={{ position: 'absolute', left: 32, top: 18, width: 10, height: 10, borderTopLeftRadius: 3, borderTopRightRadius: 9, borderBottomRightRadius: 9, borderBottomLeftRadius: 2, backgroundColor: '#5F6D7E' }} />
    </View>
  );
}

// The trail: a spark's own path, small, big, small, gold in the middle.
export const SPARKS = [{ t: 0.27, r: 3.5 }, { t: 0.4, r: 5 }, { t: 0.5, r: 7 }, { t: 0.6, r: 5 }, { t: 0.73, r: 3.5 }] as const;
export function TrailSpark({ x, y, r }: { readonly x: number; readonly y: number; readonly r: number }) {
  return <View style={[{ position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, borderRadius: r }, r === 7 ? styles.gold : styles.spark]} />;
}

const styles = StyleSheet.create({
  dome: { position: 'absolute', left: 0, top: 0, width: HARBOUR_DOME.width, height: HARBOUR_DOME.height, borderTopLeftRadius: 75, borderTopRightRadius: 75, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, borderWidth: 4, borderColor: '#FFF6E4', backgroundColor: NIGHT.sky1, overflow: 'hidden', boxShadow: '0 5px 0 #A6B3DE' },
  hill: { position: 'absolute', borderRadius: '50%' },
  star: { position: 'absolute', width: 3.2, height: 3.2, borderRadius: 1.6, backgroundColor: NIGHT.star },
  ghost: { borderWidth: 1, borderColor: '#B9C5E8' },
  glyph: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: NIGHT.sky1 },
  heart: { position: 'absolute', left: 22, top: 22, width: 4, height: 4, borderRadius: 2, backgroundColor: BLOOM_LIGHT },
  twinkle: { position: 'absolute', left: 2, top: 2, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,243,196,0.28)' },
  sign: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: NIGHT.sky1 },
  gold: { backgroundColor: '#FFD36B', borderWidth: 2, borderColor: '#4560A2' },
  spark: { backgroundColor: '#7D8FCB' },
});
