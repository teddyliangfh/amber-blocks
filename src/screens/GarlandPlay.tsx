import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CancelStrike } from '../audio-i18n';
import { Confetti, FLY_MS, FONT, GARLAND_DEMO_MS, GarlandStage, LEVEL_CHROME, ROUND_IN_MS, STAR_FLY_MS, STAR_SIZE, SUCK_MS, SWEEP_AT_MS, SWEEP_STEP_MS, THEME, WRONG_HANGS_MS, WRONG_HOME_MS, boxHomes, colorsFor, garlandGeometry, lampRect, seatsOf, socketFor, useBreathe, usePop } from '../blocks-ui';
import type { CloudSize, GarlandStageProps, HungLight, SeatTick } from '../blocks-ui';
import { format, garlandWork, hueFor, picturedGarland } from '../content';
import type { GarlandRound, Lang, Puzzle } from '../content';
import type { BenchState } from '../core';
import type { MelodyNote } from '../music-core';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { AmberGuide } from './AmberGuide';
import { AnswerFeedback } from './AnswerFeedback';
import { STAR_POP_AT_MS } from './BossOpening';
import { SkyCloud, TargetCloud } from './Cloud';
import { GARLAND_SONG, autoHelp, cloudColumns, garlandHelp, garlandRightCard, garlandStartCard, garlandTask, garlandWrongCard, gapSong, nextGap, openingSong, repeatingUnit, songOf, wholeSong } from './garland-hints';
import type { CloudColumn, HelpStep, Song, SongNote } from './garland-hints';
import { singLights } from './garland-song';
import type { AnswerFeedback as Feedback } from './hints';
import { Icon } from './icons';
import type { SignHost } from './SignPlay';
import { audioNow, play, ring, warmBells } from './sound';
import { AUTO_SPEECH } from './speech-policy';
import { AgainMain, ParentGate, PillButton, RoundButton } from './ui';
import { say, voice } from './voice';

// Christmas Island's lights (docs/christmas-island-prd.md §3): a string that
// repeats, some sockets empty. The lights sing one by one; the child hangs the
// missing one, by dragging it or tapping it. The right one comes on, sings and
// sets the wire swinging; another stays dark, shakes its head and floats back
// to the box, and the string sings the part before the gap once more. A full
// string sings itself through and is the round's reward. The last one finishes
// the stop (saved at once, the way on out at once); the big tree still waits
// for its star. One stop is the child's own string: anything goes, and it
// stays hers to change. Rounds are the visit's, not saved (as Compare Island's).

const MENU = {
  zh: { help: '帮助', close: '继续', again: '再玩一次', restart: '重新挑战', parent: '家长区', hold: '按住进入家长区', menu: '菜单', star: '星星', note: '听一遍', bulb: (n: number) => `${n} 号灯`, empty: (i: number) => `第 ${i} 个灯座，空的`, hung: (i: number, n: number) => `第 ${i} 个灯座，${n} 号灯` },
  en: { help: 'Help', close: 'Keep playing', again: 'Play again', restart: 'Start over', parent: 'Parents', hold: 'Press and hold for the parents\' area', menu: 'Menu', star: 'Star', note: 'Listen', bulb: (n: number) => `Light ${n}`, empty: (i: number) => `Socket ${i}, empty`, hung: (i: number, n: number) => `Socket ${i}, light ${n}` },
} as const;

// The opening: the first round's song starts once the stop's own chime is
// over; the next rounds' once their string is in.
export const OPEN_SING_MS = 900;
export const ROUND_SING_MS = ROUND_IN_MS + 220;
// A right light seated, the ring goes to the next empty socket (0.42 s after
// she let go, PRD §3.1 step 3).
export const RING_MOVES_MS = 300;
// The same light tapped again this soon is a double tap, not a second light.
// Another light flies at once: she taps fast, and a tap that does nothing feels broken.
export const TAP_AGAIN_MS = 350;
// A wrong light seated, then the string sings the part before the gap again.
export const LISTEN_AGAIN_MS = 780;
// The last light seated, then the whole string sings; its song over, the next
// round comes this long after. From SING_MS on a touch goes on at once.
export const FULL_SING_MS = 300;
export const NEXT_ROUND_MS = 300;
// A wreath or the tree keeps its place: its lights go out, then new ones hang.
export const REHANG_MS = 180;
// The "like this" hand, once a visit on its first round: soon on the island's
// first stop, where hanging a light is new, later on the others.
export const HAND_AFTER_MS = { firstStop: 3000, later: 5000 } as const;
const FIRST_GARLAND_STOP = 'ch8-n1';
// The star waits this long after the song, then goes up by itself (PRD §3.5).
export const STAR_ALONE_MS = 4000;
// Up there: the light has run down (a light every SWEEP_STEP_MS), the window
// warms and it snows; then the lights breathe.
export const TREE_WARM_MS = SWEEP_AT_MS + 15 * SWEEP_STEP_MS;
export const TREE_BREATHES_MS = TREE_WARM_MS + 400;
// Her own string changed after it was finished sings again once she lets it be.
export const FREE_SING_MS = 800;
// Between its two times through.
export const FREE_TWICE_GAP_MS = 400;
// The note button (sing what hangs so far) comes with this many lights.
export const NOTE_FROM = 2;
// Help she asked for says its line first, then sings: about as long as each line takes to say.
export const HELP_SAID_MS: Readonly<Record<HelpStep, number>> = { 1: 1700, 2: 2600, 3: 0 };
// How loud one light by itself is (a whole string: garland-song.ts SONG_GAIN).
const LIGHT_GAIN = 0.75;

export interface GarlandHost extends SignHost {
  // Amber wears her Santa hat (Christmas Island).
  readonly hat: boolean;
  // The free stop's string as she left it; null on the other stops.
  readonly work: BenchState | null;
}

type Lights = GarlandStageProps['lights'];

interface Play {
  readonly round: number;
  readonly lights: Lights;
  // The socket that is up; null once all are filled.
  readonly current: number | null;
  readonly wrong: GarlandStageProps['wrong'];
  // The last light that did not come on this round, for the card; null: none.
  readonly dark: number | null;
  readonly misses: Readonly<Record<number, number>>;
  // The step of help the card shows (0: none).
  readonly help: 0 | HelpStep;
  // 'full': every socket filled, the string sings, the next round to come.
  readonly phase: 'play' | 'full' | 'done';
}

const numbersOf = (lights: Lights) => lights.map((l) => l?.n ?? null);
const allLit = (lights: Lights): Lights => lights.map((l) => (l === null || l.lit ? l : { ...l, lit: true }));

// The lights a round opens with, still dark: its song lights them one by one.
function freshRound(rounds: ReadonlyArray<GarlandRound>, round: number): Play {
  const r = rounds[round]!;
  const lights = Array.from({ length: r.length }, (_, i): HungLight | null => (r.gaps.includes(i) ? null : { key: `${round}-${i}`, n: r.answer[i]!, lit: false, from: null }));
  return { round, lights, current: nextGap(numbersOf(lights)), wrong: null, dark: null, misses: {}, help: 0, phase: 'play' };
}

// A finished stop: the last string, all lit (the free stop's as she hung it).
function finishedRound(rounds: ReadonlyArray<GarlandRound>, bulbs: ReadonlyArray<number>): Play {
  const round = rounds.length - 1;
  return { round, lights: bulbs.map((n, i) => ({ key: `${round}-${i}`, n, lit: true, from: null })), current: null, wrong: null, dark: null, misses: {}, help: 0, phase: 'done' };
}

const ON_SCREEN = () => true;
const NONE: ReadonlyArray<number> = [];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function GarlandPlay({ puzzle, lang, host }: { readonly puzzle: Puzzle; readonly lang: Lang; readonly host: GarlandHost }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduced = useReducedMotion();
  const landscape = win.width > win.height;
  const compact = !landscape && win.height < LEVEL_CHROME.compactBelow;
  const text = MENU[lang];
  const { scene, rounds, free } = puzzle.garland!;
  const last = rounds.length - 1;
  // The big tree ends with its star.
  const crown = scene === 'tree';

  const [reopened] = useState(host.finished);
  const [state, setState] = useState<Play>(() => {
    const saved = host.finished && free && host.work !== null ? picturedGarland(host.work)?.map((b) => b.n) : undefined;
    return host.finished && (!free || saved !== undefined) ? finishedRound(rounds, saved ?? rounds[last]!.answer) : freshRound(rounds, 0);
  });
  const stateRef = useRef<Play>(state);
  const set = useCallback((next: Play) => {
    stateRef.current = next;
    setState(next);
  }, []);
  // The way on is out and the picture saved: on the free stop it stays so while she changes lights.
  const [passed, setPassed] = useState(reopened);
  const [ringOn, setRingOn] = useState(reopened);
  // The empty socket whose silent beat is going by.
  const [flash, setFlash] = useState<number | null>(null);
  const [singing, setSinging] = useState<SeatTick | null>(null);
  const [beat, setBeat] = useState<SeatTick | null>(null);
  const [jolt, setJolt] = useState<SeatTick | null>(null);
  const [ribbons, setRibbons] = useState<ReadonlyArray<number>>(() => (reopened && !free ? range(Math.ceil(rounds[last]!.length / rounds[last]!.unit.length)) : NONE));
  const [uses, setUses] = useState<Readonly<Record<number, number>>>({});
  const [bulbHop, setBulbHop] = useState<{ readonly n: number; readonly tick: number } | null>(null);
  const [demo, setDemo] = useState<GarlandStageProps['demo']>(null);
  const [star, setStar] = useState<GarlandStageProps['star']>(reopened && crown ? { at: 'top', from: null } : null);
  const starRef = useRef(star);
  const placeStar = useCallback((next: GarlandStageProps['star']) => {
    starRef.current = next;
    setStar(next);
  }, []);
  // How far the tree's own ending has come: the light runs down, it snows, the lights breathe.
  const [sweep, setSweep] = useState(0);
  const [warm, setWarm] = useState(reopened && crown);
  const [breathing, setBreathing] = useState(reopened && crown);
  const [stripTick, setStripTick] = useState(0);
  const [nods, setNods] = useState(0);
  const [celebration, setCelebration] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [looks] = useState(reopened ? 0 : 1);
  const entrance = usePop(looks, 1.4, 0.6);
  const [cloudPops, setCloudPops] = useState(0);
  const cloudPop = usePop(cloudPops);
  // The boss's star pops a beat after the cloud comes in (Phase 24, review §4.3).
  const [starPops, setStarPops] = useState(0);
  const starPop = usePop(starPops, 1.5);
  useEffect(() => {
    if (!host.boss || looks === 0) {
      return;
    }
    const t = setTimeout(() => setStarPops((n) => n + 1), STAR_POP_AT_MS);
    return () => clearTimeout(t);
  }, [host.boss, looks]);

  // Taps on the box that do nothing: on the light just tapped, or on 'all' of them while a wrong one is on its way home.
  const busy = useRef<number | 'all' | null>(null);
  // The full string has started to sing: a touch goes on.
  const skippable = useRef(false);
  const hung = useRef(0);
  const ticks = useRef(0);
  const nextTick = useCallback(() => {
    ticks.current += 1;
    return ticks.current;
  }, []);

  // Three clocks. The song: its notes (on the audio clock, taken back when it
  // stops) and what follows it; any touch stops it. The steps of a light just
  // hung: only the next one, or leaving, cuts them short. And the hand's.
  const songTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const songNotes = useRef<CancelStrike[]>([]);
  const stepTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lightNotes = useRef<CancelStrike[]>([]);
  const handTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const laterSong = useCallback((ms: number, fn: () => void) => {
    songTimers.current.push(setTimeout(fn, ms));
  }, []);
  const laterStep = useCallback((ms: number, fn: () => void) => {
    stepTimers.current.push(setTimeout(fn, ms));
  }, []);
  const clearSong = useCallback(() => {
    songTimers.current.forEach(clearTimeout);
    songTimers.current = [];
    songNotes.current.forEach((cancel) => cancel());
    songNotes.current = [];
    setFlash(null);
  }, []);
  const clearSteps = useCallback(() => {
    stepTimers.current.forEach(clearTimeout);
    stepTimers.current = [];
  }, []);
  const clearHand = useCallback(() => {
    if (handTimer.current !== null) {
      clearTimeout(handTimer.current);
      handTimer.current = null;
    }
  }, []);

  // One light by itself, `ms` from now.
  const ringLight = useCallback(
    (n: number, ms: number) => {
      const clock = audioNow();
      if (ms > 0 && clock === null) {
        // Not a step: the next light, hung before this one lands, must not take its note back.
        const t = setTimeout(() => ring(n as MelodyNote, LIGHT_GAIN), ms);
        lightNotes.current = [...lightNotes.current.slice(-4), () => clearTimeout(t)];
        return;
      }
      lightNotes.current = [...lightNotes.current.slice(-4), ms > 0 && clock !== null ? ring(n as MelodyNote, LIGHT_GAIN, clock + ms / 1000) : ring(n as MelodyNote, LIGHT_GAIN)];
    },
    [],
  );

  // Lights singing: the notes on the audio clock, the hops on timers beside
  // them; an empty socket keeps its beat in silence, its ring flashing.
  const sing = useCallback(
    (song: Song, lead: number, on: { readonly note?: (note: SongNote, index: number) => void; readonly end?: () => void } = {}) => {
      songNotes.current.push(
        singLights(song, lead, {
          note: (note, index) => {
            const { n, seat } = note;
            const tick = nextTick();
            if (n === null) {
              setBeat({ seat, tick });
            } else {
              setSinging({ seat, tick });
            }
            setFlash(n === null ? seat : null);
            on.note?.(note, index);
          },
          end: () => {
            setFlash(null);
            on.end?.();
          },
        }),
      );
    },
    [nextTick],
  );

  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const onStageLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStageSize({ width, height });
  }, []);
  const geometry = useMemo(() => (stageSize === null ? null : garlandGeometry(stageSize.width, stageSize.height, scene, rounds)), [stageSize, scene, rounds]);

  const touched = useRef(reopened);
  const handShown = useRef(reopened);
  const showHand = useCallback(
    (n: number, seat: number) => {
      const tick = nextTick();
      setBulbHop({ n, tick });
      setDemo({ n, seat, tick });
      laterStep(GARLAND_DEMO_MS, () => setDemo((d) => (d?.tick === tick ? null : d)));
    },
    [nextTick, laterStep],
  );
  const armHand = useCallback(() => {
    clearHand();
    const now = stateRef.current;
    if (touched.current || handShown.current || now.round !== 0 || now.current === null) {
      return;
    }
    handTimer.current = setTimeout(() => {
      handShown.current = true;
      const at = stateRef.current;
      if (at.current !== null) {
        const r = rounds[at.round]!;
        showHand(r.answer[at.current] ?? r.bulbs[0]!, at.current);
      }
    }, puzzle.ref.nodeId === FIRST_GARLAND_STOP ? HAND_AFTER_MS.firstStop : HAND_AFTER_MS.later);
  }, [clearHand, showHand, rounds, puzzle.ref.nodeId]);

  // The round's lights come on and sing, one by one (PRD §3.1 step 1).
  const openRound = useCallback(
    (lead: number) => {
      const now = stateRef.current;
      const r = rounds[now.round]!;
      const ready = () => {
        set({ ...stateRef.current, lights: allLit(stateRef.current.lights) });
        setRingOn(true);
        armHand();
      };
      setRingOn(false);
      if (r.unit.length === 0) {
        laterSong(lead, ready);
        return;
      }
      sing(openingSong(scene, r, numbersOf(now.lights)), lead, {
        note: ({ seat, n }) => {
          if (n !== null) {
            const s = stateRef.current;
            set({ ...s, lights: s.lights.map((l, i) => (i === seat && l !== null ? { ...l, lit: true } : l)) });
          }
        },
        end: ready,
      });
    },
    [rounds, scene, set, sing, laterSong, armHand],
  );

  // Any touch: the song stops, its lights are all on, the hand goes.
  const touch = useCallback(() => {
    touched.current = true;
    clearSong();
    clearHand();
    setDemo(null);
    const now = stateRef.current;
    if (now.lights.some((l) => l !== null && !l.lit)) {
      set({ ...now, lights: allLit(now.lights) });
    }
    setRingOn(true);
  }, [clearSong, clearHand, set]);

  const nextRound = useCallback(() => {
    clearSong();
    clearSteps();
    const now = stateRef.current;
    const enter = () => {
      busy.current = null;
      set(freshRound(rounds, now.round + 1));
      setRibbons(NONE);
      setJolt(null);
      setSinging(null);
      setBeat(null);
      openRound(ROUND_SING_MS);
    };
    if (scene === 'string') {
      enter();
      return;
    }
    set({ ...now, lights: now.lights.map((l) => (l === null ? null : { ...l, lit: false })) });
    setRibbons(NONE);
    laterStep(REHANG_MS, enter);
  }, [clearSong, clearSteps, laterStep, openRound, rounds, scene, set]);

  // The last string has sung: paper and the success sound; on the big tree the star's turn.
  const finaleDue = useRef(false);
  const starAlone = useRef<() => void>(() => undefined);
  const finale = useCallback(() => {
    const now = stateRef.current;
    const r = rounds[now.round]!;
    if (!free) {
      setRibbons(range(Math.ceil(r.length / r.unit.length)));
    }
    if (crown) {
      // Also while it is still on its way into the box (a touch in the first 300 ms).
      if (starRef.current?.at !== 'top') {
        laterSong(STAR_ALONE_MS, () => starAlone.current());
      }
      return;
    }
    if (!finaleDue.current) {
      return;
    }
    finaleDue.current = false;
    play('success');
    setStripTick(nextTick());
    setCelebration((n) => n + 1);
  }, [rounds, free, crown, laterSong, nextTick]);

  // A full string sings itself through, a ribbon growing with every unit done.
  const singWhole = useCallback(
    (lead: number, end: () => void) => {
      const now = stateRef.current;
      const lights = numbersOf(now.lights);
      const unit = free ? (repeatingUnit(lights.filter((n) => n !== null)) ?? 0) : rounds[now.round]!.unit.length;
      const units = unit === 0 ? 0 : Math.ceil(lights.length / unit);
      setRibbons(NONE);
      sing(wholeSong(scene, unit, lights), lead, {
        note: ({ seat }, index) => {
          if (unit > 0 && index === seat && ((seat + 1) % unit === 0 || seat === lights.length - 1)) {
            setRibbons(range(Math.min(units, Math.floor(seat / unit) + 1)));
          }
        },
        end,
      });
    },
    [free, rounds, scene, sing],
  );

  // Finished, and a touch has cut the song: what comes after it still comes.
  // Her own string, whole, sings once more first; the others' ending is now.
  const endAfterTouch = useCallback(() => {
    const now = stateRef.current;
    if (now.phase !== 'done') {
      return;
    }
    if (!free) {
      finale();
    } else if (finaleDue.current && now.lights.every((l) => l !== null)) {
      laterSong(FREE_SING_MS, () => singWhole(0, finale));
    }
  }, [free, finale, laterSong, singWhole]);

  // Every socket filled (`seated`: ms until the last light sits). The last
  // round saves at once, whatever happens to the song or the star after it.
  const onFull = useCallback(
    (seated: number) => {
      const now = stateRef.current;
      const final = now.round === last;
      if (!final) {
        skippable.current = false;
        laterSong(seated + FULL_SING_MS, () => {
          skippable.current = true;
          setCloudPops((n) => n + 1);
          singWhole(0, () => laterSong(NEXT_ROUND_MS, nextRound));
        });
        return;
      }
      host.onSolved(garlandWork(puzzle, numbersOf(now.lights).filter((n) => n !== null)));
      finaleDue.current = true;
      laterStep(seated + FULL_SING_MS, () => {
        setPassed(true);
        setCloudPops((n) => n + 1);
        if (free) {
          setNods((n) => n + 1);
        }
        if (crown) {
          placeStar({ at: 'box' });
          play('look');
        }
        if (AUTO_SPEECH.success) {
          const { title } = garlandRightCard(scene, free, true, crown, host.next());
          say(lang, title.key, title.params);
        }
      });
      laterSong(seated + FULL_SING_MS, () => singWhole(0, () => (free ? laterSong(FREE_TWICE_GAP_MS, () => singWhole(0, finale)) : finale())));
    },
    [last, laterSong, laterStep, singWhole, nextRound, host, puzzle, free, crown, placeStar, scene, lang, finale],
  );

  // Help: the picture and the song; its line is said only when she asked.
  const showHelp = useCallback(
    (step: HelpStep, asked: boolean) => {
      const now = stateRef.current;
      const seat = now.current;
      if (seat === null) {
        return;
      }
      const r = rounds[now.round]!;
      const h = garlandHelp(scene, r, numbersOf(now.lights), seat, step, now.dark !== null);
      set({ ...now, help: step });
      setBeat({ seat, tick: nextTick() });
      if (h.ribbons) {
        setRibbons(range(Math.ceil(r.length / r.unit.length)));
      }
      if (asked) {
        say(lang, h.said.key, h.said.params);
      }
      const hand = () => showHand(r.answer[seat]!, seat);
      if (h.hand && asked) {
        hand();
        return;
      }
      sing(h.song, asked ? HELP_SAID_MS[step] : 0, h.hand ? { end: hand } : {});
    },
    [rounds, scene, set, nextTick, lang, sing, showHand],
  );

  // A light into a socket: it comes on, or it does not.
  const hang = useCallback(
    (seat: number, n: number, from: { readonly x: number; readonly y: number; readonly ms: number }) => {
      touch();
      clearSteps();
      const now = stateRef.current;
      const r = rounds[now.round]!;
      // With reduced motion it is there at once, so its light and its note are too.
      const at = reduced ? 0 : from.ms;
      const lands = { ...from, ms: at };
      hung.current += 1;
      const key = `hung-${hung.current}`;
      setBulbHop(null);
      setUses((u) => ({ ...u, [n]: (u[n] ?? 0) + 1 }));
      if (from.ms > SUCK_MS && at > 0) {
        laterStep(at - SUCK_MS / 2, () => play('drop'));
      } else {
        play('drop');
      }
      if (!free && r.answer[seat] !== n) {
        busy.current = 'all';
        const misses = (now.misses[seat] ?? 0) + 1;
        set({ ...now, wrong: { key, seat, n, from: lands }, current: seat, dark: n, help: 0, misses: { ...now.misses, [seat]: misses } });
        laterStep(at, () => play('adjust'));
        laterStep(at + WRONG_HANGS_MS, () => {
          busy.current = null;
          play('return');
        });
        laterStep(at + WRONG_HANGS_MS + WRONG_HOME_MS, () => set({ ...stateRef.current, wrong: null }));
        laterSong(at + LISTEN_AGAIN_MS, () => {
          const auto = autoHelp(misses);
          if (auto === null) {
            sing(gapSong(scene, r.unit.length, numbersOf(stateRef.current.lights), seat), 0);
            return;
          }
          showHelp(auto, false);
        });
        return;
      }
      const lights = now.lights.map((l, i) => (i === seat ? { key, n, lit: true, from: lands } : l));
      const current = now.current !== null && now.current !== seat && lights[now.current] === null ? now.current : nextGap(numbersOf(lights), seat);
      const full = current === null;
      const final = full && now.round === last;
      set({ ...now, lights, current, wrong: null, dark: null, help: 0, phase: final || now.phase === 'done' ? 'done' : full ? 'full' : 'play' });
      ringLight(n, at);
      setRingOn(false);
      laterStep(Math.max(0, at - SUCK_MS), () => setJolt({ seat, tick: nextTick() }));
      busy.current = from.ms > SUCK_MS ? n : null;
      laterStep(TAP_AGAIN_MS, () => {
        busy.current = null;
      });
      laterStep(at + RING_MOVES_MS, () => setRingOn(true));
      if (!full) {
        return;
      }
      // Her own string, already saved once: saved again, and sung when she lets it be.
      if (free && now.phase === 'done') {
        host.onSolved(garlandWork(puzzle, numbersOf(lights).filter((x) => x !== null)));
        setRibbons(NONE);
        laterStep(at + FULL_SING_MS, () => setPassed(true));
        laterSong(at + FREE_SING_MS, () => singWhole(0, finale));
        return;
      }
      onFull(at);
    },
    [touch, clearSteps, rounds, reduced, laterStep, free, set, laterSong, sing, scene, showHelp, last, ringLight, nextTick, host, puzzle, singWhole, finale, onFull],
  );

  // A light in the box touched when nothing is left to hang: it sings and hops.
  const toy = useCallback(
    (n: number) => {
      ringLight(n, 0);
      setBulbHop({ n, tick: nextTick() });
    },
    [ringLight, nextTick],
  );
  const closed = state.phase === 'done' && !free;
  const onTapBulb = useCallback(
    (n: number) => {
      const now = stateRef.current;
      if (now.phase === 'full' || (now.current !== null && (busy.current === 'all' || busy.current === n))) {
        return;
      }
      if (now.current === null || geometry === null) {
        toy(n);
        return;
      }
      const home = boxHomes(geometry, rounds[now.round]!.bulbs).find((h) => h.n === n);
      if (home !== undefined) {
        play('pickup');
        hang(now.current, n, { x: home.lamp.x, y: home.lamp.y, ms: FLY_MS });
      }
    },
    [geometry, rounds, toy, hang],
  );
  const openSeats = useCallback(
    (lights: Lights) => (free ? range(lights.length) : lights.flatMap((l, i) => (l === null ? [i] : []))),
    [free],
  );
  const aim = useCallback(
    (n: number, x: number, y: number) => {
      const now = stateRef.current;
      return geometry === null || now.phase === 'full' || (now.phase === 'done' && !free) ? null : socketFor(geometry, seatsOf(geometry, now.lights.length), openSeats(now.lights), now.current, n, x, y);
    },
    [geometry, free, openSeats],
  );
  const onDropBulb = useCallback<GarlandStageProps['onDropBulb']>(
    (n, x, y) => {
      const seat = aim(n, x, y);
      if (seat === null) {
        return 'rejected';
      }
      hang(seat, n, { x, y, ms: SUCK_MS });
      return 'moved';
    },
    [aim, hang],
  );
  const onTapSeat = useCallback(
    (seat: number) => {
      const now = stateRef.current;
      if (now.phase === 'full') {
        return;
      }
      touch();
      const light = now.lights[seat] ?? null;
      if (light !== null) {
        ringLight(light.n, 0);
        setSinging({ seat, tick: nextTick() });
        endAfterTouch();
        return;
      }
      play('tap');
      set({ ...now, lights: allLit(now.lights), current: seat, help: seat === now.current ? now.help : 0 });
    },
    [touch, ringLight, nextTick, endAfterTouch, set],
  );
  // The free stop: a hung light taken off. Onto another socket it goes there
  // (the one that hung there comes here); out of the window, back to the box.
  const onDropLight = useCallback<GarlandStageProps['onDropLight']>(
    (seat, x, y) => {
      const now = stateRef.current;
      const light = now.lights[seat] ?? null;
      if (geometry === null || light === null) {
        return 'rejected';
      }
      const seats = seatsOf(geometry, now.lights.length);
      const to = socketFor(geometry, seats, range(seats.length), seat, light.n, x, y);
      if (to === seat) {
        return 'same';
      }
      const other = to === null ? null : (now.lights[to] ?? null);
      hung.current += 2;
      const back: HungLight | null = other === null || to === null ? null : { key: `hung-${hung.current - 1}`, n: other.n, lit: true, from: { ...at(lampRect(geometry, seats[to]!, other.n)), ms: reduced ? 0 : FLY_MS } };
      const lights = now.lights.map((l, i) => (i === seat ? back : i === to ? { key: `hung-${hung.current}`, n: light.n, lit: true, from: { x, y, ms: reduced ? 0 : SUCK_MS } } : l));
      set({ ...now, lights, current: nextGap(numbersOf(lights), seat - 1), help: 0 });
      if (to === null) {
        play('return');
        setRibbons(NONE);
        return 'moved';
      }
      play('drop');
      ringLight(light.n, reduced ? 0 : SUCK_MS);
      setJolt({ seat: to, tick: nextTick() });
      setRibbons(NONE);
      if (lights.every((l) => l !== null)) {
        host.onSolved(garlandWork(puzzle, numbersOf(lights).filter((n) => n !== null)));
        laterSong(FREE_SING_MS, () => singWhole(0, finale));
      }
      return 'moved';
    },
    [geometry, set, ringLight, reduced, nextTick, host, puzzle, laterSong, singWhole, finale],
  );
  const onLift = useCallback(
    (active: boolean) => {
      if (active) {
        touch();
        play('pickup');
        return;
      }
      // Let go, after its drop: if that set nothing singing, the lift only cut the song short.
      if (songTimers.current.length === 0 && songNotes.current.length === 0) {
        endAfterTouch();
      }
    },
    [touch, endAfterTouch],
  );

  // The star goes up: it lands, the light runs down the tree, it snows, the lights breathe.
  const onStar = useCallback<GarlandStageProps['onStar']>(
    (from) => {
      if (starRef.current?.at !== 'box') {
        return;
      }
      touch();
      play('pickup');
      placeStar({ at: 'top', from });
      setRibbons(range(Math.ceil(rounds[last]!.length / rounds[last]!.unit.length)));
      const lands = reduced ? 0 : STAR_FLY_MS;
      laterStep(lands, () => {
        play('tree-lit');
        setSweep(nextTick());
        setCloudPops((n) => n + 1);
      });
      laterStep(lands + TREE_WARM_MS, () => {
        setWarm(true);
        setCelebration((n) => n + 1);
      });
      laterStep(lands + TREE_BREATHES_MS, () => setBreathing(true));
    },
    [touch, placeStar, rounds, last, reduced, laterStep, nextTick],
  );
  useEffect(() => {
    starAlone.current = () => {
      if (geometry !== null) {
        const { box } = geometry;
        onStar({ x: box.x + (box.width - STAR_SIZE) / 2, y: box.y + (box.height - STAR_SIZE) / 2 });
      }
    };
  }, [geometry, onStar]);

  // From FULL_SING_MS on, a touch anywhere goes to the next round.
  const onSkip = useCallback(() => {
    if (stateRef.current.phase === 'full' && skippable.current) {
      // Once: the press that follows its own press-in changes nothing.
      skippable.current = false;
      nextRound();
    }
  }, [nextRound]);

  const singNow = useCallback(() => {
    touch();
    singWhole(0, finale);
  }, [touch, singWhole, finale]);

  const onAskHelp = useCallback(() => {
    const now = stateRef.current;
    if (now.phase === 'full') {
      onSkip();
      return;
    }
    if (now.phase === 'done') {
      const { title, detail } = garlandRightCard(scene, free, true, starRef.current?.at === 'box', host.next());
      say(lang, title.key, title.params);
      say(lang, detail.key, detail.params, false);
      return;
    }
    touch();
    const r = rounds[now.round]!;
    if (free) {
      const task = garlandTask(scene, r);
      say(lang, task.key, task.params);
      if (now.current !== null) {
        showHand(r.bulbs[0]!, now.current);
      }
      return;
    }
    showHelp(Math.min(3, now.help + 1) as HelpStep, true);
  }, [onSkip, scene, free, host, lang, touch, rounds, showHand, showHelp]);

  // The cloud says what the string asks; a finished one sings once more.
  const onPrompt = useCallback(() => {
    const now = stateRef.current;
    if (now.phase === 'full') {
      onSkip();
      return;
    }
    if (now.phase === 'done' && now.current === null) {
      singNow();
      return;
    }
    touch();
    const task = garlandTask(scene, rounds[now.round]!);
    say(lang, task.key, task.params);
  }, [onSkip, singNow, touch, scene, rounds, lang]);

  // The free stop's note button: what hangs so far, empty sockets a rest.
  const onNote = useCallback(() => {
    touch();
    const lights = numbersOf(stateRef.current.lights);
    if (lights.every((n) => n !== null)) {
      singWhole(0, finale);
      return;
    }
    const end = lights.reduce<number>((far, n, i) => (n === null ? far : i + 1), 0);
    sing(songOf(lights, 0, range(end), GARLAND_SONG.whole), 0);
  }, [touch, singWhole, finale, sing]);

  const onRechallenge = useCallback(() => {
    if (host.onReplay()) {
      voice.stop();
    }
  }, [host]);

  // The menu open, the parents' area on top, the page out of sight: song,
  // steps and hand stop at once. Back: nothing is sung again; what was under
  // way is where it would have ended.
  const settle = useCallback(() => {
    busy.current = null;
    const now = stateRef.current;
    set({ ...now, wrong: null, lights: allLit(now.lights) });
    setRingOn(true);
    if (now.phase === 'full') {
      nextRound();
      return;
    }
    if (now.phase === 'play') {
      armHand();
      return;
    }
    setPassed(true);
    if (!free) {
      setRibbons(range(Math.ceil(rounds[last]!.length / rounds[last]!.unit.length)));
    }
    finaleDue.current = false;
    if (!crown) {
      return;
    }
    if (starRef.current?.at === 'top') {
      setWarm(true);
      setBreathing(true);
      return;
    }
    placeStar({ at: 'box' });
    laterSong(STAR_ALONE_MS, () => starAlone.current());
  }, [set, nextRound, armHand, free, rounds, last, crown, placeStar, laterSong]);
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const active = !menuOpen && focused && visible;
  // The latest of each for the effect below, which must run only when `active` changes.
  const latest = useRef({ openRound, settle, onAskHelp });
  useEffect(() => {
    latest.current = { openRound, settle, onAskHelp };
  }, [openRound, settle, onAskHelp]);
  const helpOnReturn = useRef(false);
  const opened = useRef(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const t = setTimeout(() => {
      warmBells();
      if (opened.current) {
        latest.current.settle();
      } else {
        opened.current = true;
        if (!reopened) {
          play(host.boss ? 'boss-arrive' : 'arrive');
          play('look');
          if (AUTO_SPEECH.prompt) {
            const task = garlandTask(scene, rounds[0]!);
            say(lang, task.key, task.params);
          }
          latest.current.openRound(OPEN_SING_MS);
        }
      }
      if (helpOnReturn.current) {
        helpOnReturn.current = false;
        latest.current.onAskHelp();
      }
    }, 0);
    return () => {
      clearTimeout(t);
      clearSong();
      clearSteps();
      clearHand();
      lightNotes.current.forEach((cancel) => cancel());
      lightNotes.current = [];
      setDemo(null);
    };
  }, [active, reopened, host.boss, scene, rounds, lang, clearSong, clearSteps, clearHand]);

  const round = rounds[state.round]!;
  const done = state.phase === 'done';
  const right = done || state.phase === 'full';
  const numbers = numbersOf(state.lights);
  const starWaits = done && crown && star?.at !== 'top';
  const feedback: Feedback = right
    ? garlandRightCard(scene, free, done, starWaits, host.next())
    : state.help > 0 && state.current !== null
      ? garlandHelp(scene, round, numbers, state.current, state.help as HelpStep, state.dark !== null).card
      : state.dark !== null
        ? garlandWrongCard(state.dark)
        : garlandStartCard(scene, round);

  const solved = done && passed;
  const breathe = useBreathe(solved && !starWaits);
  const small = compact || landscape;
  const cloudSize: CloudSize = landscape ? 'side' : compact ? 'compact' : 'regular';
  // Along a string the finished ones hang small in the window and tell the round.
  const dotted = scene !== 'string';
  const px = dotted ? (small ? 10 : 14) : small ? 9 : 12;
  const task = garlandTask(scene, round);
  const dot = small ? 7 : 9;
  const badge = (
    <Animated.View style={[styles.badgeWrap, entrance]} testID={`cloud-look-${looks}`}>
      <Animated.View style={cloudPop}>
        <Pressable accessibilityRole="button" accessibilityLabel={format(task.key, lang, task.params)} onPress={onPrompt} testID="prompt">
          <TargetCloud size={cloudSize} tone={right ? 'solved' : host.boss ? 'boss' : 'plain'}>
            <View style={styles.cloudInner}>
              <View style={styles.cloudLights} testID="cloud-lights">
                <View style={styles.cloudWire} />
                {cloudColumns(scene, round, numbers, right ? null : state.current).map((n, i) => (
                  <CloudLight key={i} n={n} px={px} />
                ))}
              </View>
              {dotted ? (
                <View style={styles.dots} testID="round-dots">
                  {rounds.map((_, i) => {
                    const filled = i < state.round || (i === state.round && right);
                    return <View key={i} testID={filled ? 'round-dot-done' : 'round-dot'} style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2 }, filled ? styles.dotDone : i === state.round ? styles.dotNow : null]} />;
                  })}
                </View>
              ) : null}
            </View>
          </TargetCloud>
        </Pressable>
      </Animated.View>
      {host.boss ? (
        <Animated.Text pointerEvents="none" style={[styles.bossStar, small ? styles.bossStarCompact : null, starPop]} testID={`boss-star-${starPops}`}>
          ★
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
  const again = {
    round: <RoundButton label={<Icon name="again" size={26} />} accessibilityLabel={text.again} onPress={onRechallenge} size={compact ? 44 : 48} testID="again" />,
    main: <AgainMain accessibilityLabel={text.again} onPress={onRechallenge} compact={compact} landscape={landscape} testID="again" />,
  };
  const parts = done && !passed ? null : host.actions({ solved, compact, landscape, breathe, again });
  const actions =
    parts === null ? null : (
      <Animated.View key={solved ? 'solved' : 'playing'} entering={FadeInDown.duration(220)} style={landscape ? styles.actionsColumn : styles.actionsRow} pointerEvents="box-none">
        {parts}
      </Animated.View>
    );
  // She nods at a tip, and at her own string when it is full.
  const cue = feedback.tone === 'adjust' ? `${JSON.stringify(feedback.title)}${state.misses[state.current ?? -1] ?? 0}` : nods > 0 ? `nod-${nods}` : null;
  const lean = { tick: looks, dx: landscape ? 0 : 6, dy: landscape ? 6 : 0, delay: 400 };
  const guideAt = compact ? LEVEL_CHROME.guide.compact : LEVEL_CHROME.guide.regular;
  const labels = useMemo<GarlandStageProps['labels']>(() => ({ bulb: text.bulb, socket: (i, n) => (n === null ? text.empty(i + 1) : text.hung(i + 1, n)), star: text.star }), [text]);
  const strips = useMemo(() => (scene === 'string' ? rounds.slice(0, state.round).map((r) => r.answer) : []), [scene, rounds, state.round]);
  const unit = free ? (repeatingUnit(numbers.filter((n) => n !== null)) ?? 1) : round.unit.length;
  const paper = [...new Set(numbers.filter((n) => n !== null))].map((n) => colorsFor(hueFor(n)).fill);
  const stage = (
    <View style={styles.stageArea} onLayout={onStageLayout} testID="stage">
      {geometry !== null ? (
        <>
          <GarlandStage
            geometry={geometry}
            roundKey={`${puzzle.ref.attemptVariant}-${state.round}`}
            first={state.round === 0 || reopened}
            unit={unit}
            lights={state.lights}
            wrong={state.wrong}
            current={flash ?? (ringOn ? state.current : null)}
            sing={singing}
            beat={beat}
            jolt={jolt}
            ribbons={ribbons}
            strips={strips}
            stripTick={stripTick}
            bulbs={round.bulbs}
            uses={uses}
            boxOpen={star?.at !== 'box'}
            enabled={!menuOpen && state.phase !== 'full'}
            loose={free}
            bulbHop={bulbHop}
            demo={demo}
            star={star}
            sweep={sweep}
            warm={warm}
            breathing={breathing}
            labels={labels}
            onTapBulb={closed ? toy : onTapBulb}
            onDropBulb={onDropBulb}
            onTapSeat={onTapSeat}
            onDropLight={onDropLight}
            aim={aim}
            onStar={onStar}
            onLift={onLift}
          />
          {free && geometry.note !== null && numbers.filter((n) => n !== null).length >= NOTE_FROM ? (
            <Animated.View entering={FadeIn.duration(160)} style={{ position: 'absolute', left: geometry.note.x, top: geometry.note.y }}>
              <RoundButton label={<Text style={styles.note}>♪</Text>} accessibilityLabel={text.note} onPress={onNote} size={geometry.note.width} testID="garland-note" />
            </Animated.View>
          ) : null}
          {/* Both: on the web a touch shorter than 50 ms never gets its press-in unless there is an onPress too. */}
          {state.phase === 'full' ? <Pressable testID="garland-skip" accessible={false} style={StyleSheet.absoluteFill} onPressIn={onSkip} onPress={onSkip} /> : null}
          <Confetti tick={celebration} x={geometry.window.x + geometry.window.width / 2} y={geometry.window.y + geometry.window.height * 0.4} colors={[...paper, THEME.amber, THEME.white, THEME.leaf]} count={host.boss ? 36 : 18} duration={host.boss ? 1300 : 1000} />
        </>
      ) : null}
    </View>
  );
  const menuButton = <RoundButton label={<Icon name="menu" size={26} />} accessibilityLabel={text.menu} testID="menu" onPress={() => setMenuOpen(true)} />;
  const card = <AnswerFeedback feedback={feedback} lang={lang} onReplay={onAskHelp} narrow={landscape} compact={compact} />;

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }, landscape ? styles.rootRow : null]} testID="garland-play">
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

const at = ({ x, y }: { readonly x: number; readonly y: number }) => ({ x, y });

// A light on the cloud, small: its blocks in its colour, hung from the wire; null: the one to find; 'empty': another one still missing.
function CloudLight({ n, px }: { readonly n: CloudColumn; readonly px: number }) {
  if (n === null || n === 'empty') {
    return (
      <View testID={n === null ? 'cloud-blank' : 'cloud-empty'} style={[styles.cloudBlank, { width: px * 1.7, height: px * 1.7 }]}>
        {n === null ? <Text style={[styles.cloudWhat, { fontSize: px * 1.2, lineHeight: px * 1.5 }]}>?</Text> : null}
      </View>
    );
  }
  const colors = colorsFor(hueFor(n));
  return (
    <View testID={`cloud-light-${n}`} style={styles.cloudLight}>
      {range(n).map((i) => (
        <View key={i} style={{ width: px, height: px - 1, borderRadius: 3, marginBottom: 1, backgroundColor: colors.fill, borderWidth: 1.5, borderColor: colors.edge }} />
      ))}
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
  // The small lights hang from the wire by their tops, as the big ones do.
  cloudLights: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingTop: 5, paddingHorizontal: 6 },
  cloudWire: { position: 'absolute', left: 0, right: 0, top: 2, height: 3, borderRadius: 2, backgroundColor: THEME.leafDeep },
  cloudLight: { alignItems: 'center' },
  cloudBlank: { borderWidth: 2.5, borderStyle: 'dashed', borderColor: THEME.preview, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  cloudWhat: { fontFamily: FONT.display, color: THEME.inkSoft },
  dots: { flexDirection: 'row', gap: 6, marginTop: 5 },
  dot: { borderWidth: 2, borderColor: '#8FC3E3', backgroundColor: THEME.white },
  dotDone: { backgroundColor: THEME.leafDeep, borderColor: THEME.leafDeep },
  dotNow: { borderColor: THEME.ink },
  bossStar: { position: 'absolute', top: -2, left: -10, fontSize: 30, color: THEME.amber, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  bossStarCompact: { top: 2, left: -8, fontSize: 24 },
  note: { fontSize: 30, lineHeight: 36, fontFamily: FONT.display, color: THEME.ink },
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
