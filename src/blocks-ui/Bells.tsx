import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { hueFor } from '../content';
import { BELLS_FRAME, BELL_LIP, BELL_TALL, LAMP, bellAt, bellsGeometry, lampXs } from './bells-layout';
import type { BellPlace, BellsGeometry } from './bells-layout';
import type { GestureManagerLike, TouchesEvent } from './keyboard-layout';
import { usePulse } from './juice';
import { FONT, THEME, colorsFor } from './palette';

// Christmas Island's bells (its PRD §4): five bells in a night window, each a
// number's colour and digit, and over them a string of little lamps, one a
// note of the phrase. The bell to ring glows; a lamp lights for every right
// one, so six times the same bell is seen to move on. Only drawn here: what a
// ring means is BellsPlay's. One gesture covers the stage (as the Keyboard's):
// every finger rings the bell it lands on, at once, so two hands are two bells.

// The night outside: a lamp's light is 1.04:1 on the cream mat, 10.5:1 here
// (the same window as the strings of lights').
export const BELLS_NIGHT = '#26375F';
const GLOW = '#FFF3C4';
const WIRE = '#8FA0C6';
const SNOW = '#EAF1FB';

// A ring's swing: SWING_DEG to one side, the other, half, still, in SWING_MS.
export const SWING_DEG = 12;
export const SWING_MS = 400;
// The bell to ring breathes at the pace of an empty lamp socket.
const BREATHE_MS = 1200;
// The hand: up to the bell, taps it (`BELL_HAND_TAP_MS`, the host rings it), goes.
export const BELL_HAND_TAP_MS = 450;
export const BELL_HAND_SHOWN_MS = 1500;

export interface BellsProps {
  readonly width: number;
  readonly height: number;
  // The phrase on the lamps, which one it is, and how many of its lamps are lit.
  readonly notes: ReadonlyArray<number>;
  readonly phrase: number;
  readonly lit: number;
  // The bell to ring next (null: none, all of them shine).
  readonly glow: number | null;
  // The others are in the shade while there is one to ring (also in the
  // blink between two).
  readonly shaded: boolean;
  // Each new tick: that bell swings, that lamp hops, the glowing bell jumps.
  readonly swings: Readonly<Record<number, number>>;
  readonly hop: { readonly index: number; readonly tick: number } | null;
  readonly nudge: number;
  readonly hand: { readonly bell: number; readonly tick: number } | null;
  readonly enabled: boolean;
  readonly labels: ReadonlyArray<string>;
  // A finger landed on this bell.
  readonly onRing: (n: number) => void;
}

// The Manual gesture's callbacks for one layout; exported so the test can
// drive them the way RNGH does. A finger that slides onto a bell does not ring it.
export function bellTouches(geo: BellsGeometry, enabled: boolean, onRing: (n: number) => void) {
  const down = (e: TouchesEvent, m: GestureManagerLike) => {
    'worklet';
    if (enabled) {
      for (const t of e.changedTouches) {
        const n = bellAt(geo, t.x, t.y);
        if (n !== null) {
          scheduleOnRN(onRing, n);
        }
      }
    }
    m.activate();
  };
  const up = (e: TouchesEvent, m: GestureManagerLike) => {
    'worklet';
    if (e.allTouches.every((t) => e.changedTouches.some((c) => c.id === t.id))) {
      m.end();
    }
  };
  return { down, up };
}

export function Bells({ width, height, notes, phrase, lit, glow, shaded, swings, hop, nudge, hand, enabled, labels, onRing }: BellsProps) {
  const reduced = useReducedMotion();
  const geo = useMemo(() => bellsGeometry(width, height), [width, height]);
  const touches = bellTouches(geo, enabled, onRing);
  const gesture = Gesture.Manual()
    .onTouchesDown((e, m) => {
      'worklet';
      touches.down(e, m);
    })
    .onTouchesUp((e, m) => {
      'worklet';
      touches.up(e, m);
    })
    .onTouchesCancelled((_e, m) => {
      'worklet';
      m.fail();
    });
  const { frame, glass, beam } = geo;
  const xs = lampXs(geo, notes.length);
  const place = hand === null ? undefined : geo.bells.find((b) => b.n === hand.bell);
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width, height }} testID="bells-stage">
        <View pointerEvents="none" style={[styles.frame, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]}>
          <View style={styles.glass}>
            <Night width={glass.width} height={glass.height} />
          </View>
        </View>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="bells-dots">
          <View style={[styles.wire, { left: glass.x, top: geo.lampsY, width: glass.width }]} />
          {notes.map((n, i) => (
            <Lamp key={`${phrase}-${i}`} n={n} on={i < lit} x={xs[i]!} y={geo.lampsY} hop={hop !== null && hop.index === i ? hop.tick : 0} />
          ))}
        </View>
        <View pointerEvents="none" style={[styles.beam, { left: beam.x, top: beam.y, width: beam.width, height: beam.height }]} />
        {geo.bells.map((b) => (
          <View key={`cord-${b.n}`} pointerEvents="none" style={[styles.cord, { left: b.cx - 1.5, top: beam.y + beam.height - 2, height: b.cord + 6 }]} />
        ))}
        {geo.bells.map((b) => (
          <Bell key={b.n} place={b} glowing={glow === b.n} shaded={shaded && glow !== b.n} swing={swings[b.n] ?? 0} nudge={glow === b.n ? nudge : 0} label={labels[b.n - 1] ?? String(b.n)} reduced={reduced} onRing={enabled ? onRing : undefined} />
        ))}
        {hand !== null && place !== undefined ? <Hand key={hand.tick} place={place} reduced={reduced} /> : null}
      </View>
    </GestureDetector>
  );
}

// Outside: a few stars, and snow on the sill.
const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [0.08, 0.34, 3],
  [0.27, 0.22, 2],
  [0.44, 0.4, 2],
  [0.63, 0.24, 3],
  [0.9, 0.3, 2],
  [0.95, 0.56, 3],
  [0.04, 0.62, 2],
];

function Night({ width, height }: { readonly width: number; readonly height: number }) {
  return (
    <>
      {STARS.map(([x, y, d]) => (
        <View key={`${x}`} style={{ position: 'absolute', left: x * width, top: y * height, width: d, height: d, borderRadius: d, backgroundColor: SNOW, opacity: 0.7 }} />
      ))}
      <View style={{ position: 'absolute', left: -0.1 * width, bottom: -26, width: 0.7 * width, height: 44, borderRadius: 0.35 * width, backgroundColor: SNOW, opacity: 0.9 }} />
      <View style={{ position: 'absolute', left: 0.42 * width, bottom: -30, width: 0.7 * width, height: 44, borderRadius: 0.35 * width, backgroundColor: SNOW }} />
    </>
  );
}

function Lamp({ n, on, x, y, hop }: { readonly n: number; readonly on: boolean; readonly x: number; readonly y: number; readonly hop: number }) {
  const c = colorsFor(hueFor(n));
  const pulse = usePulse(hop);
  return (
    <View style={{ position: 'absolute', left: x - LAMP / 2, top: y - 2, width: LAMP, alignItems: 'center' }}>
      <View style={styles.lampCap} />
      <Animated.View
        testID={on ? 'bells-dot-lit' : 'bells-dot'}
        style={[styles.lamp, on ? { backgroundColor: c.fill, borderColor: GLOW, boxShadow: `0 0 8px 2px ${GLOW}` } : { backgroundColor: c.deep, borderColor: c.pale, opacity: 0.75 }, pulse]}
      />
    </View>
  );
}

function Bell({ place, glowing, shaded, swing, nudge, label, reduced, onRing }: { readonly place: BellPlace; readonly glowing: boolean; readonly shaded: boolean; readonly swing: number; readonly nudge: number; readonly label: string; readonly reduced: boolean; readonly onRing?: (n: number) => void }) {
  const { n, w, cx, top } = place;
  const c = colorsFor(hueFor(n));
  const lip = BELL_LIP * w;
  const tall = BELL_TALL * w;
  const deg = useSharedValue(0);
  useEffect(() => {
    if (swing === 0 || reduced) {
      return;
    }
    // From where it is: struck again in mid-swing it does not snap back first.
    deg.set(withSequence(withTiming(SWING_DEG, { duration: SWING_MS * 0.2, easing: Easing.out(Easing.quad) }), withTiming(-SWING_DEG, { duration: SWING_MS * 0.3, easing: Easing.inOut(Easing.quad) }), withTiming(SWING_DEG / 2, { duration: SWING_MS * 0.28, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: SWING_MS * 0.22, easing: Easing.inOut(Easing.quad) })));
  }, [swing, reduced, deg]);
  const swinging = useAnimatedStyle(() => ({ transform: [{ rotate: `${deg.get()}deg` }] }));
  // The clapper lags the bell, so it is seen to strike.
  const clapping = useAnimatedStyle(() => ({ transform: [{ translateX: -deg.get() * 0.012 * w }] }));
  const jump = usePulse(nudge, 2);
  const digit = Math.round(w * 0.44);
  const clapper = w * 0.24;
  return (
    <View
      testID={`bell-${n}`}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: glowing }}
      // A screen reader's or a keyboard's press; a finger's is the gesture's.
      onAccessibilityTap={onRing === undefined ? undefined : () => onRing(n)}
      style={{ position: 'absolute', left: place.touch.x, top: place.touch.y, width: place.touch.width, height: place.touch.height }}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: cx - place.touch.x - lip / 2, top: top - place.touch.y, width: lip, height: tall, transformOrigin: 'top' }, swinging]}>
        <Animated.View style={[styles.fill, jump]}>
          {glowing ? <Glow w={w} reduced={reduced} n={n} /> : null}
          {/* In the shade a bell is see-through: night behind it, or the stars and the cord show in it. */}
          {shaded ? (
            <>
              <View style={{ position: 'absolute', left: (lip - w) / 2, top: w * 0.14, width: w, height: w * 0.78, borderTopLeftRadius: w * 0.48, borderTopRightRadius: w * 0.48, backgroundColor: BELLS_NIGHT }} />
              <View style={{ position: 'absolute', left: 0, top: w * 0.86, width: lip, height: w * 0.2, borderRadius: w * 0.1, backgroundColor: BELLS_NIGHT }} />
            </>
          ) : null}
          <View style={{ position: 'absolute', left: 0, top: 0, width: lip, height: tall, opacity: shaded ? 0.6 : 1 }}>
            <View style={{ position: 'absolute', left: lip / 2 - w * 0.09, top: 0, width: w * 0.18, height: w * 0.2, borderRadius: w * 0.09, borderWidth: Math.max(2, w * 0.045), borderColor: THEME.amber }} />
            <Animated.View style={[{ position: 'absolute', left: lip / 2 - clapper / 2, top: tall - clapper, width: clapper, height: clapper, borderRadius: clapper / 2, backgroundColor: c.edge }, clapping]} />
            <View style={{ position: 'absolute', left: (lip - w) / 2, top: w * 0.14, width: w, height: w * 0.78, borderTopLeftRadius: w * 0.48, borderTopRightRadius: w * 0.48, backgroundColor: c.fill, borderWidth: Math.max(2, w * 0.03), borderColor: c.edge }}>
              <View style={{ position: 'absolute', left: w * 0.13, top: w * 0.14, width: w * 0.1, height: w * 0.3, borderRadius: w * 0.05, backgroundColor: 'rgba(255,255,255,0.5)', transform: [{ rotate: '16deg' }] }} />
            </View>
            <View style={{ position: 'absolute', left: 0, top: w * 0.86, width: lip, height: w * 0.2, borderRadius: w * 0.1, backgroundColor: c.fill, borderWidth: Math.max(2, w * 0.03), borderColor: c.edge }} />
            <Text style={{ position: 'absolute', left: 0, right: 0, top: w * 0.28, textAlign: 'center', fontSize: digit, lineHeight: digit * 1.2, fontFamily: FONT.display, color: c.text }}>{n}</Text>
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// The light round the bell to ring: its own shape, bigger, breathing.
function Glow({ w, n, reduced }: { readonly w: number; readonly n: number; readonly reduced: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduced) {
      return;
    }
    o.set(withRepeat(withSequence(withTiming(0.55, { duration: BREATHE_MS / 2, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: BREATHE_MS / 2, easing: Easing.inOut(Easing.quad) })), -1, false));
    return () => cancelAnimation(o);
  }, [reduced, o]);
  const breathe = useAnimatedStyle(() => ({ opacity: o.get() }));
  const lip = BELL_LIP * w;
  const pad = 6;
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(100)} style={styles.glowWrap} testID={`bell-glow-${n}`}>
      <Animated.View style={[styles.fill, breathe]}>
        <View style={{ position: 'absolute', left: (lip - w) / 2 - pad, top: w * 0.14 - pad, width: w + 2 * pad, height: w * 0.86 + pad, borderTopLeftRadius: w * 0.5 + pad, borderTopRightRadius: w * 0.5 + pad, backgroundColor: GLOW, boxShadow: `0 0 22px 8px ${GLOW}` }} />
        <View style={{ position: 'absolute', left: -pad, top: w * 0.86 - pad, width: lip + 2 * pad, height: w * 0.2 + 2 * pad, borderRadius: w * 0.1 + pad, backgroundColor: GLOW }} />
      </Animated.View>
    </Animated.View>
  );
}

// "Like this": a finger comes up to the bell and taps it.
function Hand({ place, reduced }: { readonly place: BellPlace; readonly reduced: boolean }) {
  const y = useSharedValue(reduced ? 0 : 26);
  const o = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    o.set(withSequence(withTiming(1, { duration: 200 }), withDelay(BELL_HAND_SHOWN_MS - 500, withTiming(0, { duration: 250 }))));
    y.set(withSequence(withTiming(6, { duration: BELL_HAND_TAP_MS - 100 }), withTiming(-4, { duration: 100 }), withDelay(200, withTiming(16, { duration: 250 }))));
  }, [reduced, o, y]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }] }));
  const size = Math.max(36, place.w * 0.6);
  return (
    <Animated.View pointerEvents="none" testID="bells-hand" style={[styles.hand, { left: place.cx - size / 2, top: place.top + place.w * 0.72, width: size, height: size }, style]}>
      <Text style={{ fontSize: size * 0.8, lineHeight: size }}>👆</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  frame: { position: 'absolute', backgroundColor: THEME.wood, borderRadius: 18, padding: BELLS_FRAME, boxShadow: `0 4px 0 ${THEME.woodDeep}` },
  glass: { flex: 1, borderRadius: 11, backgroundColor: BELLS_NIGHT, overflow: 'hidden' },
  wire: { position: 'absolute', height: 2, backgroundColor: WIRE },
  lampCap: { width: 6, height: 5, borderRadius: 2, backgroundColor: WIRE },
  lamp: { width: LAMP, height: LAMP, borderRadius: LAMP / 2, borderWidth: 2 },
  beam: { position: 'absolute', backgroundColor: THEME.wood, boxShadow: `0 3px 0 ${THEME.woodDeep}` },
  cord: { position: 'absolute', width: 3, backgroundColor: THEME.sandDeep },
  glowWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hand: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 20 },
});
