import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Easing, ReduceMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { BLOOM_MS, BRIDGE_LAMPS, Bloom, Harbour, THEME, openBloom } from '../blocks-ui';
import { copyKey, format } from '../content';
import type { Chapter, Lang, NodeId } from '../content';
import type { BenchState } from '../core';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { HERS, showOf } from './firework-show';
import { play } from './sound';

// The window on Fireworks Island's page (firework PRD §5): the harbour with all
// its lamps on, her big firework in the middle and her small one beside it. They
// open one after the other when the page does, quietly (the tune is playing),
// and again when the window is tapped, each on its rising sound. Out of sight
// nothing runs; back again, they open afresh: a phone that slept through both
// timers would open the two at once, and a tap a third within the same second.

const FIRST_MS = 600;
// One, then the other: well over a second apart (PRD §3.7).
const APART_MS = 1200;
const AWAY_MS = 250;
// Never cut short: with reduced motion a plain withTiming jumps to its end, and
// the old ones would blink out instead of fading (as openBloom).
const FADE = { duration: AWAY_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never } as const;

const ON_SCREEN = () => true;

interface Lights {
  readonly at: SharedValue<number>;
  readonly gone: SharedValue<number>;
}
function useLights(): Lights {
  const at = useSharedValue(-1);
  const gone = useSharedValue(0);
  return useMemo(() => ({ at, gone }), [at, gone]);
}

export function NightWindow({ album, chapter, width, height, lang }: { readonly album: ReadonlyMap<NodeId, BenchState>; readonly chapter: Chapter; readonly width: number; readonly height: number; readonly lang: Lang }) {
  const small = useLights();
  const big = useLights();
  const timers = useRef<ReadonlyArray<ReturnType<typeof setTimeout>>>([]);
  // Until then a tap changes nothing: she watches the two she asked for.
  const freeAt = useRef(0);
  // The second waits from the moment the first really opened, and the tap from
  // the second: a phone that hung for a while cannot bunch them together.
  const run = useCallback(
    (first: number, again: boolean) => {
      timers.current.forEach(clearTimeout);
      freeAt.current = Infinity;
      const openAfter = (wait: number, [l, ...rest]: ReadonlyArray<Lights>) => {
        if (l === undefined) {
          freeAt.current = Date.now() + BLOOM_MS;
          return;
        }
        const open = setTimeout(() => {
          l.gone.set(0);
          openBloom(l.at);
          if (again) {
            play('whoosh');
          }
          openAfter(APART_MS, rest);
        }, wait);
        timers.current = again ? [setTimeout(() => l.gone.set(withTiming(1, FADE)), wait - AWAY_MS), open] : [open];
      };
      openAfter(first, [small, big]);
    },
    [small, big],
  );
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  useEffect(() => {
    if (!visible) {
      return;
    }
    for (const l of [small, big]) {
      l.at.set(-1);
      l.gone.set(0);
    }
    run(FIRST_MS, false);
    return () => timers.current.forEach(clearTimeout);
  }, [visible, small, big, run]);
  const onTap = () => {
    if (Date.now() >= freeAt.current) {
      run(AWAY_MS, true);
    }
  };
  const shells = useMemo(() => {
    const show = showOf(album, chapter);
    return HERS.map((i) => show[i]!);
  }, [album, chapter]);
  const [one, two] = shells;
  const inner = { width: width - 2 * FRAME, height: height - 2 * FRAME };
  const waterline = Math.round(inner.height * 0.82);
  // Hers in the middle is as big as the sky over the bridge allows with its gold
  // stars; the small one stands clear of it, up at the left.
  const r = Math.min(waterline * 0.31, inner.width * 0.24);
  const s = Math.min(r * 0.52, inner.width * 0.105);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={format(copyKey('stop.firework.free'), lang)} onPress={onTap} testID="night-window" style={[styles.window, { width, height }]}>
      <Harbour width={inner.width} height={inner.height} waterline={waterline} bridge={Math.min(inner.width * 0.52, 200)} lamps={BRIDGE_LAMPS} bridgeX={inner.width * 0.62} opera still>
        {one !== undefined ? <Bloom rows={one.rows} size={s} x={inner.width * 0.155} y={waterline * 0.32} lite mine={one.mine} at={small.at} gone={small.gone} testID="window-small" /> : null}
        {two !== undefined ? <Bloom rows={two.rows} size={r} x={inner.width * 0.64} y={waterline * 0.39} mine={two.mine} at={big.at} gone={big.gone} testID="window-big" /> : null}
      </Harbour>
    </Pressable>
  );
}

const FRAME = 6;
const styles = StyleSheet.create({
  // The frame is the page's wood, as round every finished work.
  window: { borderRadius: 24, borderWidth: FRAME, borderColor: THEME.wood, overflow: 'hidden', boxShadow: `0 4px 0 ${THEME.woodDeep}` },
});
