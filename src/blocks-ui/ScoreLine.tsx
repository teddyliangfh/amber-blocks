import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { MUSIC_SPRING, usePop } from './juice';
import { FONT, THEME } from './palette';

// Music Island's score (Phase 25a, PRD §6.1 – §6.2): a strip of paper with the
// phrase being played in ink digits. What is sung is grey, the note that is
// "now" is black, a size bigger, with an amber line under it, what is still to
// come is faint. High do (8) is a 1 with a dot over its head. The song's (or
// the stop's) name sits small in the top-left corner, a boss's ★ in the top
// right, and under the strip one dot a phrase (done amber, now ringed). A
// digit hops when it is played (by the child, by Amber), tilts when the key
// pressed was another, and drops towards the keys when help points at it.
// Tapping a digit is the host's (its note, its name). A line under the dots
// says what to do. Quiet on purpose (Ted: the hints are weak): no colours, no
// block faces, nothing that is a number of things.

export const SCORE_COLORS = {
  paper: '#FFFCF4',
  edge: '#E4DACA',
  ink: '#2B2620',
  sung: '#B4AB9B',
  ahead: 'rgba(43,38,32,0.38)',
  line: THEME.amber,
  title: '#8E8676',
} as const;

// Digit size and the room between digits (PRD §6.1: 26 px, ≈ 14 px apart:
// eight digits ≈ 320 px).
export const SCORE_DIGIT = 26;
export const SCORE_GAP = 14;
// "Now" is a size bigger.
export const NOW_SCALE = 1.2;
// The digits of a new phrase come in one by one from the left, each over DIGIT_FADE_MS.
export const DIGIT_STAGGER_MS = 60;
export const DIGIT_FADE_MS = 160;
// The strip's entrance (usePop): from this scale up to the peak and back to 1,
// as a stop's cloud does.
export const SCORE_ENTRANCE_FROM = 0.6;
export const SCORE_ENTRANCE_PEAK = 1.4;
// A digit's hop and tilt settle with mass 1 (MUSIC_SPRING, review I1): back
// within 1 px by the next note (PRD §6.3's 0.3 s hop, give or take a small
// bounce), not ringing for Reanimated 4's 2 s.
export const DIGIT_HOP_SPRING = { damping: 9, stiffness: 260, ...MUSIC_SPRING } as const;
export const DIGIT_TILT_SPRING = { damping: 8, stiffness: 220, ...MUSIC_SPRING } as const;

export interface ScoreLineProps {
  // The phrase on show (score digits, 8 = high do).
  readonly digits: ReadonlyArray<number>;
  // Which phrase it is (a new one comes in afresh), of how many.
  readonly phrase: number;
  readonly phrases: number;
  // Phrases done (their dots amber).
  readonly phrasesDone: number;
  // The index of the note that is "now", or null (the tune is done).
  readonly now: number | null;
  // Notes at the start of the phrase already sung.
  readonly sung: number;
  readonly title: string;
  readonly boss: boolean;
  // The boss's star pops (0: still).
  readonly starPops?: number;
  // The strip pops in as the stop opens, as a stop's cloud does (PRD §4.1 #2,
  // review S8; usePop, still with reduced motion): each new tick once,
  // `entranceDelay` ms after it (Phase 25b: timed to the opening's chime).
  readonly entrance?: number;
  readonly entranceDelay?: number;
  // The entrance is still to come (Phase 25b review S2): the strip waits small
  // (SCORE_ENTRANCE_FROM), never shown full size first, and its digits stay
  // out of sight until it pops (`entranceDelay` after the entrance's tick).
  readonly entranceAhead?: boolean;
  // A digit that hops, tilts or drops: each new tick plays once.
  readonly hop: { readonly index: number; readonly tick: number } | null;
  readonly tilt: { readonly index: number; readonly tick: number } | null;
  readonly drop: { readonly index: number; readonly tick: number } | null;
  readonly caption: string | null;
  readonly onTapDigit?: (index: number) => void;
  readonly onTapCaption?: () => void;
  readonly reducedMotion: boolean;
}

export function ScoreLine({ digits, phrase, phrases, phrasesDone, now, sung, title, boss, starPops = 0, entrance = 0, entranceDelay = 0, entranceAhead = false, hop, tilt, drop, caption, onTapDigit, onTapCaption, reducedMotion }: ScoreLineProps) {
  const star = usePop(starPops, 1.5, 1, 0, MUSIC_SPRING);
  const pop = usePop(entrance, SCORE_ENTRANCE_PEAK, SCORE_ENTRANCE_FROM, entranceDelay, MUSIC_SPRING, entranceAhead ? SCORE_ENTRANCE_FROM : 1);
  const digitsAfter = entranceAhead ? entranceDelay : 0;
  // The digits wait for the pop on its own clock (the page can open a moment
  // after they mount, so their own fade-in delay alone could run early).
  const ink = useSharedValue(entranceAhead && !reducedMotion ? 0 : 1);
  useEffect(() => {
    if (entrance === 0 || reducedMotion) {
      return;
    }
    ink.set(withDelay(entranceDelay, withTiming(1, { duration: DIGIT_FADE_MS })));
  }, [entrance, entranceDelay, reducedMotion, ink]);
  const inkStyle = useAnimatedStyle(() => ({ opacity: ink.get() }));
  return (
    <View style={styles.wrap} testID="score-line">
      <Animated.View style={[styles.paper, pop]} testID="score-paper">
        {/* Only the name is ever cut short (Phase 25b): it spans the strip's
            top edge, clear of the ★, and ends in "…" when it is longer. */}
        <Text style={[styles.title, boss ? styles.titleBoss : null]} numberOfLines={1} testID="score-title">
          {title}
        </Text>
        {boss ? (
          <Animated.Text style={[styles.star, star]} testID={`score-star-${starPops}`}>
            ★
          </Animated.Text>
        ) : null}
        <Animated.View style={[styles.row, inkStyle]} testID="score-digits">
          {digits.map((d, i) => {
            const state = now === null || i < sung ? 'sung' : i === now ? 'now' : 'ahead';
            return (
              <Animated.View key={`${phrase}-${i}`} entering={reducedMotion ? undefined : FadeIn.delay(digitsAfter + i * DIGIT_STAGGER_MS).duration(DIGIT_FADE_MS)}>
                <ScoreDigit
                  d={d}
                  index={i}
                  state={state}
                  hop={hop !== null && hop.index === i ? hop.tick : 0}
                  tilt={tilt !== null && tilt.index === i ? tilt.tick : 0}
                  drop={drop !== null && drop.index === i ? drop.tick : 0}
                  onTap={onTapDigit}
                  reducedMotion={reducedMotion}
                />
              </Animated.View>
            );
          })}
        </Animated.View>
      </Animated.View>
      <View style={styles.dots} testID="score-dots">
        {Array.from({ length: phrases }, (_, i) => (
          <View key={i} testID={i < phrasesDone ? 'phrase-dot-done' : i === phrase ? 'phrase-dot-now' : 'phrase-dot'} style={[styles.dot, i < phrasesDone ? styles.dotDone : i === phrase ? styles.dotNow : null]} />
        ))}
      </View>
      {caption !== null ? (
        <Pressable onPress={onTapCaption} accessibilityRole="button" accessibilityLabel={caption} testID="score-caption" hitSlop={8}>
          <Text style={styles.caption} numberOfLines={1}>
            {caption}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ScoreDigit({ d, index, state, hop, tilt, drop, onTap, reducedMotion }: {
  readonly d: number;
  readonly index: number;
  readonly state: 'sung' | 'now' | 'ahead';
  readonly hop: number;
  readonly tilt: number;
  readonly drop: number;
  readonly onTap?: (index: number) => void;
  readonly reducedMotion: boolean;
}) {
  const y = useSharedValue(0);
  const r = useSharedValue(0);
  const scale = useSharedValue(state === 'now' ? NOW_SCALE : 1);
  useEffect(() => {
    const to = state === 'now' ? NOW_SCALE : 1;
    scale.set(reducedMotion ? to : withTiming(to, { duration: 160 }));
  }, [state, reducedMotion, scale]);
  useEffect(() => {
    if (hop === 0 || reducedMotion) {
      return;
    }
    // Up 7 px and back, 0.3 s (PRD §6.3).
    y.set(withSequence(withTiming(-7, { duration: 120, easing: Easing.out(Easing.quad) }), withSpring(0, DIGIT_HOP_SPRING)));
  }, [hop, reducedMotion, y]);
  useEffect(() => {
    if (tilt === 0 || reducedMotion) {
      return;
    }
    // A puzzled 7° and back.
    r.set(withSequence(withTiming(-7, { duration: 90 }), withTiming(7, { duration: 120 }), withSpring(0, DIGIT_TILT_SPRING)));
  }, [tilt, reducedMotion, r]);
  useEffect(() => {
    if (drop === 0 || reducedMotion) {
      return;
    }
    // Down towards the keys and back up: "it is this key".
    y.set(withSequence(withTiming(14, { duration: 260, easing: Easing.inOut(Easing.quad) }), withTiming(14, { duration: 160 }), withTiming(0, { duration: 260, easing: Easing.inOut(Easing.quad) })));
  }, [drop, reducedMotion, y]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }, { rotate: `${r.get()}deg` }, { scale: scale.get() }] }));
  const color = state === 'now' ? SCORE_COLORS.ink : state === 'sung' ? SCORE_COLORS.sung : SCORE_COLORS.ahead;
  const high = d === 8;
  return (
    <Pressable onPress={onTap === undefined ? undefined : () => onTap(index)} accessibilityRole="button" accessibilityLabel={high ? '1̇' : String(d)} testID={`score-digit-${index}-${state}`} hitSlop={6}>
      <Animated.View style={[styles.digit, motion]}>
        <View style={[styles.highDot, { backgroundColor: high ? color : 'transparent' }]} testID={high ? `score-high-${index}` : undefined} />
        <Text style={[styles.digitText, { color }]}>{high ? 1 : d}</Text>
        <View style={[styles.underline, state === 'now' ? styles.underlineOn : null]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 3 },
  paper: { minWidth: 160, paddingTop: 13, paddingBottom: 4, paddingHorizontal: 16, borderRadius: 10, backgroundColor: SCORE_COLORS.paper, borderWidth: 1, borderColor: SCORE_COLORS.edge, boxShadow: '0 2px 0 rgba(43,38,32,0.10)' },
  title: { position: 'absolute', left: 9, right: 9, top: 2, fontSize: 11.5, lineHeight: 14, fontFamily: FONT.body, color: SCORE_COLORS.title },
  titleBoss: { right: 24 },
  star: { position: 'absolute', right: 6, top: -1, fontSize: 15, lineHeight: 18, color: THEME.amber, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: SCORE_GAP },
  digit: { width: SCORE_DIGIT, alignItems: 'center' },
  highDot: { width: 5, height: 5, borderRadius: 2.5, marginBottom: -1 },
  digitText: { fontSize: SCORE_DIGIT, lineHeight: SCORE_DIGIT + 4, fontFamily: FONT.display },
  underline: { width: 20, height: 3, borderRadius: 1.5, marginTop: 1, backgroundColor: 'transparent' },
  underlineOn: { backgroundColor: SCORE_COLORS.line },
  dots: { flexDirection: 'row', gap: 6, height: 8, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.5, borderColor: SCORE_COLORS.edge, backgroundColor: SCORE_COLORS.paper },
  dotDone: { backgroundColor: THEME.amber, borderColor: THEME.amberDeep },
  dotNow: { borderColor: SCORE_COLORS.ink },
  caption: { fontSize: 12, lineHeight: 15, fontFamily: FONT.body, color: THEME.inkSoft },
});
