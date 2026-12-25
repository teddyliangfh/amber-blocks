import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { KEYBOARD_RANGE, jianpuOf } from '../music-core';
import type { Key, KeyRange } from '../music-core';
import { MUSIC_CHROME } from './chrome';
import { NO_KEYS, handleTouches, isPressed, keyboardGeometry } from './keyboard-layout';
import type { BlackKeys, GestureManagerLike, KeyDownSource, KeyRect, KeyboardGeometry, KeysState, TouchPhase, TouchesEvent } from './keyboard-layout';
import { FONT } from './palette';

// The piano (Phase 25-0, PRD §6.1 – §6.2): the middle of a real upright, the
// same instrument on every stop. A dark case and fallboard, a strip of red
// felt, ivory keys, real black keys; on the keys only small grey number
// stickers. One gesture covers the whole row (tech-feasibility §2): every
// finger is hit-tested to a key, so two fingers are two notes and a finger
// sliding across plays each key it enters, all on the frame the finger lands.
// Which keys are down lives in a shared value (a bit mask and which finger is
// on which key), not a ref and not React state; the owner hears onDown / onUp
// and decides what a key does. The touch logic itself is keyboard-layout.ts
// (handleTouches), tested without a renderer.

// What the keys say (PRD §11 #2): 'jianpu' a small grey digit (1̇ with its dot),
// 'both' the digit and the sung name under it, 'none' nothing.
export type KeyLabel = 'jianpu' | 'both' | 'none';
export const KEY_LABEL: KeyLabel = 'jianpu';
// PRD §11 #3: black keys are drawn and sound.
export const BLACK_KEYS: BlackKeys = 'sounding';
// PRD §11 #21c (review #21): a touch that starts this close to the screen's
// bottom edge is a wrist, not a finger: no note, for as long as it stays down.
// Measured from the screen's edge: a safe-area inset under the keys (16 Pro's
// 21 px home bar) already counts towards it.
export const WRIST_STRIP = 12;

// The piano's own materials (PRD §6.2): no partner colours on the keys.
export const PIANO_COLORS = {
  case: '#2A211D',
  lid: '#3A2D27',
  lidEdge: '#4A3A32',
  felt: '#B63724',
  ivory: '#FFFEFA',
  ivoryLow: '#F6F2E8',
  seam: '#D9D2C2',
  // A black key runs ebony → ebonyLow towards the front (PRD §6.2).
  ebony: '#3B332E',
  ebonyLow: '#1A1513',
  ebonyShadow: '#0D0A09',
  sticker: '#B2AA9A',
  glowEdge: '#FFB83D',
  spark: '#8E8676',
  // The white key to press (review ui-3): a face plainly not ivory, an edge
  // 3 : 1 or more against the white keys beside it (3.5 on the ivory, 3.2 on
  // its shaded front; THEME.amberDeep is 2.9 there), a number 4.5 : 1 on it.
  pressMe: '#FFC95C',
  pressMeEdge: '#BF7800',
  pressMeSticker: '#7A4B00',
} as const;

// A pressed key sinks this far; ♪ rises this far over SPARK_MS.
const SINK = 3;
const SPARK_RISE = 40;
const SPARK_MS = 550;
const GLOW_MS = 1100;
// How far the breath fades: a white key's face (its edge never does), a black
// key's edge.
export const GLOW_PALEST = 0.6;
const BLACK_GLOW_PALEST = 0.45;
// At most this many ♪ in the air.
const SPARKS = 8;

export interface KeyboardProps {
  // The keys, by MIDI number; phase one is C4 – C5 on every page.
  readonly range?: KeyRange;
  // The key to press, glowing amber (null: none).
  readonly glow: Key | null;
  // Keys shown down from outside, as if pressed (sunk and shaded), with no
  // finger and no onDown: 25a's listen-first and replay light the tune's keys
  // one by one (PRD §6.3, review S8). Not the amber `glow` ("press this").
  readonly lit?: ReadonlySet<Key>;
  readonly label: KeyLabel;
  // The sung names for 'both', do … high do (8 entries).
  readonly syllables?: ReadonlyArray<string>;
  // A key went down: `how` says whether a finger landed on it ('down') or
  // slid onto it ('slide', 25a review B1); a page that only plays ignores it.
  readonly onDown: (key: Key, how?: KeyDownSource) => void;
  readonly onUp: (key: Key) => void;
  readonly reducedMotion?: boolean;
  readonly blackKeys?: BlackKeys;
  // px between the keyboard's bottom edge and the screen's (the safe area).
  readonly bottomInset?: number;
}

const NO_LIT: ReadonlySet<Key> = new Set();

// The Manual gesture's four touch callbacks for one render's layout (each a
// worklet calling handleTouches); onDown / onUp reach the JS thread through
// scheduleOnRN, in the same input task on web. Exported so the web test can
// drive them the way RNGH does.
export function keyboardTouches(geo: KeyboardGeometry | null, keys: SharedValue<KeysState>, dead: number, onDown: (key: Key, how: KeyDownSource) => void, onUp: (key: Key) => void) {
  const emit = (down: boolean, key: Key, how: KeyDownSource = 'down') => {
    'worklet';
    if (down) {
      scheduleOnRN(onDown, key, how);
    } else {
      scheduleOnRN(onUp, key);
    }
  };
  const on = (phase: TouchPhase) => (e: TouchesEvent, m: GestureManagerLike) => {
    'worklet';
    handleTouches(geo, phase, e, m, keys, dead, emit);
  };
  return { down: on('down'), move: on('move'), up: on('up'), cancel: on('cancel') };
}

export function Keyboard({ range = KEYBOARD_RANGE, glow, lit = NO_LIT, label, syllables, onDown, onUp, reducedMotion = false, blackKeys = BLACK_KEYS, bottomInset = 0 }: KeyboardProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s !== null && s.width === width && s.height === height ? s : { width, height }));
  };
  const geo = useMemo(() => (size === null ? null : keyboardGeometry(size.width, size.height, range, blackKeys)), [size, range, blackKeys]);
  const dead = Math.max(0, WRIST_STRIP - bottomInset);

  const keys = useSharedValue<KeysState>(NO_KEYS);

  // ♪ over each key as it goes down: the last few, oldest dropped.
  const [sparks, setSparks] = useState<ReadonlyArray<{ readonly id: number; readonly key: Key }>>([]);
  const handleDown = (key: Key, how: KeyDownSource) => {
    onDown(key, how);
    if (!reducedMotion) {
      setSparks((list) => [...list.slice(1 - SPARKS), { id: (list[list.length - 1]?.id ?? 0) + 1, key }]);
    }
  };
  const handleUp = (key: Key) => onUp(key);

  // The gesture is rebuilt each render, so its worklets call this render's
  // handlers and layout (use-draggable.ts does the same); state goes through
  // the shared value.
  const touches = keyboardTouches(geo, keys, dead, handleDown, handleUp);
  const gesture = Gesture.Manual()
    .onTouchesDown((e, m) => {
      'worklet';
      touches.down(e, m);
    })
    .onTouchesMove((e, m) => {
      'worklet';
      touches.move(e, m);
    })
    .onTouchesUp((e, m) => {
      'worklet';
      touches.up(e, m);
    })
    .onTouchesCancelled((e, m) => {
      'worklet';
      touches.cancel(e, m);
    });

  return (
    <View style={styles.case} testID="piano">
      <View style={styles.lid} />
      <View style={styles.felt} />
      <GestureDetector gesture={gesture}>
        <View style={styles.keys} onLayout={onLayout} testID="piano-keys">
          {geo === null
            ? null
            : geo.whites.map((r) => <WhiteKey key={r.key} rect={r} geo={geo} keys={keys} lit={lit.has(r.key)} glowing={glow === r.key} label={label} syllables={syllables} reducedMotion={reducedMotion} />)}
          {geo === null ? null : geo.blacks.map((r) => <BlackKey key={r.key} rect={r} geo={geo} keys={keys} lit={lit.has(r.key)} glowing={glow === r.key} reducedMotion={reducedMotion} />)}
          {geo === null
            ? null
            : sparks.map((s) => {
                const rect = [...geo.whites, ...geo.blacks].find((r) => r.key === s.key);
                return rect === undefined ? null : <Spark key={s.id} rect={rect} />;
              })}
        </View>
      </GestureDetector>
    </View>
  );
}

// The amber breath on the key to press (1.1 s); still with reduced motion.
function useGlowBreath(on: boolean, reducedMotion: boolean, palest: number) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (!on || reducedMotion) {
      o.set(1);
      return;
    }
    o.set(withRepeat(withSequence(withTiming(palest, { duration: GLOW_MS / 2, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: GLOW_MS / 2, easing: Easing.inOut(Easing.quad) })), -1, false));
    return () => {
      cancelAnimation(o);
      o.set(1);
    };
  }, [on, reducedMotion, palest, o]);
  return useAnimatedStyle(() => ({ opacity: o.get() }));
}

function KeyName({ k, label, syllables, glowing }: { readonly k: Key; readonly label: KeyLabel; readonly syllables?: ReadonlyArray<string>; readonly glowing: boolean }) {
  const j = jianpuOf(k);
  if (label === 'none' || j === null) {
    return null;
  }
  const color = glowing ? PIANO_COLORS.pressMeSticker : PIANO_COLORS.sticker;
  const sung = label === 'both' ? syllables?.[j.degree - 1 + (j.octave === 1 ? 7 : 0)] : undefined;
  return (
    <View style={styles.name} pointerEvents="none">
      <View style={styles.digitBox}>
        {j.octave === 1 ? <View style={[styles.dot, styles.dotAbove, { backgroundColor: color }]} testID={`key-dot-${k}`} /> : null}
        <Text style={[styles.digit, { color }]}>{j.degree}</Text>
        {j.octave === -1 ? <View style={[styles.dot, styles.dotBelow, { backgroundColor: color }]} /> : null}
      </View>
      {sung === undefined ? null : <Text style={[styles.sung, { color }]}>{sung}</Text>}
    </View>
  );
}

function WhiteKey({ rect, geo, keys, lit, glowing, label, syllables, reducedMotion }: { readonly rect: KeyRect; readonly geo: KeyboardGeometry; readonly keys: SharedValue<KeysState>; readonly lit: boolean; readonly glowing: boolean; readonly label: KeyLabel; readonly syllables?: ReadonlyArray<string>; readonly reducedMotion: boolean }) {
  const key = rect.key;
  const sink = useAnimatedStyle(() => ({ transform: [{ translateY: lit || isPressed(keys.get().pressed, geo, key) ? SINK : 0 }] }));
  const shade = useAnimatedStyle(() => ({ opacity: lit || isPressed(keys.get().pressed, geo, key) ? 1 : 0 }));
  const breath = useGlowBreath(glowing, reducedMotion, GLOW_PALEST);
  return (
    <View style={[styles.white, { left: rect.x, width: rect.width, height: rect.height }]} pointerEvents="none" testID={`piano-key-${key}`}>
      <View style={styles.whiteEdge} />
      <Animated.View style={[styles.whiteBody, sink]} testID={`key-body-${key}`}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.whiteShade, shade]} />
        {glowing ? (
          <View style={[StyleSheet.absoluteFill, styles.whiteGlow]} testID={`key-glow-${key}`}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.whiteGlowFace, breath]} testID={`glow-face-${key}`} />
          </View>
        ) : null}
        <KeyName k={key} label={label} syllables={syllables} glowing={glowing} />
      </Animated.View>
    </View>
  );
}

function BlackKey({ rect, geo, keys, lit, glowing, reducedMotion }: { readonly rect: KeyRect; readonly geo: KeyboardGeometry; readonly keys: SharedValue<KeysState>; readonly lit: boolean; readonly glowing: boolean; readonly reducedMotion: boolean }) {
  const key = rect.key;
  const sink = useAnimatedStyle(() => ({ transform: [{ translateY: lit || isPressed(keys.get().pressed, geo, key) ? SINK : 0 }] }));
  const breath = useGlowBreath(glowing, reducedMotion, BLACK_GLOW_PALEST);
  return (
    <Animated.View style={[styles.black, { left: rect.x, width: rect.width, height: rect.height }, sink]} pointerEvents="none" testID={`piano-key-${key}`}>
      {glowing ? <Animated.View style={[StyleSheet.absoluteFill, styles.blackGlow, breath]} testID={`key-glow-${key}`} /> : null}
    </Animated.View>
  );
}

// ♪ rising grey over a key that went down, gone in 0.55 s.
function Spark({ rect }: { readonly rect: KeyRect }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: SPARK_MS, easing: Easing.out(Easing.quad) }));
  }, [t]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - t.get(), transform: [{ translateY: -SPARK_RISE * t.get() }, { scale: 1 + 0.3 * t.get() }] }));
  return (
    <Animated.Text pointerEvents="none" style={[styles.spark, { left: rect.x + rect.width / 2 - 8, top: rect.black ? rect.height * 0.35 : rect.height * 0.66 }, style]} testID="piano-spark">
      ♪
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  case: { flex: 1, backgroundColor: PIANO_COLORS.case, borderTopLeftRadius: 10, borderTopRightRadius: 10, overflow: 'hidden' },
  lid: { height: MUSIC_CHROME.lid, backgroundColor: PIANO_COLORS.lid, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderTopWidth: 2, borderTopColor: PIANO_COLORS.lidEdge },
  felt: { height: MUSIC_CHROME.felt, backgroundColor: PIANO_COLORS.felt },
  keys: { flex: 1, backgroundColor: PIANO_COLORS.case },
  white: { position: 'absolute', top: 0 },
  // The key's thickness under its face: 6 px of darker ivory, showing 3 px when it sinks.
  whiteEdge: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, backgroundColor: PIANO_COLORS.seam, borderBottomLeftRadius: 5, borderBottomRightRadius: 5 },
  whiteBody: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 6,
    backgroundColor: PIANO_COLORS.ivory,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: PIANO_COLORS.seam,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    overflow: 'hidden',
    // Ivory going a shade warmer towards the front (#FFFEFA → #F6F2E8).
    boxShadow: `inset 0 -40px 30px -24px ${PIANO_COLORS.ivoryLow}`,
  },
  whiteShade: { backgroundColor: 'rgba(120, 100, 70, 0.10)' },
  whiteGlow: { borderWidth: 4, borderColor: PIANO_COLORS.pressMeEdge, borderBottomLeftRadius: 5, borderBottomRightRadius: 5 },
  whiteGlowFace: { backgroundColor: PIANO_COLORS.pressMe },
  name: { position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center' },
  digitBox: { alignItems: 'center' },
  digit: { fontSize: 13, lineHeight: 15, fontFamily: FONT.display },
  sung: { fontSize: 10, lineHeight: 12, marginTop: 2, fontFamily: FONT.body, fontWeight: '700' },
  dot: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5 },
  dotAbove: { top: -4 },
  dotBelow: { bottom: -4 },
  black: {
    position: 'absolute',
    top: 0,
    zIndex: 2,
    backgroundColor: PIANO_COLORS.ebony,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    // #3B332E → #1A1513 towards the front, a 5 px drop shadow, a 1 px highlight on the left (PRD §6.2).
    boxShadow: `0 5px 0 ${PIANO_COLORS.ebonyShadow}, inset 1px 0 0 rgba(255, 255, 255, 0.14), inset 0 -90px 70px -40px ${PIANO_COLORS.ebonyLow}`,
  },
  blackGlow: { borderWidth: 2, borderColor: PIANO_COLORS.glowEdge, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  spark: { position: 'absolute', zIndex: 3, width: 16, fontSize: 16, lineHeight: 18, textAlign: 'center', color: PIANO_COLORS.spark },
});
