/**
 * Music Island's play (Phase 25a, PRD §4.1, §9.4) in jsdom, on the real
 * catalog's stops, with fake timers. The keyboard is wrapped only to hand its
 * props to the test, so a key going down is exactly what the gesture would
 * report; the piano, the sounds and the voice are recorded in one log with
 * the (fake) time they happened. Phase 25b: the audio clock is the fake
 * clock in seconds, and a note struck for a time ahead is logged when that
 * time comes (unless it is taken back first), as a real context would play it.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { POP_ENTRANCE_RISE_MS, POP_RISE_MS } from '../blocks-ui';
import type { KeyboardProps, ScoreLineProps } from '../blocks-ui';
import { CONTENT_VERSION, chapterId, materialize, nodeId } from '../content';
import type { Lang, Puzzle } from '../content';
import type { BenchState } from '../core';
import { MusicPlay } from './MusicPlay';
import type { MusicHost } from './MusicPlay';
import { STAR_POP_AT_MS, bossOpeningOf } from './BossOpening';
import {
  BLACK_KEY_MISS,
  CHORD_MS,
  DEMO_AFTER_MS,
  DEMO_PRESS_MS,
  DEMO_SHOWN_MS,
  GLISSANDO,
  GLOW_AFTER_WRONG,
  HELP_STEP_MS,
  LISTEN_FIRST,
  LISTEN_GAIN,
  LISTEN_LEAD_MS,
  LISTEN_STEP_MS,
  LIT_MS,
  MULTI_TOUCH,
  NUDGE_AFTER_MS,
  OPEN_LISTEN_LEAD_MS,
  PASS_BUTTONS,
  PASS_BUTTONS_AFTER_MS,
  PASS_CARD_AFTER_MS,
  PASS_SOUND,
  PASS_SOUND_AFTER_MS,
  PHRASE_PAUSE_MS,
  SCHEDULE_AHEAD_MS,
  SCORE_POP_AT_MS,
  SCORE_POP_RISE_MS,
  SPOKEN_SYLLABLES_EN,
  STAR_RISE_MS,
  PLAYBACK_GAIN,
  PLAYBACK_MIN_NOTES,
  PLAYBACK_STEP_MS,
  SAY_SYLLABLE,
  SHORT_PHRASE_MS,
  SYLLABLE_DELAY_MS,
  TUNE_PLAYBACK_AFTER_MS,
  captionKey,
  helpLine,
  judges,
  passLine,
  saysSyllable,
  spokenSyllable,
  titleKey,
} from './melody-hints';
import { KEY_UP_MS, noteTimes, rhythmOf } from './tune-beats';
import { KEY_LABEL_KEY, SAY_SYLLABLE_KEY, musicSettings, reloadMusicSettings, setKeyLabel, setSaySyllable } from './music-settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
// Whether the page is on top (false: the parents' area pushed over it).
const mockFocus = { focused: true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}), useIsFocused: () => mockFocus.focused }));
const mockLog: string[] = [];
const mockStart = { at: 0 };
// Strikes handed to the audio clock ahead of time (when, in fake seconds).
const mockAhead: { key: number; when: number; ahead: number }[] = [];
// Whether the audio clock runs (false: none yet, every note on its timer).
const mockClock = { on: true };
jest.mock('./sound', () => ({
  play: (name: string) => mockLog.push(`${Date.now() - mockStart.at} play ${name}`),
  audioNow: () => (mockClock.on ? (Date.now() - mockStart.at) / 1000 : null),
  strike: (key: number, gain?: number, when?: number) => {
    const line = () => mockLog.push(`${Date.now() - mockStart.at} strike ${key}${gain === undefined ? '' : `@${gain}`}`);
    if (when === undefined) {
      line();
      return () => undefined;
    }
    const ahead = Math.round(when * 1000) - (Date.now() - mockStart.at);
    mockAhead.push({ key, when, ahead });
    if (ahead <= 0) {
      line();
      return () => undefined;
    }
    const t = setTimeout(line, ahead);
    return () => clearTimeout(t);
  },
  setSoundMuted: () => undefined,
  sfx: { isMuted: () => false },
  piano: { isMuted: () => false },
}));
jest.mock('./voice', () => {
  const { format } = jest.requireActual('../content');
  return {
    say: (lang: 'zh' | 'en', key: string, params: Record<string, string | number> = {}, interrupt = true) => mockLog.push(`${Date.now() - mockStart.at} say ${format(key, lang, params)}${interrupt ? '' : ' (after)'}`),
    voice: {
      say: (text: string, _lang: string, { interrupt }: { interrupt: boolean }) => mockLog.push(`${Date.now() - mockStart.at} say ${text}${interrupt ? '' : ' (after)'}`),
      stop: () => undefined,
      isSupported: () => false,
      warm: () => undefined,
    },
  };
});
const mockOrientation = { locks: 0, releases: 0 };
jest.mock('../web-shell/orientation', () => ({
  ...jest.requireActual('../web-shell/orientation'),
  tryLockLandscape: async () => {
    mockOrientation.locks += 1;
    return false;
  },
  release: async () => {
    mockOrientation.releases += 1;
  },
}));
const mockKeyboard: { current: KeyboardProps | null; mounts: number } = { current: null, mounts: 0 };
const mockScore: { current: ScoreLineProps | null } = { current: null };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement: h, useEffect } = jest.requireActual('react');
  return {
    ...actual,
    Keyboard: (props: KeyboardProps) => {
      mockKeyboard.current = props;
      useEffect(() => {
        mockKeyboard.mounts += 1;
      }, []);
      return h(actual.Keyboard, props);
    },
    ScoreLine: (props: ScoreLineProps) => {
      mockScore.current = props;
      return h(actual.ScoreLine, props);
    },
  };
});
// Amber's lean (Phase 25b: timed to the score's pop).
const mockAmber: { lean: { tick: number; delay: number } | null } = { lean: null };
jest.mock('./AmberGuide', () => {
  const actual = jest.requireActual('./AmberGuide');
  const { createElement: h } = jest.requireActual('react');
  return {
    AmberGuide: (props: { lean?: { tick: number; delay: number } }) => {
      mockAmber.lean = props.lean ?? null;
      return h(actual.AmberGuide, props);
    },
  };
});
// Reduced motion, when a test asks for it (Phase 25b walks that branch).
const mockReduced = { on: false };
jest.mock('react-native-reanimated', () => ({ __esModule: true, ...jest.requireActual('react-native-reanimated'), useReducedMotion: () => mockReduced.on }));

const C4 = 60;
const D4 = 62;
const E4 = 64;
const G4 = 67;
const CS4 = 61;
const KEY: Readonly<Record<number, number>> = { 1: 60, 2: 62, 3: 64, 4: 65, 5: 67, 6: 69, 7: 71, 8: 72 };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  jest.useFakeTimers();
  mockStart.at = Date.now();
  mockLog.length = 0;
  mockAhead.length = 0;
  mockClock.on = true;
  mockReduced.on = false;
  mockScore.current = null;
  mockAmber.lean = null;
  mockOrientation.locks = 0;
  mockOrientation.releases = 0;
  mockFocus.focused = true;
  mockKeyboard.current = null;
  mockKeyboard.mounts = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

function setWindow(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

const stop = (n: number): Puzzle => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch7'), nodeId: nodeId(`ch7-n${n}`), attemptVariant: 0, seed: 1 });

interface Recorded {
  readonly solved: BenchState[];
  readonly phrases: number[];
  replays: number;
  exits: number;
}

function hostFor(over: Partial<MusicHost> = {}, rec: Recorded = { solved: [], phrases: [], replays: 0, exits: 0 }): { host: MusicHost; rec: Recorded } {
  const host: MusicHost = {
    finished: false,
    boss: false,
    firstStop: false,
    phrasesDone: 0,
    onPhraseDone: (k) => rec.phrases.push(k),
    onSolved: (w) => rec.solved.push(w),
    onReplay: () => {
      rec.replays += 1;
      return true;
    },
    restartable: false,
    next: () => ({ key: 'feedback.next' as never, params: {} }),
    actions: ({ again }) => createElement(View, { testID: 'host-actions' }, again.round, createElement(Text, { testID: 'next' }, 'next')),
    exit: { title: 'map', icon: 'map', testID: 'menu-map', onPress: () => (rec.exits += 1) },
    ...over,
  };
  return { host, rec };
}

function render(puzzle: Puzzle, host: MusicHost, lang: Lang = 'zh', size: { readonly width: number; readonly height: number } = { width: 667, height: 331 }) {
  setWindow(size.width, size.height);
  act(() => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...size }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <MusicPlay puzzle={puzzle} lang={lang} host={host} />
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
}

const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));
// Turning the phone: react-native-web reports the new window on its next frame.
const turn = (width: number, height: number) => {
  act(() => setWindow(width, height));
  tick(16);
};
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const shown = (el: HTMLElement | null) => el !== null && getComputedStyle(el).display !== 'none';
const kb = () => mockKeyboard.current!;
const tap = (key: number) =>
  act(() => {
    kb().onDown(key, 'down');
    kb().onUp(key);
  });
// A finger landing (or sliding) on a key and staying there.
const hold = (key: number, how: 'down' | 'slide' = 'down') => act(() => kb().onDown(key, how));
// The log from a mark on, without the times.
const mark = () => mockLog.length;
const since = (from: number) => mockLog.slice(from).map((l) => l.slice(l.indexOf(' ') + 1));
// The score: each digit's state (sung / now / ahead) in order.
const score = () => [...container.querySelectorAll('[data-testid^="score-digit-"]')].map((e) => e.getAttribute('data-testid')!.split('-').slice(2).join('-'));
// Opens the stop and plays its first phrase through Amber's listen-first
// (the opening's lead waits for the chime, review S1).
const listenTime = (notes: number) => OPEN_LISTEN_LEAD_MS + notes * LISTEN_STEP_MS;
const lit = () => [...(kb().lit ?? [])];

describe('MusicPlay (Phase 25a)', () => {
  test('the defaults are PRD §11\'s', () => {
    expect([SAY_SYLLABLE, BLACK_KEY_MISS, GLOW_AFTER_WRONG, LISTEN_FIRST, PLAYBACK_MIN_NOTES, LISTEN_STEP_MS, PLAYBACK_STEP_MS, NUDGE_AFTER_MS, DEMO_AFTER_MS, PASS_SOUND]).toEqual(['listen', 'ignore', 1, 'phrase', 3, 500, 420, 8000, 5000, 'after-playback']);
    expect(saysSyllable('listen')).toBe(true);
    expect(saysSyllable('digit-hit')).toBe(false);
    expect(saysSyllable('glow-hit', 'help')).toBe(false);
    expect(saysSyllable('help', 'help')).toBe(true);
    expect(saysSyllable('tap', 'never')).toBe(false);
    expect(saysSyllable('digit-hit', 'always')).toBe(true);
    expect(titleKey(stop(4))).toBe('tune.hotcrossbuns');
    expect(titleKey(stop(9))).toBe('stop.ch7.n9');
    expect(captionKey(stop(1), 'task')).toBe('prompt.melody.glow');
    expect(captionKey(stop(1), 'resume')).toBe('feedback.melody.resume');
    expect(captionKey(stop(1), 'phrase')).toBe('feedback.melody.phrase');
    expect(helpLine(1, 3, 'zh')).toEqual({ key: 'hint.melody.press', params: { syllable: '咪' } });
    expect(helpLine(2, 3, 'en').key).toBe('hint.melody.like');
    expect(helpLine(3, 3, 'en').key).toBe('hint.melody.listen');
    // Review B1, S1, I4, S7, S11.
    expect([MULTI_TOUCH, GLISSANDO, OPEN_LISTEN_LEAD_MS, PASS_BUTTONS, PASS_BUTTONS_AFTER_MS]).toEqual(['every-press', 'sound-only', 900, 'at-once', 300]);
    expect([judges('down', 0), judges('down', Number.POSITIVE_INFINITY), judges('slide', Number.POSITIVE_INFINITY)]).toEqual([true, true, false]);
    expect([judges('down', CHORD_MS - 1, 'first-of-chord'), judges('down', CHORD_MS, 'first-of-chord'), judges('slide', 0, 'every-press', 'judged')]).toEqual([false, true, true]);
    expect([passLine(stop(4), 'en'), passLine(stop(9), 'zh'), passLine(stop(9), 'en')]).toEqual(['You played Hot Cross Buns!', '弹好了！', 'You played it!']);
    expect([bossOpeningOf(stop(4), { boss: true, entrance: false }), bossOpeningOf(stop(1), { boss: false, entrance: false })]).toEqual(['score', null]);
  });

  test('n1 opens: the chime, Amber plays the phrase first (each key down, its name 150 ms after its note, never cutting in); then the key glows; the first stop\'s hand comes after 5 s, with no nudge', () => {
    const { host } = hostFor({ firstStop: true });
    render(stop(1), host);
    tick(0);
    expect(since(0).slice(0, 2)).toEqual(['play arrive', 'play look']);
    expect(q('score-title')?.textContent).toBe('哆 来 咪');
    expect(q('score-caption')?.textContent).toBe('按亮的键');
    expect(score()).toEqual(['0-now']);
    // Nothing glows while Amber plays.
    expect(kb().glow).toBeNull();
    const open = mark();
    // Not under the chime (review S1): the first note waits until it is over.
    tick(LISTEN_LEAD_MS);
    expect(since(open)).toEqual([]);
    tick(OPEN_LISTEN_LEAD_MS - LISTEN_LEAD_MS);
    expect(since(open)).toEqual([`strike ${C4}@${LISTEN_GAIN}`]);
    expect(kb().lit?.has(C4)).toBe(true);
    tick(SYLLABLE_DELAY_MS);
    expect(since(open)).toEqual([`strike ${C4}@${LISTEN_GAIN}`, 'say 哆 (after)']);
    tick(LISTEN_STEP_MS - SYLLABLE_DELAY_MS);
    // Listen-first over: the child's turn, the key glows (a 'glow' stop).
    expect(kb().glow).toBe(C4);
    tick(DEMO_AFTER_MS - 1);
    expect(q('piano-hand')).toBeNull();
    tick(1);
    expect(q('piano-hand')).not.toBeNull();
    const hand = mark();
    tick(DEMO_PRESS_MS);
    expect(since(hand)).toEqual([`strike ${C4}@${LISTEN_GAIN}`]);
    // The right key: a short phrase is not played back; the next comes in and is heard first.
    const t = mark();
    // The hand's key is still shown down (LIT_MS); the child's own press lifts it (review I2).
    expect(lit()).toEqual([C4]);
    tick(100);
    tap(C4);
    expect(q('piano-hand')).toBeNull();
    expect(lit()).toEqual([]);
    tick(SHORT_PHRASE_MS + LISTEN_LEAD_MS);
    // Its name too, on a glow stop; then the next phrase (2), heard first.
    expect(since(t)).toEqual([`strike ${C4}`, 'say 哆 (after)', `strike ${D4}@${LISTEN_GAIN}`]);
    expect(score()).toEqual(['0-now']);
    expect([...container.querySelectorAll('[data-testid="phrase-dot-done"]')]).toHaveLength(1);
  });

  test('a key during listen-first stops Amber and is judged; a black key only sounds and stops nothing', () => {
    render(stop(3), hostFor().host);
    tick(OPEN_LISTEN_LEAD_MS);
    // A black key while Amber plays: it sounds, Amber goes on.
    tap(CS4);
    tick(LISTEN_STEP_MS);
    expect(since(0).filter((l) => l.startsWith('strike '))).toEqual([`strike ${E4}@${LISTEN_GAIN}`, `strike ${CS4}`, `strike ${D4}@${LISTEN_GAIN}`]);
    // The right key (3 2 1: now 3) cuts the rest of the phrase off, 100 ms
    // into Amber's D: the key she pressed comes up with it (review I2).
    tick(100);
    expect(lit()).toEqual([D4]);
    tap(E4);
    expect(lit()).toEqual([]);
    const t = mark();
    tick(2000);
    expect(since(t).filter((l) => l.includes('@0.75'))).toEqual([]);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
  });

  test('★4 (only the score): the boss\'s star pops as it opens (review I1); a wrong key tilts the digit and, after GLOW_AFTER_WRONG, lights the key; a black key never does; the right key moves on', () => {
    render(stop(4), hostFor({ boss: true }).host);
    tick(0);
    expect(since(0).slice(0, 2)).toEqual(['play boss-arrive', 'play look']);
    expect(q('score-star-0')).not.toBeNull();
    tick(STAR_POP_AT_MS);
    expect(q('score-star-1')).not.toBeNull();
    tick(listenTime(3));
    expect(q('score-star-1')).not.toBeNull();
    expect(kb().glow).toBeNull();
    tap(CS4);
    expect(kb().glow).toBeNull();
    tap(G4);
    expect(kb().glow).toBe(E4);
    expect(score()).toEqual(['0-now', '1-ahead', '2-ahead']);
    tap(E4);
    expect(kb().glow).toBeNull();
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    expect(mockLog.filter((l) => l.includes(' play '))).toHaveLength(2);
    // A stop that is no boss has no star.
    act(() => root.unmount());
    root = createRoot(container);
    render(stop(1), hostFor().host);
    tick(1000);
    expect(container.querySelector('[data-testid^="score-star-"]')).toBeNull();
  });

  test('review B1: every finger landing is judged, whatever else is held (another key, a black key, the same key); a finger sliding onto a key only sounds; two fingers at once are both judged, in order', () => {
    render(stop(4), hostFor({ boss: true }).host);
    tick(listenTime(3));
    // A palm on C♯ (never lifted), then the right keys: each moves on.
    hold(CS4);
    hold(E4);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    // E still held too: D lands and is judged.
    hold(D4);
    expect(score()).toEqual(['0-sung', '1-sung', '2-now']);
    // A finger sliding from D onto C (the right key): it sounds, nothing moves.
    const t = mark();
    hold(C4, 'slide');
    expect(since(t)).toEqual([`strike ${C4}`]);
    expect(score()).toEqual(['0-sung', '1-sung', '2-now']);
    // Two fingers in one go, G then C: G is a miss (the key lights), C moves on.
    act(() => {
      kb().onDown(G4, 'down');
      kb().onDown(C4, 'down');
    });
    expect(q('score-caption')?.textContent).toBe('这一句好了，听');
    // Mary (★8): 3 2 1 2 3 3 3, the three 3s by changing fingers, never lifting.
    act(() => root.unmount());
    root = createRoot(container);
    render(stop(8), hostFor({ boss: true }).host);
    tick(OPEN_LISTEN_LEAD_MS + 7 * LISTEN_STEP_MS);
    [E4, D4, C4, D4].forEach(tap);
    hold(E4);
    hold(E4);
    expect(score()).toEqual(['0-sung', '1-sung', '2-sung', '3-sung', '4-sung', '5-sung', '6-now']);
    hold(E4);
    expect(score().every((d) => d.endsWith('sung'))).toBe(true);
    expect(q('score-caption')?.textContent).toBe('这一句好了，听');
  });

  test('a phrase of three notes is played back (420 ms a note) before the next is heard; the card says "that line\'s done"', () => {
    render(stop(3), hostFor().host, 'en');
    tick(listenTime(3));
    [E4, D4, C4].forEach(tap);
    expect(q('score-caption')?.textContent).toBe("That line's done. Listen");
    expect(score()).toEqual(['0-sung', '1-sung', '2-sung']);
    const t = mark();
    tick(PHRASE_PAUSE_MS + 2 * PLAYBACK_STEP_MS);
    // (The names of the three, a glow stop's, said a breath after each key;
    // Phase 25b: in their spoken form, SPOKEN_SYLLABLES_EN, not "mi re do".)
    expect(since(t).filter((l) => l.startsWith('say '))).toEqual(['say me (after)', 'say ray (after)', 'say doe (after)']);
    expect(since(t).filter((l) => l.startsWith('strike '))).toEqual([`strike ${E4}@${PLAYBACK_GAIN}`, `strike ${D4}@${PLAYBACK_GAIN}`, `strike ${C4}@${PLAYBACK_GAIN}`]);
    tick(PLAYBACK_STEP_MS + LISTEN_LEAD_MS);
    // The next phrase (1 2 3), heard first.
    expect(since(t).filter((l) => l.startsWith('strike '))[3]).toBe(`strike ${C4}@${LISTEN_GAIN}`);
    expect(score()).toEqual(['0-now', '1-ahead', '2-ahead']);
  });

  test('★4 played through: saved at once, Amber jumps; the whole tune played back with the paper on its first note, the pass card 300 ms in and its buttons after (Phase 25b); then the fanfare (after the playback, 25a-5b)', () => {
    const { host, rec } = hostFor({ boss: true });
    const puzzle = stop(4);
    render(puzzle, host, 'en');
    const phrases = puzzle.melody!.phrases;
    for (const phrase of phrases) {
      tick(10_000);
      phrase.forEach((d) => tap(KEY[d]!));
    }
    expect(rec.solved).toEqual([puzzle.initial]);
    expect(rec.phrases).toEqual([]);
    // Phase 25b: the tune first; Amber jumps as it is done.
    expect(q('pass-card')).toBeNull();
    expect(q('confetti')).toBeNull();
    expect(container.querySelector('[data-testid^="music-amber-"]')?.getAttribute('data-testid')?.endsWith('-1')).toBe(true);
    const t = mark();
    tick(TUNE_PLAYBACK_AFTER_MS - 1);
    expect(since(t)).toEqual([]);
    // The paper falls with the playback's first note.
    tick(1);
    expect(since(t)).toEqual([`strike ${E4}@${PLAYBACK_GAIN}`]);
    expect(q('confetti')).not.toBeNull();
    expect(q('pass-card')).toBeNull();
    // The card slides down 300 ms into it, its buttons after (review I4: the playback plays on under them).
    tick(PASS_CARD_AFTER_MS);
    expect(q('pass-card')).not.toBeNull();
    expect(q('pass-title')?.textContent).toBe('You played Hot Cross Buns!');
    expect(q('host-actions')).toBeNull();
    tick(PASS_BUTTONS_AFTER_MS);
    expect(q('host-actions')).not.toBeNull();
    expect(q('listen-again')).not.toBeNull();
    // Its last note starts 14 beats in (Phase 30: the song's own rhythm; it was 16 notes of one length).
    tick(14 * PLAYBACK_STEP_MS - PASS_CARD_AFTER_MS - PASS_BUTTONS_AFTER_MS);
    const played = since(t).filter((l) => l.includes(`@${PLAYBACK_GAIN}`));
    expect(played).toHaveLength(17);
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual([]);
    tick(PASS_SOUND_AFTER_MS);
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual(['play fanfare']);
    expect(q('host-actions')).not.toBeNull();
    // Hear it again: the tune once more (its first note at once), no fanfare.
    const again = mark();
    act(() => q('listen-again')!.click());
    tick(20 * PLAYBACK_STEP_MS);
    expect(since(again).filter((l) => l.includes(`@${PLAYBACK_GAIN}`))).toHaveLength(17);
    expect(since(again).filter((l) => l.startsWith('play '))).toEqual([]);
    // Keys still sound, nothing more is judged or saved.
    tap(G4);
    expect(rec.solved).toHaveLength(1);
    act(() => (q('again') as HTMLElement).click());
    expect(rec.replays).toBe(1);
  });

  test('review I4: "hear it again" during the first playback starts the tune over, and the success sound still comes once, after it; turning the phone and back does not throw the paper again (review S10)', () => {
    const { host } = hostFor({ boss: true });
    const puzzle = stop(4);
    render(puzzle, host, 'en');
    for (const phrase of puzzle.melody!.phrases) {
      tick(10_000);
      phrase.forEach((d) => tap(KEY[d]!));
    }
    tick(TUNE_PLAYBACK_AFTER_MS);
    const paper = q('confetti');
    expect(paper).not.toBeNull();
    tick(4 * PLAYBACK_STEP_MS);
    const t = mark();
    act(() => q('listen-again')!.click());
    tick(16 * PLAYBACK_STEP_MS + PASS_SOUND_AFTER_MS);
    expect(since(t).filter((l) => l.includes(`@${PLAYBACK_GAIN}`))).toHaveLength(17);
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual(['play fanfare']);
    act(() => q('listen-again')!.click());
    tick(20 * PLAYBACK_STEP_MS);
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual(['play fanfare']);
    turn(375, 812);
    turn(667, 331);
    expect(q('confetti')).toBe(paper);
  });

  test('a stop with no song: its name on the score, "You played it!" on the pass card (review S7)', () => {
    const puzzle = stop(3);
    render(puzzle, hostFor().host, 'en');
    expect(q('score-title')?.textContent).toBe('Three notes');
    for (const phrase of puzzle.melody!.phrases) {
      tick(10_000);
      phrase.forEach((d) => tap(KEY[d]!));
    }
    tick(TUNE_PLAYBACK_AFTER_MS + PASS_CARD_AFTER_MS);
    expect(q('pass-title')?.textContent).toBe('You played it!');
  });

  test('a stop that saves its phrases reports each one done; opened with phrases saved it carries on from the next ("carry on from last time")', () => {
    const puzzle = stop(15);
    const first = hostFor();
    render(puzzle, first.host, 'en');
    tick(10_000);
    puzzle.melody!.phrases[0]!.forEach((d) => tap(KEY[d]!));
    expect(first.rec.phrases).toEqual([1]);
    act(() => root.unmount());
    root = createRoot(container);
    const back = hostFor({ phrasesDone: 2 });
    render(puzzle, back.host, 'en');
    expect(q('score-caption')?.textContent).toBe('Carry on from last time');
    expect([...container.querySelectorAll('[data-testid="phrase-dot-done"]')]).toHaveLength(2);
    tick(0);
    const t = mark();
    tick(OPEN_LISTEN_LEAD_MS);
    // Phrase 3 of Do-Re-Mi starts on mi.
    expect(since(t)).toEqual([`strike ${E4}@${LISTEN_GAIN}`]);
    tick(10_000);
    puzzle.melody!.phrases[2]!.forEach((d) => tap(KEY[d]!));
    expect(back.rec.phrases).toEqual([3]);
    // A stop that saves nothing reports nothing.
    act(() => root.unmount());
    root = createRoot(container);
    const plain = hostFor();
    render(stop(3), plain.host);
    tick(10_000);
    [E4, D4, C4].forEach(tap);
    expect(plain.rec.phrases).toEqual([]);
  });

  test('help: the nudge at 8 s lights the key and drops the digit, the hand 5 s later; the bulb\'s three steps say press mi / like this / listen, the third played slowly', () => {
    render(stop(4), hostFor().host);
    tick(listenTime(3));
    expect(kb().glow).toBeNull();
    tick(NUDGE_AFTER_MS);
    expect(kb().glow).toBe(E4);
    expect(q('piano-hand')).toBeNull();
    tick(DEMO_AFTER_MS);
    expect(q('piano-hand')).not.toBeNull();
    // The nudge and the hand came by themselves: the bulb still starts at its first step (review S3).
    const first = mark();
    act(() => q('music-help')!.click());
    expect(since(first)).toEqual(['say 按 咪']);
    // A touch starts the clock again.
    tap(E4);
    expect(kb().glow).toBeNull();
    tick(NUDGE_AFTER_MS - 1);
    expect(kb().glow).toBeNull();
    // The bulb.
    const t = mark();
    act(() => q('music-help')!.click());
    expect(kb().glow).toBe(D4);
    expect(since(t)).toEqual(['say 按 来']);
    act(() => q('music-help')!.click());
    expect(q('piano-hand')).not.toBeNull();
    expect(since(t).slice(1)).toEqual(['say 像这样']);
    const third = mark();
    act(() => q('music-help')!.click());
    expect(since(third)).toEqual(['say 听我弹一遍']);
    tick(LISTEN_LEAD_MS + 2 * HELP_STEP_MS);
    expect(since(third).filter((l) => l.includes('strike'))).toEqual([`strike ${E4}@${LISTEN_GAIN}`, `strike ${D4}@${LISTEN_GAIN}`, `strike ${C4}@${LISTEN_GAIN}`]);
    // Back where the child stopped: 2 is still now.
    tick(HELP_STEP_MS);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
  });

  test('a digit on the score: its note, a hop, its name; not help; tapped while the hand is out, the hand still goes (review I2)', () => {
    render(stop(4), hostFor().host);
    tick(listenTime(3));
    const t = mark();
    act(() => q('score-digit-2-ahead')!.click());
    expect(since(t)).toEqual([`strike ${C4}`, 'say 哆']);
    expect(kb().glow).toBeNull();
    tick(NUDGE_AFTER_MS + DEMO_AFTER_MS + DEMO_PRESS_MS);
    expect(q('piano-hand')).not.toBeNull();
    expect(lit()).toEqual([E4]);
    act(() => q('score-digit-1-ahead')!.click());
    tick(DEMO_SHOWN_MS);
    expect(q('piano-hand')).toBeNull();
    expect(lit()).toEqual([]);
  });

  test('upright: the turn card in the same tree (the keyboard stays mounted), every timer stops, a key Amber held comes up; turned back, the phrase again from the note the child is on; the lock is the host\'s to release (review I3)', () => {
    const { host, rec } = hostFor();
    render(stop(4), host);
    tick(listenTime(3));
    tap(E4);
    const mounts = mockKeyboard.mounts;
    // The bulb's third step: Amber plays the phrase again, slowly; upright in the middle of her first note.
    act(() => q('music-help')!.click());
    act(() => q('music-help')!.click());
    act(() => q('music-help')!.click());
    tick(LISTEN_LEAD_MS + 50);
    expect(lit()).toEqual([E4]);
    turn(375, 812);
    tick(LIT_MS);
    expect(lit()).toEqual([]);
    expect(q('turn-card')).not.toBeNull();
    expect(shown(q('music-page'))).toBe(false);
    const t = mark();
    tick(30_000);
    expect(since(t)).toEqual([]);
    act(() => q('turn-card-touch')!.click());
    expect(mockOrientation.locks).toBe(1);
    const back = mark();
    turn(667, 331);
    expect(q('turn-card')).toBeNull();
    expect(mockKeyboard.mounts).toBe(mounts);
    tick(LISTEN_LEAD_MS + LISTEN_STEP_MS);
    // From the note the child is on (2, then 1).
    expect(since(back).filter((l) => l.includes('strike'))).toEqual([`strike ${D4}@${LISTEN_GAIN}`, `strike ${C4}@${LISTEN_GAIN}`]);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    // The turn card's map button is the host's way out.
    turn(375, 812);
    act(() => q('turn-map')!.click());
    expect(rec.exits).toBe(1);
    act(() => root.unmount());
    root = createRoot(container);
    expect(mockOrientation.releases).toBe(0);
  });

  test('review S2: the menu and the parents\' area pause both clocks; closed, the phrase again from the note the child is on; help asked for from the menu comes once it is closed', () => {
    render(stop(4), hostFor().host);
    tick(listenTime(3));
    tap(E4);
    act(() => q('menu')!.click());
    const t = mark();
    tick(30_000);
    expect(since(t)).toEqual([]);
    expect(kb().glow).toBeNull();
    act(() => q('menu-close')!.click());
    tick(LISTEN_LEAD_MS + LISTEN_STEP_MS);
    expect(since(t).filter((l) => l.includes('strike'))).toEqual([`strike ${D4}@${LISTEN_GAIN}`, `strike ${C4}@${LISTEN_GAIN}`]);
    // The parents' area over the page.
    tick(LISTEN_STEP_MS);
    act(() => {
      mockFocus.focused = false;
      root.render(
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 667, height: 331 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
            <MusicPlay puzzle={stop(4)} lang="zh" host={hostFor().host} />
          </SafeAreaProvider>
        </GestureHandlerRootView>,
      );
    });
    const away = mark();
    tick(30_000);
    expect(since(away)).toEqual([]);
    // Help from the menu: step 1, once the menu has closed.
    act(() => {
      mockFocus.focused = true;
      root.render(
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 667, height: 331 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
            <MusicPlay puzzle={stop(4)} lang="zh" host={hostFor().host} />
          </SafeAreaProvider>
        </GestureHandlerRootView>,
      );
    });
    tick(LISTEN_LEAD_MS);
    expect(since(away).filter((l) => l.includes('strike'))).toEqual([`strike ${D4}@${LISTEN_GAIN}`]);
    act(() => q('menu')!.click());
    const help = mark();
    act(() => q('menu-help')!.click());
    tick(0);
    expect(since(help)).toEqual(['say 按 来']);
    expect(kb().glow).toBe(D4);
  });

  test('upright from the start: nothing plays until the phone is turned', () => {
    render(stop(1), hostFor().host, 'zh', { width: 375, height: 812 });
    tick(10_000);
    expect(mockLog).toEqual([]);
    turn(667, 331);
    expect(since(0).slice(0, 2).map((l) => l.split(' ').slice(0, 2).join(' '))).toEqual(['play arrive', 'play look']);
  });

  test('a finished stop opens on its pass card with the way on; the bulb plays the tune; the menu starts it over', () => {
    const { host, rec } = hostFor({ finished: true, restartable: true });
    render(stop(8), host, 'en');
    tick(0);
    expect(mockLog).toEqual([]);
    expect(q('pass-title')?.textContent).toBe('You played Mary Had a Little Lamb!');
    expect(q('host-actions')).not.toBeNull();
    expect(score().every((s) => s.endsWith('sung'))).toBe(true);
    act(() => q('music-help')!.click());
    tick(30 * PLAYBACK_STEP_MS);
    expect(mockLog.filter((l) => l.includes(`@${PLAYBACK_GAIN}`))).toHaveLength(26);
    act(() => q('menu')!.click());
    act(() => q('menu-restart')!.click());
    expect(rec.replays).toBe(1);
    act(() => q('menu')!.click());
    act(() => q('menu-map')!.click());
    expect(rec.exits).toBe(1);
  });
});

describe('MusicPlay (Phase 25b)', () => {
  const amber = () => container.querySelector('[data-testid^="music-amber-"]')!.getAttribute('data-testid')!.split('-').slice(2).map(Number);

  afterEach(() => {
    localStorage.removeItem(KEY_LABEL_KEY);
    localStorage.removeItem(SAY_SYLLABLE_KEY);
    act(() => reloadMusicSettings());
  });

  test('the new knobs, and the sung names as the voice is given them (25a review risk 4)', () => {
    expect([SCHEDULE_AHEAD_MS, SCORE_POP_RISE_MS, SCORE_POP_AT_MS, STAR_RISE_MS, PASS_CARD_AFTER_MS]).toEqual([150, 220, 230, 140, 300]);
    // usePop's own rises (review S3), not copies of them.
    expect([SCORE_POP_RISE_MS, STAR_RISE_MS]).toEqual([POP_ENTRANCE_RISE_MS, POP_RISE_MS]);
    expect(SPOKEN_SYLLABLES_EN).toEqual({ 1: 'doe', 2: 'ray', 3: 'me', 4: 'fah', 5: 'so', 6: 'la', 7: 'tea', 8: 'high doe' });
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((d) => spokenSyllable(d as 1, 'zh'))).toEqual(['哆', '来', '咪', '发', '唆', '拉', '西', '高音哆']);
    // Help's "Press mi" names the note as the keys write it (review S6), not "Press me".
    expect(helpLine(1, 3, 'en').params).toEqual({ syllable: 'mi' });
    expect(helpLine(1, 7, 'en').params).toEqual({ syllable: 'ti' });
    expect(helpLine(1, 3, 'zh').params).toEqual({ syllable: '咪' });
    // The settings before any parent touched them: the code's defaults.
    expect(musicSettings()).toEqual({ label: 'jianpu', syllables: 'listen' });
  });

  test('the opening: a stop\'s score pops in with the look chime, Amber leaning in as it does; a boss\'s star pops first ("score"), the strip after it', () => {
    render(stop(1), hostFor().host);
    // Before the stop opens the strip waits small for its entrance (review S2).
    expect(mockScore.current?.entranceAhead).toBe(true);
    tick(0);
    expect(mockScore.current?.entranceAhead).toBe(false);
    expect(mockScore.current).toMatchObject({ entrance: 1, entranceDelay: SCORE_POP_AT_MS, starPops: 0 });
    expect(mockAmber.lean).toMatchObject({ tick: 1, delay: SCORE_POP_AT_MS });
    act(() => root.unmount());
    root = createRoot(container);
    render(stop(4), hostFor({ boss: true }).host);
    tick(0);
    expect(mockScore.current).toMatchObject({ entrance: 1, entranceDelay: STAR_POP_AT_MS + STAR_RISE_MS, starPops: 0 });
    tick(STAR_POP_AT_MS);
    expect(mockScore.current?.starPops).toBe(1);
    expect(mockAmber.lean?.delay).toBe(STAR_POP_AT_MS + STAR_RISE_MS);
  });

  test('Amber nods lightly with each note she plays first, shakes her head at a wrong key (not a black one), jumps once when the tune is done', () => {
    const puzzle = stop(4);
    render(puzzle, hostFor({ boss: true }).host);
    expect(amber()).toEqual([0, 0, 0]);
    tick(listenTime(3));
    expect(amber()).toEqual([0, 3, 0]);
    tap(CS4);
    expect(amber()).toEqual([0, 3, 0]);
    tap(G4);
    expect(amber()).toEqual([1, 3, 0]);
    for (const [i, phrase] of puzzle.melody!.phrases.entries()) {
      if (i > 0) {
        tick(10_000);
      }
      phrase.forEach((d) => tap(KEY[d]!));
    }
    expect(amber()[2]).toBe(1);
  });

  test('25a review risk 5: Amber\'s notes are handed to the audio clock SCHEDULE_AHEAD_MS early at their exact time; one handed over and then cut off by the child\'s key never sounds; with no running clock they are struck on their timers', () => {
    render(stop(3), hostFor().host);
    tick(OPEN_LISTEN_LEAD_MS - SCHEDULE_AHEAD_MS - 1);
    expect(mockAhead).toEqual([]);
    tick(1);
    expect(mockAhead).toEqual([{ key: E4, when: OPEN_LISTEN_LEAD_MS / 1000, ahead: SCHEDULE_AHEAD_MS }]);
    expect(mockLog.filter((l) => l.includes('strike'))).toEqual([]);
    tick(SCHEDULE_AHEAD_MS);
    expect(mockLog.filter((l) => l.includes('strike'))).toEqual([`${OPEN_LISTEN_LEAD_MS} strike ${E4}@${LISTEN_GAIN}`]);
    // Amber's D is handed over at 1250 for 1400; the child's right key at 1300 takes it back.
    tick(LISTEN_STEP_MS - 100);
    expect(mockAhead.map((a) => a.key)).toEqual([E4, D4]);
    tap(E4);
    tick(3000);
    expect(mockLog.filter((l) => l.includes(`strike ${D4}@`))).toEqual([]);
    // No running clock (none made yet): on the timer, exactly when due.
    act(() => root.unmount());
    root = createRoot(container);
    mockClock.on = false;
    mockAhead.length = 0;
    const t = mark();
    mockStart.at = Date.now();
    render(stop(3), hostFor().host);
    tick(OPEN_LISTEN_LEAD_MS + LISTEN_STEP_MS);
    expect(mockAhead).toEqual([]);
    expect(mockLog.slice(t).filter((l) => l.includes('strike'))).toEqual([`${OPEN_LISTEN_LEAD_MS} strike ${E4}@${LISTEN_GAIN}`, `${OPEN_LISTEN_LEAD_MS + LISTEN_STEP_MS} strike ${D4}@${LISTEN_GAIN}`]);
  });

  test('the parents\' area switches (localStorage, not the archive): the keys say digits and names; the sung names only when help is asked for', () => {
    act(() => {
      setKeyLabel('both');
      setSaySyllable('help');
    });
    expect([localStorage.getItem(KEY_LABEL_KEY), localStorage.getItem(SAY_SYLLABLE_KEY)]).toEqual(['both', 'help']);
    render(stop(1), hostFor().host);
    expect(kb().label).toBe('both');
    expect(kb().syllables).toEqual(['哆', '来', '咪', '发', '唆', '拉', '西', '高音哆']);
    tick(listenTime(1));
    // Amber played the 1, said nothing; the right key on a glow stop says nothing either.
    expect(mockLog.filter((l) => l.includes(' say '))).toEqual([]);
    tap(C4);
    tick(SHORT_PHRASE_MS + listenTime(1));
    expect(mockLog.filter((l) => l.includes(' say '))).toEqual([]);
    // A tap on the score still says it (now the 2).
    act(() => q('score-digit-0-now')!.click());
    expect(mockLog.filter((l) => l.includes(' say ')).map((l) => l.slice(l.indexOf(' ') + 1))).toEqual(['say 来']);
    // Changed while the page is open (the parents' area over it): seen at once.
    act(() => setKeyLabel('none'));
    expect(kb().label).toBe('none');
    expect(kb().syllables).toBeUndefined();
    // A value the parents' area does not offer, from an old browser: honoured if valid, else the default.
    localStorage.setItem(SAY_SYLLABLE_KEY, 'never');
    localStorage.setItem(KEY_LABEL_KEY, 'colours');
    act(() => reloadMusicSettings());
    expect(musicSettings()).toEqual({ label: 'jianpu', syllables: 'never' });
  });

  test('reduced motion, the whole branch: everything still plays and nothing moves (no paper, the hand still on the key, the turn card\'s phone still beside an arrow, the score and keys told)', () => {
    mockReduced.on = true;
    const puzzle = stop(4);
    render(puzzle, hostFor({ boss: true }).host);
    const paper = () => q('score-paper')!.style.transform;
    expect(paper()).toContain('scale(1)');
    tick(0);
    expect(kb().reducedMotion).toBe(true);
    expect(mockScore.current?.reducedMotion).toBe(true);
    // The strip stays as it is through its entrance (the hooks' own branch: juice.test).
    tick(STAR_POP_AT_MS + STAR_RISE_MS + 100);
    expect(paper()).toContain('scale(1)');
    for (const [i, phrase] of puzzle.melody!.phrases.entries()) {
      tick(i === 0 ? listenTime(3) : 10_000);
      phrase.forEach((d) => tap(KEY[d]!));
    }
    const end = mark();
    tick(TUNE_PLAYBACK_AFTER_MS + PASS_CARD_AFTER_MS + PASS_BUTTONS_AFTER_MS);
    // The playback is still there; the paper is not.
    expect(q('confetti')).toBeNull();
    expect(q('pass-card')).not.toBeNull();
    expect(q('host-actions')).not.toBeNull();
    tick(20 * PLAYBACK_STEP_MS);
    expect(since(end).filter((l) => l.includes(`@${PLAYBACK_GAIN}`))).toHaveLength(17);
    // The hand (n1): there, still, for as long as it shows.
    act(() => root.unmount());
    root = createRoot(container);
    render(stop(1), hostFor({ firstStop: true }).host);
    tick(listenTime(1) + DEMO_AFTER_MS);
    expect(q('piano-hand')).not.toBeNull();
    expect(getComputedStyle(q('piano-hand')!).opacity).not.toBe('0');
    expect(kb().glow).toBe(C4);
    // Upright: the phone holds still beside a turning arrow.
    turn(375, 812);
    expect(q('turn-arrow')).not.toBeNull();
  });

  test('25b review S7: a note handed to the audio clock and not yet sounded is taken back whatever stops Amber: the phone turned, the menu, the parents\' area, "hear it again"', () => {
    // stop(3) opens E D C: Amber's D is handed over at 1250 for 1400.
    const handed = OPEN_LISTEN_LEAD_MS + LISTEN_STEP_MS - SCHEDULE_AHEAD_MS + 50;
    const dSounded = () => mockLog.filter((l) => l.includes(`strike ${D4}@`));
    const fresh = () => {
      act(() => root.unmount());
      root = createRoot(container);
      mockLog.length = 0;
      mockAhead.length = 0;
      mockStart.at = Date.now();
    };
    const page = (focused: boolean) =>
      act(() => {
        mockFocus.focused = focused;
        root.render(
          <GestureHandlerRootView>
            <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 667, height: 331 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
              <MusicPlay puzzle={stop(3)} lang="zh" host={hostFor().host} />
            </SafeAreaProvider>
          </GestureHandlerRootView>,
        );
      });
    // Turned upright.
    render(stop(3), hostFor().host);
    tick(handed);
    expect(mockAhead.map((a) => a.key)).toEqual([E4, D4]);
    turn(375, 812);
    tick(3000);
    expect(dSounded()).toEqual([]);
    // The menu.
    fresh();
    render(stop(3), hostFor().host);
    tick(handed);
    expect(mockAhead.map((a) => a.key)).toEqual([E4, D4]);
    act(() => q('menu')!.click());
    tick(3000);
    expect(dSounded()).toEqual([]);
    // The parents' area pushed over the page.
    fresh();
    page(true);
    tick(handed);
    expect(mockAhead.map((a) => a.key)).toEqual([E4, D4]);
    page(false);
    tick(3000);
    expect(dSounded()).toEqual([]);
    mockFocus.focused = true;
    // "Hear it again" in the middle of the finished tune: its second note (D at 420) is taken back, the tune starts over.
    fresh();
    render(stop(3), hostFor({ finished: true }).host);
    tick(0);
    act(() => q('listen-again')!.click());
    tick(PLAYBACK_STEP_MS - SCHEDULE_AHEAD_MS + 50);
    expect(mockAhead.map((a) => a.key)).toEqual([E4, D4]);
    const again = Date.now() - mockStart.at;
    act(() => q('listen-again')!.click());
    tick(PLAYBACK_STEP_MS + 10);
    expect(mockLog.filter((l) => l.includes('strike'))).toEqual([`0 strike ${E4}@${PLAYBACK_GAIN}`, `${again} strike ${E4}@${PLAYBACK_GAIN}`, `${again + PLAYBACK_STEP_MS} strike ${D4}@${PLAYBACK_GAIN}`]);
  });

  test('25b review S4: the finished tune\'s playback cut off once its buttons are out shows the whole tune done: the last phrase, every digit sung, every dot amber', () => {
    const puzzle = stop(4);
    const phrases = puzzle.melody!.phrases;
    render(puzzle, hostFor({ boss: true }).host);
    for (const phrase of phrases) {
      tick(10_000);
      phrase.forEach((d) => tap(KEY[d]!));
    }
    // The buttons are out; the playback is in its second phrase.
    tick(TUNE_PLAYBACK_AFTER_MS + 4 * PLAYBACK_STEP_MS + 10);
    expect(q('host-actions')).not.toBeNull();
    expect(mockScore.current?.phrase).toBe(1);
    turn(375, 812);
    tick(3000);
    turn(667, 331);
    tick(0);
    expect(mockScore.current).toMatchObject({ phrase: phrases.length - 1, now: null, phrasesDone: phrases.length, digits: phrases[phrases.length - 1] });
    expect(score().every((st) => st.endsWith('sung'))).toBe(true);
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(phrases.length);
    expect(q('host-actions')).not.toBeNull();
    // Nothing more plays by itself.
    const t = mark();
    tick(30_000);
    expect(since(t)).toEqual([]);
  });

  test('25b review: the page out of sight (another tab, the app switcher, a locked phone) pauses both clocks as the menu does, and takes back the note handed over; back in sight, the phrase again from the note the child is on', () => {
    const state = { hidden: false };
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (state.hidden ? 'hidden' : 'visible') });
    const flip = (hidden: boolean) =>
      act(() => {
        state.hidden = hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    try {
      render(stop(4), hostFor().host);
      tick(listenTime(3));
      tap(E4);
      // The bulb's third step: Amber plays the phrase again slowly; its E is handed over, not yet sounded.
      act(() => q('music-help')!.click());
      act(() => q('music-help')!.click());
      act(() => q('music-help')!.click());
      tick(LISTEN_LEAD_MS - SCHEDULE_AHEAD_MS + 50);
      expect(mockAhead.at(-1)).toMatchObject({ key: E4, ahead: SCHEDULE_AHEAD_MS });
      const t = mark();
      flip(true);
      tick(30_000);
      expect(since(t)).toEqual([]);
      expect(kb().glow).toBeNull();
      expect(q('piano-hand')).toBeNull();
      // Back: the phrase again from the 2 (D, then C), not the bulb's slow playing.
      flip(false);
      tick(LISTEN_LEAD_MS + LISTEN_STEP_MS);
      expect(since(t).filter((l) => l.includes('strike'))).toEqual([`strike ${D4}@${LISTEN_GAIN}`, `strike ${C4}@${LISTEN_GAIN}`]);
      expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});

// A child who knows the song does not wait for the playback (Phase 28, review
// gameplay-2): her key stops it and is the next phrase's first note.
describe('MusicPlay: played straight through (Phase 28)', () => {
  const STOPS = Array.from({ length: 17 }, (_, i) => i + 1);
  const notesOfStop = (n: number) => stop(n).melody!.phrases.flat();

  test.each(STOPS)('stop %i: every note right, one after another without a break, finishes it (250, 600 and 1338 ms a note)', (n) => {
    for (const pace of [250, 600, 1338]) {
      const { host, rec } = hostFor();
      render(stop(n), host);
      tick(200);
      const notes = notesOfStop(n);
      notes.forEach((d, i) => {
        expect(rec.solved).toHaveLength(0);
        tap(KEY[d]!);
        if (i < notes.length - 1) {
          tick(pace);
        }
      });
      expect([n, pace, rec.solved.length]).toEqual([n, pace, 1]);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  // Hot Cross Buns: 3 2 1 | 3 2 1 | …
  const toPlayback = () => {
    render(stop(4), hostFor({ boss: true }).host);
    tick(listenTime(3));
    [E4, D4, C4].forEach(tap);
    expect(q('score-caption')?.textContent).toBe('这一句好了，听');
  };
  const amber = (from: number) => since(from).filter((l) => l.includes('@'));

  test('her key stops the playback, a note already handed over included; the next phrase is on the score, its first digit sung', () => {
    toPlayback();
    // Amber's E has sounded, her D is handed over for 420 ms later.
    tick(PHRASE_PAUSE_MS + PLAYBACK_STEP_MS - SCHEDULE_AHEAD_MS + 50);
    expect(mockAhead.at(-1)).toMatchObject({ key: D4, ahead: SCHEDULE_AHEAD_MS });
    const t = mark();
    tap(E4);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    expect(q('score-caption')).toBeNull();
    expect(lit()).toEqual([]);
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(1);
    // Nothing of Amber's after it, and the next phrase is not started over by an old timer.
    tick(5000);
    expect(amber(t)).toEqual([]);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
  });

  test('a wrong key stops it too and is a miss on the next phrase, helped as any other', () => {
    toPlayback();
    tick(PHRASE_PAUSE_MS + 50);
    const t = mark();
    tap(G4);
    expect(score()).toEqual(['0-now', '1-ahead', '2-ahead']);
    expect(kb().glow).toBe(E4);
    tick(5000);
    expect(amber(t)).toEqual([]);
    tap(E4);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
  });

  test.each([
    ['a second finger on the key beside it, 15 ms after', D4, 15],
    ['the last key once more, 200 ms after', C4, 200],
  ])('no try at the next phrase, it only sounds: %s; Amber plays back and then plays the next phrase first', (_, key, after) => {
    toPlayback();
    tick(after);
    const t = mark();
    tap(key);
    expect(since(t).filter((l) => l.includes('strike'))).toHaveLength(1);
    expect(q('score-caption')?.textContent).toBe('这一句好了，听');
    tick(PHRASE_PAUSE_MS + 3 * PLAYBACK_STEP_MS + listenTime(3));
    expect(amber(t)).toEqual([...[E4, D4, C4].map((k) => `strike ${k}@${PLAYBACK_GAIN}`), ...[E4, D4, C4].map((k) => `strike ${k}@${LISTEN_GAIN}`)]);
    expect(score()).toEqual(['0-now', '1-ahead', '2-ahead']);
    expect(kb().glow).toBeNull();
    expect(container.querySelector('[data-testid^="music-amber-"]')!.getAttribute('data-testid')).toMatch(/^music-amber-0-/);
  });

  test('after a phrase of one note too: do twice is not a wrong re', () => {
    render(stop(1), hostFor().host);
    tick(listenTime(1));
    tap(C4);
    tick(100);
    const t = mark();
    tap(C4);
    tick(SHORT_PHRASE_MS + listenTime(1));
    expect(amber(t)).toEqual([`strike ${D4}@${LISTEN_GAIN}`]);
  });

  test('the right key counts however soon it comes', () => {
    toPlayback();
    tick(100);
    const t = mark();
    tap(E4);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
    tick(5000);
    expect(amber(t)).toEqual([]);
  });

  test('a black key and a finger sliding by only sound: the playback goes on, then the next phrase is heard first', () => {
    toPlayback();
    tick(PHRASE_PAUSE_MS + 50);
    const t = mark();
    tap(CS4);
    hold(E4, 'slide');
    tick(3 * PLAYBACK_STEP_MS + LISTEN_LEAD_MS);
    expect(amber(t)).toEqual([`strike ${D4}@${PLAYBACK_GAIN}`, `strike ${C4}@${PLAYBACK_GAIN}`, `strike ${E4}@${LISTEN_GAIN}`]);
  });

  test('the whole tune played back at the end is not cut by a key', () => {
    const { host, rec } = hostFor();
    render(stop(4), host);
    tick(200);
    notesOfStop(4).forEach((d) => tap(KEY[d]!));
    expect(rec.solved).toHaveLength(1);
    tick(TUNE_PLAYBACK_AFTER_MS + 50);
    const t = mark();
    tap(G4);
    tick(2 * PLAYBACK_STEP_MS);
    expect(amber(t)).toHaveLength(2);
    expect(rec.solved).toHaveLength(1);
  });
});

// The songs in their own rhythm once they are played (Phase 30, review audio-1).
describe('MusicPlay: played back in the song\'s own rhythm (Phase 30)', () => {
  // When each of Amber's notes sounds, from the mark on, in ms after the first.
  const playedAt = (from: number, gain: number) => {
    const at = mockLog.slice(from).filter((l) => l.includes(`@${gain}`)).map((l) => Number(l.split(' ')[0]));
    return at.map((t) => t - at[0]!);
  };
  const timesOf = (n: number) => noteTimes(rhythmOf(stop(n).melody!));

  test.each([[4, 6720], [8, 13440], [11, 9600], [12, 20160], [17, 26880]])('stop %i: the whole tune by the song\'s beats (%i ms with its last note), "hear it again" too; the success sound still 600 ms after the last note', (n, length) => {
    const { host } = hostFor({ boss: true });
    const puzzle = stop(n);
    render(puzzle, host);
    tick(200);
    const notes = puzzle.melody!.phrases.flat();
    notes.forEach((d) => tap(KEY[d]!));
    const t = mark();
    const last = timesOf(n).at(-1)!;
    tick(TUNE_PLAYBACK_AFTER_MS + last + PASS_SOUND_AFTER_MS - 1);
    expect(playedAt(t, PLAYBACK_GAIN)).toEqual(timesOf(n));
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual([]);
    tick(1);
    expect(since(t).filter((l) => l.startsWith('play '))).toEqual(['play fanfare']);
    const { beats, beatMs } = rhythmOf(puzzle.melody!);
    expect(beats.flat().reduce((a, b) => a + b, 0) * beatMs).toBe(length);
    const again = mark();
    act(() => q('listen-again')!.click());
    tick(last);
    expect(playedAt(again, PLAYBACK_GAIN)).toEqual(timesOf(n));
  });

  test('a phrase too (Do-Re-Mi\'s second, 1½ ½ ½ ½ ½ ½ 4), on a stop without the song\'s name; the next phrase comes PLAYBACK_STEP_MS after its last note starts, not after its four beats; Amber still plays it first a note every LISTEN_STEP_MS', () => {
    render(stop(15), hostFor().host);
    tick(200);
    const [one, two, three] = stop(15).melody!.phrases;
    one!.forEach((d) => tap(KEY[d]!));
    tick(PHRASE_PAUSE_MS + 1);
    const t = mark();
    two!.forEach((d) => tap(KEY[d]!));
    const line = [0, 630, 840, 1050, 1260, 1470, 1680];
    tick(PHRASE_PAUSE_MS + 1680);
    expect(playedAt(t, PLAYBACK_GAIN)).toEqual(line);
    expect(kb().lit?.size).toBe(1);
    const l = mark();
    tick(PLAYBACK_STEP_MS + LISTEN_LEAD_MS - 1);
    expect(since(l).filter((x) => x.includes('strike'))).toEqual([]);
    tick(1 + (three!.length - 1) * LISTEN_STEP_MS);
    expect(playedAt(l, LISTEN_GAIN)).toEqual(three!.map((_, i) => i * LISTEN_STEP_MS));
  });

  test('an eighth on the same key again: the key is seen to come up between the two (Hot Cross Buns 1 1 1 1)', () => {
    render(stop(4), hostFor().host);
    tick(200);
    [E4, D4, C4, E4, D4, C4, C4, C4, C4, C4, D4, D4, D4, D4].forEach(tap);
    tick(PHRASE_PAUSE_MS);
    for (let i = 0; i < 3; i += 1) {
      expect([i, lit()]).toEqual([i, [C4]]);
      tick(210 - KEY_UP_MS);
      expect([i, lit()]).toEqual([i, []]);
      tick(KEY_UP_MS);
    }
    // Half a beat is long enough for the next note, and the last note's key stays down its whole LIT_MS.
    tick(4 * 210 + LIT_MS - 1);
    expect(lit()).toEqual([D4]);
    tick(1);
    expect(lit()).toEqual([]);
  });

  test('her key between two short notes still stops it, the note already handed over included', () => {
    render(stop(4), hostFor().host);
    tick(200);
    [E4, D4, C4, E4, D4, C4, C4, C4, C4, C4, D4, D4, D4, D4].forEach(tap);
    tick(PHRASE_PAUSE_MS + 210 + 100);
    expect(mockAhead.at(-1)).toMatchObject({ key: C4, ahead: SCHEDULE_AHEAD_MS });
    const t = mark();
    tap(E4);
    tick(5000);
    expect(playedAt(t, PLAYBACK_GAIN)).toEqual([]);
    expect(score()).toEqual(['0-sung', '1-now', '2-ahead']);
  });
});
