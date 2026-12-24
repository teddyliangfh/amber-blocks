import { useIsFocused } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BRIDGE_LAMPS, Bloom, FONT, Harbour, LEVEL_CHROME, NIGHT, Reflection, THEME, colorsFor, openBloom, useBreathe, usePop } from '../blocks-ui';
import { copyKey, format, hueFor } from '../content';
import type { Lang } from '../content';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { AnswerFeedback } from './AnswerFeedback';
import { AULD_MS, playAuld } from './auld';
import { CAROL_TICK_MS } from './carol';
import type { Carol } from './carol';
import { COUNTDOWN_FROM, COUNT_BELLS, COUNT_GAP_MS, HERS, ONSET_GAP_MS, SHOT_TIMES, STILL_TIMES, makeRoom, mayLaunch, program, showWaterline, stillProgram, tapShot } from './firework-show';
import type { Shell } from './firework-show';
import type { AnswerFeedback as Feedback } from './hints';
import { Icon } from './icons';
import type { PlayActionParts } from './LevelScreen';
import { audioNow, ring, warmBells } from './sound';
import { AUTO_SPEECH } from './speech-policy';
import { PillButton, RoundButton } from './ui';
import { say, voice } from './voice';

// New Year's Eve after its rounds (PRD §3.6): the bridge up close with its ten
// lamps out, the child counting down from ten a tap at a time, then the whole
// island's fireworks to a tune, and hers wherever she taps the sky.
//
// Safe to look at (§3.7): a new firework never within ONSET_GAP_MS of another,
// hers and the show's counted together; each fades in; the sky never changes.

// Whether a tap on the sky sends one of hers up (PRD §9; Ted's call). false: only to look at.
export const TAP_SKY_LAUNCHES: boolean = true;

// The harbour comes closer (Harbour's own move), the lamps going out on the way.
export const CLOSER_MS = 700;
const LAMPS_OUT_AT_MS = 300;
// All ten lit, then a breath before the first note.
export const QUIET_MS = 600;
// The show's fireworks are built this long before they open, so the frame one
// opens in builds nothing.
const BUILD_AHEAD_MS = 650;
// On its way out: sinking and fading.
const GONE_MS = 600;
// "Tap here": once by itself, when nothing has been tapped for this long.
export const LAMP_HAND_AFTER_MS = 5000;
const HAND_TAP_MS = 520;
const HAND_SHOWN_MS = 4 * HAND_TAP_MS;
// The little light under a finger, whatever the tap does.
const GLINT_MS = 420;
const GLINTS_MAX = 5;

// Fades run with reduced motion too: cut short, a firework would flash on and off.
const KEEP = ReduceMotion.Never;

const LAMP_BUTTON = 88;
const LIP = 6;
const TALL = 740;
const ON_SCREEN = () => true;

export interface NewYearShowProps {
  readonly lang: Lang;
  // The eight fireworks, in the order they go up (firework-show showOf).
  readonly show: ReadonlyArray<Shell>;
  // The menu is open: the show and its tune wait, no tap counts.
  readonly paused: boolean;
  // + 1 each time help is asked for from the menu or Amber.
  readonly helpTick: number;
  // From the second round (the harbour comes closer), or straight in.
  readonly arrives: 'from-rounds' | 'at-once';
  // The host's own (SignHost): the way on, once the last firework is up.
  readonly actions: (parts: PlayActionParts) => ReactNode;
}

// One in the sky. The show's by its place in the programme, a tap's by where
// she tapped (shares of the sky), so turning the phone moves them along.
interface Shown {
  readonly id: number;
  readonly shell: Shell;
  readonly at: { readonly shot: number } | { readonly fx: number; readonly fy: number };
  readonly stays: boolean;
  readonly open: boolean;
  readonly leaving: boolean;
}

// The clock a firework and its light on the water both run on.
function useShown(open: boolean, leaving: boolean) {
  const at = useSharedValue(-1);
  const gone = useSharedValue(0);
  useEffect(() => {
    if (open) {
      openBloom(at);
    }
  }, [open, at]);
  useEffect(() => {
    if (leaving) {
      gone.set(withTiming(1, { duration: GONE_MS, reduceMotion: KEEP }));
    }
  }, [leaving, gone]);
  return { at, gone };
}

// Opening or leaving one builds nothing again: only its clock changes.
const Sparks = memo(Bloom);
const Light = memo(Reflection);

interface PlacedProps {
  readonly shell: Shell;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly open: boolean;
  readonly leaving: boolean;
}

const SkyBloom = memo(function SkyBloom({ shell, x, y, r, open, leaving }: PlacedProps) {
  const { at, gone } = useShown(open, leaving);
  return <Sparks rows={shell.rows} size={r} x={x} y={y} lite mine={shell.mine} at={at} gone={gone} testID={open && !leaving ? 'show-bloom' : 'show-bloom-off'} />;
});

const WaterLight = memo(function WaterLight({ shell, x, r, open, leaving, top }: PlacedProps & { readonly top: number }) {
  const { at, gone } = useShown(open, leaving);
  return <Light x={x} top={top} width={r * 1.2} color={colorsFor(hueFor(shell.rows[0]![0]!)).fill} at={at} gone={gone} />;
});

function Glint({ x, y }: { readonly x: number; readonly y: number }) {
  const o = useSharedValue(0);
  useEffect(() => {
    o.set(withSequence(KEEP, withTiming(0.9, { duration: 80, reduceMotion: KEEP }), withTiming(0, { duration: GLINT_MS - 80, reduceMotion: KEEP })));
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View pointerEvents="none" testID="glint" style={[styles.glint, { left: x - 6, top: y - 6 }, style]} />;
}

// A finger tapping twice, its tip at (x, y).
function Finger({ x, y }: { readonly x: number; readonly y: number }) {
  const reduced = useReducedMotion();
  const down = useSharedValue(0);
  useEffect(() => {
    if (!reduced) {
      down.set(withDelay(200, withRepeat(withSequence(withTiming(1, { duration: HAND_TAP_MS / 2 }), withTiming(0, { duration: HAND_TAP_MS / 2 })), 2, false)));
    }
  }, [reduced, down]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: 10 - 10 * down.get() }] }));
  return (
    <Animated.View pointerEvents="none" testID="show-hand" style={[{ position: 'absolute', left: x - 18, top: y }, style]}>
      <Text style={styles.finger}>👆</Text>
    </Animated.View>
  );
}

// The whole sky takes touches, each finger as it lands, and shows it a little
// light. Kept here, so a light redraws nothing else.
const SkyTouch = memo(function SkyTouch({ width, height, label, enabled, onSky }: { readonly width: number; readonly height: number; readonly label: string; readonly enabled: boolean; readonly onSky: (x: number, y: number) => void }) {
  const [glints, setGlints] = useState<ReadonlyArray<{ readonly id: number; readonly x: number; readonly y: number }>>([]);
  const [made, setMade] = useState(0);
  useEffect(() => {
    if (glints.length === 0) {
      return;
    }
    // The oldest goes; with taps faster than that, the timer starts over and the cap holds.
    const t = setTimeout(() => setGlints([]), GLINT_MS);
    return () => clearTimeout(t);
  }, [glints]);
  const onDown = (x: number, y: number) => {
    if (!enabled) {
      return;
    }
    setMade((n) => n + 1);
    setGlints((g) => [...g.slice(1 - GLINTS_MAX), { id: made, x, y }]);
    onSky(x, y);
  };
  const touch = Gesture.Manual()
    .onTouchesDown((e, m) => {
      'worklet';
      for (const t of e.changedTouches) {
        scheduleOnRN(onDown, t.x, t.y);
      }
      m.activate();
    })
    .onTouchesUp((e, m) => {
      'worklet';
      if (e.allTouches.every((t) => e.changedTouches.some((c) => c.id === t.id))) {
        m.end();
      }
    })
    .onTouchesCancelled((_e, m) => {
      'worklet';
      m.fail();
    });
  return (
    <GestureDetector gesture={touch}>
      <View style={{ position: 'absolute', left: 0, top: 0, width, height }} accessible accessibilityRole="button" accessibilityLabel={label} testID="show-sky">
        {glints.map((g) => (
          <Glint key={g.id} x={g.x} y={g.y} />
        ))}
      </View>
    </GestureDetector>
  );
});

function LampButton({ x, y, label, tick, onPress }: { readonly x: number; readonly y: number; readonly label: string; readonly tick: number; readonly onPress: () => void }) {
  const pop = usePop(tick, 1.08);
  return (
    <Animated.View entering={FadeIn.duration(220)} style={{ position: 'absolute', left: x - LAMP_BUTTON / 2, top: y - LAMP_BUTTON / 2 }}>
      <Animated.View style={pop}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID="lamp-button">
          {({ pressed }) => (
            <View style={[styles.lampButton, { boxShadow: `0 ${pressed ? 1 : LIP}px 0 ${THEME.amberDeep}, 0 0 0 7px rgba(255,211,107,0.28)`, transform: [{ translateY: pressed ? LIP - 1 : 0 }] }]}>
              <View style={styles.bulbGlow} />
              <View style={styles.bulb} />
              <View style={styles.bulbFoot} />
            </View>
          )}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const COUNT_CARD: Feedback = { tone: 'start', title: { key: copyKey('prompt.firework.count'), params: {} }, detail: { key: copyKey('firework.lamp'), params: {} } };

export function NewYearShow({ lang, show, paused, helpTick, arrives, actions }: NewYearShowProps) {
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const landscape = win.width > win.height;
  const compact = landscape || win.height < LEVEL_CHROME.compactBelow;
  const waterline = showWaterline(win);
  const shots = useMemo(() => (reduced ? stillProgram(win) : program(win)), [reduced, win]);
  const times = reduced ? STILL_TIMES : SHOT_TIMES;

  // 'count': ten to one. 'quiet': all lit. 'show': the fireworks, and after them.
  const [phase, setPhase] = useState<'count' | 'quiet' | 'show'>('count');
  const [left, setLeft] = useState<number>(COUNTDOWN_FROM);
  const leftNow = useRef<number>(COUNTDOWN_FROM);
  // The harbour up close; its lamps out; the button there to press.
  const [close, setClose] = useState(arrives === 'at-once');
  const [dark, setDark] = useState(arrives === 'at-once');
  const [ready, setReady] = useState(arrives === 'at-once');
  const [presses, setPresses] = useState(0);
  const [finale, setFinale] = useState(false);
  const [sky, setSky] = useState<ReadonlyArray<Shown>>([]);
  const skyNow = useRef<ReadonlyArray<Shown>>([]);
  const change = useCallback((to: ReadonlyArray<Shown>) => {
    skyNow.current = to;
    setSky(to);
  }, []);
  const [hand, setHand] = useState(0);
  const ids = useRef(0);

  // Once each, whatever the menu does; gone with the screen.
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  // The menu, the parents' area on top, the page out of sight: everything waits.
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const active = !paused && focused && visible;

  useEffect(() => warmBells(), []);

  // The lamps go out and the harbour comes close: as this opens, and again
  // before counting once more.
  const settle = useCallback(() => {
    later(LAMPS_OUT_AT_MS, () => setDark(true));
    later(CLOSER_MS, () => setReady(true));
  }, [later]);
  useEffect(() => {
    if (arrives === 'from-rounds') {
      later(0, () => setClose(true));
      settle();
    }
    // As it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The show's clock: when the last firework went up; how far in it is while it
  // waits, and when it would have begun while it runs; which one is next.
  const lastOnset = useRef(Number.NEGATIVE_INFINITY);
  const elapsed = useRef(0);
  const began = useRef(0);
  const nextShot = useRef(0);

  // ---------- the count ----------

  const pressedAt = useRef(Number.NEGATIVE_INFINITY);
  const onLamp = useCallback(() => {
    const now = Date.now();
    const n = leftNow.current;
    if (!active || !ready || n === 0 || now - pressedAt.current < COUNT_GAP_MS) {
      return;
    }
    pressedAt.current = now;
    leftNow.current = n - 1;
    ring(COUNT_BELLS[COUNTDOWN_FROM - n]!);
    if (AUTO_SPEECH.countNumbers) {
      say(lang, copyKey(`number.${n}`), {});
    }
    setHand(0);
    setPresses((p) => p + 1);
    setLeft(n - 1);
    if (n === 1) {
      setPhase('quiet');
    }
  }, [active, ready, lang]);

  useEffect(() => {
    if (phase !== 'quiet' || !active) {
      return;
    }
    const t = setTimeout(() => {
      elapsed.current = 0;
      nextShot.current = 0;
      setPhase('show');
    }, QUIET_MS);
    return () => clearTimeout(t);
  }, [phase, active]);

  const point = useCallback(() => {
    ids.current += 1;
    const tick = ids.current;
    setHand(tick);
    later(HAND_SHOWN_MS, () => setHand((h) => (h === tick ? 0 : h)));
  }, [later]);
  useEffect(() => {
    if (phase !== 'count' || !ready || !active || presses > 0) {
      return;
    }
    const t = setTimeout(point, LAMP_HAND_AFTER_MS);
    return () => clearTimeout(t);
  }, [phase, ready, active, presses, point]);

  const onAsk = useCallback(() => {
    say(lang, copyKey(phase === 'show' ? 'firework.sky' : 'prompt.firework.count'), {});
    if (phase !== 'quiet' && (phase !== 'show' || TAP_SKY_LAUNCHES)) {
      point();
    }
  }, [lang, phase, point]);
  const asked = useRef(helpTick);
  useEffect(() => {
    if (helpTick !== asked.current) {
      asked.current = helpTick;
      onAsk();
    }
  }, [helpTick, onAsk]);

  // ---------- the show ----------

  // Up it goes; the oldest makes room. Whoever calls has kept the gap.
  const open = useCallback(
    (one: Shown, instead: ReadonlyArray<number> | null = null) => {
      lastOnset.current = Date.now();
      const others = skyNow.current.filter((s) => s.id !== one.id);
      const go = instead ?? makeRoom(others.filter((s) => s.open && !s.leaving));
      change([...others.map((s) => (go.includes(s.id) ? { ...s, leaving: true } : s)), { ...one, open: true }]);
      if (go.length > 0) {
        later(GONE_MS + 100, () => change(skyNow.current.filter((s) => !go.includes(s.id))));
      }
    },
    [change, later],
  );

  useEffect(() => {
    if (phase !== 'show' || !active) {
      return;
    }
    const from = elapsed.current;
    began.current = Date.now() - from;
    const waits = new Set<ReturnType<typeof setTimeout>>();
    const at = (ms: number, fn: () => void) => {
      const t = setTimeout(() => {
        waits.delete(t);
        fn();
      }, Math.max(0, ms));
      waits.add(t);
    };
    // The tune keeps to the fireworks' clock. A phone puts the sound to sleep
    // when the page is left, or for a call, and it wakes a moment after the
    // page is back: until then no tune, and from there on it comes in where the
    // fireworks are, not where it was cut off.
    let tune: Carol | null = null;
    const listen = () => {
      const now = Date.now() - began.current;
      if (audioNow() === null) {
        tune?.cancel();
        tune = null;
      } else if (tune === null && now < AULD_MS) {
        tune = playAuld(now);
      }
      if (now < AULD_MS) {
        at(CAROL_TICK_MS, listen);
      }
    };
    listen();
    const last = times.length - 1;
    const build = (i: number): Shown => {
      const there = skyNow.current.find((s) => 'shot' in s.at && s.at.shot === i && !s.leaving);
      if (there !== undefined) {
        return there;
      }
      ids.current += 1;
      const one: Shown = { id: ids.current, shell: show[shots[i]!.shell]!, at: { shot: i }, stays: i === last, open: false, leaving: false };
      change([...skyNow.current, one]);
      return one;
    };
    const up = (i: number) => {
      // Timers that come late come together (a phone waking up): the gap holds all the same.
      const wait = lastOnset.current + ONSET_GAP_MS - Date.now();
      if (wait > 0) {
        at(wait, () => up(i));
        return;
      }
      nextShot.current = i + 1;
      open(build(i));
      if (i === last) {
        setFinale(true);
      }
    };
    times.forEach((ms, i) => {
      if (i >= nextShot.current) {
        at(ms - BUILD_AHEAD_MS - from, () => build(i));
        at(ms - from, () => up(i));
      }
    });
    return () => {
      elapsed.current = Date.now() - began.current;
      waits.forEach(clearTimeout);
      tune?.cancel();
    };
    // `shots` only for which firework is which: a turned phone must not start the tune again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, active, times, show, open, change]);

  const taps = useRef(0);
  const onSky = useCallback(
    (x: number, y: number) => {
      const now = Date.now();
      const next = times[nextShot.current];
      if (!TAP_SKY_LAUNCHES || nextShot.current === 0 || !mayLaunch(now, lastOnset.current, next === undefined ? null : began.current + next)) {
        return;
      }
      ids.current += 1;
      const id = ids.current;
      if (reduced) {
        // The still picture: her two take turns in the middle.
        const middle = skyNow.current.find((s) => s.stays && !s.leaving);
        if (middle !== undefined) {
          const other = show[HERS[taps.current % HERS.length]!]!;
          taps.current += 1;
          open({ ...middle, id, shell: other, open: true }, [middle.id]);
        }
        return;
      }
      const shell = show[HERS[taps.current % HERS.length]!]!;
      taps.current += 1;
      open({ id, shell, at: { fx: x / win.width, fy: y / waterline }, stays: false, open: true, leaving: false });
    },
    [times, reduced, show, open, win.width, waterline],
  );
  // From ten again: the sky clears, the lamps go out.
  const onAgain = useCallback(() => {
    voice.stop();
    const all = skyNow.current.map((s) => s.id);
    change(skyNow.current.map((s) => ({ ...s, leaving: true })));
    later(GONE_MS + 100, () => change(skyNow.current.filter((s) => !all.includes(s.id))));
    leftNow.current = COUNTDOWN_FROM;
    setLeft(COUNTDOWN_FROM);
    setPresses(0);
    setHand(0);
    setFinale(false);
    setDark(false);
    setReady(false);
    setPhase('count');
    settle();
  }, [change, later, settle]);

  // ---------- the picture ----------

  const breathe = useBreathe(finale && !paused);
  const pop = usePop(presses, 1.18);
  const faded = useSharedValue(0);
  const counting = phase === 'count' && ready;
  useEffect(() => {
    faded.set(withTiming(counting ? 1 : 0, { duration: 300, reduceMotion: KEEP }));
  }, [counting, faded]);
  const digit = useAnimatedStyle(() => ({ opacity: faded.get() }));

  const bridge = close ? Math.round(Math.min(0.6 * win.width, 1.15 * waterline)) : Math.min(0.66 * win.width, 330);
  const lamps = phase !== 'count' || !dark ? BRIDGE_LAMPS : COUNTDOWN_FROM - left;
  const cardTop = insets.top + (landscape ? 10 : 76);
  const digitTop = cardTop + LEVEL_CHROME.compact.feedback + 8;
  const digitRoom = Math.max(72, waterline - bridge * 0.29 - digitTop);
  const digitSize = Math.min(170, digitRoom * 0.86);
  const button = {
    x: landscape ? win.width - insets.right - 28 - LAMP_BUTTON / 2 : win.width / 2,
    y: Math.min((waterline + win.height) / 2, win.height - insets.bottom - 10 - LIP - LAMP_BUTTON / 2),
  };
  const placed = sky.map((s) => ({ ...s, place: 'shot' in s.at ? shots[s.at.shot]! : tapShot(win, { x: s.at.fx * win.width, y: s.at.fy * waterline }) }));
  const middle = sky.find((s) => s.stays && s.open && !s.leaving);
  // Beside the menu and Amber on a short phone, under them on a tall one; at
  // the left of her big one with the phone on its side.
  const big = shots[shots.length - 1]!;
  const wish = landscape
    ? { left: insets.left + 10, width: big.x - big.r * 1.3 - insets.left - 10, top: insets.top + 72, max: 34 }
    : win.height - insets.top >= TALL
      ? { left: 16, width: win.width - 32, top: insets.top + 72, max: 42 }
      : { left: 74, width: win.width - 148, top: insets.top + 12, max: 42 };
  const wishSize = Math.floor(Math.min(wish.max, wish.width / (lang === 'zh' ? 5.1 : 8.4)));
  const pill = <PillButton title={format(copyKey('firework.again'), lang)} onPress={onAgain} compact={compact} testID="show-again" />;
  const again = {
    pill,
    // Beside the island's own long label an upright phone has no room for the English words.
    round: lang === 'zh' || win.width >= 560 ? pill : <RoundButton label={<Icon name="again" size={26} />} accessibilityLabel={format(copyKey('firework.again'), lang)} onPress={onAgain} size={compact ? 44 : 48} testID="show-again" />,
  };

  return (
    <Animated.View entering={arrives === 'from-rounds' ? FadeIn.duration(300) : undefined} style={styles.root} testID="newyear-show">
      <Harbour width={win.width} height={win.height} waterline={waterline} bridge={bridge} lamps={lamps} opera={close}>
        {placed.map((s) => (
          <SkyBloom key={s.id} shell={s.shell} x={s.place.x} y={s.place.y} r={s.place.r} open={s.open} leaving={s.leaving} />
        ))}
      </Harbour>
      {placed.map((s) => (
        <WaterLight key={s.id} shell={s.shell} x={s.place.x} y={s.place.y} r={s.place.r} open={s.open} leaving={s.leaving} top={waterline} />
      ))}
      {phase === 'show' ? <SkyTouch width={win.width} height={waterline} label={format(copyKey('firework.sky'), lang)} enabled={active} onSky={onSky} /> : null}
      {phase !== 'show' ? (
        <Animated.View pointerEvents="none" style={[styles.digitBox, { top: digitTop, height: digitRoom }, digit]}>
          <Animated.View style={pop}>
            {/* The lamps still dark, always; the last one stays while it fades. */}
            <Text testID="show-number" style={[styles.digit, { fontSize: digitSize, lineHeight: digitSize * 1.12 }]}>{Math.max(1, left)}</Text>
          </Animated.View>
        </Animated.View>
      ) : null}
      {counting ? (
        <>
          <Animated.View entering={FadeIn.duration(220)} style={{ position: 'absolute', top: cardTop, left: insets.left + (landscape ? Math.max(68, win.width / 2 - 220) : 0), right: insets.right + (landscape ? Math.max(68, win.width / 2 - 220) : 0) }}>
            <AnswerFeedback feedback={COUNT_CARD} lang={lang} onReplay={onAsk} compact />
          </Animated.View>
          <LampButton x={button.x} y={button.y} label={format(copyKey('firework.lamp'), lang)} tick={presses} onPress={onLamp} />
        </>
      ) : null}
      {finale ? (
        <Animated.View entering={FadeIn.duration(500)} pointerEvents="none" style={{ position: 'absolute', left: wish.left, top: wish.top, width: wish.width, alignItems: 'center' }}>
          <Text testID="show-greeting" style={[styles.greeting, { fontSize: wishSize, lineHeight: wishSize * 1.2 }]}>{format(copyKey('newyear.greeting'), lang)}</Text>
          {middle?.shell.mine ? <Text testID="show-mine" style={styles.mine}>{format(copyKey('feedback.firework.mine'), lang)}</Text> : null}
        </Animated.View>
      ) : null}
      {finale ? (
        <Animated.View entering={FadeIn.duration(300)} pointerEvents="box-none" style={[styles.foot, { bottom: insets.bottom + (compact ? 14 : 20) }]} testID="show-foot">
          {actions({ solved: true, compact, landscape: false, breathe, again })}
        </Animated.View>
      ) : null}
      {hand > 0 && phase !== 'quiet' ? <Finger key={hand} x={phase === 'show' ? win.width * 0.3 : button.x + 14} y={phase === 'show' ? waterline * 0.55 : button.y + 6} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: NIGHT.sky0, overflow: 'hidden' },
  digitBox: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: FONT.display, color: NIGHT.lampHeart, textAlign: 'center', textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 5 }, textShadowRadius: 0 },
  lampButton: { width: LAMP_BUTTON, height: LAMP_BUTTON, borderRadius: LAMP_BUTTON / 2, backgroundColor: THEME.amber, borderWidth: 4, borderColor: THEME.white, alignItems: 'center' },
  bulbGlow: { position: 'absolute', left: 13, top: 8, width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.45)' },
  bulb: { position: 'absolute', left: 21, top: 16, width: 38, height: 38, borderRadius: 19, backgroundColor: NIGHT.lampHeart, borderWidth: 3, borderColor: THEME.amberDeep },
  bulbFoot: { position: 'absolute', left: 32, top: 53, width: 16, height: 10, borderRadius: 3, backgroundColor: THEME.inkSoft },
  finger: { fontSize: 38, lineHeight: 44 },
  glint: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: NIGHT.lampHeart },
  greeting: { fontFamily: FONT.display, color: NIGHT.lampHeart, textAlign: 'center', textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 },
  mine: { fontSize: 16, lineHeight: 22, fontFamily: FONT.body, color: NIGHT.star, textAlign: 'center' },
  foot: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
});
