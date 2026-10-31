import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, THEME } from '../blocks-ui';
import { copyKey, format } from '../content';
import type { Lang } from '../content';
import { AmberGuide } from './AmberGuide';
import { Icon } from './icons';
import { RoundButton } from './ui';

// "Turn your phone" (Phase 25-0, PRD §4.1 #1, §6.5): what a page that plays the
// piano shows while the phone is upright. Amber, a phone turning on its side
// (2.4 s, round and round; with reduced motion it holds still beside a turning
// arrow), one line and a smaller one, the way back to the map in the corner.
// There is no "play like this anyway" (review #5: 375 px gives a key 42 px).
// The page renders it in the same tree as the piano, so nothing is lost while
// the phone is upright. A touch anywhere on it asks Android for fullscreen and
// a landscape lock (`onTouch`); iOS cannot lock, so the card is the way.

// One turn: still, over to the side, held, back.
const TURN_MS = 2400;

export function TurnCard({ lang, onMap, onTouch, reducedMotion }: { readonly lang: Lang; readonly onMap: () => void; readonly onTouch: () => void; readonly reducedMotion: boolean }) {
  const insets = useSafeAreaInsets();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) {
      turn.set(0);
      return;
    }
    const ease = Easing.inOut(Easing.quad);
    turn.set(
      withRepeat(
        withSequence(
          withTiming(0, { duration: TURN_MS * 0.2 }),
          withTiming(-90, { duration: TURN_MS * 0.35, easing: ease }),
          withTiming(-90, { duration: TURN_MS * 0.25 }),
          withTiming(0, { duration: TURN_MS * 0.2, easing: ease }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(turn);
      turn.set(0);
    };
  }, [reducedMotion, turn]);
  const phone = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  const mapLabel = lang === 'zh' ? '回地图' : 'Map';
  return (
    <View style={styles.root} testID="turn-card">
      <Pressable style={StyleSheet.absoluteFill} onPress={onTouch} accessibilityRole="button" accessibilityLabel={format(copyKey('turn.title'), lang)} testID="turn-card-touch" />
      <View style={styles.middle} pointerEvents="none">
        <AmberGuide size={92} cue={null} />
        <View style={styles.phoneRow}>
          <Animated.View style={[styles.phone, phone]} testID="turn-phone">
            <View style={styles.homeBar} />
          </Animated.View>
          {reducedMotion ? (
            <View testID="turn-arrow">
              <Icon name="again" size={34} color={THEME.inkSoft} />
            </View>
          ) : null}
        </View>
        <Text style={styles.title}>{format(copyKey('turn.title'), lang)}</Text>
        <Text style={styles.sub}>{format(copyKey('turn.sub'), lang)}</Text>
      </View>
      <View style={[styles.corner, { top: insets.top + 12, left: insets.left + 12 }]}>
        <RoundButton label={<Icon name="map" size={26} />} accessibilityLabel={mapLabel} testID="turn-map" onPress={onMap} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: THEME.sky, alignItems: 'center', justifyContent: 'center' },
  middle: { alignItems: 'center', gap: 14, paddingHorizontal: 24 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 104 },
  phone: { width: 56, height: 96, borderWidth: 4, borderColor: THEME.ink, borderRadius: 12, backgroundColor: '#FFFBF2', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  homeBar: { width: 16, height: 4, borderRadius: 2, backgroundColor: THEME.ink },
  title: { fontSize: 24, lineHeight: 30, fontFamily: FONT.display, color: THEME.ink, textAlign: 'center' },
  sub: { fontSize: 15, lineHeight: 20, fontFamily: FONT.body, fontWeight: '700', color: THEME.inkSoft, textAlign: 'center' },
  corner: { position: 'absolute' },
});
