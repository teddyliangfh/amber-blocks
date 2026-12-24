import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

// Falling snow over a box (Christmas Island, PRD §6 and §3.5): a few slow
// flakes, all moved by one clock on the UI thread. The map's Christmas Island,
// its page and the end of its boss share it. Scenery: it takes no touch and a
// screen reader does not hear of it. With reduced motion the flakes hang still.

// No more than this many at a time (PRD §6), however big the box.
export const SNOW_FLAKES = 8;
// How fast the slowest flake falls (px a second); the others half as fast again.
const FALL = 34;
const SLOW_LAPS = 2;
const FAST_LAPS = 3;
const FADE_IN_MS = 500;

export interface Flake {
  // Where it falls, a share of the width; how far down it starts, a share of the height.
  readonly x: number;
  readonly phase: number;
  readonly size: number;
  readonly sway: number;
  // Whole laps a turn of the clock, so the clock's own restart never shows.
  readonly laps: number;
}

// Spread by the golden ratio, not Math.random: tests and replays agree, and a
// few flakes never bunch up.
export function flakesOf(count: number): ReadonlyArray<Flake> {
  const n = Math.max(0, Math.min(SNOW_FLAKES, Math.floor(count)));
  return Array.from({ length: n }, (_, i) => ({
    x: 0.06 + 0.88 * ((0.21 + i * 0.618) % 1),
    phase: (i + 0.5) / n,
    size: 6 + ((i * 5) % 7) * 0.75,
    sway: 7 + ((i * 3) % 5) * 2,
    laps: i % 2 === 0 ? SLOW_LAPS : FAST_LAPS,
  }));
}

function Bit({ flake, clock, width, height }: { readonly flake: Flake; readonly clock: SharedValue<number>; readonly width: number; readonly height: number }) {
  const { phase, size, sway, laps } = flake;
  const travel = height + 2 * size;
  const style = useAnimatedStyle(() => {
    const t = clock.get();
    const y = ((phase + t * laps) % 1) * travel - size;
    return { transform: [{ translateX: sway * Math.sin(2 * Math.PI * (phase + t * laps * 3)) }, { translateY: y }] };
  });
  return <Animated.View testID="snowflake" style={[styles.flake, { left: flake.x * width - size / 2, width: size, height: size, borderRadius: size / 2 }, style]} />;
}

// `on`: off, nothing is drawn and no clock runs (the map while its island is
// off the screen, the boss before its star is up).
export function Snow({ width, height, count = SNOW_FLAKES, on = true }: { readonly width: number; readonly height: number; readonly count?: number; readonly on?: boolean }) {
  return on && width > 0 && height > 0 ? <Fall width={width} height={height} count={count} /> : null;
}

function Fall({ width, height, count }: { readonly width: number; readonly height: number; readonly count: number }) {
  const reduced = useReducedMotion();
  const clock = useSharedValue(0);
  const shown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    shown.set(withTiming(1, { duration: FADE_IN_MS }));
    clock.set(0);
    clock.set(withRepeat(withTiming(1, { duration: (height / FALL) * SLOW_LAPS * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(clock);
  }, [reduced, height, clock, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="snow" style={[styles.box, { width, height }, fade]}>
      {flakesOf(count).map((f, i) => (
        <Bit key={i} flake={f} clock={clock} width={width} height={height} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  // A thin cool edge: white alone is 1.2:1 on the island's pink snow.
  flake: { position: 'absolute', top: 0, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFDCEA' },
});
