import { useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Buddy, FONT, THEME, colorsFor } from '../blocks-ui';
import { startOver } from '../web-shell/start-over';

const ART = require('../../assets/images/amber-girl.png');
const SIZE = 150;

// Shown instead of the whole app when something broke outside a stop: Amber and
// one big button. It stands in for the root layout, so there is no progress to
// read here (what was saved stays saved) and no language: the words are in
// both, and the arrow is for a child who cannot read. Offline her picture may
// not come; a 1 stands there until it does.
export function AppRecovery({ retry }: { readonly retry: () => void }) {
  const [drawn, setDrawn] = useState(false);
  const busy = useRef(false);
  const onPress = () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    void startOver(retry).finally(() => {
      busy.current = false;
    });
  };
  return (
    <View style={styles.root} testID="app-recovery">
      <View style={styles.amber}>
        {drawn ? null : <Buddy size={SIZE * 0.8} colors={colorsFor('n1')} blink={false} />}
        <Image source={ART} style={[styles.art, { opacity: drawn ? 1 : 0 }]} resizeMode="contain" onLoad={() => setDrawn(true)} accessible={false} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="重来 Start again" onPress={onPress} testID="app-restart" style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}>
        <Text style={styles.arrow} aria-hidden>
          ↻
        </Text>
        <View>
          <Text style={styles.zh}>重来</Text>
          <Text style={styles.en}>Start again</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: Platform.OS === 'web' ? '100%' : undefined, backgroundColor: THEME.sky, alignItems: 'center', justifyContent: 'center', gap: 28, padding: 24 },
  amber: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  art: { position: 'absolute', width: SIZE, height: SIZE },
  button: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingLeft: 26, paddingRight: 32, paddingVertical: 10, borderRadius: 38, borderWidth: 3, borderColor: THEME.amberDeep, backgroundColor: THEME.amber, boxShadow: `0 5px 0 ${THEME.amberDeep}` },
  pressed: { transform: [{ translateY: 3 }], boxShadow: `0 2px 0 ${THEME.amberDeep}` },
  arrow: { fontSize: 40, lineHeight: 46, fontWeight: '800', color: THEME.ink },
  zh: { fontSize: 24, fontFamily: FONT.display, fontWeight: '800', color: THEME.ink },
  en: { fontSize: 15, fontFamily: FONT.display, color: THEME.ink },
});
