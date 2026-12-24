import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { THEME, colorsFor, usePop } from '../blocks-ui';

// Christmas Island on the map (PRD §6): the great tree at the island's foot,
// the little tree on the button that goes there, the light that flies from a
// stop just done to that button, and the island's scenery. All of it plain
// Views (the project has no SVG), none of it takes a touch. Coordinates and
// colours are the approved mock's (critic-layout-art.md).

// One light a stop; the island has twelve.
export const TREE_LIGHTS = 12;

const PINE = '#5FA86A';
const PINE_DEEP = '#3F8A55';
const RED = '#D94A4A';
const RED_DEEP = '#B63724';
const CREAM = '#FFF6E4';

// A triangle from borders: its tip at (cx, top).
function Tri({ cx, top, half, h, color }: { readonly cx: number; readonly top: number; readonly half: number; readonly h: number; readonly color: string }) {
  return <View style={{ position: 'absolute', left: cx - half, top, width: 0, height: 0, borderLeftWidth: half, borderRightWidth: half, borderBottomWidth: h, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;
}

// ---------------------------------------------------------------------------
// The great tree behind the island's last boss.

export const BIG_TREE = { width: 150, height: 176 } as const;
// The twelve lights, lowest first. All of them stay clear of the boss stop
// that stands in front of the tree, its star sticker and its check.
const BIG_LIGHTS = [[17, 152], [36, 152], [40, 133], [46, 117], [35, 102], [84, 84], [101, 84], [53, 57], [75, 57], [97, 57], [65, 40], [85, 40]] as const;
const LIGHT_HUES = ['n1', 'n3', 'n5'] as const;

// `lit`: how many stops are done, a light each from the foot up. `star`: the
// boss is done. The star is this island's flag (no pole beside the tree), so
// it answers to the flag's test ids; `celebrate` pops it as it lights.
export function BigTree({ lit, star, celebrate }: { readonly lit: number; readonly star: boolean; readonly celebrate: boolean }) {
  const pop = usePop(star && celebrate ? 1 : 0, 1.6);
  return (
    <>
      <Tri cx={75} top={84} half={72} h={84} color={PINE_DEEP} />
      <Tri cx={75} top={84} half={68} h={80} color={PINE} />
      <Tri cx={75} top={44} half={52} h={72} color={PINE_DEEP} />
      <Tri cx={75} top={45} half={48} h={67} color={PINE} />
      <Tri cx={75} top={12} half={36} h={58} color={PINE_DEEP} />
      <Tri cx={75} top={14} half={32} h={52} color={PINE} />
      {BIG_LIGHTS.map(([x, y], i) => {
        const on = i < lit;
        return <View key={i} testID={on ? 'tree-light-on' : 'tree-light-off'} style={[styles.bigLight, { left: x - 5, top: y - 5 }, on ? { backgroundColor: colorsFor(LIGHT_HUES[i % 3]!).fill, borderColor: THEME.white, boxShadow: '0 0 0 3px rgba(255,241,194,0.75)' } : null]} />;
      })}
      <Animated.View style={[styles.bigStarBox, pop]} testID={`flag-${star ? 'up' : 'down'}`}>
        <Text style={[styles.star, styles.bigStar, star ? styles.bigStarOn : null]}>★</Text>
      </Animated.View>
    </>
  );
}

// ---------------------------------------------------------------------------
// The little tree on the button: how many lights are on, not a count to read.

const SMALL_LIGHTS = [[15.5, 35], [22.5, 35], [29.5, 35], [36.5, 35], [19, 30], [26, 30], [33, 30], [21, 25.5], [31, 25.5], [26, 25], [24, 20], [28, 20]] as const;
const SMALL_ON = '#FFE27A';
const SMALL_OFF = '#2E6B34';
// One light of the twinkle gives way to its neighbour this slowly.
const TWINKLE_MS = 900;

// `twinkle`: the lights take turns, softly, until the child has been to the
// island ("come and see"). Still with reduced motion. `arrived`: a light has
// just flown in (its tick); the tree pops.
export function TreeGlyph({ lit, star, twinkle = false, arrived = 0 }: { readonly lit: number; readonly star: boolean; readonly twinkle?: boolean; readonly arrived?: number }) {
  const pop = usePop(arrived, 1.24);
  return (
    <Animated.View pointerEvents="none" testID={`tree-glyph-${lit}`} style={[styles.glyph, pop]}>
      <Tri cx={26} top={22} half={15} h={16} color="#4E9E3F" />
      <Tri cx={26} top={13} half={11} h={14} color="#4E9E3F" />
      <View style={{ position: 'absolute', left: 23, top: 37.5, width: 6, height: 6, borderRadius: 1, backgroundColor: THEME.trunk }} />
      {SMALL_LIGHTS.map(([x, y], i) => (
        <View key={i} style={[styles.smallLight, { left: x - 1.75, top: y - 1.75, backgroundColor: i < lit ? SMALL_ON : SMALL_OFF }]} />
      ))}
      {twinkle ? <Twinkle /> : null}
      <View style={styles.smallStarBox} testID={star ? 'tree-star-on' : 'tree-star-off'}>
        <Text style={[styles.star, styles.smallStar, star ? { color: THEME.amber } : null]}>★</Text>
      </View>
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
  const even = useAnimatedStyle(() => ({ opacity: v.get() }));
  const odd = useAnimatedStyle(() => ({ opacity: 1 - v.get() }));
  return (
    <View style={StyleSheet.absoluteFill} testID="tree-twinkle">
      {[even, odd].map((style, k) => (
        <Animated.View key={k} style={[StyleSheet.absoluteFill, style]}>
          {SMALL_LIGHTS.map(([x, y], i) => (i % 2 === k ? <View key={i} style={[styles.smallLight, styles.smallLightBright, { left: x - 2.25, top: y - 2.25 }]} /> : null))}
        </Animated.View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// The light a stop just done sends to the button, on its way from `from` to
// `to` (centres, in the window). Drawn only while it flies.

export const LIGHT_FLY_MS = 450;
const FLY = 16;

export function FlyingLight({ from, to, color }: { readonly from: { readonly x: number; readonly y: number }; readonly to: { readonly x: number; readonly y: number }; readonly color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: LIGHT_FLY_MS, easing: Easing.inOut(Easing.quad) }));
  }, [p]);
  const { x: x0, y: y0 } = from;
  const { x: x1, y: y1 } = to;
  const style = useAnimatedStyle(() => {
    const t = p.get();
    // Up over a low arc, a little bigger in the middle.
    const arc = Math.sin(Math.PI * t);
    return { transform: [{ translateX: x0 + (x1 - x0) * t }, { translateY: y0 + (y1 - y0) * t - 40 * arc }, { scale: 1 + 0.5 * arc }] };
  });
  return <Animated.View pointerEvents="none" testID="flying-light" style={[styles.flying, { backgroundColor: color }, style]} />;
}

// ---------------------------------------------------------------------------
// The sign's picture and the scenery kit.

export function TreeSign() {
  return (
    <View testID="sign-glyph-xmastree" style={{ width: 22, height: 22 }}>
      <View style={{ position: 'absolute', left: 9, top: 17, width: 4, height: 5, backgroundColor: '#8A5A33' }} />
      <Tri cx={11} top={8} half={10} h={10} color="#2E6B34" />
      <Tri cx={11} top={2} half={7} h={9} color="#2E6B34" />
      <View style={{ position: 'absolute', left: 8.5, top: 0, width: 5, height: 5, borderRadius: 2.5, backgroundColor: THEME.amber }} />
      <View style={{ position: 'absolute', left: 6, top: 13, width: 3, height: 3, borderRadius: 1.5, backgroundColor: SMALL_ON }} />
      <View style={{ position: 'absolute', left: 12.5, top: 14, width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#FF8A75' }} />
      <View style={{ position: 'absolute', left: 10, top: 8, width: 3, height: 3, borderRadius: 1.5, backgroundColor: THEME.white }} />
    </View>
  );
}

export function Pine({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 54, height: 72 }}>
      <View style={{ position: 'absolute', left: 22, top: 56, width: 10, height: 16, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: THEME.trunk }} />
      <Tri cx={27} top={26} half={26} h={34} color={PINE_DEEP} />
      <Tri cx={27} top={28} half={23} h={30} color={PINE} />
      <Tri cx={27} top={6} half={19} h={32} color={PINE_DEEP} />
      <Tri cx={27} top={8} half={16} h={28} color={PINE} />
      <View style={{ position: 'absolute', left: 17, top: 26, width: 20, height: 5, borderRadius: 3, backgroundColor: THEME.white, opacity: 0.9 }} />
      <View style={{ position: 'absolute', left: 9, top: 52, width: 36, height: 6, borderRadius: 3, backgroundColor: THEME.white, opacity: 0.9 }} />
      <View style={{ position: 'absolute', left: 22, top: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: THEME.white }} />
    </View>
  );
}

export function Present({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 38, height: 38 }}>
      <View style={{ position: 'absolute', left: 3, top: 16, width: 32, height: 20, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#5FA8C8', borderWidth: 2, borderColor: '#3B7C9C' }} />
      <View style={{ position: 'absolute', left: 0, top: 9, width: 38, height: 10, borderRadius: 4, backgroundColor: '#7BBBD6', borderWidth: 2, borderColor: '#3B7C9C' }} />
      <View style={{ position: 'absolute', left: 16, top: 9, width: 6, height: 27, backgroundColor: CREAM }} />
      <View style={{ position: 'absolute', left: 7, top: 1, width: 12, height: 9, borderRadius: 6, borderWidth: 3, borderColor: RED, transform: [{ rotate: '18deg' }] }} />
      <View style={{ position: 'absolute', left: 19, top: 1, width: 12, height: 9, borderRadius: 6, borderWidth: 3, borderColor: RED, transform: [{ rotate: '-18deg' }] }} />
      <View style={{ position: 'absolute', left: 16, top: 5, width: 6, height: 6, borderRadius: 3, backgroundColor: RED_DEEP }} />
    </View>
  );
}

export function Snowman({ x, y }: { readonly x: number; readonly y: number }) {
  const dot = (left: number, top: number, color: string) => <View style={{ position: 'absolute', left, top, width: 3, height: 3, borderRadius: 1.5, backgroundColor: color }} />;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: 40, height: 56 }}>
      <View style={{ position: 'absolute', left: 4, top: 26, width: 32, height: 30, borderRadius: 16, backgroundColor: THEME.white, borderWidth: 2, borderColor: '#BFDCEA' }} />
      <View style={{ position: 'absolute', left: 9, top: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: THEME.white, borderWidth: 2, borderColor: '#BFDCEA' }} />
      <View style={{ position: 'absolute', left: 10, top: 26, width: 20, height: 6, borderRadius: 3, backgroundColor: RED }} />
      <View style={{ position: 'absolute', left: 25, top: 28, width: 6, height: 13, borderRadius: 3, backgroundColor: RED }} />
      {dot(14, 16, THEME.faceInk)}
      {dot(23, 16, THEME.faceInk)}
      <View style={{ position: 'absolute', left: 18, top: 19, width: 0, height: 0, borderTopWidth: 2.5, borderBottomWidth: 2.5, borderLeftWidth: 9, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#F7923A' }} />
      <View style={{ position: 'absolute', left: 8, top: 7, width: 24, height: 4, borderRadius: 2, backgroundColor: THEME.ink }} />
      <View style={{ position: 'absolute', left: 12, top: -3, width: 16, height: 11, borderRadius: 2, backgroundColor: THEME.ink }} />
      {dot(18, 38, THEME.ink)}
      {dot(18, 45, THEME.ink)}
    </View>
  );
}

// The red crab, dressed for it: Christmas is summer in Sydney, and the real
// Christmas Island is famous for its red crabs. One of them, standing still.
export function SantaCrab({ x, y, ground }: { readonly x: number; readonly y: number; readonly ground: string }) {
  const side = (k: -1 | 1) => {
    const m = (v: number) => (k < 0 ? v : 52 - v);
    return (
      <View key={k} style={StyleSheet.absoluteFill}>
        {([[7, 33, 30], [10, 38, 48]] as const).map(([a, top, deg]) => (
          <View key={a} style={{ position: 'absolute', left: m(a) - 6, top, width: 12, height: 4, borderRadius: 2, backgroundColor: RED_DEEP, transform: [{ rotate: `${k * -deg}deg` }] }} />
        ))}
        <View style={{ position: 'absolute', left: m(5) - 7, top: 14, width: 14, height: 13, borderRadius: 7, backgroundColor: '#E2574A', borderWidth: 2, borderColor: RED_DEEP }} />
        <View style={{ position: 'absolute', left: m(5) - 2, top: 12, width: 4, height: 7, backgroundColor: ground, transform: [{ rotate: `${k * 20}deg` }] }} />
        <View style={{ position: 'absolute', left: m(10) - 5, top: 25, width: 11, height: 4, borderRadius: 2, backgroundColor: RED_DEEP, transform: [{ rotate: `${k * -40}deg` }] }} />
        <View style={{ position: 'absolute', left: m(20) - 1.5, top: 13, width: 3, height: 9, backgroundColor: RED_DEEP }} />
      </View>
    );
  };
  return (
    <View pointerEvents="none" testID="santa-crab" style={{ position: 'absolute', left: x, top: y, width: 52, height: 46 }}>
      {side(-1)}
      {side(1)}
      <View style={{ position: 'absolute', left: 10, top: 20, width: 32, height: 21, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 11, borderBottomRightRadius: 11, backgroundColor: '#E2574A', borderWidth: 2, borderColor: RED_DEEP }} />
      {[20, 32].map((c) => (
        <View key={c} style={{ position: 'absolute', left: c - 4.5, top: 11, width: 9, height: 9, borderRadius: 4.5, backgroundColor: THEME.white, borderWidth: 1.5, borderColor: RED_DEEP }}>
          <View style={{ position: 'absolute', left: 1.5, top: 1.5, width: 3.5, height: 3.5, borderRadius: 1.75, backgroundColor: THEME.faceInk }} />
        </View>
      ))}
      <View style={{ position: 'absolute', left: 21, top: 30, width: 10, height: 5, borderWidth: 2, borderTopWidth: 0, borderColor: THEME.faceInk, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 }} />
      <Tri cx={27} top={-4} half={9} h={13} color={RED} />
      <View style={{ position: 'absolute', left: 16, top: 8, width: 21, height: 5, borderRadius: 3, backgroundColor: THEME.white }} />
      <View style={{ position: 'absolute', left: 24, top: -8, width: 6, height: 6, borderRadius: 3, backgroundColor: THEME.white, borderWidth: 1, borderColor: '#E9B0B6' }} />
    </View>
  );
}

// One piece of the trail: a stick of candy cane, centred on its point. Its
// edge carries it (white alone is 1.2:1 on the pink ground).
export function Cane({ x, y, deg }: { readonly x: number; readonly y: number; readonly deg: number }) {
  return (
    <View style={{ position: 'absolute', left: x - 13, top: y - 5, width: 26, height: 10, overflow: 'hidden', borderRadius: 5, borderWidth: 1.5, borderColor: '#C24646', backgroundColor: THEME.white, transform: [{ rotate: `${deg}deg` }] }}>
      {[2, 10, 18].map((left) => (
        <View key={left} style={{ position: 'absolute', left, top: -3, width: 4, height: 16, backgroundColor: RED, transform: [{ rotate: '24deg' }] }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  star: { textAlign: 'center', color: '#D9D2C2' },
  bigLight: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#8E8676', backgroundColor: '#D9D2C2' },
  bigStarBox: { position: 'absolute', left: 55, top: -10, width: 40 },
  bigStar: { fontSize: 30, lineHeight: 32, textShadowColor: '#8E8676', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  bigStarOn: { color: THEME.amber, textShadowColor: THEME.amberDeep },
  glyph: { width: 52, height: 52 },
  smallLight: { position: 'absolute', width: 3.5, height: 3.5, borderRadius: 1.75 },
  smallLightBright: { width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: SMALL_ON },
  smallStarBox: { position: 'absolute', left: 16, top: 3, width: 20 },
  smallStar: { fontSize: 13, lineHeight: 14, color: '#C9BFA8' },
  flying: { position: 'absolute', left: -FLY / 2, top: -FLY / 2, width: FLY, height: FLY, borderRadius: FLY / 2, borderWidth: 2, borderColor: THEME.white, boxShadow: '0 0 0 4px rgba(255,226,122,0.7)', zIndex: 30 },
});
