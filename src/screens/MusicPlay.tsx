import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CancelStrike } from '../audio-i18n';
import { Confetti, FONT, Keyboard, MUSIC_CHROME, ScoreLine, THEME, colorsFor, keyboardGeometry, useBeat, useBreathe, useHop, useShake } from '../blocks-ui';
import type { KeyDownSource } from '../blocks-ui';
import { copyKey, format, hueFor } from '../content';
import type { Lang, Puzzle } from '../content';
import type { BenchState } from '../core';
import { START, finished as finishedState, glowOf, heard, isBlack, keyOfNote, press, resume, targetOf } from '../music-core';
import type { Key, MelodyNote, MelodySpec, MelodyState } from '../music-core';
import { isLandscape, tryLockLandscape } from '../web-shell/orientation';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import type { Line } from './hints';
import { AmberGuide } from './AmberGuide';
import { STAR_POP_AT_MS, bossOpeningOf } from './BossOpening';
import { Icon } from './icons';
import type { IconName } from './icons';
import type { PlayActionParts } from './LevelScreen';
import {
  BLACK_KEY_MISS,
  DEMO_AFTER_MS,
  DEMO_PRESS_MS,
  DEMO_SHOWN_MS,
  GLOW_AFTER_WRONG,
  HELP_STEP_MS,
  LISTEN_FIRST,
  LISTEN_GAIN,
  LISTEN_LEAD_MS,
  LISTEN_STEP_MS,
  LIT_MS,
  NUDGE_AFTER_MS,
  OPEN_LISTEN_LEAD_MS,
  PASS_BUTTONS,
  PASS_CARD_AFTER_MS,
  PASS_BUTTONS_AFTER_MS,
  PASS_PILLS_FROM,
  PASS_SOUND,
  PASS_SOUND_AFTER_MS,
  PHRASE_PAUSE_MS,
  PLAYBACK_GAIN,
  PLAYBACK_MIN_NOTES,
  PLAYBACK_STEP_MS,
  SCHEDULE_AHEAD_MS,
  SCORE_POP_AT_MS,
  SHORT_PHRASE_MS,
  STAR_RISE_MS,
  SYLLABLE_DELAY_MS,
  TUNE_PLAYBACK_AFTER_MS,
  captionKey,
  helpLine,
  judges,
  passLine,
  saysSyllable,
  spokenSyllable,
  syllableKey,
  titleOf,
} from './melody-hints';
import type { MelodyCaption } from './melody-hints';
import { useMusicSettings } from './music-settings';
import { audioNow, play, strike } from './sound';
import { TurnCard } from './TurnCard';
import { litFor, noteTimes, rhythmOf } from './tune-beats';
import { ParentGate, PillButton, RoundButton } from './ui';
import { say, voice } from './voice';

// Music Island's play (Phase 25a, PRD §4.1): a phrase of the score at the
// top, the piano below, the same eight keys on every stop. Amber plays the
// phrase first (each note's key going down, its digit hopping, its sung name
// a breath after its note); the child plays it back key by key. A right key
// moves the amber line on; a wrong white key only tilts the digit, and after
// GLOW_AFTER_WRONG the key to press lights; a black key sounds and is never
// judged. Every finger that lands on a key is judged, whatever else is held;
// a finger sliding onto a key only sounds it (MULTI_TOUCH, GLISSANDO; review
// B1). A phrase done is played back (three notes or more), a song in its own
// rhythm (tune-beats.ts); the last one done, Amber jumps, the whole tune is
// played back with the paper falling on its first note, the pass card slides
// down and its buttons follow (PASS_CARD_AFTER_MS, PASS_BUTTONS), then the
// success sound. A child who plays straight on is never made to wait: her key
// stops a phrase's playback and is the next phrase's first note, as on
// Christmas Island's bells. Amber's notes
// go on the audio clock (SCHEDULE_AHEAD_MS), their keys and digits on timers
// (Phase 25b). The parents' area sets what the keys say and when the sung
// names are said (music-settings.ts). Help: the bulb, three steps of
// its own, and a clock that starts when Amber's playing ends. Upright, the
// turn-the-phone card covers the piano in the same tree: every timer stops,
// and turning back plays the phrase again from the note the child is on; the
// menu, the parents' area (review S2) and the page out of sight (another tab,
// the app switcher, a locked phone; 25b review) pause it the same way. Its state
// lives here (useState); the stop's progress (finished, saved phrases) and
// the landscape lock (LevelScreen releases it, review I3) are the host's.

const MENU = {
  zh: { help: '帮助', close: '继续弹', restart: '重新开始', parent: '家长区', hold: '按住进入家长区', menu: '菜单', bulb: '帮帮我' },
  en: { help: 'Help', close: 'Keep playing', restart: 'Start over', parent: 'Parents', hold: 'Press and hold for the parents\' area', menu: 'Menu', bulb: 'Help me' },
} as const;

export interface MusicHost {
  // Finished before this visit (and not started again since): it opens on the
  // finished tune. The host remounts MusicPlay for every "play again".
  readonly finished: boolean;
  readonly boss: boolean;
  // The island's first stop: the "like this" hand comes with no nudge before it.
  readonly firstStop: boolean;
  // Phrases already played on a stop that saves them (progress `melody`).
  readonly phrasesDone: number;
  readonly onPhraseDone: (phrases: number) => void;
  // The last phrase is done: save the row of notes (the stop's material) as its work.
  readonly onSolved: (work: BenchState) => void;
  // "Play again": false keeps it as it is.
  readonly onReplay: () => boolean;
  readonly restartable: boolean;
  readonly next: () => Line;
  readonly actions: (parts: PlayActionParts) => ReactNode;
  readonly exit: { readonly title: string; readonly icon: IconName; readonly testID: string; readonly onPress: () => void };
}

type Phase = 'listen' | 'play' | 'playback' | 'done';

interface Flow {
  readonly m: MelodyState;
  readonly phase: Phase;
  // The phrase on the score (the one just done while it is played back).
  readonly view: number;
  // How many digits of the view are sung (grey), when that is not m.note.
  readonly sungAll: boolean;
  readonly caption: MelodyCaption | null;
  // The pass card is down (PASS_CARD_AFTER_MS into the tune's playback).
  readonly card: boolean;
  // The pass card's buttons are out (PASS_BUTTONS).
  readonly settled: boolean;
  // Bulb presses on this note (review S3: its own count, not help's level).
  readonly bulb: number;
}

// A note played back: its place on the score, and when it starts (ms).
interface PlayedNote {
  readonly d: MelodyNote;
  readonly phrase: number;
  readonly index: number;
  readonly at: number;
}

type Tick = { readonly index: number; readonly tick: number } | null;

// The static export renders the page as on screen.
const ON_SCREEN = () => true;

export function MusicPlay({ puzzle, lang, host }: { readonly puzzle: Puzzle; readonly lang: Lang; readonly host: MusicHost }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = isLandscape(win);
  const reduced = useReducedMotion();
  const text = MENU[lang];
  const melody = puzzle.melody!;
  const spec: MelodySpec = melody;
  const phrases = spec.phrases;
  const lastPhrase = phrases.length - 1;
  const title = titleOf(puzzle, lang);
  // The parents' area: what the keys say, when the sung names are said.
  const settings = useMusicSettings();
  const sayRule = settings.syllables;
  const syllables = useMemo(() => (settings.label === 'both' ? [1, 2, 3, 4, 5, 6, 7, 8].map((n) => format(syllableKey(n), lang)) : undefined), [settings.label, lang]);

  const [flow, setFlow] = useState<Flow>(() => {
    if (host.finished) {
      return { m: finishedState(spec), phase: 'done', view: lastPhrase, sungAll: true, caption: null, card: true, settled: true, bulb: 0 };
    }
    const m = melody.resume ? resume(spec, host.phrasesDone) : START;
    return { m, phase: 'listen', view: m.phrase, sungAll: false, caption: m.phrase > 0 ? 'resume' : 'task', card: false, settled: false, bulb: 0 };
  });
  const flowRef = useRef<Flow>(flow);
  const set = useCallback((next: Flow) => {
    flowRef.current = next;
    setFlow(next);
  }, []);
  const [hop, setHop] = useState<Tick>(null);
  const [tilt, setTilt] = useState<Tick>(null);
  const [drop, setDrop] = useState<Tick>(null);
  const [lit, setLit] = useState<Key | null>(null);
  const [demo, setDemo] = useState<{ readonly key: Key; readonly tick: number } | null>(null);
  // Amber: a shake of the head on a wrong key, a small nod on each note she
  // plays first, a jump when the tune is done (Phase 25b, PRD §6.3).
  const [shakes, setShakes] = useState(0);
  const [beats, setBeats] = useState(0);
  const [jumps, setJumps] = useState(0);
  const [celebration, setCelebration] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [starPops, setStarPops] = useState(0);
  const tick = useRef(0);
  const nextTick = useCallback(() => {
    tick.current += 1;
    return tick.current;
  }, []);

  // Two clocks: Amber's playing (listen first, playbacks, the next phrase)
  // and help's (the nudge, the hand). A judged key stops the first while
  // Amber plays first or plays a phrase back (not the whole tune at the end);
  // any touch starts the second again. A third list holds
  // what must happen whatever stops the clocks, and only leaving clears it: a
  // key Amber played coming back up, the hand going (review I2), the boss's
  // star (I1), the pass card's buttons.
  const flowTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Amber's notes already handed to the audio clock (SCHEDULE_AHEAD_MS): the
  // flow's clock takes back the ones not yet sounded when it stops.
  const flowNotes = useRef<CancelStrike[]>([]);
  const helpTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastingTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const laterFlow = useCallback((ms: number, fn: () => void) => {
    flowTimers.current.push(setTimeout(fn, ms));
  }, []);
  const laterHelp = useCallback((ms: number, fn: () => void) => {
    helpTimers.current.push(setTimeout(fn, ms));
  }, []);
  // Each takes itself off the list as it fires (25b review S9: a key coming
  // back up per note, hundreds over ★17 and a few hearings).
  const laterLasting = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      lastingTimers.current = lastingTimers.current.filter((t) => t !== id);
      fn();
    }, ms);
    lastingTimers.current.push(id);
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
  // Leaving: every timer. (The landscape lock is LevelScreen's: "play again"
  // remounts this, and must not give the lock and fullscreen back, review I3.)
  useEffect(
    () => () => {
      clearFlow();
      clearHelp();
      lastingTimers.current.forEach(clearTimeout);
      lastingTimers.current = [];
    },
    [clearFlow, clearHelp],
  );

  // When the last finger landed on a key (MULTI_TOUCH 'first-of-chord').
  const lastDown = useRef(Number.NEGATIVE_INFINITY);
  // The tune is done and its success sound has not rung yet (PASS_SOUND);
  // its paper has not fallen yet.
  const passPending = useRef(false);
  const paperPending = useRef(false);

  // A key Amber plays, as it sounds: the key down for a moment, its digit hopping.
  const show = useCallback(
    (d: MelodyNote, index: number | null, litMs: number = LIT_MS) => {
      const key = keyOfNote(d);
      setLit(key);
      laterLasting(litMs, () => setLit((k) => (k === key ? null : k)));
      if (index !== null) {
        setHop({ index, tick: nextTick() });
      }
    },
    [laterLasting, nextTick],
  );
  // A note of Amber's, `ms` from `clock` (audioNow() when the run began): on
  // the audio clock, handed over SCHEDULE_AHEAD_MS early so a late timer
  // cannot make it late, and taken back if the flow stops first; with no
  // running clock (none yet, native), struck on its timer. `then` (the key,
  // the digit, the name) on the flow's timer at `ms`.
  const note = useCallback(
    (d: MelodyNote, gain: number, ms: number, clock: number | null, then: () => void) => {
      const key = keyOfNote(d);
      // Due now: at once, not on a timer of 0.
      const at = (when: number, fn: () => void) => (when <= 0 ? fn() : laterFlow(when, fn));
      if (clock === null) {
        at(ms, () => {
          strike(key, gain);
          then();
        });
        return;
      }
      at(ms - SCHEDULE_AHEAD_MS, () => {
        flowNotes.current.push(strike(key, gain, clock + ms / 1000));
      });
      at(ms, then);
    },
    [laterFlow],
  );
  // A sung name, after its note, queued behind what is being said (the spoken
  // form: SPOKEN_SYLLABLES_EN).
  const saySyllable = useCallback((d: MelodyNote, interrupt: boolean) => voice.say(spokenSyllable(d, lang), lang, { interrupt }), [lang]);

  // The nudge (help 1): the key lights, the digit that is now drops towards it.
  const nudge = useCallback(() => {
    const f = flowRef.current;
    set({ ...f, m: { ...f.m, help: Math.max(1, f.m.help) } });
    setDrop({ index: f.m.note, tick: nextTick() });
  }, [set, nextTick]);
  // "Like this" (help 2): a hand comes down on the key, which sounds.
  const showHand = useCallback(() => {
    const f = flowRef.current;
    const target = targetOf(spec, f.m);
    if (target === null) {
      return;
    }
    set({ ...f, m: { ...f.m, help: Math.max(2, f.m.help) } });
    const key = keyOfNote(target);
    const tick = nextTick();
    setDemo({ key, tick });
    laterHelp(DEMO_PRESS_MS, () => {
      strike(key, LISTEN_GAIN);
      show(target, null);
    });
    laterLasting(DEMO_SHOWN_MS, () => setDemo((d) => (d !== null && d.tick === tick ? null : d)));
  }, [spec, set, nextTick, laterHelp, laterLasting, show]);
  // The help clock (PRD §4.3): from now, while the child is the one to play.
  const armHelp = useCallback(() => {
    clearHelp();
    if (flowRef.current.phase !== 'play') {
      return;
    }
    if (host.firstStop) {
      laterHelp(DEMO_AFTER_MS, showHand);
      return;
    }
    laterHelp(NUDGE_AFTER_MS, () => {
      nudge();
      laterHelp(DEMO_AFTER_MS, showHand);
    });
  }, [clearHelp, host.firstStop, laterHelp, showHand, nudge]);

  // Amber's playing is over (or was cut short): the child's turn, help's clock starts.
  const yourTurn = useCallback(() => {
    clearFlow();
    const f = flowRef.current;
    set({ ...f, m: heard(f.m), phase: 'play', view: f.m.phrase, sungAll: false });
    armHelp();
  }, [clearFlow, set, armHelp]);

  // Amber plays the phrase from `from` (listen first; help's slow third step),
  // starting `lead` ms from now.
  const listen = useCallback(
    (from: number, step: number, lead: number = LISTEN_LEAD_MS) => {
      clearFlow();
      clearHelp();
      const f = flowRef.current;
      const notes = phrases[f.m.phrase]!.slice(from) as ReadonlyArray<MelodyNote>;
      set({ ...f, phase: 'listen', view: f.m.phrase, sungAll: false });
      const clock = audioNow();
      notes.forEach((d, j) => {
        note(d, LISTEN_GAIN, lead + j * step, clock, () => {
          show(d, from + j);
          setBeats((n) => n + 1);
          if (saysSyllable('listen', sayRule)) {
            laterFlow(SYLLABLE_DELAY_MS, () => saySyllable(d, false));
          }
        });
      });
      laterFlow(lead + notes.length * step, yourTurn);
    },
    [clearFlow, clearHelp, phrases, set, laterFlow, note, show, sayRule, saySyllable, yourTurn],
  );
  // A phrase starts: listen first (LISTEN_FIRST), or straight to the child.
  // The stop's opening waits for its chime (OPEN_LISTEN_LEAD_MS).
  const startPhrase = useCallback(
    (lead: number = LISTEN_LEAD_MS) => {
      const f = flowRef.current;
      if (LISTEN_FIRST === 'phrase' || (LISTEN_FIRST === 'stop' && f.m.phrase === 0 && f.m.note === 0)) {
        listen(f.m.note, LISTEN_STEP_MS, lead);
        return;
      }
      yourTurn();
    },
    [listen, yourTurn],
  );

  // Notes played back one by one, each `at` its time (ms from the first, the
  // song's rhythm: tune-beats.ts), each digit hopping on its phrase; `first`
  // as the first one sounds; then `then` as the last one does, however long
  // that one is.
  const playBack = useCallback(
    (notes: ReadonlyArray<PlayedNote>, then: () => void, first?: () => void) => {
      const clock = audioNow();
      notes.forEach((n, i) => {
        note(n.d, PLAYBACK_GAIN, n.at, clock, () => {
          const f = flowRef.current;
          if (f.view !== n.phrase) {
            set({ ...f, view: n.phrase, sungAll: true });
          }
          show(n.d, n.index, litFor(i + 1 < notes.length ? notes[i + 1]!.at - n.at : null));
          if (i === 0) {
            first?.();
          }
        });
      });
      laterFlow(notes[notes.length - 1]?.at ?? 0, then);
    },
    [laterFlow, note, set, show],
  );
  const wholeTune = useMemo<ReadonlyArray<PlayedNote>>(() => {
    const times = noteTimes(rhythmOf(spec));
    return phrases.flatMap((p, phrase) => p.map((d, index) => ({ d: d as MelodyNote, phrase, index }))).map((n, i) => ({ ...n, at: times[i]! }));
  }, [spec, phrases]);
  // The pass card slides down, its buttons a moment later (PASS_BUTTONS).
  const showCard = useCallback(() => {
    if (flowRef.current.card) {
      return;
    }
    set({ ...flowRef.current, card: true });
    if (PASS_BUTTONS === 'at-once') {
      laterLasting(PASS_BUTTONS_AFTER_MS, () => set({ ...flowRef.current, settled: true }));
    }
  }, [set, laterLasting]);
  // The finished tune played back; with `pass` (the success sound has not
  // rung yet), the success sound after it; the way on, if not out already.
  // The first time, the paper falls with its first note and the card comes
  // down PASS_CARD_AFTER_MS later (Phase 25b).
  const playTune = useCallback(
    (pass: boolean) => {
      clearFlow();
      clearHelp();
      if (pass && PASS_SOUND === 'with-playback') {
        passPending.current = false;
        play(host.boss ? 'fanfare' : 'success');
      }
      playBack(
        wholeTune,
        () => {
          laterFlow(PASS_SOUND_AFTER_MS, () => {
            if (pass && PASS_SOUND === 'after-playback') {
              passPending.current = false;
              play(host.boss ? 'fanfare' : 'success');
            }
            const f = flowRef.current;
            set({ ...f, view: lastPhrase, sungAll: true, card: true, settled: true });
          });
        },
        () => {
          if (paperPending.current) {
            paperPending.current = false;
            setCelebration((n) => n + 1);
          }
          if (!flowRef.current.card) {
            laterLasting(PASS_CARD_AFTER_MS, showCard);
          }
        },
      );
    },
    [clearFlow, clearHelp, host.boss, playBack, wholeTune, laterFlow, laterLasting, showCard, set, lastPhrase],
  );

  // The next phrase slides in and is heard first.
  const nextPhrase = useCallback(() => {
    const f = flowRef.current;
    set({ ...f, view: f.m.phrase, sungAll: false, caption: null });
    startPhrase();
  }, [set, startPhrase]);

  // One key down (the Keyboard's onDown, any finger): it always sounds; it is
  // judged when a finger landed on it (`how`, review B1; `judges`).
  const onKeyDown = useCallback(
    (key: Key, how: KeyDownSource = 'down') => {
      strike(key);
      const at = Date.now();
      const since = at - lastDown.current;
      if (how === 'down') {
        lastDown.current = at;
      }
      const f = flowRef.current;
      if (!judges(how, since) || f.phase === 'done') {
        return;
      }
      // A black key sounds, and is nothing more: it does not stop Amber, nor help's clock.
      if (isBlack(key) && BLACK_KEY_MISS === 'ignore') {
        return;
      }
      // A second finger, or the last key once more, as a phrase ends is no try at the next one: it only sounds.
      if (f.phase === 'playback' && since < PHRASE_PAUSE_MS && press(spec, f.m, key, BLACK_KEY_MISS).event === 'miss') {
        return;
      }
      // The child's own key goes down: no hand, no key shown down by Amber (I2).
      setDemo(null);
      setLit(null);
      // Amber's playing, first or back, stops at her key: her turn, on the phrase that is now.
      const before = f.phase === 'play' ? f.m : heard(f.m);
      if (f.phase !== 'play') {
        clearFlow();
      }
      const r = press(spec, before, key, BLACK_KEY_MISS);
      const target = targetOf(spec, before);
      const base: Flow = { ...f, m: r.state, phase: 'play', view: before.phrase, sungAll: false, caption: f.phase === 'playback' ? null : f.caption };
      switch (r.event) {
        case 'ignored':
          set(base);
          armHelp();
          return;
        case 'miss':
          set({ ...base, caption: base.caption === 'resume' ? 'task' : base.caption });
          setTilt({ index: before.note, tick: nextTick() });
          setShakes((n) => n + 1);
          armHelp();
          return;
        case 'hit':
          set({ ...base, caption: base.caption === 'resume' ? null : base.caption, bulb: 0 });
          setHop({ index: before.note, tick: nextTick() });
          if (target !== null && saysSyllable(spec.cue === 'glow' ? 'glow-hit' : 'digit-hit', sayRule)) {
            laterFlow(SYLLABLE_DELAY_MS, () => saySyllable(target, false));
          }
          armHelp();
          return;
        case 'phrase-done':
        case 'done': {
          clearHelp();
          setHop({ index: before.note, tick: nextTick() });
          if (target !== null && saysSyllable(spec.cue === 'glow' ? 'glow-hit' : 'digit-hit', sayRule)) {
            laterFlow(SYLLABLE_DELAY_MS, () => saySyllable(target, false));
          }
          const done = phrases[before.phrase]!;
          if (r.event === 'done') {
            set({ ...base, phase: 'done', view: lastPhrase, sungAll: true, caption: null, card: false, settled: false, bulb: 0 });
            host.onSolved(puzzle.initial);
            setJumps((n) => n + 1);
            passPending.current = true;
            paperPending.current = true;
            laterFlow(TUNE_PLAYBACK_AFTER_MS, () => playTune(true));
            return;
          }
          if (melody.resume) {
            host.onPhraseDone(r.state.phrase);
          }
          const long = done.length >= PLAYBACK_MIN_NOTES;
          set({ ...base, phase: 'playback', sungAll: true, caption: long ? 'phrase' : null, bulb: 0 });
          if (long) {
            const line = wholeTune.filter((n) => n.phrase === before.phrase);
            laterFlow(PHRASE_PAUSE_MS, () =>
              playBack(
                line.map((n) => ({ ...n, at: n.at - line[0]!.at })),
                () => laterFlow(PLAYBACK_STEP_MS, nextPhrase),
              ),
            );
          } else {
            laterFlow(SHORT_PHRASE_MS, nextPhrase);
          }
          return;
        }
      }
    },
    [spec, set, clearFlow, clearHelp, armHelp, nextTick, laterFlow, sayRule, saySyllable, phrases, lastPhrase, host, puzzle.initial, playTune, melody.resume, playBack, wholeTune, nextPhrase],
  );
  const onKeyUp = useCallback(() => undefined, []);

  // The finished tune once more (hear it again, the bulb); the success sound
  // still with it if a stop or a turn cut it off.
  const hearAgain = useCallback(() => playTune(passPending.current), [playTune]);

  // The bulb: three steps (PRD §4.3), counted on their own (review S3,
  // decided: the first press is always step 1, whatever help came by itself);
  // on the finished tune, the tune again.
  const onHelp = useCallback(() => {
    const f = flowRef.current;
    if (f.phase === 'done') {
      if (f.settled) {
        hearAgain();
      }
      return;
    }
    if (f.phase === 'playback') {
      return;
    }
    const target = targetOf(spec, f.m);
    if (target === null) {
      return;
    }
    clearFlow();
    clearHelp();
    const step = Math.min(3, f.bulb + 1);
    // The key lights from step 1 on (glowOf), as it would after the nudge.
    const m = { ...heard(f.m), help: Math.max(f.m.help, step) };
    set({ ...f, m, phase: 'play', bulb: step });
    const line = helpLine(step, target, lang);
    if (step > 1 || saysSyllable('help', sayRule)) {
      say(lang, line.key, line.params);
    }
    if (step === 1) {
      setDrop({ index: f.m.note, tick: nextTick() });
      armHelp();
    } else if (step === 2) {
      showHand();
      laterHelp(DEMO_SHOWN_MS + 10, armHelp);
    } else {
      listen(0, HELP_STEP_MS);
    }
  }, [spec, hearAgain, clearFlow, clearHelp, set, lang, sayRule, nextTick, armHelp, showHand, laterHelp, listen]);

  // A digit on the score: its note, a hop, its sung name. Not help; a touch.
  const onTapDigit = useCallback(
    (index: number) => {
      const f = flowRef.current;
      const d = phrases[f.view]?.[index];
      if (d === undefined) {
        return;
      }
      strike(keyOfNote(d as MelodyNote));
      setHop({ index, tick: nextTick() });
      if (saysSyllable('tap', sayRule)) {
        saySyllable(d as MelodyNote, true);
      }
      if (f.phase === 'play') {
        armHelp();
      }
    },
    [phrases, nextTick, sayRule, saySyllable, armHelp],
  );
  const caption = flow.phase === 'done' ? null : flow.caption;
  const onTapCaption = useCallback(() => {
    if (caption !== null) {
      say(lang, captionKey(puzzle, caption), {});
    }
  }, [caption, lang, puzzle]);

  // The phone upright, the menu open, the parents' area on top (review S2),
  // the page out of sight (25b review): everything waits (the card covers the
  // piano, in the same tree); back: the phrase again from the note the child
  // is on, or on to the next one after a phrase's playback (or the help asked
  // for from the menu); a finished tune cut off shows it whole (S4). The first
  // turn to landscape opens the stop: the chime (a boss's entrance), the
  // score popping in with the chime (SCORE_POP_AT_MS), a boss's star first
  // ('score', bossOpeningOf), Amber leaning in as it pops, then the first phrase.
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const active = landscape && !menuOpen && focused && visible;
  const helpOnReturn = useRef(false);
  const opened = useRef(host.finished);
  const [looks, setLooks] = useState(0);
  const starFirst = bossOpeningOf(puzzle, { boss: host.boss, entrance: false }) === 'score';
  const popAt = starFirst ? STAR_POP_AT_MS + STAR_RISE_MS : SCORE_POP_AT_MS;
  useEffect(() => {
    if (!active) {
      return;
    }
    const t = setTimeout(() => {
      const f = flowRef.current;
      if (!opened.current) {
        opened.current = true;
        play(host.boss ? 'boss-arrive' : 'arrive');
        play('look');
        setLooks((n) => n + 1);
        if (starFirst) {
          // Its own clock: the listen-first starting now must not cancel it (review I1).
          laterLasting(STAR_POP_AT_MS, () => setStarPops((n) => n + 1));
        }
        startPhrase(OPEN_LISTEN_LEAD_MS);
        return;
      }
      if (helpOnReturn.current) {
        helpOnReturn.current = false;
        onHelp();
        return;
      }
      if (f.phase === 'done') {
        // Its playback cut off, perhaps mid-tune (25b review S4): the tune
        // shows whole, the last phrase, every dot done, under the card.
        if (!f.settled || !f.card || f.view !== lastPhrase || !f.sungAll) {
          set({ ...f, view: lastPhrase, sungAll: true, card: true, settled: true });
        }
        return;
      }
      if (f.phase === 'playback') {
        nextPhrase();
        return;
      }
      startPhrase();
    }, 0);
    return () => {
      clearTimeout(t);
      clearFlow();
      clearHelp();
    };
  }, [active, host.boss, starFirst, laterLasting, startPhrase, nextPhrase, onHelp, set, clearFlow, clearHelp, lastPhrase]);

  // The keys' box, for the hand.
  const [keysBox, setKeysBox] = useState<{ readonly width: number; readonly height: number } | null>(null);
  const onKeyboardLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setKeysBox((b) => (b !== null && b.width === width && b.height === height ? b : { width, height }));
  }, []);
  const geo = useMemo(() => (keysBox === null ? null : keyboardGeometry(keysBox.width, Math.max(0, keysBox.height - MUSIC_CHROME.lid - MUSIC_CHROME.felt))), [keysBox]);

  const onReplay = useCallback(() => {
    if (host.onReplay()) {
      voice.stop();
    }
  }, [host]);

  const done = flow.phase === 'done';
  const settled = done && flow.settled;
  const glowNote = glowOf(spec, flow.m, GLOW_AFTER_WRONG);
  const glow = landscape && flow.phase === 'play' && glowNote !== null ? keyOfNote(glowNote) : null;
  const litKeys = useMemo(() => new Set<Key>(landscape && lit !== null ? [lit] : []), [landscape, lit]);
  const viewDigits = phrases[flow.view] ?? [];
  const now = done || flow.sungAll ? null : flow.view === flow.m.phrase ? flow.m.note : null;
  const sung = done || flow.sungAll ? viewDigits.length : flow.view < flow.m.phrase ? viewDigits.length : flow.m.note;
  const phrasesDone = done ? phrases.length : flow.m.phrase;
  const captionText = caption === null ? null : format(captionKey(puzzle, caption), lang);
  const breathe = useBreathe(settled);
  const bar = win.height < MUSIC_CHROME.shortBelow ? MUSIC_CHROME.topBar.short : MUSIC_CHROME.topBar.regular;
  const pills = win.width >= PASS_PILLS_FROM;
  const again = {
    round: <RoundButton label={<Icon name="again" size={22} />} accessibilityLabel={format(copyKey('button.playAgain'), lang)} onPress={onReplay} size={44} testID="again" />,
    main: <RoundButton label={<Icon name="again" size={26} />} tone="accent" accessibilityLabel={format(copyKey('button.playAgain'), lang)} onPress={onReplay} size={50} testID="again" />,
  };
  const listenAgain = pills ? (
    <PillButton title={format(copyKey('button.listenAgain'), lang)} icon="speaker" onPress={hearAgain} compact testID="listen-again" />
  ) : (
    <RoundButton label={<Icon name="speaker" size={22} />} accessibilityLabel={format(copyKey('button.listenAgain'), lang)} onPress={hearAgain} size={42} testID="listen-again" />
  );
  // The host's buttons (play again, the way on) once the pass card's buttons are out (PASS_BUTTONS).
  const parts = settled ? host.actions({ solved: true, compact: true, landscape: !pills, breathe, again }) : null;
  const buttonsRight = insets.right + 12 + 42 + 10 + 42 + 10;
  const passTitle = passLine(puzzle, lang);
  const confettiColors = [colorsFor(hueFor(1)).fill, colorsFor(hueFor(3)).fill, colorsFor(hueFor(5)).fill, THEME.amber, THEME.white];

  return (
    <View style={styles.root} testID="music-play">
      {/* Upright, the card covers this; nothing here is unmounted. */}
      <View style={[styles.fill, landscape ? null : styles.hidden]} pointerEvents={landscape ? 'box-none' : 'none'} testID="music-page">
        <View style={[styles.bar, { height: bar + insets.top, paddingTop: insets.top, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]} testID="music-bar">
          <MusicAmber size={bar - 30} lean={{ tick: looks, dx: 6, dy: 0, delay: popAt }} shake={shakes} beat={beats} jump={jumps} />
          <View style={styles.score}>
            <ScoreLine
              digits={viewDigits}
              phrase={flow.view}
              phrases={phrases.length}
              phrasesDone={phrasesDone}
              now={now}
              sung={sung}
              title={title}
              boss={host.boss}
              starPops={starPops}
              entrance={looks}
              entranceDelay={popAt}
              entranceAhead={!host.finished && looks === 0}
              hop={hop}
              tilt={tilt}
              drop={drop}
              caption={captionText}
              onTapDigit={onTapDigit}
              onTapCaption={onTapCaption}
              reducedMotion={reduced}
            />
          </View>
          <View style={styles.buttons}>
            <RoundButton label={<Icon name="bulb" size={22} />} size={42} accessibilityLabel={text.bulb} testID="music-help" onPress={onHelp} />
            <RoundButton label={<Icon name="menu" size={22} />} size={42} accessibilityLabel={text.menu} testID="menu" onPress={() => setMenuOpen(true)} />
          </View>
        </View>
        <View style={[styles.keyboard, { paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: insets.bottom }]}>
          <View style={styles.fill} onLayout={onKeyboardLayout}>
            <Keyboard glow={glow} lit={litKeys} label={settings.label} syllables={syllables} onDown={onKeyDown} onUp={onKeyUp} reducedMotion={reduced} bottomInset={insets.bottom} />
            {demo !== null && geo !== null && landscape ? <PianoHand key={demo.tick} geo={geo} k={demo.key} reducedMotion={reduced} /> : null}
          </View>
        </View>
        <View pointerEvents="none" style={styles.confetti}>
          {/* Upright the page is not drawn: no second burst on turning back (review S10). */}
          <Confetti tick={celebration} x={win.width / 2} y={bar / 2} colors={confettiColors} count={host.boss ? 36 : 18} duration={host.boss ? 1300 : 1000} />
        </View>
        {done && flow.card ? (
          <Animated.View entering={reduced ? undefined : SlideInUp.duration(260)} style={[styles.pass, { top: insets.top + 6, left: insets.left + 12 + (bar - 30) + 8, right: buttonsRight }]} testID="pass-card">
            <View style={styles.tick}>
              <Text style={styles.tickText}>✓</Text>
            </View>
            <View style={styles.passText}>
              {/* Never cut short (PRD §6.1): the title wraps, the card grows. */}
              <Text style={[styles.passTitle, pills ? null : styles.passTitleNarrow]} testID="pass-title">
                {passTitle}
              </Text>
              <Text style={styles.passSub}>
                {format(copyKey('feedback.melody.pass.sub'), lang)}
              </Text>
            </View>
            {settled ? (
              <Animated.View entering={reduced ? undefined : FadeInDown.duration(220)} style={styles.passButtons}>
                {listenAgain}
                {parts}
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}
      </View>
      {landscape ? null : <TurnCard lang={lang} onMap={host.exit.onPress} onTouch={() => void tryLockLandscape()} reducedMotion={reduced} />}
      {menuOpen && landscape ? (
        <Animated.View entering={FadeIn.duration(140)} style={[styles.overlay, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} accessibilityLabel={text.close} testID="menu-backdrop" />
          <View style={styles.menuCard} testID="menu-card">
            <ScrollView contentContainerStyle={styles.menuItems} bounces={false}>
              {[
                <PillButton key="close" title={text.close} icon="play" tone="accent" compact onPress={() => setMenuOpen(false)} testID="menu-close" />,
                <PillButton key="help" title={text.help} icon="bulb" compact onPress={() => { helpOnReturn.current = true; setMenuOpen(false); }} testID="menu-help" />,
                host.restartable ? <PillButton key="restart" title={text.restart} icon="again" compact onPress={() => { setMenuOpen(false); onReplay(); }} testID="menu-restart" /> : null,
                <PillButton key="exit" title={host.exit.title} icon={host.exit.icon} compact onPress={() => { setMenuOpen(false); host.exit.onPress(); }} testID={host.exit.testID} />,
              ]
                .filter((item) => item !== null)
                .map((item) => (
                  <View key={item.key} style={styles.menuItem}>
                    {item}
                  </View>
                ))}
              <View style={styles.menuGate}>
                <ParentGate
                  size={44}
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

// Amber on Music Island (Phase 25b, PRD §4.1 #2, #5, §6.3): she leans in
// towards the score as it pops in and nods at it (AmberGuide's lean), shakes
// her head on a wrong key, nods lightly on each note she plays first and jumps
// once when the tune is done. With reduced motion she keeps still (every
// hook here does nothing then, her float included).
function MusicAmber({ size, lean, shake, beat, jump }: { readonly size: number; readonly lean: { readonly tick: number; readonly dx: number; readonly dy: number; readonly delay: number }; readonly shake: number; readonly beat: number; readonly jump: number }) {
  const shaking = useShake(shake);
  const beating = useBeat(beat);
  const jumping = useHop(jump, 0);
  return (
    <Animated.View style={jumping} testID={`music-amber-${shake}-${beat}-${jump}`}>
      <Animated.View style={shaking}>
        <Animated.View style={beating}>
          <AmberGuide size={size} cue={null} lean={lean} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

// "Like this" on the piano: a finger comes down on the key's lower half,
// presses (the key sounds: the host strikes it), lifts and goes.
function PianoHand({ geo, k, reducedMotion }: { readonly geo: ReturnType<typeof keyboardGeometry>; readonly k: Key; readonly reducedMotion: boolean }) {
  const rect = [...geo.whites, ...geo.blacks].find((r) => r.key === k);
  const y = useSharedValue(reducedMotion ? 0 : -24);
  const o = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (reducedMotion) {
      return;
    }
    o.set(withSequence(withTiming(1, { duration: 200 }), withDelay(DEMO_SHOWN_MS - 500, withTiming(0, { duration: 250 }))));
    y.set(withSequence(withTiming(0, { duration: DEMO_PRESS_MS - 100 }), withTiming(10, { duration: 100 }), withDelay(250, withTiming(-10, { duration: 250 }))));
  }, [reducedMotion, o, y]);
  const style = useAnimatedStyle(() => ({ opacity: o.get(), transform: [{ translateY: y.get() }] }));
  if (rect === undefined) {
    return null;
  }
  const size = Math.min(56, rect.width * 0.8);
  return (
    <Animated.View pointerEvents="none" testID="piano-hand" style={[styles.hand, { left: rect.x + rect.width / 2 - size / 2, top: MUSIC_CHROME.lid + MUSIC_CHROME.felt + rect.height * (rect.black ? 0.35 : 0.5), width: size, height: size }, style]}>
      <Text style={{ fontSize: size * 0.8, lineHeight: size }}>☝️</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.sky },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  score: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', gap: 10 },
  keyboard: { flex: 1 },
  confetti: { position: 'absolute', left: 0, right: 0, top: 0, height: 1 },
  hand: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  pass: { position: 'absolute', minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: THEME.board, borderRadius: 20, borderWidth: 2, borderColor: THEME.leafDeep, boxShadow: '0 4px 0 rgba(43,54,69,0.18)' },
  tick: { width: 30, height: 30, borderRadius: 15, backgroundColor: THEME.leafDeep, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontSize: 19, lineHeight: 23, color: THEME.white, fontFamily: FONT.display },
  passText: { flex: 1, minWidth: 140 },
  passTitle: { fontSize: 18, lineHeight: 22, fontFamily: FONT.display, color: THEME.ink },
  passTitleNarrow: { fontSize: 16, lineHeight: 20 },
  passSub: { fontSize: 13, lineHeight: 17, fontFamily: FONT.body, color: THEME.inkSoft },
  passButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(43,54,69,0.38)', alignItems: 'center', justifyContent: 'center' },
  menuCard: { backgroundColor: THEME.board, borderRadius: 28, maxWidth: '100%', maxHeight: '100%', borderWidth: 2, borderColor: THEME.sandDeep, overflow: 'hidden' },
  menuItems: { padding: 14, gap: 10, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 600 },
  menuItem: { width: 176 },
  menuGate: { width: '100%', alignItems: 'center' },
});
