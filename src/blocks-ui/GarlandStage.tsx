import { memo, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, ReduceMotion, cancelAnimation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { hueFor } from '../content';
import { Bulb, BulbCap } from './Bulb';
import { GARLAND_CAP, GARLAND_DUSK, GARLAND_GLOW, GARLAND_HALO, GARLAND_LEAF, GARLAND_NIGHT, GARLAND_RIBBON } from './garland-look';
import { BULB_CAP, STRIP_HEIGHT, boxHomes, lampRect, ribbonOf, seatTouch, seatsOf, socketRect, wireY } from './garland-layout';
import type { BoxHome, GarlandGeometry, RibbonBar, Seat, SeatTick } from './garland-layout';
import { useBreathe, useHop, usePulse } from './juice';
import { FONT, THEME, colorsFor } from './palette';
import { Snow } from './Snow';
import { useDraggable } from './use-draggable';
import type { DropResult } from './use-draggable';

// Christmas Island's stage (its PRD §3): a night window with a string of
// lights (or a wreath, or the big tree), its empty sockets, and the box of
// lights beside or under it. It decides nothing: GarlandPlay says what hangs
// where, what is lit, who sings; everything that moves does so here, on the UI
// thread, and has a still version for reduced motion.

// A light let go is drawn into its socket this fast; tapped, it flies there.
export const SUCK_MS = 120;
export const FLY_MS = 280;
// A wrong light, ms from its landing: it hangs dark and shakes, then floats home.
export const WRONG_SHAKE_MS = 380;
export const WRONG_HANGS_MS = 530;
export const WRONG_HOME_MS = 220;
// A light singing: a hop this high, this big, and back.
export const SING_HOP = 8;
export const SING_MS = 180;
// The light comes on (still: a plain fade, PRD §3.6).
const LIGHT_MS = 160;
const STILL_FADE_MS = 120;
// With reduced motion Reanimated drops every wait and fade by itself, and a
// wrong light would be gone before it was seen. Here the wait is the message:
// these are the still versions, so they are kept.
const KEEP = ReduceMotion.Never;
// How far the wire dips, and how far the lights beside a new one swing.
const WIRE_DIP = 6;
const SWAY_DEG = 4;
const WREATH_ROCK_DEG = 1.2;
const TREE_ROCK_DEG = 0.6;
// One unit's ribbon grows this fast.
const RIBBON_MS = 120;
// The next round comes in, and the finished string goes up to its little one.
export const ROUND_IN_MS = 380;
// The gold star (PRD §3.5): its size in the box, on the tree, and its flight.
export const STAR_SIZE = 56;
const STAR_ON_TREE = 0.74;
export const STAR_FLY_MS = 420;
// The big tree's light runs down, this much a light, and its window warms.
export const SWEEP_STEP_MS = 60;
export const SWEEP_AT_MS = 120;
const WARM_MS = 400;
const BREATH_MS = 1200;
// How far a light sinks in a breath: further down its dark self shows through, and it looks dirty.
const BREATH_LOW = 0.86;

// What a finger drags is no 'button': gesture-handler on the web does not hold on
// to the pointer of a role="button", and with a mouse the drag then stops, stuck
// halfway, as soon as it leaves a small light.
const DRAGGED_ROLE = 'image';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const SETTLE = { damping: 9, stiffness: 240, mass: 0.5 } as const;
const SWING = { damping: 4.5, stiffness: 110, mass: 0.7 } as const;

export interface HungLight {
  // New for every hanging, so a light put back in a socket is a new one.
  readonly key: string;
  readonly n: number;
  readonly lit: boolean;
  // Where it was let go or taken from (its top left), and how long it takes to
  // its socket; null: it hangs there from the start.
  readonly from: { readonly x: number; readonly y: number; readonly ms: number } | null;
}

export interface GarlandStageProps {
  readonly geometry: GarlandGeometry;
  // Changes per round: the next string comes in.
  readonly roundKey: string;
  readonly first: boolean;
  readonly unit: number;
  // Every socket in the string's order; null: empty.
  readonly lights: ReadonlyArray<HungLight | null>;
  readonly wrong: { readonly key: string; readonly seat: number; readonly n: number; readonly from: { readonly x: number; readonly y: number; readonly ms: number } } | null;
  // The socket that is up (its ring glows).
  readonly current: number | null;
  // The light that sings, the socket that keeps its beat, the light just hung.
  readonly sing: SeatTick | null;
  readonly beat: SeatTick | null;
  readonly jolt: SeatTick | null;
  // The units with a ribbon; `notched`: with their empty sockets left out.
  readonly ribbons: ReadonlyArray<number>;
  // The finished rounds' strings, hung small along the window's top.
  readonly strips: ReadonlyArray<ReadonlyArray<number>>;
  readonly stripTick: number;
  readonly bulbs: ReadonlyArray<number>;
  // How often each kind has left the box: a new light stands there each time.
  readonly uses: Readonly<Record<number, number>>;
  readonly boxOpen: boolean;
  readonly enabled: boolean;
  // Hung lights can be dragged too (the free stop).
  readonly loose: boolean;
  readonly bulbHop: { readonly n: number; readonly tick: number } | null;
  readonly demo: { readonly n: number; readonly seat: number; readonly tick: number } | null;
  // The Boss's star: none yet, waiting in the box, or up on the tree.
  readonly star: { readonly at: 'box' } | { readonly at: 'top'; readonly from: { readonly x: number; readonly y: number } | null } | null;
  // After the star: the light runs down the tree, the window warms and it snows, the lights breathe.
  readonly sweep: number;
  readonly warm: boolean;
  readonly breathing: boolean;
  readonly labels: { readonly bulb: (n: number) => string; readonly socket: (seat: number, n: number | null) => string; readonly star: string };
  readonly onTapBulb: (n: number) => void;
  // A light let go with its top left at (x, y): 'moved' when it goes to a socket.
  readonly onDropBulb: (n: number, x: number, y: number) => DropResult;
  readonly onTapSeat: (seat: number) => void;
  readonly onDropLight: (seat: number, x: number, y: number) => DropResult;
  // Which socket a light held at (x, y) would go to.
  readonly aim: (n: number, x: number, y: number) => number | null;
  readonly onStar: (from: { readonly x: number; readonly y: number } | null) => void;
  readonly onLift: (active: boolean) => void;
}

// The window: its frame, the night, a few stars, the snow on the sill. When
// the big tree is lit the night warms and it snows.
const SKY: ReadonlyArray<readonly [number, number, number]> = [[0.09, 0.3, 3], [0.24, 0.62, 2], [0.38, 0.44, 2], [0.55, 0.7, 3], [0.7, 0.36, 2], [0.83, 0.58, 3], [0.93, 0.24, 2], [0.14, 0.8, 2], [0.46, 0.16, 2], [0.78, 0.84, 2]];

function NightWindow({ geo, warm }: { readonly geo: GarlandGeometry; readonly warm: boolean }) {
  const reduced = useReducedMotion();
  const heat = useSharedValue(0);
  useEffect(() => {
    heat.set(withTiming(warm ? 1 : 0, { duration: reduced ? STILL_FADE_MS : WARM_MS, reduceMotion: KEEP }));
  }, [warm, reduced, heat]);
  const glow = useAnimatedStyle(() => ({ opacity: heat.get() }));
  const { window: w, glass } = geo;
  const hill = Math.min(34, glass.height * 0.1);
  const halo = geo.tree.star;
  return (
    <View pointerEvents="none" testID="garland-window" style={[styles.frame, { left: w.x, top: w.y, width: w.width, height: w.height }]}>
      <View style={[styles.glass, { width: glass.width, height: glass.height }]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.warm, glow]} testID={warm ? 'window-warm' : undefined}>
          {geo.scene === 'tree' ? <View style={[styles.halo, { left: halo.cx - glass.x - 10, top: halo.cy - glass.y - 10 }]} /> : null}
        </Animated.View>
        {SKY.map(([x, y, size], i) => (
          <View key={i} style={{ position: 'absolute', left: x * glass.width, top: y * glass.height, width: size, height: size, borderRadius: size, backgroundColor: 'rgba(255,255,255,0.65)' }} />
        ))}
        <View style={[styles.hill, { left: -glass.width * 0.2, bottom: -hill * 1.1, width: glass.width * 0.85, height: hill * 2 }]} />
        <View style={[styles.hill, styles.hillNear, { right: -glass.width * 0.2, bottom: -hill * 1.35, width: glass.width * 0.95, height: hill * 2 }]} />
        <Snow width={glass.width} height={glass.height} on={warm && !reduced} />
      </View>
    </View>
  );
}

const WIRE_PIECES = 18;
// The wire, in short round-ended pieces along its bow.
const Wire = memo(function Wire({ geo }: { readonly geo: GarlandGeometry }) {
  const step = (geo.wire.x1 - geo.wire.x0) / WIRE_PIECES;
  return (
    <>
      {Array.from({ length: WIRE_PIECES }, (_, i) => {
        const x0 = geo.wire.x0 + i * step;
        const y0 = wireY(geo, x0);
        const y1 = wireY(geo, x0 + step);
        const length = Math.hypot(step, y1 - y0) + 4;
        return <View key={i} style={[styles.wire, { left: x0 + step / 2 - length / 2, top: (y0 + y1) / 2, width: length, transform: [{ rotate: `${Math.atan2(y1 - y0, step)}rad` }] }]} />;
      })}
    </>
  );
});

const Wreath = memo(function Wreath({ geo }: { readonly geo: GarlandGeometry }) {
  const { cx, cy, r, thick } = geo.ring;
  const out = r + thick / 2;
  const leaves = 30;
  const bow = geo.cell * 0.62;
  return (
    <>
      <View style={[styles.ringEdge, { left: cx - out - 3, top: cy - out - 3, width: 2 * out + 6, height: 2 * out + 6, borderRadius: out + 3, borderWidth: thick + 6 }]} />
      <View style={[styles.ring, { left: cx - out, top: cy - out, width: 2 * out, height: 2 * out, borderRadius: out, borderWidth: thick }]} />
      {Array.from({ length: leaves }, (_, i) => {
        const a = (2 * Math.PI * i) / leaves;
        const at = r + (i % 2 === 0 ? 1 : -1) * thick * 0.2;
        return <View key={i} style={[styles.leaf, { left: cx + at * Math.sin(a) - 7, top: cy - at * Math.cos(a) - 3, transform: [{ rotate: `${a + (i % 2 === 0 ? 0.6 : -0.6)}rad` }] }]} />;
      })}
      {/* The bow at the top: where the string starts and ends. */}
      <View style={[styles.bow, { left: cx - bow, top: cy - r - bow * 0.4, width: bow * 0.95, height: bow * 0.8, borderRadius: bow * 0.26, transform: [{ rotate: '14deg' }] }]} />
      <View style={[styles.bow, { left: cx + bow * 0.05, top: cy - r - bow * 0.4, width: bow * 0.95, height: bow * 0.8, borderRadius: bow * 0.26, transform: [{ rotate: '-14deg' }] }]} />
      <View style={[styles.knot, { left: cx - bow * 0.24, top: cy - r - bow * 0.24, width: bow * 0.48, height: bow * 0.48, borderRadius: bow * 0.24 }]} />
    </>
  );
});

function Tier({ cx, top, half, foot, height, color }: { readonly cx: number; readonly top: number; readonly half: number; readonly foot: number; readonly height: number; readonly color: string }) {
  return <View style={{ position: 'absolute', left: cx - foot, top, width: 2 * foot, height: 0, borderLeftWidth: foot - half, borderRightWidth: foot - half, borderBottomWidth: height, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;
}

// The tree's three tiers with a thread along the top of each, its ends bent
// round the back: that is how the string gets to the next row.
const Tree = memo(function Tree({ geo }: { readonly geo: GarlandGeometry }) {
  const { cx, rows, rowHeight, pitch, star } = geo.tree;
  const half = (k: number) => ((3 + 2 * k - 1) / 2) * pitch;
  return (
    <>
      <View style={[styles.trunk, { left: cx - 13, top: rows[2]! + rowHeight - 4, height: 18 }]} />
      {[2, 1, 0].map((k) => (
        <View key={k} style={StyleSheet.absoluteFill}>
          <Tier cx={cx} top={rows[k]! - 2} half={half(k) + 6} foot={half(k) + pitch / 2 + 10} height={rowHeight + 4} color={GARLAND_LEAF.deep} />
          <Tier cx={cx} top={rows[k]! - 2} half={half(k) + 5} foot={half(k) + pitch / 2 + 6} height={rowHeight} color={GARLAND_LEAF.light} />
        </View>
      ))}
      <Tier cx={cx} top={rows[0]! - 14} half={0} foot={pitch + 6} height={14} color={GARLAND_LEAF.light} />
      {rows.map((y, k) => (
        <View key={k} style={StyleSheet.absoluteFill}>
          <View style={[styles.thread, { left: cx - half(k) - pitch * 0.3, top: y + 2, width: 2 * half(k) + pitch * 0.6 }]} />
          {k < 2 ? <View style={[styles.thread, { left: cx + half(k) + pitch * 0.3 - 2, top: y + 5, width: 11, transform: [{ rotate: '38deg' }] }]} /> : null}
          {k > 0 ? <View style={[styles.thread, { left: cx - half(k) - pitch * 0.3 - 9, top: y + 5, width: 11, transform: [{ rotate: '-38deg' }] }]} /> : null}
        </View>
      ))}
      <Text style={[styles.starSpot, { left: star.cx - 26, top: star.cy - 22, width: 52, fontSize: 38, lineHeight: 44 }]} testID="star-spot">
        ★
      </Text>
    </>
  );
});

// One unit's ribbon, growing from its first light.
function Ribbon({ bars, holes }: { readonly bars: ReadonlyArray<RibbonBar>; readonly holes: ReadonlyArray<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number }> }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    p.set(reduced ? 1 : withTiming(1, { duration: RIBBON_MS, easing: EASE_OUT }));
  }, [reduced, p]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="garland-ribbon">
      {bars.map((b, i) => (
        <Band key={i} bar={b} p={p} index={i} count={bars.length} />
      ))}
      {holes.map((h, i) => (
        <View key={i} testID="ribbon-hole" style={[styles.hole, { left: h.x, top: h.y, width: h.width, height: h.height }]} />
      ))}
    </View>
  );
}

function Band({ bar, p, index, count }: { readonly bar: RibbonBar; readonly p: SharedValue<number>; readonly index: number; readonly count: number }) {
  const style = useAnimatedStyle(() => {
    const k = Math.max(0, Math.min(1, p.get() * count - index));
    return { opacity: k === 0 ? 0 : 1, transform: [{ rotate: `${bar.deg}deg` }, { translateX: (-bar.length / 2) * (1 - k) }, { scaleX: Math.max(0.01, k) }] };
  });
  return <Animated.View style={[styles.band, bar.open ? styles.bandOpen : null, { left: bar.cx - bar.length / 2, top: bar.cy - bar.thick / 2, width: bar.length, height: bar.thick, borderRadius: bar.thick / 2 }, style]} />;
}

// An empty socket: a cap and one dashed cell with a "?", the same for every
// answer. The one that is up is drawn solid inside an amber ring that breathes.
const Socket = memo(function Socket({ cell, x, y, now, aimed, beat }: { readonly cell: number; readonly x: number; readonly y: number; readonly now: boolean; readonly aimed: boolean; readonly beat: number }) {
  const pulse = usePulse(beat);
  const size = cell - 4;
  return (
    <Animated.View pointerEvents="none" testID={now ? 'socket-now' : 'socket-empty'} style={[styles.at, { left: x, top: y, width: cell, height: BULB_CAP + cell }, pulse]}>
      {now ? <NowRing cell={cell} /> : null}
      <View style={[styles.socket, { left: 2, top: BULB_CAP + 2, width: size, height: size, borderRadius: cell * 0.3 }, now || aimed ? styles.socketNow : null, aimed ? styles.socketAimed : null]}>
        <Text style={[styles.what, { fontSize: cell * 0.56, lineHeight: cell * 0.7 }]}>?</Text>
      </View>
      <BulbCap cell={cell} />
    </Animated.View>
  );
});

function NowRing({ cell }: { readonly cell: number }) {
  const reduced = useReducedMotion();
  const s = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      s.set(0);
      return;
    }
    s.set(withRepeat(withSequence(withTiming(1, { duration: BREATH_MS / 2, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: BREATH_MS / 2, easing: Easing.inOut(Easing.quad) })), -1, false));
    return () => cancelAnimation(s);
  }, [reduced, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.08 * s.get() }], opacity: 1 - 0.25 * s.get() }));
  return <Animated.View style={[styles.nowRing, { left: -4, top: BULB_CAP - 4, width: cell + 8, height: cell + 8, borderRadius: cell * 0.4 }, style]} />;
}

interface LightProps {
  readonly cell: number;
  readonly n: number;
  readonly lit: boolean;
  readonly from: HungLight['from'];
  readonly x: number;
  readonly y: number;
  readonly sing: number;
  // 0: still; otherwise a new light was just hung beside it, on that side.
  readonly sway: number;
  readonly swayTo: -1 | 1;
  readonly sweep: number;
  readonly sweepDelay: number;
  readonly breathing: boolean;
  readonly group: number;
}

// One light where it hangs, and everything it does: it comes in from the
// finger, lights up, hops with its note, sways with its neighbour, flashes as
// the light runs down the tree, breathes at the very end.
const LightBody = memo(function LightBody({ cell, n, lit, from, x, y, sing, sway, swayTo, sweep, sweepDelay, breathing, group }: LightProps) {
  const reduced = useReducedMotion();
  const away = useSharedValue(from === null || reduced ? 0 : 1);
  const on = useSharedValue(lit && from === null ? 1 : 0);
  const size = useSharedValue(1);
  const hop = useSharedValue(0);
  const lean = useSharedValue(0);
  const ring = useSharedValue(0);
  const breath = useSharedValue(1);
  const seen = useRef({ lit: lit && from === null, sing, sway, sweep });
  const dx = from === null ? 0 : from.x - x;
  const dy = from === null ? 0 : from.y - y;
  const ms = from?.ms ?? 0;
  const arc = ms > SUCK_MS ? cell * 1.1 : 0;
  useEffect(() => {
    if (ms > 0 && !reduced) {
      away.set(withTiming(0, { duration: ms, easing: ms > SUCK_MS ? Easing.inOut(Easing.quad) : EASE_OUT }));
    }
    // Once, as it is hung.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (lit === seen.current.lit) {
      return;
    }
    seen.current.lit = lit;
    if (!lit) {
      on.set(withTiming(0, { duration: STILL_FADE_MS, reduceMotion: KEEP }));
      return;
    }
    // A light just let go comes on as it lands; one that hung there, now.
    const wait = ms;
    on.set(withDelay(wait, withTiming(1, { duration: reduced ? STILL_FADE_MS : LIGHT_MS, easing: EASE_OUT }), KEEP));
    if (!reduced && ms > 0) {
      size.set(withDelay(wait, withSequence(withTiming(1.25, { duration: 100, easing: EASE_OUT }), withSpring(1, SETTLE))));
    }
  }, [lit, ms, reduced, on, size]);
  useEffect(() => {
    if (sing === 0 || sing === seen.current.sing) {
      return;
    }
    seen.current.sing = sing;
    if (reduced) {
      ring.set(1);
      ring.set(withDelay(SING_MS, withTiming(0, { duration: STILL_FADE_MS }), KEEP));
      return;
    }
    hop.set(withSequence(withTiming(-SING_HOP, { duration: SING_MS / 3, easing: EASE_OUT }), withTiming(0, { duration: (2 * SING_MS) / 3, easing: Easing.in(Easing.quad) })));
    size.set(withSequence(withTiming(1.18, { duration: SING_MS / 3, easing: EASE_OUT }), withTiming(1, { duration: (2 * SING_MS) / 3 })));
  }, [sing, reduced, hop, size, ring]);
  useEffect(() => {
    if (sway === 0 || sway === seen.current.sway || reduced) {
      return;
    }
    seen.current.sway = sway;
    lean.set(withDelay(SUCK_MS, withSequence(withTiming(swayTo * SWAY_DEG, { duration: 110, easing: EASE_OUT }), withSpring(0, SWING))));
  }, [sway, swayTo, reduced, lean]);
  useEffect(() => {
    if (sweep === 0 || sweep === seen.current.sweep) {
      return;
    }
    seen.current.sweep = sweep;
    ring.set(withDelay(sweepDelay, withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 260 })), KEEP));
    if (!reduced) {
      size.set(withDelay(sweepDelay, withSequence(withTiming(1.16, { duration: 80 }), withTiming(1, { duration: 200 }))));
    }
  }, [sweep, sweepDelay, reduced, ring, size]);
  useEffect(() => {
    if (!breathing || reduced) {
      breath.set(1);
      return;
    }
    const half = BREATH_MS / 2;
    breath.set(withDelay(group * (BREATH_MS / 3), withRepeat(withSequence(withTiming(BREATH_LOW, { duration: half, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: half, easing: Easing.inOut(Easing.quad) })), -1, false)));
    return () => cancelAnimation(breath);
  }, [breathing, reduced, group, breath]);
  const place = useAnimatedStyle(() => {
    const p = away.get();
    return { transform: [{ translateX: dx * p }, { translateY: dy * p - Math.sin(p * Math.PI) * arc + hop.get() }, { rotate: `${lean.get()}deg` }] };
  });
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  const light = useAnimatedStyle(() => ({ opacity: on.get() * breath.get() }));
  const flash = useAnimatedStyle(() => ({ opacity: ring.get() }));
  const height = BULB_CAP + n * cell;
  return (
    <Animated.View pointerEvents="none" style={[{ width: cell, height, transformOrigin: 'top' }, place]}>
      <Animated.View style={[StyleSheet.absoluteFill, grow]}>
        <Bulb n={n} cell={cell} look="dark" />
        <Animated.View style={[StyleSheet.absoluteFill, light]} testID={lit ? 'light-on' : 'light-off'}>
          <Bulb n={n} cell={cell} look="lit" />
        </Animated.View>
        <Animated.View style={[styles.flash, { left: -3, top: BULB_CAP - 3, width: cell + 6, height: n * cell + 6, borderRadius: cell * 0.36 }, flash]} />
      </Animated.View>
    </Animated.View>
  );
});

// On the free stop a hung light comes off again: back to the box, or onto another socket.
function LooseLight({ seat, enabled, label, onDrop, onAim, onTap, onLift, ...light }: LightProps & {
  readonly seat: number;
  readonly enabled: boolean;
  readonly label: string;
  readonly onDrop: (x: number, y: number) => DropResult;
  readonly onAim: (x: number, y: number) => void;
  readonly onTap: () => void;
  readonly onLift: (active: boolean) => void;
}) {
  const { cell, n, x, y } = light;
  const { gesture, style } = useDraggable({
    rest: { x, y },
    restScale: 1,
    liftScale: 1.1,
    cellSize: cell / 2,
    enabled,
    onDrop: (t) => onDrop(x + t.dx, y + t.dy),
    onMove: (t) => onAim(x + t.dx, y + t.dy),
    onTap,
    onActive: onLift,
  });
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View testID={`socket-${seat}`} accessibilityRole={DRAGGED_ROLE} accessibilityLabel={label} style={[styles.at, { left: x, top: y, width: cell, height: BULB_CAP + n * cell }, style]}>
        <LightBody {...light} />
      </Animated.View>
    </GestureDetector>
  );
}

// The wrong light: into the socket, dark and puzzled, a shake, and home again.
// No light, no cross: it just did not come on.
function WrongLight({ cell, n, at, from, home }: { readonly cell: number; readonly n: number; readonly at: { readonly x: number; readonly y: number }; readonly from: { readonly x: number; readonly y: number; readonly ms: number }; readonly home: { readonly x: number; readonly y: number } }) {
  const reduced = useReducedMotion();
  // 0: where it was let go; 1: in the socket; 2: home.
  const p = useSharedValue(reduced ? 1 : 0);
  const lean = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      p.set(withDelay(from.ms + WRONG_HANGS_MS, withTiming(2, { duration: 0 }), KEEP));
      return;
    }
    p.set(withSequence(withTiming(1, { duration: from.ms, easing: from.ms > SUCK_MS ? Easing.inOut(Easing.quad) : EASE_OUT }), withDelay(WRONG_HANGS_MS, withTiming(2, { duration: WRONG_HOME_MS, easing: Easing.inOut(Easing.quad) }))));
    const q = WRONG_SHAKE_MS / 5;
    lean.set(withDelay(from.ms, withSequence(withTiming(-6, { duration: q }), withTiming(6, { duration: q }), withTiming(-6, { duration: q }), withTiming(4, { duration: q }), withTiming(0, { duration: q }))));
    // Once: it plays through and GarlandPlay takes it away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const x = t <= 1 ? from.x + (at.x - from.x) * t : at.x + (home.x - at.x) * (t - 1);
    const y = t <= 1 ? from.y + (at.y - from.y) * t : at.y + (home.y - at.y) * (t - 1) - Math.sin((t - 1) * Math.PI) * cell;
    return { transform: [{ translateX: x }, { translateY: y }, { rotate: `${lean.get()}deg` }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="bulb-wrong" style={[styles.at, { left: 0, top: 0, width: cell, height: BULB_CAP + n * cell, transformOrigin: 'top' }, style]}>
      <Bulb n={n} cell={cell} look="dark" puzzled />
    </Animated.View>
  );
}

// A light in the box. The box never runs out: another of the same stands
// under the one a finger takes.
function BoxLight({ home, cell, enabled, label, hop, onTap, onDrop, onAim, onLift }: {
  readonly home: BoxHome;
  readonly cell: number;
  readonly enabled: boolean;
  readonly label: string;
  readonly hop: number;
  readonly onTap: () => void;
  readonly onDrop: (x: number, y: number) => DropResult;
  readonly onAim: (x: number, y: number) => void;
  readonly onLift: (active: boolean) => void;
}) {
  const { slot, lamp, n } = home;
  const { gesture, style, squash } = useDraggable({
    rest: { x: slot.x, y: slot.y },
    restScale: 1,
    liftScale: 1.1,
    cellSize: cell / 2,
    enabled,
    onDrop: (t) => onDrop(lamp.x + t.dx, lamp.y + t.dy),
    onMove: (t) => onAim(lamp.x + t.dx, lamp.y + t.dy),
    onTap,
    onActive: onLift,
  });
  const hops = useHop(hop, 0);
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View testID={`bulb-${n}`} accessibilityRole={DRAGGED_ROLE} accessibilityLabel={label} style={[styles.at, { left: slot.x, top: slot.y, width: slot.width, height: slot.height }, style]}>
        <Animated.View style={[StyleSheet.absoluteFill, squash]}>
          <Animated.View style={[{ position: 'absolute', left: lamp.x - slot.x, top: lamp.y - slot.y, width: cell, height: lamp.height }, hops]}>
            <Bulb n={n} cell={cell} look="box" />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

// The "like this" hand (as SignDemo): a see-through light and a pointing hand
// glide from the box into the socket, twice. Still: the ghost blinks in the socket.
const CYCLE = 1800;
export const GARLAND_DEMO_MS = 2 * CYCLE + 450;
function BulbDemo({ n, cell, from, to }: { readonly n: number; readonly cell: number; readonly from: { readonly x: number; readonly y: number }; readonly to: { readonly x: number; readonly y: number } }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(0);
    t.set(withRepeat(withSequence(withTiming(1, { duration: CYCLE, easing: Easing.linear }), withDelay(450, withTiming(0, { duration: 0 }))), 2, false, undefined, KEEP));
    return () => cancelAnimation(t);
  }, [t]);
  const style = useAnimatedStyle(() => {
    const p = t.get();
    const fade = interpolate(p, [0, 0.12, 0.84, 1], [0, 1, 1, 0], Extrapolation.CLAMP);
    if (reduced) {
      return { opacity: fade, transform: [{ translateX: to.x }, { translateY: to.y }] };
    }
    const k = interpolate(p, [0.22, 0.74], [0, 1], Extrapolation.CLAMP);
    const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    return { opacity: fade, transform: [{ translateX: from.x + (to.x - from.x) * ease }, { translateY: from.y + (to.y - from.y) * ease - Math.sin(ease * Math.PI) * cell }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="garland-demo" style={[styles.at, styles.demo, { width: cell, height: BULB_CAP + n * cell }, style]}>
      <View style={[StyleSheet.absoluteFill, styles.ghost]}>
        <Bulb n={n} cell={cell} look="box" />
      </View>
      <Text style={[styles.hand, { left: cell * 0.36, top: BULB_CAP + cell * 0.45, fontSize: Math.max(26, cell * 0.8), lineHeight: Math.max(30, cell * 0.95) }]}>👆</Text>
    </Animated.View>
  );
}

// A finished round's string, small, along the window's top: it shrinks and
// rises there from where it hung, and stays lit (PRD §3.1 step 7).
const DOT = 8;
function StripDot({ x, n, cell, p }: { readonly x: number; readonly n: number; readonly cell: number; readonly p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (cell / DOT - 1) * (1 - p.get()) }] }));
  return <Animated.View testID="strip-light" style={[styles.dot, { left: x - DOT / 2, backgroundColor: colorsFor(hueFor(n)).fill }, style]} />;
}

function MiniString({ geo, y, lights, still, tick }: { readonly geo: GarlandGeometry; readonly y: number; readonly lights: ReadonlyArray<number>; readonly still: boolean; readonly tick: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(still || reduced ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(1, { duration: reduced ? 0 : ROUND_IN_MS, easing: Easing.inOut(Easing.cubic) }));
  }, [p, reduced]);
  const drop = geo.wire.top + BULB_CAP + geo.cell / 2 - y;
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: drop * (1 - p.get()) }] }));
  const pulse = usePulse(tick);
  return (
    <Animated.View pointerEvents="none" testID="garland-strip" style={[{ position: 'absolute', left: 0, right: 0, top: y, height: STRIP_HEIGHT }, rise]}>
      <Animated.View style={[StyleSheet.absoluteFill, pulse]}>
        <View style={[styles.stripWire, { left: geo.glass.x, width: geo.glass.width }]} />
        {seatsOf(geo, lights.length).map((s, i) => (
          <StripDot key={i} x={s.cx} n={lights[i]!} cell={geo.cell} p={p} />
        ))}
      </Animated.View>
    </Animated.View>
  );
}

// The gold star (PRD §3.5): it slides into the box and hops; dragged or
// tapped it flies to the top of the tree and lands with a squash.
function BoxStar({ x, y, label, enabled, onStar, onLift }: { readonly x: number; readonly y: number; readonly label: string; readonly enabled: boolean; readonly onStar: (from: { readonly x: number; readonly y: number } | null) => void; readonly onLift: (active: boolean) => void }) {
  const { gesture, style, squash } = useDraggable({
    rest: { x, y },
    restScale: 1,
    liftScale: 1.12,
    cellSize: STAR_SIZE,
    enabled,
    // Anywhere but back in the box: she took it out, so up it goes.
    onDrop: (t) => {
      if (Math.hypot(t.dx, t.dy) < STAR_SIZE * 0.6) {
        return 'rejected';
      }
      onStar({ x: x + t.dx, y: y + t.dy });
      return 'moved';
    },
    onTap: () => onStar(null),
    onActive: onLift,
    enterDelay: 0,
  });
  const breathe = useBreathe(true, 500);
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View testID="garland-star" accessibilityRole={DRAGGED_ROLE} accessibilityLabel={label} style={[styles.at, { left: x, top: y, width: STAR_SIZE, height: STAR_SIZE }, style]}>
        <Animated.View style={[StyleSheet.absoluteFill, squash]}>
          <Animated.View style={[StyleSheet.absoluteFill, breathe]}>
            <Star />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

function Star() {
  return <Text style={styles.star}>★</Text>;
}

function TopStar({ geo, from }: { readonly geo: GarlandGeometry; readonly from: { readonly x: number; readonly y: number } | null }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(from === null || reduced ? 1 : 0);
  const shown = useSharedValue(from !== null && reduced ? 0 : 1);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const x = geo.tree.star.cx - STAR_SIZE / 2;
  const y = geo.tree.star.cy - STAR_SIZE / 2;
  useEffect(() => {
    if (from === null) {
      return;
    }
    if (reduced) {
      shown.set(withTiming(1, { duration: STILL_FADE_MS, reduceMotion: KEEP }));
      return;
    }
    p.set(withTiming(1, { duration: STAR_FLY_MS, easing: Easing.inOut(Easing.cubic) }));
    sy.set(withDelay(STAR_FLY_MS, withSequence(withTiming(0.66, { duration: 60 }), withSpring(1, SETTLE))));
    sx.set(withDelay(STAR_FLY_MS, withSequence(withTiming(1.3, { duration: 60 }), withSpring(1, SETTLE))));
    // Once, as it leaves the box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dx = from === null ? 0 : from.x - x;
  const dy = from === null ? 0 : from.y - y;
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const scale = 1.12 + (STAR_ON_TREE - 1.12) * t;
    return { opacity: shown.get(), transform: [{ translateX: dx * (1 - t) }, { translateY: dy * (1 - t) - Math.sin(t * Math.PI) * 30 }, { rotate: `${360 * t}deg` }, { scaleX: scale * sx.get() }, { scaleY: scale * sy.get() }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="garland-star-top" style={[styles.at, styles.onTop, { left: x, top: y, width: STAR_SIZE, height: STAR_SIZE }, style]}>
      <Star />
    </Animated.View>
  );
}

// A round's sockets and lights: they come in together, and the wire they hang
// on dips when one more is hung.
function RoundGroup({ geo, first, jolt, raised, children }: { readonly geo: GarlandGeometry; readonly first: boolean; readonly jolt: number; readonly raised: boolean; readonly children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(first || reduced ? 1 : 0);
  const dip = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: reduced ? 0 : ROUND_IN_MS, easing: EASE_OUT }));
  }, [p, reduced]);
  useEffect(() => {
    if (jolt === 0 || reduced) {
      return;
    }
    dip.set(withDelay(SUCK_MS, withSequence(withTiming(1, { duration: 100, easing: EASE_OUT }), withSpring(0, SWING))));
  }, [jolt, reduced, dip]);
  const { scene } = geo;
  const slide = scene === 'string' ? geo.glass.width * 0.25 : 0;
  const style = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [
      { translateX: slide * (1 - p.get()) },
      { translateY: scene === 'string' ? dip.get() * WIRE_DIP : 0 },
      { rotate: `${scene === 'string' ? 0 : dip.get() * (scene === 'wreath' ? WREATH_ROCK_DEG : TREE_ROCK_DEG)}deg` },
    ],
  }));
  const origin = scene === 'wreath' ? `${geo.ring.cx}px ${geo.ring.cy}px` : scene === 'tree' ? `${geo.tree.cx}px ${geo.glass.y + geo.glass.height}px` : 'center';
  return (
    <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { transformOrigin: origin }, raised ? styles.raised : null, style]}>
      {children}
    </Animated.View>
  );
}

export function GarlandStage(props: GarlandStageProps) {
  const { geometry: geo, roundKey, first, unit, lights, wrong, current, sing, beat, jolt, ribbons, strips, stripTick, bulbs, uses, boxOpen, enabled, loose, bulbHop, demo, star, sweep, warm, breathing, labels, onTapBulb, onDropBulb, onTapSeat, onDropLight, aim, onStar, onLift } = props;
  const { cell, box } = geo;
  const seats = seatsOf(geo, lights.length);
  const homes = boxHomes(geo, bulbs);
  const empty = lights.flatMap((l, i) => (l === null ? [i] : []));
  const tallest = Math.max(1, ...lights.map((l) => l?.n ?? 1));
  // The socket a held light would go to lights up; what holds it, a hung light, comes in front.
  const [aimed, setAimed] = useState<{ readonly key: string; readonly seat: number | null } | null>(null);
  const [held, setHeld] = useState(false);
  const aimedAt = aimed !== null && aimed.key === roundKey ? aimed.seat : null;
  const aimAt = (n: number) => (x: number, y: number) => setAimed({ key: roundKey, seat: aim(n, x, y) });
  const lift = (active: boolean) => {
    if (!active) {
      setAimed(null);
      setHeld(false);
    }
    onLift(active);
  };
  const lightAt = (l: HungLight, seat: Seat, i: number): LightProps => {
    const at = lampRect(geo, seat, l.n);
    const beside = jolt !== null && Math.abs(jolt.seat - i) === 1 && lampRect(geo, seats[jolt.seat]!, 1).y - at.y < 2 * cell;
    return {
      cell,
      n: l.n,
      lit: l.lit,
      from: l.from,
      x: at.x,
      y: at.y,
      sing: sing?.seat === i ? sing.tick : 0,
      sway: beside ? jolt.tick : 0,
      swayTo: jolt !== null && jolt.seat < i ? -1 : 1,
      sweep,
      sweepDelay: SWEEP_AT_MS + i * SWEEP_STEP_MS,
      breathing,
      group: i % 3,
    };
  };
  const wrongHome = wrong === null ? undefined : homes.find((h) => h.n === wrong.n);
  const demoHome = demo === null ? undefined : homes.find((h) => h.n === demo.n);
  const starAt = { x: box.x + (box.width - STAR_SIZE) / 2, y: box.y + (box.height - STAR_SIZE) / 2 };
  return (
    <View style={StyleSheet.absoluteFill} testID="garland-stage">
      <NightWindow geo={geo} warm={warm} />
      <View pointerEvents="none" style={[styles.box, { left: box.x, top: box.y, width: box.width, height: box.height }]} testID="garland-box" />
      {geo.scene === 'string'
        ? [geo.wire.x0, geo.wire.x1].map((x) => <View key={x} pointerEvents="none" style={[styles.hook, { left: x - 7, top: geo.wire.top - 5 }]} />)
        : null}
      {strips.map((s, i) => (
        <MiniString key={i} geo={geo} y={geo.strips[i] ?? geo.glass.y + 2} lights={s} still={first} tick={stripTick} />
      ))}
      <RoundGroup key={geo.scene === 'string' ? roundKey : 'same'} geo={geo} first={first || geo.scene !== 'string'} jolt={jolt?.tick ?? 0} raised={held}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {geo.scene === 'string' ? <Wire geo={geo} /> : geo.scene === 'wreath' ? <Wreath geo={geo} /> : <Tree geo={geo} />}
          {ribbons.map((k) => (
            <Ribbon key={`${roundKey}-${k}`} {...ribbonOf(geo, seats, unit, k, empty, tallest)} />
          ))}
          {empty.map((i) =>
            wrong?.seat === i ? null : <Socket key={`${roundKey}-${i}`} cell={cell} x={socketRect(geo, seats[i]!).x} y={socketRect(geo, seats[i]!).y} now={current === i} aimed={aimedAt === i} beat={beat?.seat === i ? beat.tick : 0} />,
          )}
        </View>
        {lights.map((l, i) => {
          if (l === null) {
            return null;
          }
          const light = lightAt(l, seats[i]!, i);
          return loose ? (
            <LooseLight key={l.key} {...light} seat={i} enabled={enabled} label={labels.socket(i, l.n)} onDrop={(x, y) => onDropLight(i, x, y)} onAim={aimAt(l.n)} onTap={() => onTapSeat(i)} onLift={(a) => { setHeld(a); lift(a); }} />
          ) : (
            <View key={l.key} pointerEvents="none" style={[styles.at, { left: light.x, top: light.y, width: cell, height: BULB_CAP + l.n * cell }]}>
              <LightBody {...light} />
            </View>
          );
        })}
        {seats.map((_, i) => {
          const l = lights[i] ?? null;
          if (loose && l !== null) {
            return null;
          }
          const t = seatTouch(geo, seats, i, l?.n ?? null);
          return <Pressable key={i} testID={`socket-${i}`} accessibilityRole="button" accessibilityLabel={labels.socket(i, l?.n ?? null)} disabled={!enabled} onPress={() => onTapSeat(i)} style={[styles.at, { left: t.x, top: t.y, width: t.width, height: t.height }]} />;
        })}
      </RoundGroup>
      {boxOpen
        ? homes.map((h) => (
            <View key={`rest-${h.n}`} pointerEvents="none" style={[styles.at, { left: h.lamp.x, top: h.lamp.y, width: cell, height: h.lamp.height }]}>
              <Bulb n={h.n} cell={cell} look="box" />
            </View>
          ))
        : null}
      {boxOpen
        ? homes.map((h) => (
            <BoxLight key={`${h.n}-${uses[h.n] ?? 0}`} home={h} cell={cell} enabled={enabled} label={labels.bulb(h.n)} hop={bulbHop?.n === h.n ? bulbHop.tick : 0} onTap={() => onTapBulb(h.n)} onDrop={(x, y) => onDropBulb(h.n, x, y)} onAim={aimAt(h.n)} onLift={lift} />
          ))
        : null}
      {wrong !== null && wrongHome !== undefined ? <WrongLight key={wrong.key} cell={cell} n={wrong.n} at={lampRect(geo, seats[wrong.seat]!, wrong.n)} from={wrong.from} home={wrongHome.lamp} /> : null}
      {demo !== null && demoHome !== undefined ? <BulbDemo key={demo.tick} n={demo.n} cell={cell} from={demoHome.lamp} to={lampRect(geo, seats[demo.seat]!, demo.n)} /> : null}
      {star?.at === 'box' ? <BoxStar x={starAt.x} y={starAt.y} label={labels.star} enabled={enabled} onStar={(from) => onStar(from ?? starAt)} onLift={onLift} /> : null}
      {star?.at === 'top' ? <TopStar geo={geo} from={star.from} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  raised: { zIndex: 20 },
  frame: { position: 'absolute', borderRadius: 18, borderWidth: 5, borderColor: THEME.wood, backgroundColor: GARLAND_NIGHT, boxShadow: `0 4px 0 ${THEME.woodDeep}` },
  glass: { borderRadius: 13, overflow: 'hidden' },
  hill: { position: 'absolute', borderRadius: '50%', backgroundColor: '#5B7099' },
  hillNear: { backgroundColor: '#C9D8EA' },
  warm: { backgroundColor: GARLAND_DUSK },
  halo: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: GARLAND_HALO, boxShadow: `0 0 90px 70px ${GARLAND_HALO}` },
  box: { position: 'absolute', backgroundColor: THEME.sand, borderWidth: 2.5, borderStyle: 'dashed', borderColor: THEME.sandDeep, borderRadius: 18, boxShadow: `inset 0 -5px 0 rgba(227,201,139,0.6)` },
  hook: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: THEME.woodDeep, borderWidth: 2, borderColor: THEME.white },
  wire: { position: 'absolute', height: 4, borderRadius: 2, backgroundColor: GARLAND_LEAF.light },
  ringEdge: { position: 'absolute', borderColor: GARLAND_LEAF.deep },
  ring: { position: 'absolute', borderColor: GARLAND_LEAF.light },
  leaf: { position: 'absolute', width: 14, height: 6, borderRadius: 3, backgroundColor: GARLAND_LEAF.deep },
  bow: { position: 'absolute', backgroundColor: GARLAND_RIBBON.light, borderWidth: 2, borderColor: GARLAND_RIBBON.deep },
  knot: { position: 'absolute', backgroundColor: GARLAND_RIBBON.deep },
  trunk: { position: 'absolute', width: 26, backgroundColor: THEME.trunk, borderBottomLeftRadius: 5, borderBottomRightRadius: 5 },
  thread: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: '#FFF1C2' },
  starSpot: { position: 'absolute', textAlign: 'center', color: 'rgba(255,243,196,0.3)' },
  band: { position: 'absolute', backgroundColor: GARLAND_RIBBON.light, borderWidth: 1.5, borderColor: GARLAND_RIBBON.edge },
  bandOpen: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  hole: { position: 'absolute', borderRadius: 5, borderWidth: 1.5, borderStyle: 'dashed', borderColor: GARLAND_RIBBON.edge, backgroundColor: GARLAND_NIGHT },
  socket: { position: 'absolute', borderWidth: 2.5, borderStyle: 'dashed', borderColor: GARLAND_GLOW, backgroundColor: 'rgba(38,55,95,0.72)', alignItems: 'center', justifyContent: 'center' },
  socketNow: { borderStyle: 'solid' },
  socketAimed: { backgroundColor: 'rgba(255,184,61,0.55)' },
  what: { color: GARLAND_GLOW, fontFamily: FONT.display, textAlign: 'center' },
  nowRing: { position: 'absolute', borderWidth: 3, borderColor: THEME.amber, backgroundColor: 'rgba(255,184,61,0.3)' },
  flash: { position: 'absolute', borderWidth: 3, borderColor: THEME.white, backgroundColor: 'rgba(255,255,255,0.35)' },
  demo: { left: 0, top: 0, zIndex: 80 },
  ghost: { opacity: 0.72 },
  hand: { position: 'absolute' },
  stripWire: { position: 'absolute', top: 3, height: 2, borderRadius: 1, backgroundColor: GARLAND_CAP },
  dot: { position: 'absolute', top: 4, width: DOT, height: DOT, borderRadius: 3, boxShadow: `0 0 0 1.5px ${GARLAND_GLOW}` },
  star: { width: STAR_SIZE, height: STAR_SIZE, fontSize: 52, lineHeight: STAR_SIZE, textAlign: 'center', color: THEME.amber, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 },
  onTop: { zIndex: 30 },
});
