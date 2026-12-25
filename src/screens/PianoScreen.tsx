import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Keyboard, MUSIC_CHROME, THEME } from '../blocks-ui';
import { copyKey, format } from '../content';
import { C4 } from '../music-core';
import type { Key } from '../music-core';
import { isLandscape, release, tryLockLandscape } from '../web-shell/orientation';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { AmberGuide } from './AmberGuide';
import { Icon } from './icons';
import { useMusicSettings } from './music-settings';
import { useProgress } from './progress-store';
import { muteForNow, piano, strike } from './sound';
import { TurnCard } from './TurnCard';
import { PillButton, RoundButton } from './ui';

// Free play on the piano (Phase 25-0, PRD §6.5): the same piano as Music
// Island's stops, and nothing else. No score, no task, nothing right or wrong,
// nothing written to progress: a key down is its note, at once. Upright, the
// turn-the-phone card, drawn over the piano in the same tree (the piano is not
// unmounted). Landscape: a top bar (Amber on the left, the menu on the right:
// back to the map, sound off / on) and the keyboard filling the rest. That
// switch is a child's: it holds for this visit to the page and is never kept.
// Off the page, however she leaves it, the parents' area setting is back.

const TEXT = {
  zh: { menu: '菜单', close: '继续弹', map: '回地图', mute: '静音', unmute: '打开声音' },
  en: { menu: 'Menu', close: 'Keep playing', map: 'Back to map', mute: 'Sound off', unmute: 'Sound on' },
} as const;

// Coming in, the piano says hello with one soft middle C: it is there, and the
// sound works (PRD §9.1; heard only once a touch has woken the audio, which
// the tap on the map's button has).
export const PIANO_HELLO: { readonly key: Key; readonly gain: number } = { key: C4, gain: 0.35 };

// The static export renders the page as on screen.
const ON_SCREEN = () => true;

export function PianoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = isLandscape(win);
  const reduced = useReducedMotion();
  const { state } = useProgress();
  const lang = state?.language ?? 'zh';
  const text = TEXT[lang];
  const [menuOpen, setMenuOpen] = useState(false);
  const [muted, setMuted] = useState(() => piano.isMuted());

  // In: the hello. Out: the landscape lock and a fullscreen it asked for go
  // back (the map is a portrait page, review #5).
  useEffect(() => {
    strike(PIANO_HELLO.key, PIANO_HELLO.gain);
    return () => {
      void release();
    };
  }, []);

  const onMap = () => {
    setMenuOpen(false);
    router.dismissTo('/');
  };
  // What the keys say: the parents' area switch (Phase 25b).
  const { label } = useMusicSettings();
  const onMute = () => {
    muteForNow(!muted);
    setMuted(!muted);
  };
  // Leaving (the map, the browser's back, another page on top) or out of sight
  // (another app, a locked phone): the parents' area setting again.
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const here = focused && visible;
  useEffect(() => {
    if (!here) {
      return;
    }
    return () => {
      muteForNow(null);
      setMuted(piano.isMuted());
    };
  }, [here]);
  // The static export renders this page before any progress (or window size)
  // exists: draw the sky only, as free play does, so the page hydrates cleanly.
  if (state === null) {
    return <View style={styles.root} testID="piano-screen" />;
  }

  const syllables = label === 'both' ? [1, 2, 3, 4, 5, 6, 7, 8].map((n) => format(copyKey(`syllable.${n}`), lang)) : undefined;
  const bar = win.height < MUSIC_CHROME.shortBelow ? MUSIC_CHROME.topBar.short : MUSIC_CHROME.topBar.regular;

  return (
    <View style={styles.root} testID="piano-screen">
      {/* The piano stays mounted while the phone is upright; the card covers it. */}
      <View style={[styles.fill, landscape ? null : styles.hidden]} pointerEvents={landscape ? 'auto' : 'none'} testID="piano-page">
        <View style={[styles.bar, { height: bar, paddingTop: insets.top, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]}>
          <AmberGuide size={bar - 26} cue={null} />
          <RoundButton label={<Icon name="menu" size={22} />} size={42} accessibilityLabel={text.menu} testID="piano-menu" onPress={() => setMenuOpen(true)} />
        </View>
        <View style={[styles.keyboard, { paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
          <Keyboard glow={null} label={label} syllables={syllables} onDown={(key) => strike(key)} onUp={() => undefined} reducedMotion={reduced} bottomInset={insets.bottom} />
        </View>
      </View>
      {landscape ? null : <TurnCard lang={lang} onMap={onMap} onTouch={() => void tryLockLandscape()} reducedMotion={reduced} />}
      {menuOpen && landscape ? (
        <Animated.View entering={FadeIn.duration(140)} style={[styles.overlay, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} accessibilityLabel={text.close} testID="piano-menu-backdrop" />
          <View style={styles.menuCard} testID="piano-menu-card">
            <PillButton title={text.close} icon="play" tone="accent" compact onPress={() => setMenuOpen(false)} testID="piano-menu-close" />
            <PillButton title={text.map} icon="map" compact onPress={onMap} testID="piano-menu-map" />
            <PillButton title={muted ? text.unmute : text.mute} icon="speaker" compact onPress={onMute} testID="piano-menu-sound" />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.sky },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  keyboard: { flex: 1 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(43,54,69,0.38)', alignItems: 'center', justifyContent: 'center' },
  menuCard: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, padding: 16, maxWidth: '100%', backgroundColor: THEME.board, borderRadius: 28, borderWidth: 2, borderColor: THEME.sandDeep },
});
