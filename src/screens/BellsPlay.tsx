import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CancelStrike } from '../audio-i18n';
import { BELL_HAND_SHOWN_MS, BELL_HAND_TAP_MS, Bells, Confetti, FONT, LEVEL_CHROME, THEME, colorsFor, useBreathe, usePop } from '../blocks-ui';
import type { CloudSize } from '../blocks-ui';
import { copyKey, format, hueFor } from '../content';
import type { Lang, Puzzle } from '../content';
import { START, finished as finishedState, heard, keyOfNote, press, targetOf } from '../music-core';
import type { MelodyNote, MelodySpec, MelodyState } from '../music-core';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { AmberGuide } from './AmberGuide';
import { AnswerFeedback } from './AnswerFeedback';
import { CAROL_BEAT_MS } from './carol';
import { SkyCloud, TargetCloud } from './Cloud';
import type { AnswerFeedback as Feedback, Line } from './hints';
import { Icon } from './icons';
import { SCHEDULE_AHEAD_MS, titleOf } from './melody-hints';
import type { SignHost } from './SignPlay';
import { audioNow, play, ring, warmBells } from './sound';
import { AUTO_SPEECH } from './speech-policy';
import { AgainMain, ParentGate, PillButton, RoundButton } from './ui';
import { say, voice } from './voice';

// Christmas Island's bells (its PRD §4): a melody stop on another instrument.
// Five bells, the one that glows is the next note; a right ring puts the light
// out for a moment before the next one lights, the same bell again included,
// and lights one of the little lamps. Any other bell only sounds: nothing is
// wrong here, and nothing says so. A phrase done is played back in its own
// time; a bell struck then stops it and is the next phrase's first note. The
// last one done finishes the stop (saved at once, the way on out at once) and
// the whole tune plays; after that the bells are hers. Upright or on its side,
// no turn card, no phrases saved (PRD §4): the judging is music-core's.

const MENU = {
  zh: { help: '帮助', close: '继续', again: '再玩一次', restart: '重新挑战', parent: '家长区', hold: '按住进入家长区', menu: '菜单' },
  en: { help: 'Help', close: 'Keep playing', again: 'Play again', restart: 'Start over', parent: 'Parents', hold: 'Press and hold for the parents\' area', menu: 'Menu' },
} as const;

// The light goes out this long after a right ring, then the next bell's comes
// on: six 3s in a row are six lights, not one that never moves.
export const GLOW_BACK_MS = 140;
// A phrase done, its last bell rings a little, then the playback; and the
// room between its last note's own time and the next phrase.
export const BELLS_PAUSE_MS = 500;
export const BELLS_NEXT_MS = 200;
// The playback under the child's own bells (1), and the hand's tap.
export const BELLS_PLAYBACK_GAIN = 0.8;
// Untouched this long, a hand taps the bell to ring; once for each note.
export const BELLS_HAND_AFTER_MS = 5000;
// The whole tune played back, then the success sound this long after its last note began.
export const BELLS_PASS_SOUND_MS = 900;

export interface BellsHost extends SignHost {
  // Amber wears her Santa hat (Christmas Island).
  readonly hat: boolean;
}

interface Flow {
  readonly m: MelodyState;
  readonly phase: 'play' | 'playback' | 'done';
  // The phrase on the lamps (the one just done while it is played back).
  readonly view: number;
  readonly lit: number;
}

type Tick = { readonly index: number; readonly tick: number } | null;

// The static export renders the page as on screen.
const ON_SCREEN = () => true;

const line = (key: string): Line => ({ key: copyKey(key), params: {} });

// The card: what to do; help's words once asked; the tune's name in bells when done.
export function bellsCard(done: boolean, asks: number, next: Line): Feedback {
  if (done) {
    return { tone: 'success', title: line('feedback.bells.done'), detail: next };
  }
  return { tone: 'start', title: line(asks > 0 ? 'hint.bells.ring' : 'feedback.start'), detail: line('prompt.bells') };
}

// When each note of `phrases` starts, ms from the first (`beats` as the spec's;
// without them, a beat each), and how long it all lasts.
export function bellTimes(phrases: ReadonlyArray<ReadonlyArray<number>>, beats: ReadonlyArray<ReadonlyArray<number>> | undefined): { readonly notes: ReadonlyArray<{ readonly n: MelodyNote; readonly phrase: number; readonly index: number; readonly at: number }>; readonly length: number } {
  let at = 0;
  const notes = phrases.flatMap((p, phrase) =>
    p.map((n, index) => {
      const note = { n: n as MelodyNote, phrase, index, at };
      at += (beats?.[phrase]?.[index] ?? 1) * CAROL_BEAT_MS;
      return note;
    }),
  );
  return { notes, length: at };
}

export function BellsPlay({ puzzle, lang, host }: { readonly puzzle: Puzzle; readonly lang: Lang; readonly host: BellsHost }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = win.width > win.height;
  const compact = !landscape && win.height < LEVEL_CHROME.compactBelow;
  const text = MENU[lang];
  const melody = puzzle.melody!;
  const spec: MelodySpec = melody;
  const phrases = spec.phrases;
  const last = phrases.length - 1;

  // Finished when it opened. Not host.finished itself: her last bell saves the
  // stop and turns that on, and an effect that follows it would clear the
  // whole tune just begun.
  const [reopened] = useState(host.finished);
  const [flow, setFlow] = useState<Flow>(() => (reopened ? { m: finishedState(spec), phase: 'done', view: last, lit: phrases[last]!.length } : { m: START, phase: 'play', view: 0, lit: 0 }));
  const flowRef = useRef<Flow>(flow);
  const set = useCallback((next: Flow) => {
    flowRef.current = next;
    setFlow(next);
  }, []);
  // The blink between two lights.
  const [dark, setDark] = useState(false);
  const [swings, setSwings] = useState<Readonly<Record<number, number>>>({});
  const [hop, setHop] = useState<Tick>(null);
  const [nudge, setNudge] = useState(0);
  const [hand, setHand] = useState<{ readonly bell: number; readonly tick: number } | null>(null);
  const [asks, setAsks] = useState(0);
  const [celebration, setCelebration] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [looks] = useState(reopened ? 0 : 1);
  const entrance = usePop(looks, 1.4, 0.6);
  const [cloudPops, setCloudPops] = useState(0);
  const cloudPop = usePop(cloudPops);
  const tick = useRef(0);
  const nextTick = useCallback(() => {
    tick.current += 1;
    return tick.current;
  }, []);

  // Three clocks, as MusicPlay's: the playback (its notes on the audio clock,
  // taken back when it stops), help's, and what only leaving stops (the light
  // coming back on, the hand going).
  const flowTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const flowNotes = useRef<CancelStrike[]>([]);
  const helpTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lasting = useRef(new Set<ReturnType<typeof setTimeout>>());
  const glowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const laterFlow = useCallback((ms: number, fn: () => void) => {
    flowTimers.current.push(setTimeout(fn, ms));
  }, []);
  const laterHelp = useCallback((ms: number, fn: () => void) => {
    helpTimers.current.push(setTimeout(fn, ms));
  }, []);
  const laterLasting = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      lasting.current.delete(id);
      fn();
    }, ms);
    lasting.current.add(id);
    return id;
  }, []);
  const clearFlow = useCallback(() => {
    flowTimers.current.forEach(clearTimeout);
    flowTimers.current = [];
    flowNotes.current.forEach((cancel) => cancel());
    flowNotes.current = [];
  }, []);
  const clearHelp = useCallback(() => {
    helpTimers.current.forEach(clearTimeout);
    helpTimers.current = [];
  }, []);
  useEffect(() => {
    const running = lasting.current;
    return () => {
      clearFlow();
      clearHelp();
      running.forEach(clearTimeout);
      running.clear();
    };
  }, [clearFlow, clearHelp]);

  const swing = useCallback(
    (n: number) => {
      const at = nextTick();
      setSwings((s) => ({ ...s, [n]: at }));
    },
    [nextTick],
  );

  // "Like this": a hand taps the bell to ring, which sounds and swings; the
  // note stays the child's to play.
  const showHand = useCallback(() => {
    const target = targetOf(spec, flowRef.current.m);
    if (target === null) {
      return;
    }
    const at = nextTick();
    setHand({ bell: target, tick: at });
    laterHelp(BELL_HAND_TAP_MS, () => {
      ring(target, BELLS_PLAYBACK_GAIN);
      swing(target);
    });
    laterLasting(BELL_HAND_SHOWN_MS, () => setHand((h) => (h !== null && h.tick === at ? null : h)));
  }, [spec, nextTick, laterHelp, laterLasting, swing]);
  const armHelp = useCallback(() => {
    clearHelp();
    if (flowRef.current.phase === 'play') {
      laterHelp(BELLS_HAND_AFTER_MS, showHand);
    }
  }, [clearHelp, laterHelp, showHand]);

  // Notes played back in their own time, bells swinging and lamps hopping
  // with them; `then` once the last one has had its beats.
  const playBack = useCallback(
    (from: number, to: number, lead: number, then: (lastAt: number) => void) => {
      const { notes, length } = bellTimes(phrases.slice(from, to + 1), melody.beats?.slice(from, to + 1));
      const clock = audioNow();
      notes.forEach((x) => {
        const ms = lead + x.at;
        const show = () => {
          const f = flowRef.current;
          const view = from + x.phrase;
          if (f.view !== view) {
            set({ ...f, view, lit: phrases[view]!.length });
          }
          swing(x.n);
          setHop({ index: x.index, tick: nextTick() });
        };
        if (clock === null) {
          laterFlow(ms, () => {
            ring(x.n, BELLS_PLAYBACK_GAIN);
            show();
          });
          return;
        }
        laterFlow(Math.max(0, ms - SCHEDULE_AHEAD_MS), () => {
          flowNotes.current.push(ring(x.n, BELLS_PLAYBACK_GAIN, clock + ms / 1000));
        });
        laterFlow(ms, show);
      });
      laterFlow(lead + length, () => then(lead + (notes[notes.length - 1]?.at ?? 0)));
    },
    [phrases, melody.beats, set, swing, nextTick, laterFlow],
  );

  // The next phrase's lamps, dark, and its first bell lit: hers to play.
  const nextPhrase = useCallback(() => {
    clearFlow();
    const f = flowRef.current;
    set({ ...f, m: heard(f.m), phase: 'play', view: f.m.phrase, lit: 0 });
    armHelp();
  }, [clearFlow, set, armHelp]);

  // The success sound has not rung yet (it comes after the tune's first playback).
  const passPending = useRef(false);
  const playTune = useCallback(
    (lead: number) => {
      clearFlow();
      playBack(0, last, lead, () => {
        const f = flowRef.current;
        set({ ...f, view: last, lit: phrases[last]!.length });
      });
      if (passPending.current) {
        const { notes } = bellTimes(phrases, melody.beats);
        laterFlow(lead + notes[notes.length - 1]!.at + BELLS_PASS_SOUND_MS, () => {
          passPending.current = false;
          play(host.boss ? 'fanfare' : 'success');
        });
      }
    },
    [clearFlow, playBack, last, set, phrases, melody.beats, laterFlow, host.boss],
  );

  // One bell struck, by any finger: it always sounds and swings.
  const onRing = useCallback(
    (n: number) => {
      ring(n as MelodyNote);
      swing(n);
      const f = flowRef.current;
      if (f.phase === 'done') {
        return;
      }
      setHand(null);
      if (f.phase === 'playback') {
        // Her turn again, whatever she struck: the light and the lamps are the next phrase's.
        clearFlow();
      }
      const before = heard(f.m);
      const base: Flow = f.phase === 'playback' ? { m: before, phase: 'play', view: before.phrase, lit: 0 } : { ...f, m: before };
      const r = press(spec, before, keyOfNote(n as MelodyNote));
      if (r.event !== 'hit' && r.event !== 'phrase-done' && r.event !== 'done') {
        set({ ...base, m: r.state });
        armHelp();
        return;
      }
      setAsks(0);
      setHop({ index: before.note, tick: nextTick() });
      setDark(true);
      if (glowTimer.current !== null) {
        clearTimeout(glowTimer.current);
        lasting.current.delete(glowTimer.current);
      }
      glowTimer.current = laterLasting(GLOW_BACK_MS, () => setDark(false));
      const lit = before.note + 1;
      if (r.event === 'hit') {
        set({ ...base, m: r.state, lit });
        armHelp();
        return;
      }
      clearHelp();
      if (r.event === 'phrase-done') {
        set({ ...base, m: r.state, phase: 'playback', lit });
        playBack(before.phrase, before.phrase, BELLS_PAUSE_MS, () => laterFlow(BELLS_NEXT_MS, nextPhrase));
        return;
      }
      set({ ...base, m: r.state, phase: 'done', lit });
      host.onSolved(puzzle.initial);
      setCloudPops((x) => x + 1);
      setCelebration((x) => x + 1);
      if (AUTO_SPEECH.success) {
        say(lang, copyKey('feedback.bells.done'), {});
      }
      passPending.current = true;
      playTune(BELLS_PAUSE_MS);
    },
    [spec, set, swing, nextTick, clearFlow, clearHelp, armHelp, laterLasting, laterFlow, playBack, nextPhrase, playTune, host, puzzle.initial, lang],
  );

  // Help: the light jumps and the card says it; asked again, the hand shows it.
  const onAskHelp = useCallback(() => {
    const f = flowRef.current;
    if (f.phase === 'done') {
      say(lang, copyKey('feedback.bells.done'), {});
      const next = host.next();
      say(lang, next.key, next.params, false);
      return;
    }
    if (f.phase === 'playback') {
      return;
    }
    const step = Math.min(2, asks + 1);
    setAsks(step);
    say(lang, copyKey('hint.bells.ring'), {});
    setNudge(nextTick());
    armHelp();
    if (step === 2) {
      showHand();
    }
  }, [lang, host, asks, nextTick, armHelp, showHand]);

  // The cloud: what to do; the tune once more when it is done.
  const onPrompt = useCallback(() => {
    if (flowRef.current.phase === 'done') {
      playTune(0);
      return;
    }
    say(lang, copyKey('prompt.bells'), {});
  }, [lang, playTune]);

  const onRechallenge = useCallback(() => {
    if (host.onReplay()) {
      voice.stop();
    }
  }, [host]);

  // The menu open, the parents' area on top, the page out of sight: the
  // playback and help's clock stop. Back: a phrase's playback is not taken up
  // again, the next phrase is hers; a finished tune shows whole.
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const active = !menuOpen && focused && visible;
  // The latest onAskHelp for the effect below, which must not run again when it changes.
  const askRef = useRef(onAskHelp);
  useEffect(() => {
    askRef.current = onAskHelp;
  }, [onAskHelp]);
  const helpOnReturn = useRef(false);
  const opened = useRef(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const t = setTimeout(() => {
      warmBells();
      const f = flowRef.current;
      if (!opened.current) {
        opened.current = true;
        if (!reopened) {
          play(host.boss ? 'boss-arrive' : 'arrive');
          play('look');
          if (AUTO_SPEECH.prompt) {
            say(lang, copyKey('prompt.bells'), {});
          }
        }
      }
      if (f.phase === 'done') {
        if (f.view !== last) {
          set({ ...f, view: last, lit: phrases[last]!.length });
        }
      } else if (f.phase === 'playback') {
        nextPhrase();
      } else {
        armHelp();
      }
      if (helpOnReturn.current) {
        helpOnReturn.current = false;
        askRef.current();
      }
    }, 0);
    return () => {
      clearTimeout(t);
      clearFlow();
      clearHelp();
    };
  }, [active, host.boss, reopened, lang, last, phrases, set, nextPhrase, armHelp, clearFlow, clearHelp]);

  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const onStageLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStageSize({ width, height });
  }, []);

  const done = flow.phase === 'done';
  const target = flow.phase === 'play' ? targetOf(spec, flow.m) : null;
  const feedback = bellsCard(done, asks, host.next());
  const labels = useMemo(() => [1, 2, 3, 4, 5].map((n) => format(copyKey(`syllable.${n}`), lang)), [lang]);
  const breathe = useBreathe(done);
  const small = compact || landscape;
  const cloudSize: CloudSize = landscape ? 'side' : compact ? 'compact' : 'regular';
  const title = titleOf(puzzle, lang);
  const dot = small ? 7 : 9;
  const badge = (
    <Animated.View style={[styles.badgeWrap, entrance]} testID={`cloud-look-${looks}`}>
      <Animated.View style={cloudPop}>
        <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPrompt} testID="prompt">
          <TargetCloud size={cloudSize} tone={done ? 'solved' : host.boss ? 'boss' : 'plain'}>
            <View style={styles.cloudInner}>
              <View style={styles.cloudLine}>
                <Text style={[styles.note, small ? styles.noteSmall : null]}>♪</Text>
                <Text style={[styles.tune, small ? styles.tuneSmall : null]} testID="bells-title">
                  {title}
                </Text>
              </View>
              <View style={styles.dots} testID="round-dots">
                {phrases.map((_, i) => {
                  const played = done || i < flow.m.phrase;
                  return <View key={i} testID={played ? 'round-dot-done' : 'round-dot'} style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2 }, played ? styles.dotDone : i === flow.m.phrase ? styles.dotNow : null]} />;
                })}
              </View>
            </View>
          </TargetCloud>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
  const again = {
    round: <RoundButton label={<Icon name="again" size={26} />} accessibilityLabel={text.again} onPress={onRechallenge} size={compact ? 44 : 48} testID="again" />,
    main: <AgainMain accessibilityLabel={text.again} onPress={onRechallenge} compact={compact} landscape={landscape} testID="again" />,
  };
  const actions = (
    <Animated.View key={done ? 'done' : 'playing'} entering={FadeInDown.duration(220)} style={landscape ? styles.actionsColumn : styles.actionsRow} pointerEvents="box-none">
      {host.actions({ solved: done, compact, landscape, breathe, again })}
    </Animated.View>
  );
  const lean = { tick: looks, dx: landscape ? 0 : 6, dy: landscape ? 6 : 0, delay: 400 };
  const guideAt = compact ? LEVEL_CHROME.guide.compact : LEVEL_CHROME.guide.regular;
  const cue = asks > 0 ? `ask-${asks}` : null;
  const paper = [1, 3, 5].map((n) => colorsFor(hueFor(n)).fill);
  const stage = (
    <View style={styles.stageArea} onLayout={onStageLayout} testID="stage">
      {stageSize !== null ? (
        <>
          <Bells
            width={stageSize.width}
            height={stageSize.height}
            notes={phrases[flow.view]!}
            phrase={flow.view}
            lit={flow.lit}
            glow={dark ? null : target}
            shaded={target !== null}
            swings={swings}
            hop={hop}
            nudge={nudge}
            hand={hand}
            enabled={!menuOpen}
            labels={labels}
            onRing={onRing}
          />
          <Confetti tick={celebration} x={stageSize.width / 2} y={stageSize.height * 0.4} colors={[...paper, THEME.amber, THEME.white]} count={host.boss ? 36 : 18} duration={host.boss ? 1300 : 1000} />
        </>
      ) : null}
    </View>
  );
  const menuButton = <RoundButton label={<Icon name="menu" size={26} />} accessibilityLabel={text.menu} testID="menu" onPress={() => setMenuOpen(true)} />;
  const card = <AnswerFeedback feedback={feedback} lang={lang} onReplay={onAskHelp} narrow={landscape} compact={compact} />;

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }, landscape ? styles.rootRow : null]} testID="bells-play">
      {landscape ? (
        <View style={styles.side} testID="level-side">
          <View style={styles.sideTop}>
            <View style={styles.sideCount}>
              <AmberGuide size={LEVEL_CHROME.guide.side} cue={cue} lean={lean} hat={host.hat} />
            </View>
            {menuButton}
          </View>
          <View style={styles.sideTarget}>{badge}</View>
          {card}
          <View style={styles.sideFill} />
          {actions}
        </View>
      ) : (
        <>
          <SkyCloud x={10} y={insets.top + (compact ? 40 : 58)} width={compact ? 48 : 60} />
          <SkyCloud x={win.width - insets.right - (compact ? 112 : 128)} y={insets.top + (compact ? 56 : 74)} width={compact ? 38 : 46} flip />
          <View style={[styles.header, compact ? styles.headerCompact : null]} testID="level-header">
            {badge}
          </View>
          {card}
        </>
      )}
      {stage}
      {landscape ? null : (
        <View style={[styles.footer, compact ? styles.footerCompact : null]} testID="level-footer">
          {actions}
        </View>
      )}
      {landscape ? null : (
        <View pointerEvents="none" style={[styles.cornerGuide, { top: insets.top + (compact ? LEVEL_CHROME.compact.header : LEVEL_CHROME.regular.header) - guideAt.size + guideAt.over, left: insets.left + 12 }]} testID="guide-corner">
          <AmberGuide size={guideAt.size} cue={cue} lean={lean} hat={host.hat} />
        </View>
      )}
      {landscape ? null : <View style={[styles.cornerMenu, { top: insets.top + 10, right: insets.right + 12 }]}>{menuButton}</View>}
      {menuOpen ? (
        <Animated.View entering={FadeIn.duration(140)} style={[styles.overlay, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} accessibilityLabel={text.close} testID="menu-backdrop" />
          <View style={styles.menuCard} testID="menu-card">
            <ScrollView contentContainerStyle={[styles.menuItems, landscape ? styles.menuItemsWide : null]} bounces={false}>
              {[
                <PillButton key="close" title={text.close} icon="play" tone="accent" onPress={() => setMenuOpen(false)} testID="menu-close" />,
                <PillButton key="help" title={text.help} icon="bulb" onPress={() => { helpOnReturn.current = true; setMenuOpen(false); }} testID="menu-help" />,
                host.restartable ? <PillButton key="restart" title={text.restart} icon="again" onPress={() => { setMenuOpen(false); onRechallenge(); }} testID="menu-restart" /> : null,
                <PillButton key="exit" title={host.exit.title} icon={host.exit.icon} onPress={() => { setMenuOpen(false); host.exit.onPress(); }} testID={host.exit.testID} />,
              ]
                .filter((item) => item !== null)
                .map((item) => (
                  <View key={item.key} style={landscape ? styles.menuItemWide : null}>
                    {item}
                  </View>
                ))}
              <View style={[styles.menuGate, landscape ? styles.menuItemWide : null]}>
                <ParentGate
                  size={48}
                  muted
                  accessibilityLabel={text.parent}
                  accessibilityHint={text.hold}
                  testID="menu-parent"
                  onOpen={() => {
                    setMenuOpen(false);
                    voice.stop();
                    router.push('/parent');
                  }}
                />
              </View>
            </ScrollView>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

// The level screen's frame (LevelScreen's styles, the same LEVEL_CHROME heights).
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.sky },
  rootRow: { flexDirection: 'row' },
  header: { height: LEVEL_CHROME.regular.header, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 16 },
  headerCompact: { height: LEVEL_CHROME.compact.header },
  side: { width: LEVEL_CHROME.sideColumn, alignItems: 'center', paddingTop: 4, paddingBottom: 6, paddingLeft: 8, gap: 4 },
  sideTop: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', minHeight: 48 },
  sideCount: { width: 76, alignItems: 'center' },
  sideTarget: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sideFill: { flex: 1 },
  badgeWrap: { alignItems: 'center' },
  cloudInner: { alignItems: 'center' },
  note: { fontSize: 40, lineHeight: 46, fontFamily: FONT.display, color: THEME.ink },
  noteSmall: { fontSize: 30, lineHeight: 34 },
  tune: { fontSize: 19, lineHeight: 24, fontFamily: FONT.display, color: THEME.ink },
  tuneSmall: { fontSize: 15, lineHeight: 19 },
  cloudLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 2 },
  dot: { borderWidth: 2, borderColor: '#8FC3E3', backgroundColor: THEME.white },
  dotDone: { backgroundColor: THEME.leafDeep, borderColor: THEME.leafDeep },
  dotNow: { borderColor: THEME.ink },
  cornerMenu: { position: 'absolute' },
  cornerGuide: { position: 'absolute' },
  stageArea: { flex: 1 },
  footer: { height: LEVEL_CHROME.regular.footer, alignItems: 'center', justifyContent: 'center' },
  footerCompact: { height: LEVEL_CHROME.compact.footer, justifyContent: 'flex-start' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionsColumn: { alignItems: 'center', gap: 8 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(43,54,69,0.38)', alignItems: 'center', justifyContent: 'center' },
  menuCard: { backgroundColor: THEME.board, borderRadius: 28, minWidth: 224, maxWidth: '100%', maxHeight: '100%', borderWidth: 2, borderColor: THEME.sandDeep, overflow: 'hidden' },
  menuItems: { padding: 16, gap: 10 },
  menuItemsWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 600 },
  menuItemWide: { width: 176 },
  menuGate: { alignItems: 'center', paddingTop: 4 },
});
