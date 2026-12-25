import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, cancelAnimation, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CancelStrike } from '../audio-i18n';
import { BLOOM_MS, BRIDGE_LAMPS, Bloom, CLOUD, FONT, Harbour, LEVEL_CHROME, NIGHT, Reflection, Rosette, THEME, barRect, bloomHeads, colorsFor, fireworkGeometry, openBloom, rowFor, useBreathe, usePop } from '../blocks-ui';
import type { CloudSize, FireworkSide } from '../blocks-ui';
import { BAR_FLY_MS, BAR_HOME_MS, FIREWORK_DEMO_MS, FLIGHT, FireworkStage, OVER_MS, PAIR_AT_MS, PAIR_MS, SNAP_MS, STILL_FLIGHT, cellKey, otherSide, stageInMs } from '../blocks-ui/FireworkStage';
import type { FireworkDemo, FireworkStageProps, Trip } from '../blocks-ui/FireworkStage';
import { FIREWORK_FREE, MAX_NUMBER_WORD, copyKey, fireworkWork, format, hueFor, nextMove, picturedFirework } from '../content';
import type { Lang, Puzzle } from '../content';
import type { BenchState } from '../core';
import type { MelodyNote } from '../music-core';
import { isPageVisible, onVisibilityChange } from '../web-shell/visibility';
import { AmberGuide } from './AmberGuide';
import { AnswerFeedback } from './AnswerFeedback';
import { STAR_POP_AT_MS } from './BossOpening';
import { TargetCloud } from './Cloud';
import { fireworkHelp, fireworkLongCard, fireworkMoreCard, fireworkReadyCard, fireworkRightCard, fireworkStartCard, fireworkTask, freshBars, numbersOf, openRows, putBar, putOwn, rowSum, takeOut } from './firework-hints';
import type { Bars, HelpStep } from './firework-hints';
import type { Shell } from './firework-show';
import { singLights } from './garland-song';
import type { AnswerFeedback as Feedback } from './hints';
import { Icon } from './icons';
import { NewYearShow } from './NewYearShow';
import type { SignHost } from './SignPlay';
import { play, ring, warmBells } from './sound';
import { AUTO_SPEECH } from './speech-policy';
import { AgainMain, ParentGate, PillButton, RoundButton } from './ui';
import { say, voice } from './voice';

// Fireworks Island's stop (its PRD §3), its own screen on the level screen's
// frame: a night harbour, a line of light, half a firework lit on one side of
// it. She puts as many on the other side, a bar at a time: short stays, no room
// swaps, only too long floats back. As many on both sides everywhere, and a
// match comes up: she lights it, the firework opens, and she can count its
// sparks for as long as she likes; only her press goes on. The last round's
// match finishes the stop, that very moment. On two stops the firework is her
// own, and stays hers to change; a boss lights the bridge; the last one ends
// in the countdown and the show (NewYearShow). Rounds are the visit's, not
// saved (as Compare Island's).

const MENU = {
  zh: { help: '帮助', close: '继续', again: '再玩一次', restart: '重新挑战', parent: '家长区', hold: '按住进入家长区', menu: '菜单', bar: (n: number) => `${n} 号朋友`, row: (i: number) => `第 ${i} 排`, lit: (n: number) => `${n} 个，点一点数一数`, sky: '点一点烟花，数一数', amber: '安珀，帮帮我' },
  en: { help: 'Help', close: 'Keep playing', again: 'Play again', restart: 'Start over', parent: 'Parents', hold: 'Press and hold for the parents\' area', menu: 'Menu', bar: (n: number) => `Friend ${n}`, row: (i: number) => `Row ${i}`, lit: (n: number) => `${n}, tap to count`, sky: 'Tap the sparks to count', amber: 'Amber, help me' },
} as const;

// ---------- the product choices still open (PRD §9), each on its default ----------

// A finished New Year's Eve opens on its countdown; 'rounds': on its two rounds again.
export const FINISHED_BOSS_OPENS_AT: 'countdown' | 'rounds' = 'countdown';
// Once ★ 4 has lit the bridge, it stays lit on the stops after it.
export const BRIDGE_STAYS_LIT: boolean = true;
// An open firework waits for her press. A number: it goes on by itself this
// long after the button is out, or after the last touch.
export const NEXT_BLOOM_MS: number | null = null;

// ---------- times, in ms ----------

// The same bar tapped again this soon is a double tap: no count, no second trip.
export const TAP_AGAIN_MS = 350;
// The last row full (its bar seated), then the match comes up.
export const FUSE_AFTER_MS = 500;
// From the press on the match: the cloud and the card tell the number, then the way on is out.
export const TOLD_AT_MS = 1000;
export const WAY_AT_MS = 1100;
// Each row's number rings twice as its ring opens, this far apart.
export const BLOOM_BELL_MS = 90;
// "Next one": the firework sinks and fades, the next round comes in under it.
export const FALL_MS = 600;
export const NEXT_IN_MS = 300;
// New Year's Eve: the second firework gone, the countdown comes.
export const SHOW_AFTER_MS = 700;
// ★ 4: the firework open, the bridge's lamps come on, a pair at a time from its two ends.
export const LAMP_PAIR_MS = 180;
export const lampsAtMs = (open: number) => open + BLOOM_MS;
// Her own firework stays up this long once open (and after each spark she
// counts), then her bars are back to be changed.
export const OWN_STAYS_MS = 2200;
// The "like this" hand: once a visit on the first round, soon on the island's
// first stop; and on a match nobody has pressed, once a match.
export const HAND_AFTER_MS = { firstStop: 3000, later: 5000, fuse: 4000 } as const;
const FIRST_FIREWORK_STOP = 'ch9-n1';
// Help's first step: the lit row counts itself.
export const COUNT_STEP_MS = 420;
// A boss's opening: the bridge's lamps run up the arch once.
const LAMP_WAVE_AT_MS = 350;
const LAMP_WAVE_MS = 70;
const LAMP_WAVE_STAYS_MS = 500;
// A spark is found by a finger this far from it, at least.
const SPARK_REACH = 30;

const KEEP = ReduceMotion.Never;

export interface FireworkHost extends SignHost {
  // Her own firework as she last lit it (the free stops); null: not lit yet.
  readonly work: BenchState | null;
  // The bridge's stop is done.
  readonly bridgeLit: boolean;
  // The eight fireworks of the last stop's show.
  readonly show: ReadonlyArray<Shell>;
}

interface Play {
  readonly round: number;
  readonly bars: Bars;
  readonly trips: Readonly<Record<number, Trip>>;
  // A bar too long for its row, at the line before it floats home.
  readonly over: { readonly bar: number; readonly row: number; readonly k: number; readonly id: number } | null;
  // The row she tapped: the next bar goes there; null: the first one open.
  readonly row: number | null;
  readonly tip: { readonly kind: 'more' | 'long'; readonly row: number; readonly k: number } | null;
  readonly help: 0 | HelpStep;
  // The full rows that have joined up and smile.
  readonly closed: ReadonlyArray<number>;
  // The match is up.
  readonly fuse: boolean;
  // 'fly': the match is lit; 'told': the number is out; 'way': so is the way
  // on; 'leave': on its way to the next round or the countdown.
  readonly phase: 'build' | 'fly' | 'told' | 'way' | 'leave';
}

interface Sky {
  readonly key: number;
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  // Open from the start: a finished stop opened again.
  readonly still: boolean;
}

const ON_SCREEN = () => true;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const NO_COUNTS: ReadonlyMap<string, number> = new Map();
const NO_SPARKS: ReadonlyMap<number, number> = new Map();

export function FireworkPlay({ puzzle, lang, host }: { readonly puzzle: Puzzle; readonly lang: Lang; readonly host: FireworkHost }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduced = useReducedMotion();
  const landscape = win.width > win.height;
  const compact = !landscape && win.height < LEVEL_CHROME.compactBelow;
  const text = MENU[lang];
  const { rounds, lit, free, ending } = puzzle.firework!;
  const last = rounds.length - 1;
  // Her side: across the line from the lit half; her own firework is always built on the left.
  const side: FireworkSide = free ? 'left' : otherSide(lit);
  const openAt = reduced ? STILL_FLIGHT.open : FLIGHT.open;

  const [reopened] = useState(host.finished && !(ending === 'newyear' && FINISHED_BOSS_OPENS_AT === 'rounds'));
  const fresh = useCallback(
    (round: number): Play => ({ round, bars: freshBars(free ? FIREWORK_FREE.rows : rounds[round]!.rows.length, rounds[round]!.tray), trips: {}, over: null, row: null, tip: null, help: 0, closed: [], fuse: false, phase: 'build' }),
    [free, rounds],
  );
  const [state, setState] = useState<Play>(() => {
    if (!reopened) {
      return fresh(0);
    }
    if (!free) {
      return { ...fresh(last), phase: 'way' };
    }
    // Her own, as she last lit it, the match up.
    const kept = host.work === null ? null : picturedFirework(host.work);
    const rows = kept?.bars ?? fresh(0).bars.rows;
    const start = fresh(0);
    return { ...start, bars: { rows, tray: start.bars.tray.filter((bar) => !rows.flat().includes(bar)) }, fuse: rows.some((r) => r.length > 0) };
  });
  const stateRef = useRef<Play>(state);
  const set = useCallback((next: Play) => {
    stateRef.current = next;
    setState(next);
  }, []);
  // The way on is out: on the free stops it stays so while she changes her firework.
  const [passed, setPassed] = useState(reopened);
  const [sky, setSky] = useState<Sky | null>(() => (reopened && !free ? { key: 0, rows: rounds[last]!.rows.map((n) => [n]), still: true } : null));
  const skyRef = useRef(sky);
  const putSky = useCallback((next: Sky | null) => {
    skyRef.current = next;
    setSky(next);
  }, []);
  // One clock for everything that flies, one for the open firework, one for its way out.
  const fly = useSharedValue(reopened && !free ? FLIGHT.end : 0);
  const at = useSharedValue(reopened ? BLOOM_MS : -1);
  const gone = useSharedValue(0);
  // New for every round, and each time her own bars come back.
  const [deal, setDeal] = useState(0);
  const [show, setShow] = useState<'from-rounds' | 'at-once' | null>(reopened && ending === 'newyear' ? 'at-once' : null);
  const [helpTick, setHelpTick] = useState(0);
  const lampsRest = ending === 'bridge' ? (reopened ? BRIDGE_LAMPS : 0) : BRIDGE_STAYS_LIT && host.bridgeLit ? BRIDGE_LAMPS : 0;
  const [lamps, setLamps] = useState(lampsRest);
  const [aimed, setAimed] = useState<number | null>(null);
  const [counts, setCounts] = useState(NO_COUNTS);
  const countsRef = useRef(NO_COUNTS);
  const putCounts = useCallback((next: ReadonlyMap<string, number>) => {
    countsRef.current = next;
    setCounts(next);
  }, []);
  // The counts without some rows' (`${side}-${row}-`).
  const without = useCallback((mine: string) => new Map([...countsRef.current].filter(([key]) => !key.startsWith(mine))), []);
  const [sparks, setSparks] = useState(NO_SPARKS);
  const sparksRef = useRef(NO_SPARKS);
  const [sparkHop, setSparkHop] = useState<{ readonly head: number; readonly tick: number } | null>(null);
  const [kiss, setKiss] = useState<FireworkStageProps['kiss']>(null);
  const [pairs, setPairs] = useState<FireworkStageProps['pairs']>(null);
  const [hop, setHop] = useState<FireworkStageProps['hop']>(null);
  const [demo, setDemo] = useState<FireworkDemo | null>(null);
  const [nods, setNods] = useState(0);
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

  const ticks = useRef(0);
  const nextTick = useCallback(() => {
    ticks.current += 1;
    return ticks.current;
  }, []);

  // Three clocks. The steps: everything that follows from what she did (a row
  // lighting up, the match, the firework, the way on). No touch ever cuts them
  // short; only leaving the page or opening the menu does, and `settle` then
  // puts everything where it would have ended. The hand's, set again by every
  // touch. And her own firework's time in the sky, longer with every spark.
  const steps = useRef(new Set<ReturnType<typeof setTimeout>>());
  const notes = useRef<CancelStrike[]>([]);
  const handTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = useCallback((ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      steps.current.delete(t);
      fn();
    }, ms);
    steps.current.add(t);
  }, []);
  const stop = useCallback((timer: { current: ReturnType<typeof setTimeout> | null }) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);
  // Bells, `lead` ms from now, each number at its own time (the garland's own way of playing them).
  const bells = useCallback((numbers: ReadonlyArray<number>, step: number, lead: number) => {
    const song = { notes: numbers.map((n, i) => ({ n, seat: i, at: i * step })), length: numbers.length * step };
    notes.current = [...notes.current.slice(-5), singLights(song, lead, { note: () => undefined })];
  }, []);

  const [stageAt, setStageAt] = useState<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null>(null);
  const onStageLayout = useCallback((e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setStageAt({ x, y, width, height });
  }, []);
  const geometry = useMemo(() => (stageAt === null ? null : fireworkGeometry(stageAt, { rounds, free: free ? FIREWORK_FREE : null })), [stageAt, rounds, free]);

  // ---------- the rows ----------

  const goalOf = useCallback((round: number) => (free ? null : rounds[round]!.rows), [free, rounds]);
  const isReady = useCallback(
    (now: Play) => {
      const goal = goalOf(now.round);
      const { tray } = rounds[now.round]!;
      return goal === null ? now.bars.rows.some((r) => r.length > 0) : goal.every((want, row) => rowSum(now.bars, tray, row) === want);
    },
    [goalOf, rounds],
  );
  const fullRows = useCallback(
    (now: Play) => {
      const goal = goalOf(now.round);
      return goal === null ? [] : goal.flatMap((want, row) => (rowSum(now.bars, rounds[now.round]!.tray, row) === want ? [row] : []));
    },
    [goalOf, rounds],
  );
  // Where a bar's top left is now: in its row, sticking out of one, or on the barge.
  const spotOf = useCallback(
    (now: Play, bar: number): { readonly x: number; readonly y: number } => {
      const geo = geometry!;
      const { tray } = rounds[now.round]!;
      const count = now.bars.rows.length;
      if (now.over?.bar === bar) {
        return barRect(geo, count, now.over.row, side, 0, tray[bar]!);
      }
      const row = now.bars.rows.findIndex((r) => r.includes(bar));
      if (row < 0) {
        return geo.trays[now.round]!.find((s) => s.bar === bar)!.at;
      }
      const bars = now.bars.rows[row]!;
      const from = bars.slice(0, bars.indexOf(bar)).reduce((a, b) => a + tray[b]!, 0);
      return barRect(geo, count, row, side, from, tray[bar]!);
    },
    [geometry, rounds, side],
  );

  // ---------- the hand ----------

  // She has put a bar somewhere, or been shown how; the match has had its hand.
  const placed = useRef(reopened);
  const fuseHand = useRef(reopened);
  const held = useRef<number | null>(null);
  const showHand = useCallback(
    (what: 'bar' | 'fuse') => {
      const now = stateRef.current;
      const { tray } = rounds[now.round]!;
      const goal = goalOf(now.round);
      const tick = nextTick();
      if (what === 'fuse') {
        setDemo({ kind: 'fuse', tick });
      } else {
        const move = goal === null ? null : nextMove(goal, { rows: numbersOf(now.bars, tray), tray: now.bars.tray.map((b) => tray[b]!) });
        const bar = goal === null ? now.bars.tray.find((b) => openRows(null, tray, now.bars, b).length > 0) : move === null ? undefined : now.bars.tray[move.bar];
        if (bar === undefined) {
          return;
        }
        setDemo({ kind: 'bar', bar, row: move?.row ?? openRows(null, tray, now.bars, bar)[0]!, tick });
      }
      later(FIREWORK_DEMO_MS, () => setDemo((d) => (d?.tick === tick ? null : d)));
    },
    [rounds, goalOf, nextTick, later],
  );
  // Set again by every touch, so a finger that only fidgets never loses it.
  const armHand = useCallback(
    (lead = 0) => {
      stop(handTimer);
      const now = stateRef.current;
      const what = now.phase !== 'build' ? null : now.fuse ? (fuseHand.current ? null : 'fuse') : now.round === 0 && !placed.current ? 'bar' : null;
      if (what === null) {
        return;
      }
      const wait = what === 'fuse' ? HAND_AFTER_MS.fuse : puzzle.ref.nodeId === FIRST_FIREWORK_STOP ? HAND_AFTER_MS.firstStop : HAND_AFTER_MS.later;
      handTimer.current = setTimeout(() => {
        // Not under a finger that holds a bar: it lets go, and the wait starts again.
        if (held.current !== null) {
          return;
        }
        if (what === 'fuse') {
          fuseHand.current = true;
        } else {
          placed.current = true;
        }
        showHand(what);
      }, lead + wait);
    },
    [stop, puzzle.ref.nodeId, showHand],
  );
  const touch = useCallback(() => {
    setDemo(null);
    armHand();
  }, [armHand]);

  // ---------- a bar goes somewhere ----------

  // The bar that stuck out floats home (`from`: from where it is, or was let go).
  const overDue = useRef(false);
  const sentHome = useCallback(
    (now: Play, from?: { readonly x: number; readonly y: number }): Play => {
      if (now.over === null) {
        return now;
      }
      const { bar } = now.over;
      overDue.current = false;
      const { x, y } = from ?? spotOf(now, bar);
      play('return');
      return { ...now, over: null, trips: { ...now.trips, [bar]: { id: nextTick(), from: { x, y, ms: reduced ? 0 : BAR_HOME_MS } } } };
    },
    [spotOf, nextTick, reduced],
  );

  const raiseFuse = useCallback(() => {
    const now = stateRef.current;
    if (now.phase !== 'build' || now.fuse || !isReady(now)) {
      return;
    }
    set({ ...now, fuse: true });
    play('look');
    if (!free) {
      fuseHand.current = false;
    }
    armHand();
  }, [isReady, set, free, armHand]);

  const place = useCallback(
    (bar: number, row: number, from: { readonly x: number; readonly y: number }, ms: number) => {
      // First: touch() sets the hand's wait again, and must know she needs no showing.
      placed.current = true;
      touch();
      // The one that stuck out, put somewhere else before it went home: it never goes home.
      const was = stateRef.current;
      const now = was.over?.bar === bar ? { ...was, over: null } : sentHome(was);
      overDue.current = false;
      const goal = goalOf(now.round);
      const { tray } = rounds[now.round]!;
      const n = tray[bar]!;
      // With reduced motion it is there at once, so its light and its bells are too.
      const lands = reduced ? 0 : ms;
      const tick = nextTick();
      const put = goal === null ? { bars: putOwn(tray, now.bars, bar, row), result: 'full' as const, back: [] } : putBar(goal, tray, now.bars, bar, row);
      const trips: Record<number, Trip> = { ...now.trips, [bar]: { id: tick, from: { x: from.x, y: from.y, ms: lands } } };
      for (const b of put.back) {
        // Let go and sent back in one (SHORT_BAR 'back'): from the finger, not from the barge.
        const spot = b === bar ? from : spotOf(now, b);
        trips[b] = { id: nextTick(), from: { x: spot.x, y: spot.y, ms: reduced ? 0 : BAR_HOME_MS } };
      }
      if (lands > SNAP_MS) {
        later(lands - SNAP_MS / 2, () => play('drop'));
      } else {
        play('drop');
      }
      setAimed(null);
      setHop(null);
      putCounts(without(`${side}-`));
      const base = { ...now, bars: put.bars, trips, help: 0 as const };
      if (goal === null) {
        set({ ...base, row: null, tip: null });
        setKiss({ row, tick, ms: lands });
        bells([n], 0, lands + PAIR_AT_MS);
        if (!now.fuse) {
          later(lands, raiseFuse);
        }
        return;
      }
      const want = goal[row]!;
      if (put.result === 'too-long') {
        set({ ...base, over: { bar, row, k: n - want, id: tick }, row, tip: { kind: 'long', row, k: n - want } });
        setKiss({ row, tick, ms: lands });
        later(lands, () => play('adjust'));
        later(lands + OVER_MS, () => {
          if (stateRef.current.over?.id !== tick) {
            return;
          }
          // Under her finger: when she lets go.
          if (held.current === bar) {
            overDue.current = true;
            return;
          }
          set(sentHome(stateRef.current));
        });
        return;
      }
      if (put.back.length > 0) {
        later(lands, () => play('return'));
      }
      if (put.result !== 'full') {
        const k = want - (put.back.includes(bar) ? n : rowSum(put.bars, tray, row));
        set({ ...base, row, tip: { kind: 'more', row, k } });
        setKiss({ row, tick, ms: lands });
        return;
      }
      set({ ...base, row: null, tip: null });
      setKiss({ row, tick, ms: lands });
      setPairs({ row, n: want, tick, ms: lands });
      bells(range(want).map((i) => i + 1), PAIR_MS, lands + PAIR_AT_MS);
      later(lands + PAIR_AT_MS, () => {
        const s = stateRef.current;
        if (s.phase === 'build' && s.round === now.round) {
          set({ ...s, closed: [...s.closed.filter((r) => r !== row), row] });
        }
      });
      if (isReady(stateRef.current)) {
        later(lands + FUSE_AFTER_MS, raiseFuse);
      }
    },
    [touch, sentHome, goalOf, rounds, reduced, nextTick, spotOf, later, side, set, bells, raiseFuse, isReady, putCounts, without],
  );

  const lastTap = useRef<{ readonly bar: number; readonly at: number } | null>(null);
  const onTapBar = useCallback<FireworkStageProps['onTapBar']>(
    (bar, from) => {
      const now = stateRef.current;
      const again = lastTap.current?.bar === bar && Date.now() - lastTap.current.at < TAP_AGAIN_MS;
      lastTap.current = { bar, at: Date.now() };
      if (now.phase !== 'build' || again) {
        return;
      }
      if (now.over?.bar === bar) {
        touch();
        set(sentHome(now));
        return;
      }
      const { tray } = rounds[now.round]!;
      const open = openRows(goalOf(now.round), tray, now.bars, bar);
      if (open.length === 0) {
        // Nowhere left to go: it hops and rings.
        touch();
        ring(tray[bar]! as MelodyNote, 0.75);
        setHop({ bar, tick: nextTick() });
        return;
      }
      play('pickup');
      place(bar, now.row !== null && open.includes(now.row) ? now.row : open[0]!, from, BAR_FLY_MS);
    },
    [touch, set, sentHome, rounds, goalOf, nextTick, place],
  );

  const rowAt = useCallback(
    (bar: number, y: number) => {
      const now = stateRef.current;
      return geometry === null || now.phase !== 'build' ? null : rowFor(geometry, now.bars.rows.length, openRows(goalOf(now.round), rounds[now.round]!.tray, now.bars, bar), y + geometry.cell / 2);
    },
    [geometry, goalOf, rounds],
  );
  const onDropBar = useCallback<FireworkStageProps['onDropBar']>(
    (bar, x, y) => {
      const now = stateRef.current;
      if (now.phase !== 'build') {
        return 'rejected';
      }
      const row = rowAt(bar, y);
      const was = now.bars.rows.findIndex((r) => r.includes(bar));
      if (row !== null && row === was) {
        return 'same';
      }
      if (row !== null) {
        place(bar, row, { x, y }, SNAP_MS);
        return 'moved';
      }
      if (now.over?.bar === bar) {
        set(sentHome(now, { x, y }));
        return 'moved';
      }
      if (was < 0) {
        return 'rejected';
      }
      // Out of its row, back to the barge.
      play('return');
      const next: Play = { ...now, bars: takeOut(now.bars, bar), trips: { ...now.trips, [bar]: { id: nextTick(), from: { x, y, ms: reduced ? 0 : BAR_HOME_MS } } }, tip: null, help: 0 };
      set({ ...next, fuse: next.fuse && isReady(next) });
      putCounts(without(`${side}-${was}-`));
      return 'moved';
    },
    [rowAt, place, set, sentHome, nextTick, reduced, isReady, side, putCounts, without],
  );
  const onAim = useCallback<FireworkStageProps['onAim']>((bar, y) => setAimed(rowAt(bar, y)), [rowAt]);
  const onLift = useCallback<FireworkStageProps['onLift']>(
    (bar, active) => {
      held.current = active ? bar : null;
      if (active) {
        touch();
        play('pickup');
        return;
      }
      setAimed(null);
      armHand();
      if (overDue.current) {
        set(sentHome(stateRef.current));
      }
    },
    [touch, armHand, set, sentHome],
  );
  const onTapRow = useCallback(
    (row: number) => {
      const now = stateRef.current;
      if (now.phase !== 'build') {
        return;
      }
      touch();
      play('tap');
      set({ ...now, row });
    },
    [touch, set],
  );

  // ---------- counting ----------

  const sayNumber = useCallback(
    (n: number) => {
      if (AUTO_SPEECH.countNumbers && n <= MAX_NUMBER_WORD) {
        say(lang, copyKey(`number.${n}`), {}, false);
      }
    },
    [lang],
  );
  // Blocks, as on every island: each its next number, the same one again
  // nothing, the last one "n in all"; then from the start again.
  const onTapCell = useCallback<FireworkStageProps['onTapCell']>(
    (on, row, i) => {
      const now = stateRef.current;
      if (now.phase !== 'build') {
        return;
      }
      touch();
      const goal = goalOf(now.round);
      const total = on === side ? rowSum(now.bars, rounds[now.round]!.tray, row) : goal![row]!;
      const mine = `${on}-${row}-`;
      const done = [...countsRef.current.keys()].filter((key) => key.startsWith(mine)).length;
      const again = done >= total;
      const base = again ? without(mine) : new Map(countsRef.current);
      if (base.has(cellKey(on, row, i))) {
        return;
      }
      const n = again ? 1 : done + 1;
      play(n === total ? 'counted' : 'count', n);
      sayNumber(n);
      if (n === total && AUTO_SPEECH.countTotal) {
        say(lang, copyKey('count.total'), { n: total }, false);
      }
      putCounts(base.set(cellKey(on, row, i), n));
    },
    [touch, goalOf, side, rounds, sayNumber, lang, putCounts, without],
  );

  // ---------- the match, the firework ----------

  const barsBack = useCallback(() => {
    const now = stateRef.current;
    if (!free || now.phase === 'build') {
      return;
    }
    stop(backTimer);
    gone.set(withTiming(1, { duration: FALL_MS, reduceMotion: KEEP }));
    const key = skyRef.current?.key;
    later(FALL_MS, () => {
      if (skyRef.current?.key === key) {
        putSky(null);
      }
    });
    fly.set(0);
    setDeal((n) => n + 1);
    set({ ...now, trips: Object.fromEntries(Object.keys(now.trips).map((bar) => [bar, { id: nextTick(), from: null }])), fuse: true, phase: 'build' });
  }, [free, stop, gone, later, putSky, fly, set, nextTick]);
  const waitForBars = useCallback(
    (ms: number) => {
      stop(backTimer);
      if (free) {
        backTimer.current = setTimeout(barsBack, ms);
      }
    },
    [stop, free, barsBack],
  );

  const onNext = useCallback(() => {
    const now = stateRef.current;
    if (now.phase !== 'way' || (now.round === last && ending !== 'newyear')) {
      return;
    }
    stop(backTimer);
    set({ ...now, phase: 'leave' });
    gone.set(withTiming(1, { duration: FALL_MS, reduceMotion: KEEP }));
    if (now.round === last) {
      later(SHOW_AFTER_MS, () => setShow('from-rounds'));
      return;
    }
    later(NEXT_IN_MS, () => {
      fly.set(0);
      setDeal((n) => n + 1);
      setKiss(null);
      setPairs(null);
      putCounts(NO_COUNTS);
      set(fresh(now.round + 1));
      armHand();
    });
    later(FALL_MS, () => putSky(null));
  }, [last, ending, stop, set, gone, later, fly, fresh, armHand, putSky, putCounts]);

  // The way on, `now` that everything is up: the stop's own on the last round.
  const wayOut = useCallback(() => {
    const now = stateRef.current;
    if (now.phase === 'build' || now.phase === 'leave') {
      return;
    }
    set({ ...now, phase: 'way' });
    if (now.round === last && ending !== 'newyear') {
      setPassed(true);
    } else if (NEXT_BLOOM_MS !== null) {
      stop(backTimer);
      backTimer.current = setTimeout(onNext, NEXT_BLOOM_MS);
    }
  }, [set, last, ending, stop, onNext]);

  // The latest host, for steps that outlive the render they were set in: the
  // screen draws again the moment the stop is finished.
  const hostRef = useRef(host);
  useEffect(() => {
    hostRef.current = host;
  }, [host]);

  const onFuse = useCallback(() => {
    const now = stateRef.current;
    if (now.phase !== 'build' || !now.fuse || !isReady(now)) {
      return;
    }
    stop(handTimer);
    setDemo(null);
    setAimed(null);
    const { tray } = rounds[now.round]!;
    const rows = free ? numbersOf(now.bars, tray).filter((r) => r.length > 0) : rounds[now.round]!.rows.map((n) => [n]);
    const final = now.round === last;
    play('whoosh');
    set({ ...now, over: null, row: null, tip: null, help: 0, closed: fullRows(now), phase: 'fly' });
    putSky({ key: nextTick(), rows, still: false });
    sparksRef.current = NO_SPARKS;
    setSparks(NO_SPARKS);
    setSparkHop(null);
    gone.set(0);
    at.set(-1);
    at.set(withDelay(openAt, withTiming(BLOOM_MS, { duration: BLOOM_MS, easing: Easing.linear, reduceMotion: KEEP }), KEEP));
    fly.set(0);
    fly.set(withTiming(FLIGHT.end, { duration: FLIGHT.end, easing: Easing.linear, reduceMotion: KEEP }));
    // Every ring's number, left and right.
    const numbers = rows.map((r) => r.reduce((a, b) => a + b, 0)).flatMap((n) => [n, n]);
    bells(numbers, BLOOM_BELL_MS, openAt);
    later(TOLD_AT_MS, () => {
      set({ ...stateRef.current, phase: 'told' });
      setCloudPops((n) => n + 1);
      if (free) {
        setNods((n) => n + 1);
      }
    });
    if (final && ending === 'bridge') {
      const from = lampsAtMs(openAt);
      const pairsOfLamps = BRIDGE_LAMPS / 2;
      range(pairsOfLamps).forEach((i) => later(from + i * LAMP_PAIR_MS, () => setLamps(2 * (i + 1))));
      bells(range(pairsOfLamps).map((i) => i + 1), LAMP_PAIR_MS, from);
      later(from + pairsOfLamps * LAMP_PAIR_MS + 200, () => {
        play('fanfare');
        setCloudPops((n) => n + 1);
        wayOut();
      });
    } else {
      later(WAY_AT_MS, wayOut);
      if (final && ending === null) {
        // Behind the last bell, so the two never run into each other.
        later(openAt + numbers.length * BLOOM_BELL_MS + 80, () => play('success'));
      }
    }
    if (free) {
      waitForBars(openAt + BLOOM_MS + OWN_STAYS_MS);
    }
    // Saved with the press: whatever happens to the rest of it, the stop is done.
    if (final) {
      hostRef.current.onSolved(fireworkWork(puzzle, now.bars.rows));
    }
  }, [isReady, stop, rounds, free, last, set, fullRows, putSky, nextTick, gone, at, openAt, fly, bells, later, ending, wayOut, waitForBars, puzzle]);

  // The open firework's sparks, counted one by one.
  const onTapSky = useCallback(
    (x: number, y: number) => {
      const now = stateRef.current;
      const up = skyRef.current;
      if (geometry === null || up === null || (now.phase !== 'told' && now.phase !== 'way')) {
        return;
      }
      if (free) {
        waitForBars(OWN_STAYS_MS);
      } else if (NEXT_BLOOM_MS !== null && now.phase === 'way' && !(now.round === last && ending !== 'newyear')) {
        stop(backTimer);
        backTimer.current = setTimeout(onNext, NEXT_BLOOM_MS);
      }
      const { bloom } = geometry;
      const heads = bloomHeads(up.rows, bloom.r);
      const far = (i: number) => Math.hypot(bloom.x + heads[i]!.x - x, bloom.y + heads[i]!.y - y);
      const head = range(heads.length).reduce((best, i) => (far(i) < far(best) ? i : best), 0);
      if (far(head) > Math.max(SPARK_REACH, heads[head]!.r * 1.9)) {
        return;
      }
      const all = sparksRef.current.size >= heads.length;
      const base = all ? NO_SPARKS : sparksRef.current;
      setSparkHop({ head, tick: nextTick() });
      if (base.has(head)) {
        return;
      }
      const n = base.size + 1;
      sparksRef.current = new Map(base).set(head, n);
      setSparks(sparksRef.current);
      // Her big ones have more sparks than there are notes to climb.
      play(n === heads.length ? 'counted' : 'count', heads.length > MAX_NUMBER_WORD ? ((n - 1) % 15) + 1 : n);
      sayNumber(n);
      if (n === heads.length && !free && AUTO_SPEECH.countTotal) {
        say(lang, copyKey('feedback.firework.double'), { n: n / 2, t: n }, false);
      }
    },
    [geometry, free, waitForBars, last, ending, stop, onNext, nextTick, sayNumber, lang],
  );

  // ---------- help ----------

  const right = (now: Play) => {
    const side1 = rounds[now.round]!.rows.reduce((a, b) => a + b, 0);
    const final = now.round === last && ending !== 'newyear' && now.phase === 'way';
    return fireworkRightCard({ side: side1, free, bridge: final && ending === 'bridge', next: final || (free && passed) ? host.next() : null });
  };
  const onAskHelp = () => {
    const now = stateRef.current;
    if (now.phase !== 'build') {
      if (now.phase !== 'leave') {
        const { title, detail } = right(now);
        say(lang, title.key, title.params);
        say(lang, detail.key, detail.params, false);
      }
      return;
    }
    touch();
    if (now.fuse) {
      const { title } = fireworkReadyCard(free);
      say(lang, title.key, title.params);
      showHand('fuse');
      return;
    }
    if (free) {
      const task = fireworkTask(true);
      say(lang, task.key, task.params);
      showHand('bar');
      return;
    }
    // All full, the match on its way.
    const help = fireworkHelp(rounds[now.round]!.rows, rounds[now.round]!.tray, now.bars, Math.min(3, now.help + 1) as HelpStep);
    if (help === null) {
      return;
    }
    set({ ...now, help: Math.min(3, now.help + 1) as HelpStep, row: help.row });
    help.said.forEach((l, i) => say(lang, l.key, l.params, i === 0));
    if (help.count) {
      const want = rounds[now.round]!.rows[help.row]!;
      const id = nextTick();
      countId.current = id;
      putCounts(NO_COUNTS);
      range(want).forEach((i) =>
        later(COUNT_STEP_MS * (i + 1), () => {
          const s = stateRef.current;
          if (countId.current !== id || s.phase !== 'build' || s.round !== now.round) {
            return;
          }
          play('count', i + 1);
          putCounts(new Map(countsRef.current).set(cellKey(lit, help.row, i), i + 1));
        }),
      );
    }
    if (help.bar !== null) {
      showHand('bar');
    }
  };
  const countId = useRef(0);
  const onPrompt = () => {
    const now = stateRef.current;
    if (now.phase !== 'build') {
      onAskHelp();
      return;
    }
    touch();
    const task = fireworkTask(free);
    say(lang, task.key, task.params);
  };
  const onRechallenge = () => {
    if (host.onReplay()) {
      voice.stop();
    }
  };

  // ---------- coming, going, coming back ----------

  // The menu open, the parents' area on top, the page out of sight: bells,
  // steps and hand stop at once. Back: everything is where it would have ended.
  const settle = () => {
    const now = stateRef.current;
    overDue.current = false;
    held.current = null;
    if (now.phase === 'build') {
      const still = { ...now, over: null, trips: now.over === null ? now.trips : { ...now.trips, [now.over.bar]: { id: nextTick(), from: null } }, closed: fullRows(now), fuse: isReady(now) };
      if (skyRef.current !== null) {
        putSky(null);
      }
      setLamps(lampsRest);
      set(still);
      armHand();
      return;
    }
    if (now.phase === 'leave') {
      if (now.round === last) {
        setShow('from-rounds');
        return;
      }
      fly.set(0);
      setDeal((n) => n + 1);
      setKiss(null);
      setPairs(null);
      putCounts(NO_COUNTS);
      putSky(null);
      set(fresh(now.round + 1));
      armHand();
      return;
    }
    fly.set(FLIGHT.end);
    // The firework opens from where it was stopped, never all at once (PRD §3.7).
    const since = Math.max(0, at.get());
    if (since === 0) {
      openBloom(at);
    } else if (since < BLOOM_MS) {
      at.set(withTiming(BLOOM_MS, { duration: BLOOM_MS - since, easing: Easing.linear, reduceMotion: KEEP }));
    }
    if (now.round === last && ending === 'bridge') {
      setLamps(BRIDGE_LAMPS);
    }
    wayOut();
    if (free) {
      waitForBars(BLOOM_MS - since + OWN_STAYS_MS);
    }
  };
  const openStop = () => {
    play(host.boss ? 'boss-arrive' : 'arrive');
    play('look');
    if (AUTO_SPEECH.prompt) {
      const task = fireworkTask(free);
      say(lang, task.key, task.params);
    }
    // A boss: the bridge shows itself, its lamps running up the arch once (BossOpening 'night').
    if (host.boss && !reduced) {
      range(BRIDGE_LAMPS + 1).forEach((i) => later(LAMP_WAVE_AT_MS + i * LAMP_WAVE_MS, () => setLamps(i)));
      later(LAMP_WAVE_AT_MS + BRIDGE_LAMPS * LAMP_WAVE_MS + LAMP_WAVE_STAYS_MS, () => setLamps(lampsRest));
    }
    armHand(stageInMs(stateRef.current.bars.rows.length));
  };
  const focused = useIsFocused();
  const visible = useSyncExternalStore(onVisibilityChange, isPageVisible, ON_SCREEN);
  const active = !menuOpen && focused && visible;
  const askShow = () => setHelpTick((n) => n + 1);
  // The latest of each for the effect below, which must run only when `active` changes.
  const latest = useRef({ openStop, settle, onAskHelp });
  useEffect(() => {
    latest.current = { openStop, settle, onAskHelp };
  });
  const helpOnReturn = useRef(false);
  const opened = useRef(false);
  const inShow = show !== null;
  useEffect(() => {
    // The show keeps its own time.
    if (!active || inShow) {
      return;
    }
    const stepsNow = steps.current;
    const t = setTimeout(() => {
      warmBells();
      if (opened.current) {
        latest.current.settle();
      } else {
        opened.current = true;
        if (!reopened) {
          latest.current.openStop();
        }
      }
      if (helpOnReturn.current) {
        helpOnReturn.current = false;
        latest.current.onAskHelp();
      }
    }, 0);
    return () => {
      clearTimeout(t);
      stepsNow.forEach(clearTimeout);
      stepsNow.clear();
      stop(handTimer);
      stop(backTimer);
      notes.current.forEach((cancel) => cancel());
      notes.current = [];
      // A firework on its way waits too: a page out of sight draws no frames,
      // and it would come back wide open in one.
      if (at.get() < BLOOM_MS) {
        cancelAnimation(at);
      }
      setDemo(null);
    };
  }, [active, inShow, reopened, stop, at]);

  // ---------- drawing ----------

  const round = rounds[state.round]!;
  const goal = goalOf(state.round);
  const flying = state.phase !== 'build';
  const told = state.phase === 'told' || state.phase === 'way';
  // What was told stays told while the firework falls and the next one is not there yet.
  const shown = told || state.phase === 'leave';
  const final = state.round === last;
  const own = numbersOf(state.bars, round.tray);
  const total = 2 * round.rows.reduce((a, b) => a + b, 0);
  const help = state.help > 0 && goal !== null ? fireworkHelp(goal, round.tray, state.bars, state.help as HelpStep) : null;
  const feedback: Feedback = shown
    ? right(state)
    : state.fuse
      ? fireworkReadyCard(free)
      : help !== null
        ? help.card
        : state.tip !== null
          ? state.tip.kind === 'more'
            ? fireworkMoreCard(state.tip.k)
            : fireworkLongCard(state.tip.k)
          : fireworkStartCard(free);

  const solved = passed && (free || told);
  const breathe = useBreathe(solved || state.phase === 'way');
  const small = compact || landscape;
  const cloudSize: CloudSize = landscape ? 'side' : compact ? 'compact' : 'regular';
  const task = fireworkTask(free);
  const ready = flying || (goal !== null && fullRows(state).length === goal.length);
  const badge = (
    <Animated.View style={[styles.badgeWrap, entrance]} testID={`cloud-look-${looks}`}>
      <Animated.View style={cloudPop}>
        <Pressable accessibilityRole="button" accessibilityLabel={format(task.key, lang, task.params)} onPress={onPrompt} testID="prompt">
          <TargetCloud size={cloudSize} tone={shown ? 'solved' : host.boss ? 'boss' : 'plain'}>
            {shown && !free ? (
              <Text testID="cloud-total" style={[styles.total, { fontSize: CLOUD[cloudSize].number, lineHeight: CLOUD[cloudSize].number * 1.14, color: colorsFor(hueFor(total)).deep }]}>{total}</Text>
            ) : (
              <Rosette rows={goal === null ? own : goal.map((n) => [n])} size={CLOUD[cloudSize].height * 0.34} on="cloud" lit={goal === null || ready ? 'both' : lit} dot={small ? 4.2 : 5.4} />
            )}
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
  const goesOn = state.phase === 'way' && (!final || ending === 'newyear');
  const parts = goesOn ? (
    <Animated.View style={breathe}>
      <PillButton title={format(copyKey('firework.next'), lang)} icon="play" tone="accent" onPress={onNext} compact={compact} testID="firework-next" />
    </Animated.View>
  ) : flying && !solved ? null : (
    host.actions({ solved, compact, landscape, breathe, again })
  );
  const actions =
    parts === null ? null : (
      <Animated.View key={goesOn ? 'next' : solved ? 'solved' : 'playing'} entering={FadeInDown.duration(220)} style={landscape ? styles.actionsColumn : styles.actionsRow} pointerEvents="box-none">
        {parts}
      </Animated.View>
    );
  // She nods at a tip, and at her own firework when it opens.
  const cue = feedback.tone === 'adjust' ? `${JSON.stringify(feedback.title)}${JSON.stringify(state.bars.rows)}` : nods > 0 ? `nod-${nods}` : null;
  const lean = { tick: looks, dx: landscape ? 0 : 6, dy: landscape ? 6 : 0, delay: 400 };
  const guideAt = compact ? LEVEL_CHROME.guide.compact : LEVEL_CHROME.guide.regular;
  const labels = useMemo<FireworkStageProps['labels']>(() => ({ bar: text.bar, row: text.row, lit: text.lit, fuse: format(copyKey('firework.light'), lang), sky: text.sky }), [text, lang]);
  const open = goal === null ? openRows(null, round.tray, state.bars, null) : openRows(goal, round.tray, state.bars, null);
  // The rail the next bar goes to: under the finger, tapped, or the first one open.
  const hot = aimed ?? (state.row !== null && open.includes(state.row) ? state.row : (open[0] ?? null));
  const ghosts = goal === null ? [] : range(goal.length).filter((row) => (state.bars.rows[row]!.length > 0 && !(state.over?.row === row)) || (help?.ghosts === true && help.row === row) || (state.tip?.kind === 'more' && state.tip.row === row));
  const skyRings = sky === null ? [] : sky.rows.slice(0, 2).map((r) => colorsFor(hueFor(r[0]!)).fill);

  const menuButton = <RoundButton label={<Icon name="menu" size={26} />} accessibilityLabel={text.menu} testID="menu" onPress={() => setMenuOpen(true)} />;
  const card = <AnswerFeedback feedback={feedback} lang={lang} onReplay={onAskHelp} narrow={landscape} compact={compact} />;
  const minis =
    rounds.length > 1 ? (
      <View pointerEvents="none" testID="round-minis" style={landscape ? { position: 'absolute', left: (stageAt?.x ?? 0) + 4, top: insets.top + 6, gap: 4 } : { position: 'absolute', left: insets.left + 10, top: insets.top + (compact ? 6 : 14), flexDirection: 'row', gap: compact ? 1 : 3 }}>
        {rounds.map((r, i) => (
          <Mini key={i} rows={r.rows} done={i < state.round || (i === state.round && shown)} now={i === state.round} />
        ))}
      </View>
    ) : null;
  const menu = menuOpen ? (
    <Animated.View entering={FadeIn.duration(140)} style={[styles.overlay, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10, paddingLeft: insets.left + 10, paddingRight: insets.right + 10 }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} accessibilityLabel={text.close} testID="menu-backdrop" />
      <View style={styles.menuCard} testID="menu-card">
        <ScrollView contentContainerStyle={[styles.menuItems, landscape ? styles.menuItemsWide : null]} bounces={false}>
          {[
            <PillButton key="close" title={text.close} icon="play" tone="accent" onPress={() => setMenuOpen(false)} testID="menu-close" />,
            <PillButton key="help" title={text.help} icon="bulb" onPress={() => { if (inShow) { askShow(); } else { helpOnReturn.current = true; } setMenuOpen(false); }} testID="menu-help" />,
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
  ) : null;

  // New Year's Eve: the countdown and the show fill the screen; over them only
  // the menu's button and Amber, in the corners they always have.
  if (inShow) {
    return (
      <View style={styles.root} testID="firework-play">
        <NewYearShow lang={lang} show={host.show} paused={!active} helpTick={helpTick} arrives={show} actions={host.actions} />
        <Pressable testID="show-amber" accessibilityRole="button" accessibilityLabel={text.amber} onPress={askShow} style={[styles.cornerGuide, { top: insets.top + 10, left: insets.left + 12 }]}>
          <AmberGuide size={48} cue={helpTick > 0 ? `help-${helpTick}` : null} />
        </Pressable>
        <View style={[styles.cornerMenu, { top: insets.top + 10, right: insets.right + 12 }]}>{menuButton}</View>
        {menu}
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }, landscape ? styles.rootRow : null]} testID="firework-play">
      {geometry !== null && stageAt !== null ? (
        <>
          <Harbour width={win.width} height={win.height} waterline={stageAt.y + geometry.waterline} bridge={geometry.bridge} bridgeX={stageAt.x + stageAt.width / 2} lamps={lamps} />
          {sky !== null ? skyRings.map((color, i) => <Reflection key={i} x={stageAt.x + geometry.bloom.x + (skyRings.length === 1 ? 0 : i === 0 ? -42 : 42)} top={stageAt.y + geometry.waterline} width={skyRings.length === 1 ? 110 : i === 0 ? 86 : 64} color={color} at={at} gone={gone} />) : null}
          {/* Before the bridge, not behind it: every spark is there to be counted. */}
          {sky !== null ? <Bloom key={sky.key} rows={sky.rows} size={geometry.bloom.r} x={stageAt.x + geometry.bloom.x} y={stageAt.y + geometry.bloom.y} at={at} gone={gone} mine={free} counts={sparks} hop={sparkHop} /> : null}
        </>
      ) : null}
      {landscape ? (
        <View style={styles.side} testID="level-side">
          <View style={styles.sideTop}>
            <View style={styles.sideCount}>
              <AmberGuide size={LEVEL_CHROME.guide.side} cue={cue} lean={lean} />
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
          <View style={[styles.header, compact ? styles.headerCompact : null]} testID="level-header">
            {badge}
          </View>
          {card}
        </>
      )}
      <View style={styles.stageArea} onLayout={onStageLayout} testID="stage">
        {geometry !== null ? (
          <FireworkStage
            geometry={geometry}
            roundKey={`${state.round}-${deal}`}
            enters={!(free && deal > 0) && !reopened}
            slots={geometry.trays[state.round]!}
            count={state.bars.rows.length}
            goal={goal}
            side={side}
            rows={state.bars.rows}
            trips={state.trips}
            over={state.over}
            closed={state.closed}
            ghosts={ghosts}
            hot={hot}
            counts={counts}
            kiss={kiss}
            pairs={pairs}
            hop={hop}
            fuse={state.fuse}
            flying={flying}
            fly={fly}
            flown={shown}
            open={told}
            demo={demo}
            enabled={!menuOpen}
            labels={labels}
            onTapBar={onTapBar}
            onTapCell={onTapCell}
            onTapRow={onTapRow}
            onDropBar={onDropBar}
            onAim={onAim}
            onLift={onLift}
            onFuse={onFuse}
            onTapSky={onTapSky}
          />
        ) : null}
      </View>
      {landscape ? null : (
        <View style={[styles.footer, compact ? styles.footerCompact : null]} testID="level-footer">
          {actions}
        </View>
      )}
      {minis}
      {landscape ? null : (
        <View pointerEvents="none" style={[styles.cornerGuide, { top: insets.top + (compact ? LEVEL_CHROME.compact.header : LEVEL_CHROME.regular.header) - guideAt.size + guideAt.over, left: insets.left + 12 }]} testID="guide-corner">
          <AmberGuide size={guideAt.size} cue={cue} lean={lean} />
        </View>
      )}
      {landscape ? null : <View style={[styles.cornerMenu, { top: insets.top + 10, right: insets.right + 12 }]}>{menuButton}</View>}
      {menu}
    </View>
  );
}

// A round's own firework in the corner of the sky: an empty place until it has
// been up; then it stays there, small.
const MINI = 28;
function Mini({ rows, done, now }: { readonly rows: ReadonlyArray<number>; readonly done: boolean; readonly now: boolean }) {
  const pop = usePop(done ? 1 : 0, 1.5);
  return (
    <Animated.View testID={done ? 'round-mini-done' : 'round-mini'} style={[styles.mini, pop]}>
      {done ? <Rosette rows={rows.map((n) => [n])} size={10} dot={2.6} line={false} /> : <View style={[styles.miniEmpty, now ? styles.miniNow : null]} />}
    </Animated.View>
  );
}

// The level screen's frame (LevelScreen's styles, the same LEVEL_CHROME heights), at night.
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NIGHT.sky0 },
  rootRow: { flexDirection: 'row' },
  header: { height: LEVEL_CHROME.regular.header, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 16 },
  headerCompact: { height: LEVEL_CHROME.compact.header },
  side: { width: LEVEL_CHROME.sideColumn, alignItems: 'center', paddingTop: 4, paddingBottom: 6, paddingLeft: 8, gap: 4 },
  sideTop: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', minHeight: 48 },
  sideCount: { width: 76, alignItems: 'center' },
  sideTarget: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sideFill: { flex: 1 },
  badgeWrap: { alignItems: 'center' },
  total: { fontFamily: FONT.display, textAlign: 'center' },
  bossStar: { position: 'absolute', top: -2, left: -10, fontSize: 30, color: THEME.amber, textShadowColor: THEME.amberDeep, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  bossStarCompact: { top: 2, left: -8, fontSize: 24 },
  mini: { width: MINI, height: MINI, alignItems: 'center', justifyContent: 'center' },
  miniEmpty: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#6E82BA' },
  miniNow: { borderColor: '#FFE9A8' },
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
