import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Buddy, Confetti, FONT, PIANO_COLORS, PictureSign, Snow, Stage, THEME, WorkPicture, colorsFor, showcaseGeometry } from '../blocks-ui';
import { CHAPTERS, CONTENT_VERSION, HOLIDAY_ISLANDS, ISLAND_SHOWCASE, copyKey, format, hueFor, materialize, nodeId } from '../content';
import type { Chapter, CopyKey, Lang, NodeId, NodeSpec, Puzzle } from '../content';
import { apply, judge } from '../core';
import type { BenchState } from '../core';
import type { ProgressState } from '../progress';
import { AmberGuide } from './AmberGuide';
import { SkyCloud } from './Cloud';
import { HOLIDAYS } from './holidays';
import { workWaysApart } from './level-session';
import { SignPicture, labelOf } from './MapScreen';
import { NightWindow } from './NightWindow';
import { useProgress } from './progress-store';
import { play } from './sound';
import { PillButton } from './ui';
import { say } from './voice';

// The end of an island (2026-10-15 review I): every character on it cheers
// with a staggered hop, paper flies, the child's own boss work is on show, one
// line says what comes next (spoken only when tapped), and one button goes on
// (two on Shape Island's page: SHAPE_ISLAND_WAYS).
// Nothing here times out or moves on by itself.

const MAP = { zh: '回地图', en: 'Back to map' } as const;
// The page's button answers only this long after the page opens (Phase 20,
// play review Q9): the last stop's "island done" button sits about where this
// one does, and a quick second tap on it skipped the whole page in 0.4s. The
// map's hop has the same guard (MapScreen SKIP_AFTER_MS, 300ms).
export const ISLAND_SKIP_AFTER_MS = 800;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const NO_COUNTS = new Map();
// Christmas Island's page: Amber beside the greeting, and the boss's tree a
// little taller than the other islands' work (it is three rows of tall lights).
const GREETER = 60;
const TREE_HEIGHT = 240;

// Who cheers on an island's page (Phase 25a, PRD §6.5, §11 #21b, review #7):
// 'buddies', a number character for every stop (the islands of numbers);
// 'keys', a little piano whose eight keys light up do, re, mi … high do, ♪
// rising over them. Music Island keeps number characters away from its notes
// (a 3 there is mi, not three blocks), so its page draws no Buddy; 'window', a
// big window on the harbour at night with her own two fireworks, the crowd and
// the work in one (Fireworks Island, its PRD §5). By island; one not listed
// has 'buddies'. A default for Ted.
export type IslandCrowd = 'buddies' | 'keys' | 'window';
export const ISLAND_CROWD: Readonly<Record<string, IslandCrowd>> = { ch7: 'keys', ch9: 'window' };
export function crowdOf(chapterId: string): IslandCrowd {
  return ISLAND_CROWD[chapterId] ?? 'buddies';
}
// The two ways on from Shape Island (Phase 30, gameplay-1), in the order of
// their buttons: adding (Join Island) opened with Number Island's last stop,
// but it lies below the seventeen piano stops on the map and nothing told a
// child so. Only the ones not finished yet are offered. Swap them for the
// piano first; ['ch7'] alone is the page as it was. A default for Ted.
export const SHAPE_ISLAND_WAYS: ReadonlyArray<string> = ['ch2', 'ch7'];
const MUSIC_ISLAND = 'ch7';
// Fireworks Island's last stop: finished, it opens on the countdown, so the
// page's "count down again" goes straight there.
const COUNTDOWN_STOP = nodeId('ch9-n9');
// What the page needs above and below the window on an upright phone.
const WINDOW_ROOM = 312;
// One of two ways on: its picture and its longest words on one line.
const WAY_WIDTH = { zh: 168, en: 256 } as const;
const WAY_GAP = 12;
// What the page needs above and below her work on an upright phone where the
// two ways stand one above the other.
const STACKED_ROOM = 500;
// The little piano's keys light one after another, this far apart, three times round.
export const KEYS_STEP_MS = 260;

function MiniKey({ index, width, height }: { readonly index: number; readonly width: number; readonly height: number }) {
  const reduced = useReducedMotion();
  const on = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      on.set(1);
      return;
    }
    const lap = KEYS_STEP_MS * 9;
    on.set(withDelay(300 + index * KEYS_STEP_MS, withRepeat(withSequence(withTiming(1, { duration: 120 }), withTiming(1, { duration: KEYS_STEP_MS * 2 }), withTiming(0, { duration: 200 }), withTiming(0, { duration: Math.max(0, lap - KEYS_STEP_MS * 2 - 320) })), 3, false)));
  }, [reduced, index, on]);
  const glow = useAnimatedStyle(() => ({ opacity: on.get(), transform: [{ translateY: 3 * on.get() }] }));
  return (
    <View style={[styles.miniKey, { width, height }]} testID="island-key">
      <Animated.View style={[StyleSheet.absoluteFill, styles.miniKeyLit, glow]} />
      <Text style={styles.miniKeyLabel}>{index === 7 ? '1̇' : index + 1}</Text>
    </View>
  );
}

function Notes({ width }: { readonly width: number }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    y.set(withRepeat(withSequence(withTiming(-10, { duration: 700, easing: EASE_OUT }), withTiming(0, { duration: 700 })), -1, false));
  }, [reduced, y]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View style={[styles.notes, { width }, float]} pointerEvents="none">
      {['♪', '♫', '♪'].map((n, i) => (
        <Text key={i} style={styles.note}>
          {n}
        </Text>
      ))}
    </Animated.View>
  );
}

// Music Island's crowd: the piano, its keys lighting in order, notes above.
function KeysCrowd({ width }: { readonly width: number }) {
  const keyW = Math.floor(Math.min(36, (width - 24) / 8));
  return (
    <View style={styles.keysCrowd} testID="island-keys">
      <Notes width={keyW * 8} />
      <View style={[styles.miniPiano, { padding: 4 }]}>
        <View style={styles.miniFelt} />
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {Array.from({ length: 8 }, (_, i) => (
            <MiniKey key={i} index={i} width={keyW} height={Math.round(keyW * 2.3)} />
          ))}
        </View>
      </View>
    </View>
  );
}

function Cheer({ index, size, colors, label }: { readonly index: number; readonly size: number; readonly colors: ReturnType<typeof colorsFor>; readonly label: string }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      return;
    }
    y.set(withDelay(300 + index * 90, withRepeat(withSequence(withTiming(-size * 0.45, { duration: 180, easing: EASE_OUT }), withSpring(0, { damping: 9, stiffness: 260 })), 3, false)));
  }, [reduced, index, size, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View style={[styles.cheer, style]} testID="island-cheer">
      <Buddy size={size} colors={colors} mood="happy" blink={false} />
      <Text style={[styles.cheerLabel, { color: colors.deep }]}>{label}</Text>
    </Animated.View>
  );
}

// The boss's finished work: its album picture (how the child last had it
// right, 2026-10-15 review Q); else the child's own work when it is still
// right; else the stop's reference answer (work is cleared by "play again",
// for one). Drawn on its own mat size. The stop shown is the island's last
// boss, or the one ISLAND_SHOWCASE names (Phase 22: Take-away Island's 5 split
// two ways, not the countdown's lone 1).
function bossOf(chapter: Chapter): NodeSpec | undefined {
  const pick = ISLAND_SHOWCASE[chapter.id];
  return chapter.nodes.find((n) => n.id === pick) ?? [...chapter.nodes].reverse().find((n) => n.role === 'boss') ?? chapter.nodes[chapter.nodes.length - 1];
}

function bossWork(chapter: Chapter, state: ProgressState): BenchState | null {
  const boss = bossOf(chapter);
  if (boss === undefined) {
    return null;
  }
  const kept = state.album.get(boss.id);
  if (kept !== undefined) {
    return kept;
  }
  const saved = state.nodes.get(boss.id);
  try {
    const puzzle: Puzzle = materialize(saved?.ref ?? { contentVersion: CONTENT_VERSION, chapterId: chapter.id, nodeId: boss.id, attemptVariant: 0, seed: state.seed });
    if (saved?.work != null && judge(saved.work, puzzle.question).matched) {
      return saved.work;
    }
    return puzzle.solution.reduce((w, cmd) => {
      const r = apply(w, cmd);
      return r.ok ? r.value : w;
    }, puzzle.initial);
  } catch {
    return null;
  }
}

function lineFor(chapter: Chapter, ways: ReadonlyArray<Way>, lang: Lang): { readonly key: CopyKey; readonly params: Readonly<Record<string, string>> } {
  const island = format(chapter.title, lang);
  // A holiday island stands beside the way: it leads nowhere and finishes nothing (PRD §6).
  const holiday = HOLIDAYS[chapter.id];
  if (holiday !== undefined) {
    return { key: holiday.greeting, params: {} };
  }
  const [a, b] = ways.map((w) => format(w.chapter.title, lang));
  if (a === undefined) {
    return { key: copyKey('island.all'), params: {} };
  }
  return b === undefined ? { key: copyKey('island.onward'), params: { island, next: a } } : { key: copyKey('island.fork'), params: { island, a, b } };
}

// The next island on the way: never a holiday island, and none after one.
function nextIsland(index: number): Chapter | null {
  if (index === -1 || HOLIDAY_ISLANDS.has(CHAPTERS[index]!.id)) {
    return null;
  }
  return CHAPTERS.slice(index + 1).find((c) => !HOLIDAY_ISLANDS.has(c.id)) ?? null;
}

interface Way {
  readonly chapter: Chapter;
  // The stop its button hops to.
  readonly to: NodeId;
}

// Where the page's buttons go: the next island, or none (back to the map).
// Only where the next one is Music Island (Shape Island's page), the ways of
// SHAPE_ISLAND_WAYS still to do, each from its first stop still to play: a
// finished stop would leave her place on the map where it was. Number
// Island's page keeps its one way on, to Shape Island (D-113).
function waysOn(index: number, completed: ReadonlySet<NodeId>): ReadonlyArray<Way> {
  const next = nextIsland(index);
  if (next === null) {
    return [];
  }
  const open = next.id !== MUSIC_ISLAND ? [] : SHAPE_ISLAND_WAYS.flatMap((id) => {
    const chapter = CHAPTERS.find((c) => c.id === id);
    const stop = chapter?.nodes.find((n) => !completed.has(n.id));
    return chapter === undefined || stop === undefined ? [] : [{ chapter, to: stop.id }];
  });
  return open.length > 0 ? open : [{ chapter: next, to: next.nodes[0]!.id }];
}

// Which island a button goes to, for a child who cannot read: 1 + 1 for
// adding, the note on Music Island's own sign.
function WayPicture({ id }: { readonly id: string }) {
  if (id === MUSIC_ISLAND) {
    return <SignPicture glyph="note" />;
  }
  const one = colorsFor('n1');
  const block = <View style={[styles.wayBlock, { backgroundColor: one.fill, borderColor: one.edge }]} />;
  return (
    <View style={styles.wayJoin} testID="way-join">
      {block}
      <View style={styles.wayPlus}>
        <View style={styles.wayPlusAcross} />
        <View style={styles.wayPlusUp} />
      </View>
      {block}
    </View>
  );
}

const goTo = (way: Way, lang: Lang) => format(copyKey('island.go'), lang, { next: format(way.chapter.title, lang) });

// One of two ways on.
function WayButton({ way, lang, compact, onGo }: { readonly way: Way; readonly lang: Lang; readonly compact: boolean; readonly onGo: (way: Way) => void }) {
  return (
    <View style={{ width: WAY_WIDTH[lang] }}>
      <PillButton title={goTo(way, lang)} picture={<WayPicture id={way.chapter.id} />} tone="accent" onPress={() => onGo(way)} compact={compact} testID={`island-go-${way.chapter.id}`} />
    </View>
  );
}

export function IslandDoneScreen({ chapterId }: { readonly chapterId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const { state } = useProgress();
  const index = CHAPTERS.findIndex((c) => c.id === chapterId);
  const chapter = index === -1 ? null : CHAPTERS[index]!;
  const holiday = chapter === null ? undefined : HOLIDAYS[chapter.id];
  const done = chapter !== null && state !== null && chapter.nodes.every((n) => state.completedNodeIds.has(n.id));
  // Only a finished island has a page; anything else (the static export's
  // placeholder id, a typed address) goes to the map.
  useEffect(() => {
    if (state !== null && !done) {
      router.replace('/');
    }
  }, [state, done, router]);
  useEffect(() => {
    if (!done) {
      return;
    }
    // A holiday island's own music instead of the fanfare: its whole tune on
    // the bells, once; leaving the page stops it.
    if (holiday !== undefined) {
      return holiday.music().cancel;
    }
    play('fanfare');
  }, [done, holiday]);
  const shown = useMemo(() => (chapter === null || state === null ? null : bossWork(chapter, state)), [chapter, state]);
  // Two ways to make 7 that touch: two 7s, not one 14 (D-097).
  const apart = useMemo(() => {
    const boss = chapter === null ? undefined : bossOf(chapter);
    return boss === undefined || shown === null ? [] : workWaysApart(boss, shown);
  }, [chapter, shown]);
  // How the work is drawn goes by the stop it is from, not the whole island
  // (Christmas Island mixes lights, pictures and a tune).
  const bossSpec = useMemo(() => (chapter === null ? undefined : bossOf(chapter)?.spec), [chapter]);
  // When the page opened (set after the first paint; until then nothing goes on).
  const openedAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  if (chapter === null || state === null || !done) {
    return <View style={[styles.root, { paddingTop: insets.top }]} />;
  }
  const lang = state.language;
  const ways = waysOn(index, state.completedNodeIds);
  const line = lineFor(chapter, ways, lang);
  const landscape = win.width > win.height;
  // Landscape: the words and the button on the left, the crowd and the work on the right, all on one screen.
  const column = landscape ? Math.min(Math.floor((win.width - insets.left - insets.right - 60) / 2), 420) : Math.min(win.width - 40, 420);
  const tall = win.height - insets.top - insets.bottom;
  // Two buttons one above the other take a row more: her work gives way, so that all of it is in view.
  const stacked = !landscape && ways.length > 1 && 2 * WAY_WIDTH[lang] + WAY_GAP > win.width - insets.left - insets.right;
  const box = { width: Math.min(column - 8, 360), height: landscape ? Math.max(90, tall - 190) : stacked ? Math.max(90, Math.min(200, tall - STACKED_ROOM)) : 200 };
  const geometry = shown === null ? null : showcaseGeometry(box.width, box.height, shown.bounds);
  const melodyShown = bossSpec?.kind === 'melody';
  const garlandShown = bossSpec?.kind === 'garland' ? bossSpec.scene : undefined;
  const treeHeight = landscape ? box.height : TREE_HEIGHT;
  const size = landscape ? 30 : Math.max(30, Math.min(48, Math.floor(column / 6) - 12));
  const colors = chapter.nodes.map((n) => colorsFor(hueFor(labelOf(n).number)).fill);
  const onGo = (way: Way | undefined) => {
    if (Date.now() - openedAt.current < ISLAND_SKIP_AFTER_MS) {
      return;
    }
    if (way === undefined) {
      router.replace('/');
      return;
    }
    // Over to that island the way every stop is reached: the map's hop.
    router.replace({ pathname: '/', params: { from: chapter.nodes[chapter.nodes.length - 1]!.id, to: way.to } });
  };
  const onCountAgain = () => {
    if (Date.now() - openedAt.current >= ISLAND_SKIP_AFTER_MS) {
      router.replace({ pathname: '/play/[nodeId]', params: { nodeId: COUNTDOWN_STOP } });
    }
  };
  const night = crowdOf(chapter.id) === 'window';
  // Shorter buttons on a small phone, where the English ones go one above the other.
  const small = night && win.width < 400;
  const bubble = (
    <Pressable accessibilityRole="button" onPress={() => say(lang, line.key, line.params)} style={styles.bubble} testID="island-line">
      <Text style={styles.bubbleText}>{format(line.key, lang, line.params)}</Text>
    </Pressable>
  );
  const go = ways.length > 1 ? (
    // Side by side where they fit, else one above the other; always the same size.
    <View style={[styles.go, styles.goPair]} testID="island-ways">
      {ways.map((way) => (
        <WayButton key={way.chapter.id} way={way} lang={lang} compact={landscape} onGo={onGo} />
      ))}
    </View>
  ) : (
    <View style={[styles.go, night ? styles.goPair : null]}>
      {night ? <PillButton title={format(copyKey('newyear.again'), lang)} onPress={onCountAgain} compact={small} testID="island-again" /> : null}
      <PillButton title={ways[0] === undefined ? MAP[lang] : goTo(ways[0], lang)} tone="accent" onPress={() => onGo(ways[0])} compact={small} testID="island-go" />
    </View>
  );
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]} testID="island-done">
      <SkyCloud x={10} y={insets.top + 30} width={60} />
      <SkyCloud x={win.width - 90} y={insets.top + 70} width={46} flip />
      {/* Behind the words and the tree: a flake over a character reads as a dot of it. */}
      {holiday?.snow ? <Snow width={win.width} height={win.height} /> : null}
      <ScrollView contentContainerStyle={[styles.scroll, landscape ? styles.scrollWide : null]} bounces={false}>
        <View style={[styles.column, { width: column }]}>
          <View style={styles.sign}>
            <Text style={styles.signText}>★ {format(chapter.title, lang)} ★</Text>
          </View>
          {holiday !== undefined ? (
            // Amber says it, in her Santa hat on Christmas Island.
            <View style={styles.greeting}>
              <AmberGuide size={GREETER} cue={null} hat={holiday.hat} />
              {bubble}
            </View>
          ) : (
            bubble
          )}
          {landscape ? go : null}
        </View>
        <View style={[styles.column, { width: column }]}>
        {crowdOf(chapter.id) === 'keys' ? (
          <KeysCrowd width={column} />
        ) : night ? (
          <NightWindow album={state.album} chapter={chapter} width={column} height={landscape ? win.height - insets.top - insets.bottom - 40 : Math.max(240, Math.min(column * 1.2, win.height - insets.top - insets.bottom - WINDOW_ROOM))} lang={lang} />
        ) : (
          <View style={[styles.crowd, landscape ? styles.crowdWide : null]}>
            {chapter.nodes.map((n, i) => (
              <Cheer key={n.id} index={i} size={size} colors={colorsFor(hueFor(labelOf(n).number))} label={labelOf(n).label} />
            ))}
          </View>
        )}
        {night ? null : shown !== null && melodyShown ? (
          // Music Island's boss work: the row of notes Do-Re-Mi uses, digits over them (Phase 25a).
          <View style={{ width: box.width, height: Math.min(box.height, 110), marginTop: 8 }} testID="island-work">
            <WorkPicture state={shown} width={box.width} height={Math.min(box.height, 110)} melody />
            <Confetti tick={1} x={box.width / 2} y={40} colors={[...colors, THEME.amber, THEME.white]} count={40} duration={1400} />
          </View>
        ) : shown !== null && garlandShown !== undefined ? (
          // Christmas Island's great tree, all fifteen lights on (its star too).
          <View style={{ width: box.width, height: treeHeight, marginTop: 8 }} testID="island-work">
            <WorkPicture state={shown} width={box.width} height={treeHeight} garland={garlandShown} />
            <Confetti tick={1} x={box.width / 2} y={treeHeight / 2} colors={[...colors, THEME.amber, THEME.white]} count={40} duration={1400} />
          </View>
        ) : shown !== null && geometry !== null ? (
          <View style={{ width: box.width, height: geometry.bench.height + 16, marginTop: 8 }} testID="island-work">
            <View style={{ position: 'absolute', left: 0, right: 0, top: 8, height: geometry.bench.height }}>
              <Stage
                state={shown}
                geometry={geometry}
                trayObjects={[]}
                trayHidden
                enabled={false}
                countOrder={NO_COUNTS}
                matched
                mood="happy"
                celebrateTick={1}
                merge
                apart={apart}
                onCommand={() => false}
                onPreview={() => false}
                onTapUnit={() => undefined}
              />
              {/* Compare Island's boss round wears its sign (Phase 23d). */}
              {bossSpec?.kind === 'sign' ? <PictureSign work={shown} cell={geometry.cell} x={geometry.bench.x} y={geometry.bench.y} /> : null}
              <Confetti tick={1} x={box.width / 2} y={geometry.bench.height / 2} colors={[...colors, THEME.amber, THEME.white]} count={40} duration={1400} />
            </View>
          </View>
        ) : null}
        </View>
      </ScrollView>
      {/* Portrait: the one way on is a fixed footer, never below the fold (2026-10-16
          review #1: on a 375 × 553 phone it sat under the screen with nothing
          saying "scroll"). The crowd and the work scroll above it. */}
      {landscape ? null : (
        <View style={styles.footer} testID="island-footer">
          {go}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.sky },
  scroll: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 14 },
  scrollWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: 12, paddingBottom: 12, gap: 20, flexGrow: 1 },
  column: { alignItems: 'center', gap: 14 },
  crowdWide: { paddingTop: 10, gap: 6 },
  sign: { backgroundColor: THEME.leaf, borderWidth: 3, borderColor: THEME.leafDeep, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 8, boxShadow: `0 4px 0 ${THEME.leafDeep}` },
  signText: { fontSize: 24, fontFamily: FONT.display, color: THEME.ink },
  bubble: { backgroundColor: THEME.white, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10, boxShadow: `0 4px 0 ${THEME.skyDeep}`, maxWidth: 360 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  bubbleText: { fontSize: 18, fontFamily: FONT.body, color: THEME.ink, textAlign: 'center' },
  crowd: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, maxWidth: 420, paddingTop: 18 },
  cheer: { alignItems: 'center', gap: 2 },
  keysCrowd: { alignItems: 'center', paddingTop: 12, gap: 4 },
  notes: { flexDirection: 'row', justifyContent: 'space-around' },
  note: { fontSize: 22, lineHeight: 26, fontFamily: FONT.display, color: THEME.ink },
  miniPiano: { backgroundColor: PIANO_COLORS.case, borderRadius: 8, gap: 0 },
  miniFelt: { height: 3, backgroundColor: PIANO_COLORS.felt, marginBottom: 2 },
  miniKey: { backgroundColor: PIANO_COLORS.ivory, borderRadius: 3, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 3, overflow: 'hidden' },
  miniKeyLit: { backgroundColor: THEME.amber, opacity: 0.85 },
  miniKeyLabel: { fontSize: 11, lineHeight: 13, fontFamily: FONT.display, color: PIANO_COLORS.sticker },
  cheerLabel: { fontSize: 14, fontFamily: FONT.display },
  go: { marginTop: 6 },
  goPair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: WAY_GAP },
  wayJoin: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  wayBlock: { width: 13, height: 13, borderRadius: 4, borderWidth: 2 },
  // Drawn, not written: a "+" would be read out as part of the button's words.
  wayPlus: { width: 8, height: 8 },
  wayPlusAcross: { position: 'absolute', left: 0, top: 2.5, width: 8, height: 3, borderRadius: 1.5, backgroundColor: THEME.ink },
  wayPlusUp: { position: 'absolute', left: 2.5, top: 0, width: 3, height: 8, borderRadius: 1.5, backgroundColor: THEME.ink },
  // At least 8px between the button's lip and the bottom of the screen (review I-6).
  footer: { alignItems: 'center', paddingTop: 4, paddingBottom: 12 },
});
