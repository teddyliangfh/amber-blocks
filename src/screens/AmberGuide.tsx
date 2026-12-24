import { useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';

import { THEME, useBob, useLean, useNod } from '../blocks-ui';

// The girl in the amber block from the game's icon (D-098), cut out of
// assets/brand/app-icon.png at 3× her largest size.
const ART = require('../../assets/images/amber-girl.png');

// Her Santa hat (Christmas Island, PRD §7.2), in shares of her side: its frame,
// turned the 7° her tile leans. Inside the float and the nod, so it moves with her.
const HAT = { left: 0.2, top: -0.17, width: 0.6, height: 0.42 } as const;
const HAT_RED = '#D94A4A';
const HAT_SHADE = '#D9D2C2';
// The hat stands 0.17 of her side above her. In landscape she sits 4 px under
// the top of the screen, so with the hat on she comes down this far; the
// matching negative margin below keeps the slot she sits in at its 48 px.
const HAT_CLEAR = { marginTop: 6, marginBottom: -2 } as const;

function SantaHat({ size, on }: { readonly size: number; readonly on: boolean }) {
  const p = (share: number) => share * size;
  return (
    <View testID="amber-hat" style={{ position: 'absolute', left: p(HAT.left), top: p(HAT.top), width: p(HAT.width), height: p(HAT.height), opacity: on ? 1 : 0, transform: [{ rotate: '-7deg' }] }}>
      <View style={[styles.hatCone, { left: p(0.05), borderLeftWidth: p(0.25), borderRightWidth: p(0.25), borderBottomWidth: p(0.31) }]} />
      {/* The tip, folded over to the right, and its ball. */}
      <View style={{ position: 'absolute', left: p(0.26), top: p(0.03), width: p(0.27), height: p(0.12), borderRadius: p(0.06), backgroundColor: HAT_RED, transform: [{ rotate: '38deg' }] }} />
      <View style={{ position: 'absolute', left: p(0.46), top: p(0.13), width: p(0.13), height: p(0.13), borderRadius: p(0.065), backgroundColor: THEME.white, boxShadow: `0 ${Math.max(1, p(0.015))}px 0 ${HAT_SHADE}` }} />
      <View style={{ position: 'absolute', left: 0, top: p(0.27), width: p(0.6), height: p(0.13), borderRadius: p(0.065), backgroundColor: THEME.white, boxShadow: `0 ${Math.max(1, p(0.02))}px 0 ${HAT_SHADE}` }} />
    </View>
  );
}

// Amber, the one who gives the tips: she sits beside the feedback card so its
// words read as hers. A slow float while she waits, a nod each time a new tip
// comes up (`cue`, null when the card holds no tip); with reduced motion she
// keeps still. Scenery: no touches, nothing for a screen reader.
// `lean`: at a stop's opening she leans towards the cloud and nods at it
// (Phase 23-0), `delay` ms in; (dx, dy) is the way to the cloud.
// `hat`: her Santa hat, on Christmas Island.
export function AmberGuide({ size, cue, lean, hat = false }: { readonly size: number; readonly cue: string | null; readonly hat?: boolean; readonly lean?: { readonly tick: number; readonly dx: number; readonly dy: number; readonly delay: number } }) {
  const win = useWindowDimensions();
  // The hat waits for her picture: on a slow phone it hung in the air alone.
  const [drawn, setDrawn] = useState(false);
  const float = useBob(true, 1.5, 2600);
  const nod = useNod(cue);
  const toward = useLean(lean?.tick ?? 0, lean?.dx ?? 0, lean?.dy ?? 0, lean?.delay ?? 0);
  return (
    <Animated.View pointerEvents="none" style={[{ width: size, height: size }, hat && win.width > win.height ? HAT_CLEAR : null, float]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="amber-guide">
      <Animated.View style={[styles.fill, toward]}>
        <Animated.View style={[styles.fill, nod]}>
          <Image source={ART} style={styles.fill} resizeMode="contain" onLoad={() => setDrawn(true)} />
          {hat ? <SantaHat size={size} on={drawn} /> : null}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The nod turns about her chin, where she rests on the card.
  fill: { width: '100%', height: '100%', transformOrigin: 'bottom' },
  hatCone: { position: 'absolute', top: 0, width: 0, height: 0, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: HAT_RED },
});
