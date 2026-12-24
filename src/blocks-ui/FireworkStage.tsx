import { memo, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, Extrapolation, FadeIn, ReduceMotion, cancelAnimation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { hueFor } from '../content/material';
import { cell as gridCell } from '../core';
import { BlockBody, LiftShadow } from './Block';
import { BLOOM_LIGHT } from './Bloom';
import type { Mood } from './Face';
import { FIREWORK_TOUCH, FUSE, barRect, rowTop } from './firework-layout';
import type { FireworkGeometry, FireworkSide, TraySlot } from './firework-layout';
import { useBreathe, useHop } from './juice';
import type { Rect } from './layout';
import { FONT, THEME, colorsFor } from './palette';
import { GripPlate, NumberBadge } from './PartnerView';
import { useDraggable } from './use-draggable';
import type { DropResult } from './use-draggable';

// Fireworks Island's stage (its PRD §3.1 – §3.3): the line of light, the lit
// half on one side of it, the child's rows on the other, the barge with her
// bars, the match. It decides nothing: FireworkPlay says which bar is where and
// what has happened; what moves, moves here, on the UI thread, with a still
// version for reduced motion. The night, the bridge and the open firework are
// behind it (FireworkPlay, blocks-ui Harbour and Bloom).

// A bar let go is drawn to the line this fast, with no overshoot: a magnet.
// Tapped, it flies there; sent home, it floats.
export const SNAP_MS = 120;
export const BAR_FLY_MS = 280;
export const BAR_HOME_MS = 300;
// A bar longer than its row sits at the line this long, its spare blocks wobbling.
export const OVER_MS = 900;
// A row with as many on both sides: this long after the bar sits, its blocks
// light in pairs from the line outwards.
export const PAIR_AT_MS = 80;
export const PAIR_MS = 70;
export const FUSE_RISE_MS = 220;
// The round comes in: the line runs down, then a row of the lit half at a time.
const LINE_MS = 400;
const ROW_FROM_MS = 200;
const ROW_STEP_MS = 180;
const ROW_IN_MS = 240;
// When a round of `rows` rows has come in.
export const stageInMs = (rows: number) => ROW_FROM_MS + (rows - 1) * ROW_STEP_MS + ROW_IN_MS;

// The flight, in ms from the press on the match (`fly` counts them): the
// button goes in, a spark climbs the line and burns it away, both halves are
// drawn into it, and at `open` the firework opens where it hangs.
export const FLIGHT = { button: 80, climb: 450, gather: 350, open: 700, end: 900 } as const;
// With reduced motion nothing flies: the blocks fade, then the firework fades in.
export const STILL_FLIGHT = { open: 200, end: 200 } as const;

// Reanimated drops every wait with reduced motion; here the wait is the message.
const KEEP = ReduceMotion.Never;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const SQUASH = { damping: 9, stiffness: 320, mass: 0.5 } as const;
const GOLD = '#FFD36B';
const RAIL = '#6E82BA';
const GHOST = '#FFE9A8';
// What a finger drags is no 'button' (GarlandStage DRAGGED_ROLE).
const DRAGGED_ROLE = 'image';
const LIFT_SCALE = 1.06;
const MIRROR = 0.5;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const sum = (list: ReadonlyArray<number>) => list.reduce((a, b) => a + b, 0);
export const otherSide = (side: FireworkSide): FireworkSide => (side === 'left' ? 'right' : 'left');
// A counted block's name: its side, its row, how far out from the line.
export const cellKey = (side: FireworkSide, row: number, i: number) => `${side}-${row}-${i}`;

// The last way a bar came to where it is: a new `id` each time. `from`: its
// top left when it set off, and how long it takes; null: it was there.
export interface Trip {
  readonly id: number;
  readonly from: { readonly x: number; readonly y: number; readonly ms: number } | null;
}

export type FireworkDemo = { readonly tick: number } & ({ readonly kind: 'bar'; readonly bar: number; readonly row: number } | { readonly kind: 'fuse' });

export interface FireworkStageProps {
  readonly geometry: FireworkGeometry;
  // Changes per round, and when her own firework's bars come back.
  readonly roundKey: string;
  // The round comes in (false: a stop opened again on what was there).
  readonly enters: boolean;
  readonly slots: ReadonlyArray<TraySlot>;
  readonly count: number;
  // The lit half's rows; null: her own firework, whose other half grows by itself.
  readonly goal: ReadonlyArray<number> | null;
  // The child's side.
  readonly side: FireworkSide;
  // Her bars by their places in the round's tray, row by row from the line outwards.
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly trips: Readonly<Record<number, Trip>>;
  // A bar too long for its row, on its way back to the barge.
  readonly over: { readonly bar: number; readonly row: number; readonly k: number } | null;
  // The rows with as many on both sides whose blocks have joined and smile.
  readonly closed: ReadonlyArray<number>;
  // The rows that show their missing blocks as empty places.
  readonly ghosts: ReadonlyArray<number>;
  // The row the next bar goes to: its rail is gold.
  readonly hot: number | null;
  readonly counts: ReadonlyMap<string, number>;
  // A bar has just come to the line, `ms` from now; a row lights in pairs after it.
  readonly kiss: { readonly row: number; readonly tick: number; readonly ms: number } | null;
  readonly pairs: { readonly row: number; readonly n: number; readonly tick: number; readonly ms: number } | null;
  readonly hop: { readonly bar: number; readonly tick: number } | null;
  readonly fuse: boolean;
  // The match is lit: ms since then (FLIGHT), 0 before.
  readonly flying: boolean;
  readonly fly: SharedValue<number>;
  // Everything that flew is in the firework now: only the sky is left.
  readonly flown: boolean;
  // The firework is open: a tap on the sky counts its sparks.
  readonly open: boolean;
  readonly demo: FireworkDemo | null;
  readonly enabled: boolean;
  readonly labels: { readonly bar: (n: number) => string; readonly row: (row: number) => string; readonly lit: (n: number) => string; readonly fuse: string; readonly sky: string };
  readonly onTapBar: (bar: number, from: { readonly x: number; readonly y: number }) => void;
  // A block that stands in a row: `i` blocks out from the line.
  readonly onTapCell: (side: FireworkSide, row: number, i: number) => void;
  readonly onTapRow: (row: number) => void;
  // A bar let go with its top left at (x, y).
  readonly onDropBar: (bar: number, x: number, y: number) => DropResult;
  readonly onAim: (bar: number, y: number) => void;
  readonly onLift: (bar: number, active: boolean) => void;
  readonly onFuse: () => void;
  readonly onTapSky: (x: number, y: number) => void;
}

// ---------- blocks ----------

interface BlocksProps {
  readonly n: number;
  readonly cell: number;
  // Which way the bar grows; in the barge it reads left to right.
  readonly side: FireworkSide;
  readonly hue?: number;
  readonly face?: boolean;
  readonly mood: Mood;
  // The number on its end; null: none.
  readonly badge: number | null;
  readonly counts?: ReadonlyArray<number | null>;
  readonly lift?: SharedValue<number>;
  // Its last blocks stick out, and wobble.
  readonly over?: number;
}

// One bar in its own box, n cells wide: the first block, with the face, is the
// one next to the line.
const Blocks = memo(function Blocks({ n, cell, side, hue = n, face = true, mood, badge, counts, lift, over = 0 }: BlocksProps) {
  const colors = colorsFor(hueFor(hue));
  const x = (i: number) => (side === 'left' ? n - 1 - i : i) * cell;
  const block = (i: number) => <BlockBody key={i} cell={cell} x={x(i)} y={0} colors={colors} face={face && i === 0} mood={mood} count={counts?.[i] ?? null} lift={lift} />;
  const size = Math.max(16, cell * 0.48);
  return (
    <>
      {lift === undefined ? null : range(n).map((i) => <LiftShadow key={i} cell={cell} x={x(i)} y={0} lift={lift} />)}
      <GripPlate offsets={range(n).map((i) => gridCell(i, 0))} cell={cell} color={colors.fill} />
      {range(n - over).map(block)}
      {over > 0 ? (
        <Wobble cell={cell} x={side === 'left' ? over * cell : (n - over) * cell}>
          {range(over).map((k) => block(n - over + k))}
        </Wobble>
      ) : null}
      {badge === null ? null : <NumberBadge badge={{ left: side === 'left' ? -size * 0.35 : n * cell - size * 0.65, top: cell - size * 0.7, size, n: badge }} color={colors.deep} testID="bar-number" />}
    </>
  );
});

// The blocks that stick out past the row, swinging about their joint.
function Wobble({ cell, x, children }: { readonly cell: number; readonly x: number; readonly children: ReactNode }) {
  const reduced = useReducedMotion();
  const lean = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    lean.set(withDelay(SNAP_MS, withRepeat(withSequence(withTiming(-7, { duration: 90 }), withTiming(7, { duration: 180 }), withTiming(0, { duration: 90 })), 2, false)));
    return () => cancelAnimation(lean);
  }, [reduced, lean]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${lean.get()}deg` }] }));
  return (
    <Animated.View testID="bar-over" style={[StyleSheet.absoluteFill, { transformOrigin: `${x}px ${cell / 2}px` }, style]}>
      {children}
    </Animated.View>
  );
}

function Frame({ rect, cell }: { readonly rect: Rect; readonly cell: number }) {
  return <Animated.View entering={FadeIn.duration(140)} pointerEvents="none" testID="row-frame" style={[styles.frame, { left: rect.x - 4, top: rect.y - 4, width: rect.width + 8, height: rect.height + 8, borderRadius: cell * 0.36 }]} />;
}

// One row as it stands, not to be moved: the lit half's, her finished ones as they fly.
function StillRow({ geo, count, row, side, bars, framed, mood, badge = true, counts }: {
  readonly geo: FireworkGeometry;
  readonly count: number;
  readonly row: number;
  readonly side: FireworkSide;
  readonly bars: ReadonlyArray<number>;
  readonly framed: boolean;
  readonly mood: Mood;
  readonly badge?: boolean;
  readonly counts?: ReadonlyMap<string, number>;
}) {
  const { cell } = geo;
  return (
    <>
      {framed ? <Frame rect={barRect(geo, count, row, side, 0, sum(bars))} cell={cell} /> : null}
      {bars.map((n, k) => {
        const from = sum(bars.slice(0, k));
        const r = barRect(geo, count, row, side, from, n);
        return (
          <View key={k} style={{ position: 'absolute', left: r.x, top: r.y, width: r.width, height: r.height }}>
            <Blocks n={n} cell={cell} side={side} mood={mood} badge={badge ? n : null} counts={counts === undefined ? undefined : range(n).map((i) => counts.get(cellKey(side, row, from + i)) ?? null)} />
          </View>
        );
      })}
    </>
  );
}

// A lit row grows out of the line.
function LitRow({ lineX, y, delay, children, testID }: { readonly lineX: number; readonly y: number; readonly delay: number | null; readonly children: ReactNode; readonly testID: string }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(delay === null || reduced ? 1 : 0);
  useEffect(() => {
    if (delay !== null && !reduced) {
      p.set(withDelay(delay, withTiming(1, { duration: ROW_IN_MS, easing: Easing.out(Easing.back(1.4)) })));
    }
    // Once, as the round comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get() * 3), transform: [{ scaleX: Math.max(0.01, p.get()) }] }));
  return (
    <Animated.View pointerEvents="none" testID={testID} style={[StyleSheet.absoluteFill, { transformOrigin: `${lineX}px ${y}px` }, style]}>
      {children}
    </Animated.View>
  );
}

// ---------- her bars ----------

interface PieceProps {
  readonly geo: FireworkGeometry;
  readonly bar: number;
  readonly n: number;
  readonly side: FireworkSide;
  // Its blocks' place, and the row it stands in (null: the barge).
  readonly at: Rect;
  readonly row: number | null;
  readonly box: Rect;
  readonly trip: Trip | undefined;
  readonly over: number;
  // Its row is full: one colour, one face, one number for the whole row.
  readonly joined: { readonly n: number; readonly first: boolean; readonly last: boolean } | null;
  readonly counts: ReadonlyArray<number | null> | undefined;
  readonly hop: number;
  readonly movable: boolean;
  readonly enterDelay: number | undefined;
  readonly label: string;
  // `i`: blocks out from the line, in this bar.
  readonly onTap: (i: number) => void;
  readonly onDrop: (x: number, y: number) => DropResult;
  readonly onAim: (y: number) => void;
  readonly onLift: (active: boolean) => void;
}

function Piece({ geo, bar, n, side, at, row, box, trip, over, joined, counts, hop, movable, enterDelay, label, onTap, onDrop, onAim, onLift }: PieceProps) {
  const reduced = useReducedMotion();
  const { cell } = geo;
  const inX = at.x - box.x;
  const inY = at.y - box.y;
  // The blocks grow from the line; in the barge, left to right.
  const grows: FireworkSide = row === null ? 'right' : side;
  const { gesture, style, squash, lift } = useDraggable({
    rest: { x: box.x, y: box.y },
    restScale: 1,
    liftScale: LIFT_SCALE,
    // How far a finger goes before the rails are asked again.
    cellSize: cell / 3,
    enabled: movable,
    onDrop: (t) => onDrop(at.x + t.dx, at.y + t.dy),
    onMove: (t) => onAim(at.y + t.dy),
    onTap: (p) => {
      const out = grows === 'left' ? inX + n * cell - p.x : p.x - inX;
      onTap(Math.max(0, Math.min(n - 1, Math.floor(out / cell))));
    },
    onActive: onLift,
    enterDelay,
  });
  const from = trip?.from ?? null;
  const ms = from?.ms ?? 0;
  const away = useSharedValue(from === null || ms === 0 ? 0 : 1);
  const thin = useSharedValue(1);
  const dx = from === null ? 0 : from.x - at.x;
  const dy = from === null ? 0 : from.y - at.y;
  const arc = ms > SNAP_MS ? cell * 0.9 : 0;
  useEffect(() => {
    if (ms === 0 || reduced) {
      return;
    }
    away.set(withTiming(0, { duration: ms, easing: ms > SNAP_MS ? Easing.inOut(Easing.quad) : EASE_OUT }));
    if (row !== null) {
      // It meets the line: pressed flat for a moment, against it.
      thin.set(withDelay(ms - 20, withSequence(withTiming(0.9, { duration: 60 }), withSpring(1, SQUASH))));
    }
    // Once a trip: the next one is a new piece.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const travel = useAnimatedStyle(() => {
    // The first frame can be stamped a little before the animation's start: an
    // easing run backwards would throw the bar away from the line for a frame.
    const p = Math.max(0, Math.min(1, away.get()));
    return { transform: [{ translateX: dx * p }, { translateY: dy * p - Math.sin(p * Math.PI) * arc }, { scaleX: thin.get() }] };
  });
  const hops = useHop(hop, 0);
  const mood: Mood = joined !== null ? 'happy' : over > 0 ? 'puzzled' : 'calm';
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View testID={`bar-${bar}`} accessibilityRole={DRAGGED_ROLE} accessibilityLabel={label} style={[{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height }, style]}>
        <Animated.View style={[{ position: 'absolute', left: inX, top: inY, width: n * cell, height: cell, transformOrigin: grows === 'left' ? 'right' : 'left' }, travel]}>
          <Animated.View style={[StyleSheet.absoluteFill, squash]}>
            <Animated.View style={[StyleSheet.absoluteFill, hops]}>
              <Blocks n={n} cell={cell} side={grows} hue={joined?.n ?? n} face={joined === null || joined.first} mood={mood} badge={joined === null ? n : joined.last ? joined.n : null} counts={counts} lift={lift} over={over} />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

// ---------- light ----------

// The bar touches the line: the line glows there.
function Kiss({ x, y, cell, ms }: { readonly x: number; readonly y: number; readonly cell: number; readonly ms: number }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    o.set(withDelay(Math.max(0, ms - 20), withSequence(withTiming(1, { duration: 50 }), withTiming(0, { duration: 340, easing: Easing.out(Easing.quad) })), KEEP));
    // Once: the next one is a new light.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ scaleY: reduced ? 1 : 0.7 + 0.5 * o.get() }] }));
  return <Animated.View pointerEvents="none" testID="line-kiss" style={[styles.kiss, { left: x - 13, top: y - 8, width: 26, height: cell + 16 }, style]} />;
}

function PairLight({ rect, delay }: { readonly rect: Rect; readonly delay: number }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    o.set(withDelay(delay, withSequence(withTiming(1, { duration: 70 }), withTiming(0, { duration: 280 })), KEEP));
    // Once, with its row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: 0.8 * o.get(), transform: [{ scale: reduced ? 1 : 1 + 0.2 * o.get() }] }));
  return <Animated.View pointerEvents="none" testID="pair-light" style={[styles.pair, { left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderRadius: rect.height * 0.3 }, style]} />;
}

// The line of light: it runs down as the round comes in; the spark burns it
// away from below, and what is left of it goes with the blocks.
function Line({ geo, enters, fly }: { readonly geo: FireworkGeometry; readonly enters: boolean; readonly fly: SharedValue<number> }) {
  const reduced = useReducedMotion();
  const { line, fuse, bloom } = geo;
  const down = useSharedValue(enters && !reduced ? 0 : 1);
  useEffect(() => {
    if (enters && !reduced) {
      down.set(withTiming(1, { duration: LINE_MS, easing: Easing.out(Easing.quad) }));
    }
    // Once, as the round comes in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => {
    const t = fly.get();
    if (reduced) {
      return { opacity: 1 - Math.min(1, t / STILL_FLIGHT.open), transform: [{ scaleY: 1 }] };
    }
    const spark = sparkY(t, fuse.y, bloom.y);
    const left = t <= 0 ? 1 : Math.max(0.01, Math.min(1, (spark - line.y) / line.height));
    return { opacity: interpolate(t, [FLIGHT.climb, FLIGHT.open], [1, 0], Extrapolation.CLAMP), transform: [{ scaleY: Math.min(down.get(), left) }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="light-line" style={[{ position: 'absolute', left: line.x, top: line.y, width: line.width, height: line.height, transformOrigin: 'top' }, style]}>
      <View style={[styles.lineGlow, { left: -2, width: line.width + 4 }]} />
      <View style={[styles.line, { left: line.width / 2 - 2 }]} />
    </Animated.View>
  );
}

// Where the spark is, `t` ms after the press.
function sparkY(t: number, from: number, to: number): number {
  'worklet';
  const p = Math.max(0, Math.min(1, t / FLIGHT.climb));
  return from + (to - from) * (1 - (1 - p) ** 2);
}

function Spark({ geo, fly, late, size }: { readonly geo: FireworkGeometry; readonly fly: SharedValue<number>; readonly late: number; readonly size: number }) {
  const reduced = useReducedMotion();
  const { fuse, bloom } = geo;
  const style = useAnimatedStyle(() => {
    const t = fly.get() - late;
    const off = reduced || t <= 0 || t >= FLIGHT.end;
    const x = fuse.x + (bloom.x - fuse.x) * Math.max(0, Math.min(1, t / 140));
    // Only the head stays, and takes both halves in.
    const swell = late > 0 ? 1 : interpolate(t, [FLIGHT.gather, FLIGHT.open, FLIGHT.end], [1, 2.6, 3.4], Extrapolation.CLAMP);
    const fade = late > 0 ? interpolate(t, [FLIGHT.climb - 60, FLIGHT.climb], [0.6, 0], Extrapolation.CLAMP) : interpolate(t, [FLIGHT.open, FLIGHT.end], [1, 0], Extrapolation.CLAMP);
    return { opacity: off ? 0 : fade, transform: [{ translateX: x }, { translateY: sparkY(t, fuse.y - FUSE / 4, bloom.y) }, { scale: swell }] };
  });
  return <Animated.View pointerEvents="none" testID="spark" style={[styles.spark, { left: -size / 2, top: -size / 2, width: size, height: size, borderRadius: size / 2 }, late > 0 ? styles.sparkTail : null, style]} />;
}

// Both halves, drawn into the spark.
function Halves({ geo, fly, children }: { readonly geo: FireworkGeometry; readonly fly: SharedValue<number>; readonly children: ReactNode }) {
  const reduced = useReducedMotion();
  const { bloom } = geo;
  const style = useAnimatedStyle(() => {
    const t = fly.get();
    if (reduced) {
      return { opacity: 1 - Math.min(1, t / STILL_FLIGHT.open), transform: [{ scale: 1 }] };
    }
    const p = interpolate(t, [FLIGHT.gather, FLIGHT.open], [0, 1], Extrapolation.CLAMP);
    return { opacity: interpolate(p, [0.7, 1], [1, 0], Extrapolation.CLAMP), transform: [{ scale: 1 - 0.95 * p * p }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="halves" style={[StyleSheet.absoluteFill, { transformOrigin: `${bloom.x}px ${bloom.y}px` }, style]}>
      {children}
    </Animated.View>
  );
}

// ---------- the barge and the match ----------

function Barge({ geo, slots, fly, children }: { readonly geo: FireworkGeometry; readonly slots: ReadonlyArray<TraySlot>; readonly fly: SharedValue<number>; readonly children: ReactNode }) {
  const reduced = useReducedMotion();
  const { barge, cell } = geo;
  const style = useAnimatedStyle(() => {
    const p = reduced ? Math.min(1, fly.get() / STILL_FLIGHT.open) : interpolate(fly.get(), [FLIGHT.button, FLIGHT.climb], [0, 1], Extrapolation.CLAMP);
    return { opacity: 1 - p, transform: [{ translateY: reduced ? 0 : 18 * p }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="barge" entering={FadeIn.duration(220)} style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <View style={[styles.hull, { left: barge.x - 4, top: barge.y + barge.height - 12, width: barge.width + 8 }]} />
        <View style={[styles.barge, { left: barge.x, top: barge.y, width: barge.width, height: barge.height }]} />
        {slots.map((s) => (
          <View key={s.bar} style={[styles.bed, { left: s.at.x + 1, top: s.at.y + 3, width: s.n * cell - 2, height: cell - 6, borderRadius: cell * 0.28 }]} />
        ))}
        {children}
      </Animated.View>
    </Animated.View>
  );
}

// The match: it comes up from behind the barge, and waits for her. It never lights itself.
function Match({ geo, fly, enabled, label, onPress }: { readonly geo: FireworkGeometry; readonly fly: SharedValue<number>; readonly enabled: boolean; readonly label: string; readonly onPress: () => void }) {
  const reduced = useReducedMotion();
  const { fuse, beside } = geo;
  const up = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) {
      up.set(withTiming(1, { duration: FUSE_RISE_MS, easing: Easing.out(Easing.back(1.6)) }));
    }
    // Once, as it comes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const breathe = useBreathe(enabled, 900);
  const style = useAnimatedStyle(() => {
    const t = fly.get();
    const pressed = t <= 0 ? 0 : reduced ? 1 : Math.min(1, t / FLIGHT.button);
    return { opacity: Math.min(1, up.get() * 2) * (pressed >= 1 ? 0 : 1), transform: [{ translateY: beside ? 0 : (1 - up.get()) * FUSE }, { scale: (beside ? 0.4 + 0.6 * up.get() : 1) * (1 - 0.75 * pressed) }] };
  });
  const r = FUSE / 2;
  const flame = (size: number, top: number, color: string) => <View style={{ position: 'absolute', left: r - 3 - size / 2, top, width: size, height: size, borderRadius: size / 2, borderBottomRightRadius: 2, backgroundColor: color, transform: [{ rotate: '225deg' }] }} />;
  return (
    <Animated.View style={[{ position: 'absolute', left: fuse.x - r, top: fuse.y - r, width: FUSE, height: FUSE }, style]} pointerEvents={enabled ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, breathe]}>
        {/* Both: on the web a touch shorter than 50 ms never gets its press-in unless there is an onPress too. */}
        <Pressable testID="fuse" accessibilityRole="button" accessibilityLabel={label} disabled={!enabled} onPressIn={onPress} onPress={onPress} style={styles.match}>
          {flame(r * 0.72, r * 0.3, '#F0533B')}
          {flame(r * 0.36, r * 0.66, '#FFE27A')}
          <View style={{ position: 'absolute', left: r - 6, top: r * 1.16, width: 6, height: r * 0.5, borderRadius: 2, backgroundColor: '#8A5F2B' }} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

// ---------- the hand ----------

// The "like this" hand: a see-through bar goes from the barge to the line,
// twice; on the match it presses, twice.
const DEMO_CYCLE = 1700;
export const FIREWORK_DEMO_MS = 2 * DEMO_CYCLE + 400;
function useDemo() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(0);
    t.set(withRepeat(withSequence(withTiming(1, { duration: DEMO_CYCLE, easing: Easing.linear }), withDelay(400, withTiming(0, { duration: 0 }))), 2, false, undefined, KEEP));
    return () => cancelAnimation(t);
  }, [t]);
  return t;
}

function BarDemo({ n, cell, side, from, to }: { readonly n: number; readonly cell: number; readonly side: FireworkSide; readonly from: { readonly x: number; readonly y: number }; readonly to: { readonly x: number; readonly y: number } }) {
  const reduced = useReducedMotion();
  const t = useDemo();
  const style = useAnimatedStyle(() => {
    const p = t.get();
    const opacity = interpolate(p, [0, 0.12, 0.84, 1], [0, 1, 1, 0], Extrapolation.CLAMP);
    const k = reduced ? 1 : interpolate(p, [0.2, 0.72], [0, 1], Extrapolation.CLAMP);
    const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    return { opacity, transform: [{ translateX: from.x + (to.x - from.x) * ease }, { translateY: from.y + (to.y - from.y) * ease }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="firework-demo" style={[styles.at0, { width: n * cell, height: cell }, style]}>
      <View style={[StyleSheet.absoluteFill, { opacity: 0.75 }]}>
        <Blocks n={n} cell={cell} side={side} mood="happy" badge={n} />
      </View>
      <Text style={[styles.hand, { left: (n * cell) / 2 - 12, top: cell * 0.55 }]}>👆</Text>
    </Animated.View>
  );
}

function FuseDemo({ geo }: { readonly geo: FireworkGeometry }) {
  const reduced = useReducedMotion();
  const t = useDemo();
  const style = useAnimatedStyle(() => {
    const p = t.get();
    const press = reduced ? 0 : interpolate(p, [0.2, 0.38, 0.5, 0.7], [0, 1, 1, 0], Extrapolation.CLAMP);
    return { opacity: interpolate(p, [0, 0.15, 0.84, 1], [0, 1, 1, 0], Extrapolation.CLAMP), transform: [{ translateY: 14 - 14 * press }, { scale: 1 - 0.12 * press }] };
  });
  return (
    <Animated.View pointerEvents="none" testID="fuse-demo" style={[{ position: 'absolute', left: geo.fuse.x - 4, top: geo.fuse.y + 6 }, style]}>
      <Text style={styles.hand}>👆</Text>
    </Animated.View>
  );
}

// ---------- touch ----------

function TapArea({ rect, label, testID, onTap }: { readonly rect: Rect; readonly label: string; readonly testID: string; readonly onTap: (x: number, y: number) => void }) {
  const tap = Gesture.Tap()
    .maxDuration(600)
    .onEnd((e, success) => {
      'worklet';
      if (success) {
        scheduleOnRN(onTap, e.x, e.y);
      }
    });
  return (
    <GestureDetector gesture={tap}>
      <View testID={testID} accessibilityRole="image" accessibilityLabel={label} style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />
    </GestureDetector>
  );
}

// A row's touch box: as wide as its blocks, never under a finger's width, and
// as high as the rows are apart.
function rowBox(geo: FireworkGeometry, side: FireworkSide, r: Rect): Rect {
  const width = Math.max(FIREWORK_TOUCH, r.width);
  return { x: side === 'left' ? r.x + r.width - width : r.x, y: r.y - geo.gapY / 2, width, height: geo.cell + geo.gapY };
}

// ---------- the stage ----------

export function FireworkStage(props: FireworkStageProps) {
  const { geometry: geo, roundKey, enters, slots, count, goal, side, rows, trips, over, closed, ghosts, hot, counts, kiss, pairs, hop, fuse, flying, fly, flown, open, demo, enabled, labels, onTapBar, onTapCell, onTapRow, onDropBar, onAim, onLift, onFuse, onTapSky } = props;
  const { cell, edge } = geo;
  const far = otherSide(side);
  const middle = geo.line.x + geo.line.width / 2;
  const numberOf = new Map(slots.map((s) => [s.bar, s.n]));
  const n = (bar: number) => numberOf.get(bar)!;
  const used = rows.map((bars) => sum(bars.map(n)));
  const full = rows.map((_, row) => goal !== null && used[row] === goal[row]);
  const width = goal === null ? geo.cols : Math.max(geo.cols, ...goal);
  const rowOf = (bar: number) => rows.findIndex((bars) => bars.includes(bar));

  // Her rows' empty stretch: a rail where a bar would lie. Gold: the next one goes here.
  const rail = (row: number, on: FireworkSide, gold: boolean) => {
    const start = used[row]!;
    if (start >= width || full[row]) {
      return null;
    }
    const r = barRect(geo, count, row, on, start, width - start);
    const color = gold ? GOLD : RAIL;
    return (
      <View key={`${on}-${row}`} testID={gold ? 'rail-hot' : 'rail'} style={StyleSheet.absoluteFill}>
        <View style={{ position: 'absolute', left: r.x + (on === 'left' ? 6 : 0), top: r.y + cell / 2 - (gold ? 2.5 : 1.5), width: r.width - 6, height: gold ? 5 : 3, borderRadius: 3, backgroundColor: color, opacity: gold ? 1 : 0.75 }} />
        <View style={{ position: 'absolute', left: (on === 'left' ? r.x + 6 : r.x + r.width - 6) - 4, top: r.y + cell / 2 - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
    );
  };

  const pieces = slots.map((s) => {
    const stuck = over?.bar === s.bar ? over : null;
    const at = rowOf(s.bar);
    const row = stuck !== null ? stuck.row : at >= 0 ? at : null;
    const before = row === null || stuck !== null ? 0 : sum(rows[row]!.slice(0, rows[row]!.indexOf(s.bar)).map(n));
    const rect = row === null ? { ...s.at, width: s.n * cell, height: cell } : barRect(geo, count, row, side, before, s.n);
    const isJoined = row !== null && stuck === null && closed.includes(row) && full[row]!;
    const trip = trips[s.bar];
    return (
      <Piece
        key={`${roundKey}-${s.bar}-${trip?.id ?? 0}`}
        geo={geo}
        bar={s.bar}
        n={s.n}
        side={side}
        at={rect}
        row={row}
        box={row === null ? s.slot : rowBox(geo, side, rect)}
        trip={trip}
        over={stuck?.k ?? 0}
        joined={isJoined ? { n: used[row]!, first: before === 0, last: before + s.n === used[row] } : null}
        counts={row === null || stuck !== null ? undefined : range(s.n).map((i) => counts.get(cellKey(side, row, before + i)) ?? null)}
        hop={hop?.bar === s.bar ? hop.tick : 0}
        movable={enabled && !(row !== null && stuck === null && full[row]!)}
        enterDelay={trip === undefined && enters ? ROW_FROM_MS + s.bar * 60 : undefined}
        label={labels.bar(s.n)}
        onTap={(i) => (row === null || stuck !== null ? onTapBar(s.bar, { x: rect.x, y: rect.y }) : onTapCell(side, row, before + i))}
        onDrop={(x, y) => onDropBar(s.bar, x, y)}
        onAim={(y) => onAim(s.bar, y)}
        onLift={(active) => onLift(s.bar, active)}
      />
    );
  });

  if (flown) {
    return (
      <View style={StyleSheet.absoluteFill} testID="firework-stage" pointerEvents="box-none">
        {open ? <TapArea testID="count-sky" label={labels.sky} rect={{ x: 0, y: 0, width: geo.width, height: geo.waterline }} onTap={onTapSky} /> : null}
      </View>
    );
  }

  const demoSlot = demo?.kind === 'bar' ? slots.find((s) => s.bar === demo.bar) : undefined;
  return (
    <View style={StyleSheet.absoluteFill} testID="firework-stage" pointerEvents="box-none">
      <Line key={`line-${roundKey}`} geo={geo} enters={enters} fly={fly} />
      {!flying ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {range(count).map((row) => (goal !== null && used[row]! > 0 ? null : rail(row, side, hot === row)))}
          {goal === null ? range(count).map((row) => rail(row, far, false)) : null}
          {ghosts.flatMap((row) =>
            range(Math.max(0, (goal?.[row] ?? 0) - used[row]!)).map((k) => {
              const r = barRect(geo, count, row, side, used[row]! + k, 1);
              return <Animated.View key={`${row}-${used[row]! + k}`} entering={FadeIn.duration(160)} testID="ghost" style={[styles.ghost, hot === row ? styles.ghostHot : null, { left: r.x + 2, top: r.y + 2, width: cell - 4, height: cell - 4, borderRadius: cell * 0.28 }]} />;
            }),
          )}
        </View>
      ) : null}
      {!flying && enabled
        ? range(count).map((row) => (full[row]! ? null : <Pressable key={row} testID={`row-${row}`} accessibilityRole="button" accessibilityLabel={labels.row(row + 1)} onPress={() => onTapRow(row)} style={{ position: 'absolute', left: side === 'left' ? edge.left - width * cell : edge.right, top: rowTop(geo, count, row) - geo.gapY / 2, width: width * cell, height: cell + geo.gapY }} />))
        : null}
      {geo.beside ? null : fuse ? <Match geo={geo} fly={fly} enabled={enabled && !flying} label={labels.fuse} onPress={onFuse} /> : null}
      <Barge key={`barge-${roundKey}`} geo={geo} slots={slots} fly={fly}>
        {flying
          ? slots
              .filter((s) => rowOf(s.bar) < 0)
              .map((s) => (
                <View key={s.bar} style={{ position: 'absolute', left: s.at.x, top: s.at.y, width: s.n * cell, height: cell }}>
                  <Blocks n={s.n} cell={cell} side="right" mood="calm" badge={s.n} />
                </View>
              ))
          : null}
      </Barge>
      {geo.beside && fuse ? <Match geo={geo} fly={fly} enabled={enabled && !flying} label={labels.fuse} onPress={onFuse} /> : null}
      <Halves geo={geo} fly={fly}>
        {goal === null
          ? rows.map((bars, row) =>
              bars.length === 0 ? null : (
                // The other half: the same, see-through until the match is lit.
                <Animated.View key={bars.join()} entering={FadeIn.duration(180).delay(SNAP_MS)} testID={`mirror-${row}`} style={StyleSheet.absoluteFill}>
                  <View style={[StyleSheet.absoluteFill, { opacity: flying ? 1 : MIRROR }]}>
                    <StillRow geo={geo} count={count} row={row} side={far} bars={bars.map(n)} framed={false} mood="happy" badge={false} />
                  </View>
                </Animated.View>
              ),
            )
          : goal.map((want, row) => (
              <LitRow key={`${roundKey}-${row}`} testID={`lit-${row}`} lineX={edge[far]} y={rowTop(geo, count, row) + cell / 2} delay={enters ? ROW_FROM_MS + row * ROW_STEP_MS : null}>
                <StillRow geo={geo} count={count} row={row} side={far} bars={[want]} framed mood={closed.includes(row) ? 'happy' : 'calm'} counts={counts} />
              </LitRow>
            ))}
        {goal === null ? null : closed.map((row) => (full[row]! ? <Frame key={`frame-${row}`} rect={barRect(geo, count, row, side, 0, used[row]!)} cell={cell} /> : null))}
        {flying ? rows.map((bars, row) => (bars.length === 0 ? null : <StillRow key={`mine-${row}`} geo={geo} count={count} row={row} side={side} bars={goal === null ? bars.map(n) : [used[row]!]} framed={false} mood="happy" />)) : null}
      </Halves>
      {!flying && enabled && goal !== null
        ? goal.map((want, row) => {
            const r = rowBox(geo, far, barRect(geo, count, row, far, 0, want));
            return <TapArea key={`tap-${row}`} testID={`count-${row}`} label={labels.lit(want)} rect={r} onTap={(x) => onTapCell(far, row, Math.max(0, Math.min(want - 1, Math.floor((far === 'left' ? r.width - x : x) / cell))))} />;
          })
        : null}
      {flying ? null : pieces}
      {!flying && enabled && goal !== null
        ? goal.map((want, row) => {
            if (!full[row]!) {
              return null;
            }
            const r = rowBox(geo, side, barRect(geo, count, row, side, 0, want));
            return <TapArea key={`mine-tap-${row}`} testID={`count-mine-${row}`} label={labels.lit(want)} rect={r} onTap={(x) => onTapCell(side, row, Math.max(0, Math.min(want - 1, Math.floor((side === 'left' ? r.width - x : x) / cell))))} />;
          })
        : null}
      {kiss !== null && !flying ? <Kiss key={`kiss-${kiss.tick}`} x={middle} y={rowTop(geo, count, kiss.row)} cell={cell} ms={kiss.ms} /> : null}
      {pairs !== null && !flying
        ? range(pairs.n).flatMap((i) => (['left', 'right'] as const).map((on) => <PairLight key={`${pairs.tick}-${on}-${i}`} rect={barRect(geo, count, pairs.row, on, i, 1)} delay={pairs.ms + PAIR_AT_MS + i * PAIR_MS} />))
        : null}
      {flying ? [90, 60, 30, 0].map((late) => <Spark key={late} geo={geo} fly={fly} late={late} size={late === 0 ? 14 : 13 - late / 12} />) : null}
      {demo?.kind === 'bar' && demoSlot !== undefined ? <BarDemo key={`demo-${demo.tick}`} n={demoSlot.n} cell={cell} side={side} from={demoSlot.at} to={barRect(geo, count, demo.row, side, used[demo.row]!, demoSlot.n)} /> : null}
      {demo?.kind === 'fuse' && fuse ? <FuseDemo key={`demo-${demo.tick}`} geo={geo} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  at0: { position: 'absolute', left: 0, top: 0 },
  frame: { position: 'absolute', backgroundColor: 'rgba(255,243,196,0.26)', borderWidth: 2, borderColor: 'rgba(255,243,196,0.78)' },
  ghost: { position: 'absolute', borderWidth: 2.5, borderStyle: 'dashed', borderColor: GHOST, backgroundColor: 'rgba(255,243,196,0.14)' },
  ghostHot: { borderColor: GOLD, backgroundColor: 'rgba(255,211,107,0.26)' },
  kiss: { position: 'absolute', borderRadius: 13, backgroundColor: 'rgba(255,243,196,0.75)' },
  pair: { position: 'absolute', backgroundColor: THEME.white },
  lineGlow: { position: 'absolute', top: 0, bottom: 0, borderRadius: 6, backgroundColor: 'rgba(255,243,196,0.22)' },
  line: { position: 'absolute', top: 0, bottom: 0, width: 4, borderRadius: 2, backgroundColor: BLOOM_LIGHT },
  spark: { position: 'absolute', backgroundColor: BLOOM_LIGHT, boxShadow: '0 0 0 6px rgba(255,226,122,0.35)' },
  sparkTail: { boxShadow: 'none', backgroundColor: '#FFE27A' },
  hull: { position: 'absolute', height: 16, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: '#0F1830' },
  barge: { position: 'absolute', borderRadius: 18, borderWidth: 3, borderColor: THEME.woodDeep, backgroundColor: THEME.sand, boxShadow: 'inset 0 -6px 0 rgba(201,148,79,0.35), 0 6px 0 #8A5F2B' },
  bed: { position: 'absolute', backgroundColor: '#E8CF9C' },
  match: { flex: 1, borderRadius: FUSE / 2, borderWidth: 3, borderColor: THEME.white, backgroundColor: THEME.amber, boxShadow: `0 5px 0 ${THEME.amberDeep}, 0 0 0 7px rgba(255,211,107,0.3)` },
  hand: { position: 'absolute', fontSize: 34, lineHeight: 40, fontFamily: FONT.body },
});
