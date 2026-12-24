import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BLOOM_MS, Buddy, FONT, PictureSign, Stage, THEME, WorkPicture, cheerFor, colorsFor, pictureOf, showcaseGeometry } from '../blocks-ui';
import type { CheerMove, SeatTick } from '../blocks-ui';
import { CHAPTERS, MAX_NUMBER_WORD, copyKey, fireworkTitleKey, format, garlandTitleKey, hueFor, melodyTitleKey, picturedFirework, picturedGarland } from '../content';
import type { Chapter, CopyKey, NodeId, NodeSpec } from '../content';
import type { BenchState } from '../core';
import { Cloud, SkyCloud } from './Cloud';
import { repeatingUnit, wholeSong } from './garland-hints';
import { singLights } from './garland-song';
import { Icon } from './icons';
import { isReindeer, workWaysApart } from './level-session';
import { labelOf } from './MapScreen';
import { useProgress } from './progress-store';
import { play } from './sound';
import { PillButton, RoundButton } from './ui';
import { say } from './voice';

// The album (2026-10-15 review Q): every stop the child has built right, as
// they last had it, grouped by island. Only what was made is shown: no count
// of how many are left, no empty frames, nothing to collect (PRD §5). A card
// opens the work big on its own mat, where it does its number's move once; the
// number speaks when tapped and never on its own.

const TEXT = {
  zh: { title: '我的作品', empty: '拼对一站，作品就会住到这里', map: '回地图', close: '收起' },
  en: { title: 'My builds', empty: 'Build a stop right and it will live here', map: 'Back to map', close: 'Close' },
} as const;

const GAP = 12;
const MIN_CARD = 140;
const PAD = 20;
// The opened work does its move once the blocks have dropped onto the mat.
export const CHEER_AFTER_MS = 450;
const NO_COUNTS = new Map();
// The opened work's number column (landscape) and number row (portrait: the cloud's height).
const SIDE = 150;
const TOP = 100;

export interface AlbumEntry {
  readonly node: NodeSpec;
  readonly work: BenchState;
}

// The album by island, in map order; an island with nothing in it yet is left out.
export function albumGroups(album: ReadonlyMap<NodeId, BenchState>, chapters: ReadonlyArray<Chapter> = CHAPTERS): ReadonlyArray<{ readonly chapter: Chapter; readonly entries: ReadonlyArray<AlbumEntry> }> {
  return chapters
    .map((chapter) => ({ chapter, entries: chapter.nodes.flatMap((node) => (album.has(node.id) ? [{ node, work: album.get(node.id)! }] : [])) }))
    .filter((g) => g.entries.length > 0);
}

// What the number says when tapped: the sum for a join, else the number.
function spokenOf(node: NodeSpec): { readonly key: CopyKey; readonly params: Readonly<Record<string, number>> } {
  const s = node.spec;
  // A Music Island tune says its name (Phase 25a), never a number of blocks.
  if (s.kind === 'melody') {
    return { key: melodyTitleKey(node.id, s.tune), params: {} };
  }
  // A string of lights says what it is: its label is a light, not how many there are.
  if (s.kind === 'garland') {
    return { key: garlandTitleKey(s), params: {} };
  }
  // A firework says what it is; her own has no number at all.
  if (s.kind === 'firework') {
    return { key: fireworkTitleKey(s), params: {} };
  }
  if (s.kind === 'addition_exact') {
    const [a, b] = s.pairs[0] ?? [0, 0];
    return { key: copyKey('feedback.matched.addition'), params: { a, b, n: a + b } };
  }
  return { key: copyKey(`number.${Math.min(labelOf(node).number, MAX_NUMBER_WORD)}`), params: {} };
}

// What a card says under its picture. A firework's is how many it has on each
// side: its picture is the stop's last round, the map's number its first.
function tagOf({ node, work }: AlbumEntry): { readonly label: string; readonly number: number } {
  const lit = node.spec.kind === 'firework' && node.spec.free !== true ? picturedFirework(work) : null;
  if (lit === null) {
    return labelOf(node);
  }
  const side = lit.rows.flat().reduce((a, b) => a + b, 0);
  return { label: String(side), number: side };
}

// The move the stop made when it was solved: its number's, a boss's own (the 8 brick drives).
function cheerOf(node: NodeSpec, work: BenchState): CheerMove {
  const p = pictureOf(work);
  return cheerFor(labelOf(node).number, { boss: node.role === 'boss', shape: node.spec.kind === 'quantity_shape' ? { w: p.cols, h: p.rows } : null });
}

function Card({ entry, width, onOpen }: { readonly entry: AlbumEntry; readonly width: number; readonly onOpen: () => void }) {
  const { label, number } = tagOf(entry);
  const colors = colorsFor(hueFor(number));
  const inner = width - 16;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`album-card-${entry.node.id}`}
      onPress={onOpen}
      onPressIn={() => play('tap')}
      style={({ pressed }) => [styles.card, { width, transform: [{ translateY: pressed ? 3 : 0 }], boxShadow: `0 ${pressed ? 1 : 4}px 0 ${THEME.skyDeep}` }]}>
      <WorkPicture state={entry.work} width={inner} height={Math.round(inner * 0.62)} apart={workWaysApart(entry.node, entry.work)} signed={entry.node.spec.kind === 'sign'} melody={entry.node.spec.kind === 'melody'} garland={entry.node.spec.kind === 'garland' ? entry.node.spec.scene : undefined} reindeer={isReindeer(entry.node)} firework={entry.node.spec.kind === 'firework'} testID="album-picture" />
      <View style={[styles.tag, { backgroundColor: colors.fill, borderColor: colors.edge }]}>
        <Text style={[styles.tagText, { fontSize: label.length > 2 ? 17 : 21 }]}>{label}</Text>
      </View>
      {entry.node.role === 'boss' ? <Text style={styles.star}>★</Text> : null}
    </Pressable>
  );
}

// One work, big, on its own mat: it drops in, then does its move once.
function Zoom({ entry, onClose, lang }: { readonly entry: AlbumEntry; readonly onClose: () => void; readonly lang: 'zh' | 'en' }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = win.width > win.height;
  const [tick, setTick] = useState(0);
  const spec = entry.node.spec;
  // The string she made up herself sings when it opens, and again when tapped.
  const own = spec.kind === 'garland' && spec.free === true;
  const [singing, setSinging] = useState<SeatTick | null>(null);
  // A firework opens when the work does, and again when tapped, once it is open.
  const isFirework = spec.kind === 'firework';
  const opensAt = useRef(0);
  const reopen = () => {
    if (tick > 0 && Date.now() - opensAt.current >= BLOOM_MS) {
      opensAt.current = Date.now();
      setTick((t) => t + 1);
      play('whoosh');
    }
  };
  const quiet = useRef<() => void>(() => undefined);
  const singOwn = useCallback(() => {
    quiet.current();
    const lights = (picturedGarland(entry.work) ?? []).map((b) => b.n);
    quiet.current = singLights(wholeSong('string', repeatingUnit(lights) ?? 0, lights), 0, {
      note: ({ seat }) => setSinging((s) => ({ seat, tick: (s?.tick ?? 0) + 1 })),
      end: () => setSinging(null),
    });
  }, [entry.work]);
  useEffect(() => {
    const t = setTimeout(() => {
      setTick(1);
      opensAt.current = Date.now();
      if (isFirework) {
        play('whoosh');
      } else if (own) {
        singOwn();
      } else {
        play('success');
      }
    }, CHEER_AFTER_MS);
    return () => {
      clearTimeout(t);
      quiet.current();
    };
  }, [own, isFirework, singOwn]);
  const { label } = tagOf(entry);
  const boss = entry.node.role === 'boss';
  const spoken = spokenOf(entry.node);
  // Inside the overlay's padding and the card's (16 + 2 a side), the mat's own 8 above and below.
  const free = { width: win.width - insets.left - insets.right - 24 - 36, height: win.height - insets.top - insets.bottom - 24 - 36 - 16 };
  // Landscape: the number and the close button beside the mat, so nothing leaves a short screen.
  const box = landscape ? { width: Math.min(free.width - SIDE - 16, 460), height: free.height } : { width: Math.min(free.width, 420), height: Math.min(free.height - TOP - 8, 340) };
  const geometry = showcaseGeometry(box.width, box.height, entry.work.bounds);
  const number = (
    <Pressable accessibilityRole="button" accessibilityLabel={label} testID="album-zoom-number" onPress={() => say(lang, spoken.key, spoken.params)}>
      <Cloud small={landscape} tone={boss ? 'boss' : 'solved'}>
        <Text style={[styles.zoomNumber, label.length > 2 ? styles.zoomNumberWide : null]}>{label}</Text>
      </Cloud>
      {boss ? <Text style={styles.zoomStar}>★</Text> : null}
    </Pressable>
  );
  const close = <RoundButton label={<Icon name="close" size={22} />} accessibilityLabel={TEXT[lang].close} onPress={onClose} testID="album-zoom-close" />;
  return (
    <Animated.View entering={FadeIn.duration(140)} style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} testID="album-zoom">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={TEXT[lang].close} testID="album-zoom-backdrop" />
      <View style={[styles.zoomCard, landscape ? styles.zoomCardWide : null]}>
        <View style={landscape ? styles.zoomSide : styles.zoomTop}>
          {number}
          {close}
        </View>
        {entry.node.spec.kind === 'melody' ? (
          // A Music Island tune (Phase 25a): its row of notes with their digits, no faces, no moves.
          <View style={{ width: box.width, height: Math.min(box.height, 140) }} testID="album-zoom-work" pointerEvents="none">
            <WorkPicture state={entry.work} width={box.width} height={Math.min(box.height, 140)} melody />
          </View>
        ) : spec.kind === 'garland' ? (
          // Christmas Island's lights, against the night: no blocks to stand on a mat.
          <Pressable disabled={!own} onPress={singOwn} accessibilityRole={own ? 'button' : 'image'} accessibilityLabel={format(spoken.key, lang, spoken.params)} style={{ width: box.width, height: Math.min(box.height, spec.scene === 'string' ? 140 : 240) }} testID="album-zoom-work">
            <WorkPicture state={entry.work} width={box.width} height={Math.min(box.height, spec.scene === 'string' ? 140 : 240)} garland={spec.scene} sing={singing} />
          </Pressable>
        ) : isFirework ? (
          // Fireworks Island's, against the night.
          <Pressable onPress={reopen} accessibilityRole="button" accessibilityLabel={format(spoken.key, lang, spoken.params)} style={{ width: box.width, height: Math.min(box.height, 300) }} testID="album-zoom-work">
            <WorkPicture state={entry.work} width={box.width} height={Math.min(box.height, 300)} firework open={tick} />
          </Pressable>
        ) : (
        <View style={{ width: box.width, height: geometry.bench.height + 2 * 8 }} testID="album-zoom-work" pointerEvents="none">
          <View style={{ position: 'absolute', left: 0, right: 0, top: 8, height: geometry.bench.height }}>
            <Stage
              state={entry.work}
              geometry={geometry}
              trayObjects={[]}
              trayHidden
              enabled={false}
              countOrder={NO_COUNTS}
              matched
              mood="happy"
              celebrateTick={tick}
              cheer={cheerOf(entry.node, entry.work)}
              merge
              apart={workWaysApart(entry.node, entry.work)}
              reindeer={isReindeer(entry.node)}
              onCommand={() => false}
              onPreview={() => false}
              onTapUnit={() => undefined}
            />
            {/* A Compare Island picture's sign, between its two numbers (Phase 23d). */}
            {entry.node.spec.kind === 'sign' ? <PictureSign work={entry.work} cell={geometry.cell} x={geometry.bench.x} y={geometry.bench.y} /> : null}
          </View>
        </View>
        )}
      </View>
    </Animated.View>
  );
}

export function AlbumScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const { state } = useProgress();
  const [opened, setOpened] = useState<NodeId | null>(null);
  if (state === null) {
    return <View style={[styles.root, { paddingTop: insets.top }]} />;
  }
  const lang = state.language;
  const text = TEXT[lang];
  const groups = albumGroups(state.album);
  const avail = win.width - insets.left - insets.right - 2 * PAD;
  const cols = Math.max(2, Math.floor((avail + GAP) / (MIN_CARD + GAP)));
  const card = Math.floor((avail - (cols - 1) * GAP) / cols);
  const open = opened === null ? undefined : groups.flatMap((g) => g.entries).find((e) => e.node.id === opened);
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]} testID="album-screen">
      <SkyCloud x={8} y={insets.top + 18} width={58} />
      <SkyCloud x={win.width - 80} y={insets.top + 54} width={44} flip />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.sign}>
          <Icon name="album" size={26} />
          <Text style={styles.signText}>{text.title}</Text>
        </View>
        {groups.length === 0 ? (
          <View style={styles.empty} testID="album-empty">
            <Buddy size={76} colors={colorsFor('n1')} mood="sleepy" blink={false} />
            <Text style={styles.zzz}>z z</Text>
            <Text style={styles.emptyText}>{text.empty}</Text>
          </View>
        ) : (
          groups.map(({ chapter, entries }) => (
            <View key={chapter.id} style={styles.group} testID={`album-group-${chapter.id}`}>
              <View style={styles.islandSign}>
                <Text style={styles.islandText}>{format(chapter.title, lang)}</Text>
              </View>
              <View style={[styles.grid, { width: avail }]}>
                {entries.map((entry) => (
                  <Card key={entry.node.id} entry={entry} width={card} onOpen={() => setOpened(entry.node.id)} />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <View style={[styles.bottomBar, { bottom: insets.bottom + 16 }]} pointerEvents="box-none">
        <PillButton title={text.map} tone="accent" testID="album-map" onPress={() => router.dismissTo('/')} />
      </View>
      {open !== undefined ? <Zoom key={open.node.id} entry={open} lang={lang} onClose={() => setOpened(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.sky },
  scroll: { alignItems: 'center', paddingHorizontal: PAD, paddingTop: 16, gap: 18 },
  sign: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: THEME.leaf, borderWidth: 3, borderColor: THEME.leafDeep, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 7, boxShadow: `0 4px 0 ${THEME.leafDeep}` },
  signText: { fontSize: 24, fontFamily: FONT.display, color: THEME.ink },
  group: { alignItems: 'center', gap: 12 },
  islandSign: { backgroundColor: THEME.sand, borderWidth: 2, borderColor: THEME.sandDeep, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 5, boxShadow: `0 3px 0 ${THEME.sandDeep}` },
  islandText: { fontSize: 18, fontFamily: FONT.display, color: THEME.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { backgroundColor: THEME.white, borderRadius: 20, padding: 8, paddingBottom: 10, alignItems: 'center', gap: 6 },
  tag: { minWidth: 44, height: 34, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tagText: { fontFamily: FONT.display, color: THEME.faceInk },
  star: { position: 'absolute', left: -6, top: -12, fontSize: 26, color: THEME.amber, transform: [{ rotate: '-18deg' }], fontFamily: FONT.display, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 40, maxWidth: 300 },
  zzz: { fontSize: 20, fontFamily: FONT.display, color: THEME.inkSoft, marginTop: -4 },
  emptyText: { fontSize: 17, fontFamily: FONT.body, color: THEME.inkSoft, textAlign: 'center' },
  bottomBar: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(43,54,69,0.38)', alignItems: 'center', justifyContent: 'center' },
  zoomCard: { backgroundColor: THEME.board, borderRadius: 28, borderWidth: 2, borderColor: THEME.sandDeep, padding: 16, alignItems: 'center', gap: 8 },
  zoomCardWide: { flexDirection: 'row', gap: 16 },
  zoomTop: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  zoomSide: { width: SIDE, alignItems: 'center', gap: 12 },
  zoomNumber: { fontSize: 56, lineHeight: 64, fontFamily: FONT.display, color: THEME.ink },
  zoomNumberWide: { fontSize: 38, lineHeight: 46 },
  zoomStar: { position: 'absolute', top: 2, left: -10, fontSize: 28, color: THEME.amber, fontFamily: FONT.display, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});
