import { Fragment, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { ringAt } from './Bloom';

// Sydney Harbour at night (Fireworks Island, PRD §3.3 and §3.6): a sky that
// never changes brightness, the arch bridge with its ten lamps, the opera
// house, the water. Plain Views (the project has no SVG), none takes a touch.

export const NIGHT = {
  sky0: '#1E2B4D',
  sky1: '#26375F',
  sky2: '#2E4270',
  sky3: '#3A5183',
  steel: '#131D38',
  // Behind the blocks: a little paler, so the bridge stays back.
  steelFar: '#172241',
  water: '#1A2747',
  ripple: '#2A3D6B',
  star: '#DDE6FA',
  lamp: '#FFE27A',
  lampHeart: '#FFF3C4',
  lampOff: '#5B6FA6',
  lampOffEdge: '#8E9CC4',
  sail: '#C9D3EA',
  sailShade: '#A9B7DA',
} as const;

export const BRIDGE_LAMPS = 10;
// The lamps from the feet of the arch to its top, left and right in turn: the
// order they light in, pair by pair (n4) and one by one (the countdown).
export const LAMP_ORDER: ReadonlyArray<number> = [0, 9, 1, 8, 2, 7, 3, 6, 4, 5];
const LAMP_MS = 180;
const MOVE_MS = 700;

const STARS = [[0.08, 0.08], [0.2, 0.2], [0.33, 0.05], [0.7, 0.07], [0.86, 0.17], [0.93, 0.05], [0.05, 0.36], [0.95, 0.38], [0.6, 0.14], [0.14, 0.5], [0.88, 0.55]] as const;

export function NightSky({ width, height, horizon }: { readonly width: number; readonly height: number; readonly horizon: number }) {
  return (
    <View pointerEvents="none" style={[styles.at0, { width, height, backgroundColor: NIGHT.sky0 }]} testID="night-sky">
      <View style={[styles.at0, { width, height: horizon, overflow: 'hidden' }]}>
        {([[1.25, NIGHT.sky1], [0.86, NIGHT.sky2], [0.5, NIGHT.sky3]] as const).map(([k, color]) => {
          const r = Math.max(width, height) * k * 0.72;
          return <View key={k} style={{ position: 'absolute', left: width / 2 - r * 1.15, top: horizon - r * 0.92, width: r * 2.3, height: r * 1.84, borderRadius: '50%', backgroundColor: color }} />;
        })}
        {STARS.map(([a, b], i) => {
          const r = i % 3 === 0 ? 1.6 : 1.1;
          return <View key={i} style={{ position: 'absolute', left: width * a - r, top: horizon * b - r, width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: NIGHT.star, opacity: 0.75 }} />;
        })}
      </View>
    </View>
  );
}

function Lamp({ x, y, r, on, still }: { readonly x: number; readonly y: number; readonly r: number; readonly on: boolean; readonly still: boolean }) {
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    lit.set(still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: LAMP_MS }));
  }, [on, still, lit]);
  const glow = useAnimatedStyle(() => ({ opacity: lit.get() }));
  return (
    <View testID={on ? 'lamp-on' : 'lamp-off'} style={{ position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: NIGHT.lampOff, borderWidth: Math.min(1, r * 0.3), borderColor: NIGHT.lampOffEdge }}>
      <Animated.View style={[{ position: 'absolute', left: -Math.min(1, r * 0.3), top: -Math.min(1, r * 0.3), width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: NIGHT.lampHeart, boxShadow: `0 0 0 ${r * 1.1}px ${NIGHT.lamp}47` }, glow]} />
    </View>
  );
}

// The arch bridge. (x, y): the middle of its deck; `width`: the arch's span.
// `lamps`: how many are lit, in LAMP_ORDER.
export function Bridge({ x, y, width: w, lamps, lamp, color = NIGHT.steel, still = false }: { readonly x: number; readonly y: number; readonly width: number; readonly lamps: number; readonly lamp?: number; readonly color?: string; readonly still?: boolean }) {
  const reduced = useReducedMotion();
  const h = w * 0.27;
  const thick = Math.max(2, w * 0.018);
  const w2 = w * 0.93;
  const h2 = h * 0.76;
  const upper = (at: number) => h * Math.sqrt(Math.max(0, 1 - ((2 * at) / w) ** 2));
  const lower = (at: number) => h2 * Math.sqrt(Math.max(0, 1 - ((2 * at) / w2) ** 2));
  // Only the upper half of each ring shows.
  const arch = (span: number, rise: number, t: number) => (
    <View style={{ position: 'absolute', left: x - span / 2, top: y - rise, width: span, height: rise, overflow: 'hidden' }}>
      <View style={{ width: span, height: 2 * rise, borderRadius: '50%', borderWidth: t, borderColor: color }} />
    </View>
  );
  // Fewer struts on a small one: under 120 px they would close up.
  const n = w < 120 ? 10 : 14;
  const struts = Array.from({ length: n - 1 }, (_, i) => -w / 2 + (w * (i + 1)) / n);
  const post = w * 0.052;
  const tall = w * 0.17;
  const r = lamp ?? Math.max(2.5, w * 0.013);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="bridge">
      {arch(w, h, thick)}
      {arch(w2, h2, thick * 0.85)}
      {struts.map((s, i) => {
        const a = upper(s);
        const b = lower(s);
        const to = s + w / n;
        const dx = w / n;
        const dy = upper(s) - 2 - lower(to);
        const long = Math.hypot(dx, dy);
        return (
          <Fragment key={i}>
            <View style={{ position: 'absolute', left: x + s - 0.75, top: y - a + 1, width: 1.5, height: Math.max(0, a - b), backgroundColor: color }} />
            <View style={{ position: 'absolute', left: x + s - 0.5, top: y - b, width: 1, height: b, backgroundColor: color, opacity: 0.75 }} />
            {i < n - 2 ? <View style={{ position: 'absolute', left: x + s + dx / 2 - long / 2, top: y - (a - 2 + lower(to)) / 2 - 0.7, width: long, height: 1.4, backgroundColor: color, transform: [{ rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI}deg` }] }} /> : null}
          </Fragment>
        );
      })}
      {([-1, 1] as const).flatMap((q) =>
        [0, 1].map((g) => {
          const at = x + q * (w / 2 + post * (0.55 + g * 1.15));
          return (
            <Fragment key={`${q}${g}`}>
              <View style={{ position: 'absolute', left: at - post / 2, top: y - tall, width: post, height: tall + w * 0.02, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: color }} />
              <View style={{ position: 'absolute', left: at - post * 0.66, top: y - tall - 2, width: post * 1.32, height: Math.min(4, w * 0.03), borderRadius: 1, backgroundColor: color }} />
            </Fragment>
          );
        }),
      )}
      <View style={{ position: 'absolute', left: x - w * 0.74, top: y - 2, width: w * 1.48, height: Math.max(3, w * 0.028), borderRadius: 2, backgroundColor: color }} />
      {Array.from({ length: BRIDGE_LAMPS }, (_, i) => {
        const at = (-Math.cos((Math.PI * (i + 0.75)) / 10.5) * w * 0.97) / 2;
        return <Lamp key={i} x={x + at} y={y - upper(at) - 1} r={r} on={LAMP_ORDER.indexOf(i) < lamps} still={still || reduced} />;
      })}
    </View>
  );
}

// The opera house, its foot on the water at (x, y), `width` wide. A sail is a
// quarter circle stretched upright.
export function OperaHouse({ x, y, width }: { readonly x: number; readonly y: number; readonly width: number }) {
  const u = width / 100;
  const sail = (left: number, wide: number, tall: number, right: boolean, color: string) => (
    <View
      key={left}
      style={[
        { position: 'absolute', left: x + left * u, top: y - 6 * u - wide * u, width: wide * u, height: wide * u, backgroundColor: color, transformOrigin: 'bottom', transform: [{ scaleY: tall / wide }] },
        right ? { borderTopRightRadius: wide * u, borderBottomLeftRadius: wide * u * 0.18 } : { borderTopLeftRadius: wide * u, borderBottomRightRadius: wide * u * 0.18 },
      ]}
    />
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="opera-house">
      {sail(6, 20, 26, false, NIGHT.sailShade)}
      {sail(20, 25, 38, false, NIGHT.sail)}
      {sail(39, 28, 48, false, NIGHT.sail)}
      {sail(66, 16, 24, true, NIGHT.sailShade)}
      {sail(80, 13, 18, true, NIGHT.sail)}
      <View style={{ position: 'absolute', left: x, top: y - 7 * u, width, height: 7 * u + 2, borderTopLeftRadius: 3 * u, borderTopRightRadius: 3 * u, backgroundColor: NIGHT.steel }} />
      {Array.from({ length: 7 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: x + (12 + i * 12) * u, top: y - 4 * u, width: 5 * u, height: 2 * u, borderRadius: 1, backgroundColor: NIGHT.lamp, opacity: 0.8 }} />
      ))}
    </View>
  );
}

export function Water({ width, top, height }: { readonly width: number; readonly top: number; readonly height: number }) {
  // Never more than fourteen rows of them.
  const rows = Math.min(14, Math.floor(height / 9));
  const step = Math.max(9, height / 14);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top, width, height, overflow: 'hidden', backgroundColor: NIGHT.water }} testID="water">
      <View style={{ width, height: 2, backgroundColor: NIGHT.ripple }} />
      {Array.from({ length: rows }, (_, i) =>
        [0.12, 0.47, 0.8].map((k) => <View key={`${i}-${k}`} style={{ position: 'absolute', left: ((k + i * 0.23) % 1) * width - 14, top: 7 + i * step, width: 28 + ((i * 13) % 20), height: 2, borderRadius: 1, backgroundColor: NIGHT.ripple }} />),
      )}
    </View>
  );
}

// A firework's light on the water: six bars under it, one moving View that
// comes and goes with it (the same `at` and `gone`). x: its middle; `top`: the water's edge.
export function Reflection({ x, top, width, color, at, gone }: { readonly x: number; readonly top: number; readonly width: number; readonly color: string; readonly at?: SharedValue<number>; readonly gone?: SharedValue<number> }) {
  const reduced = useReducedMotion();
  const fade = useAnimatedStyle(() => ({ opacity: at === undefined ? 1 : ringAt(at.get(), 0, gone?.get() ?? 0, reduced).opacity }));
  return (
    <Animated.View pointerEvents="none" testID="reflection" style={[{ position: 'absolute', left: x - width / 2 - 5, top: top + 5, width: width + 10, height: 46 }, fade]}>
      {Array.from({ length: 6 }, (_, i) => {
        const w = width * (1 - 0.09 * i) * (i % 2 === 1 ? 0.72 : 1);
        return <View key={i} style={{ position: 'absolute', left: (width - w) / 2 + (i % 2 === 1 ? 10 : 2), top: i * 8, width: w, height: 3.5, borderRadius: 2, backgroundColor: color, opacity: 0.62 - 0.05 * i }} />;
      })}
    </Animated.View>
  );
}

export interface HarbourProps {
  readonly width: number;
  readonly height: number;
  // The water's edge, from the top.
  readonly waterline: number;
  // The arch's span, px. A change grows the bridge into place.
  readonly bridge: number;
  // How many of the ten lamps are lit (LAMP_ORDER); a change fades them.
  readonly lamps: number;
  // The bridge's middle; without it, the middle of the box, or a little to
  // the right of it beside the opera house.
  readonly bridgeX?: number;
  // The opera house at the left; it slides in when this turns on.
  readonly opera?: boolean;
  // Drawn once and never moved (the album, the island page, the map).
  readonly still?: boolean;
  // In the sky: in front of the stars, behind the bridge.
  readonly children?: ReactNode;
}

export function Harbour({ width, height, waterline, bridge, lamps, bridgeX, opera = false, still = false, children }: HarbourProps) {
  const reduced = useReducedMotion();
  const quiet = still || reduced;
  const mid = bridgeX ?? (opera ? width * 0.6 : width / 2);
  // Drawn at its first size and scaled from there: a new size never shows a
  // frame of the bridge in the wrong place.
  const [drawn] = useState(Math.max(1, bridge));
  const scale = useSharedValue(bridge / drawn);
  const at = useSharedValue(mid);
  const slide = useSharedValue(opera ? 1 : 0);
  useEffect(() => {
    const to = (v: number) => (quiet ? v : withTiming(v, { duration: MOVE_MS, easing: Easing.inOut(Easing.cubic) }));
    scale.set(to(bridge / drawn));
    at.set(to(mid));
    slide.set(to(opera ? 1 : 0));
  }, [quiet, bridge, drawn, mid, opera, scale, at, slide]);
  const steel = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() }, { scale: scale.get() }] }));
  const wings = width * 0.4;
  const house = useAnimatedStyle(() => ({ transform: [{ translateX: (slide.get() - 1) * wings }] }));
  return (
    <View pointerEvents="none" style={[styles.at0, { width, height, overflow: 'hidden' }]} testID="harbour">
      <NightSky width={width} height={height} horizon={waterline} />
      {children}
      {/* The bridge's own (0, 0) is the middle of its deck. */}
      <Animated.View style={[{ position: 'absolute', left: 0, top: waterline - 4, width: 0, height: 0 }, steel]}>
        <Bridge x={0} y={0} width={drawn} lamps={lamps} color={opera ? NIGHT.steel : NIGHT.steelFar} still={quiet} />
      </Animated.View>
      {opera ? <View style={{ position: 'absolute', left: 0, top: waterline - 3, width, height: 5, backgroundColor: NIGHT.steel }} /> : null}
      {opera ? (
        <Animated.View style={[StyleSheet.absoluteFill, house]}>
          <OperaHouse x={width * 0.01} y={waterline + 3} width={width * 0.34} />
        </Animated.View>
      ) : null}
      <Water width={width} top={waterline} height={height - waterline} />
    </View>
  );
}

const styles = StyleSheet.create({
  at0: { position: 'absolute', left: 0, top: 0 },
});
