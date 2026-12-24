/**
 * Christmas Island's bells (its PRD §4) in jsdom, on the real ch8-n4, with
 * fake timers. The bells are wrapped only to hand their props to the test, so
 * a ring is exactly what the gesture reports; the bells' sound, the effects
 * and the voice are recorded in one log with the (fake) time they happened. A
 * note rung for a time ahead is logged when that time comes, unless it is
 * taken back first, as a real audio clock would play it.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BELL_HAND_SHOWN_MS, BELL_HAND_TAP_MS } from '../blocks-ui';
import type { BellsProps } from '../blocks-ui';
import { CONTENT_VERSION, chapterId, materialize, nodeId } from '../content';
import type { BenchState } from '../core';
import { BELLS_HAND_AFTER_MS, BELLS_NEXT_MS, BELLS_PASS_SOUND_MS, BELLS_PAUSE_MS, BELLS_PLAYBACK_GAIN, BellsPlay, GLOW_BACK_MS, bellTimes, bellsCard } from './BellsPlay';
import type { BellsHost } from './BellsPlay';
import { CAROL_BEAT_MS } from './carol';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
const mockFocus = { focused: true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}), useIsFocused: () => mockFocus.focused }));
const mockLog: string[] = [];
const mockStart = { at: 0 };
// Whether the audio clock runs (false: every note on its timer).
const mockClock = { on: true };
jest.mock('./sound', () => ({
  play: (name: string) => mockLog.push(`${Date.now() - mockStart.at} play ${name}`),
  audioNow: () => (mockClock.on ? (Date.now() - mockStart.at) / 1000 : null),
  warmBells: () => undefined,
  ring: (n: number, gain?: number, when?: number) => {
    const line = () => mockLog.push(`${Date.now() - mockStart.at} ring ${n}${gain === undefined ? '' : `@${gain}`}`);
    const ahead = when === undefined ? 0 : Math.round(when * 1000) - (Date.now() - mockStart.at);
    if (ahead <= 0) {
      line();
      return () => undefined;
    }
    const t = setTimeout(line, ahead);
    return () => clearTimeout(t);
  },
  setSoundMuted: () => undefined,
}));
jest.mock('./voice', () => {
  const { format } = jest.requireActual('../content');
  return {
    say: (lang: 'zh' | 'en', key: string, params: Record<string, string | number> = {}) => mockLog.push(`${Date.now() - mockStart.at} say ${format(key, lang, params)}`),
    voice: { say: () => undefined, stop: () => undefined, isSupported: () => false, warm: () => undefined },
  };
});
const mockBells: { current: BellsProps | null } = { current: null };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement: h } = jest.requireActual('react');
  return {
    ...actual,
    Bells: (props: BellsProps) => {
      mockBells.current = props;
      return h(actual.Bells, props);
    },
  };
});

const puzzle = materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId('ch8-n4'), attemptVariant: 0, seed: 1 });
const phrases = puzzle.melody!.phrases;
const beats = puzzle.melody!.beats!;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  jest.useFakeTimers();
  mockStart.at = Date.now();
  mockLog.length = 0;
  mockClock.on = true;
  mockFocus.focused = true;
  mockBells.current = null;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
});

interface Recorded {
  readonly solved: BenchState[];
  replays: number;
}

// `asked`: whether the host's buttons were drawn for a stop that is done.
const asked: { solved: boolean | null } = { solved: null };

function open(over: Partial<BellsHost> = {}, size = { width: 375, height: 812 }): Recorded {
  const rec: Recorded = { solved: [], replays: 0 };
  const host: BellsHost = {
    finished: false,
    boss: false,
    hat: true,
    // As the level page: the save turns `finished` on while the stop is on screen.
    onSolved: (w: BenchState) => {
      rec.solved.push(w);
      show({ ...host, finished: true });
    },
    onReplay: () => {
      rec.replays += 1;
      return true;
    },
    restartable: false,
    next: () => ({ key: 'feedback.next' as never, params: {} }),
    actions: ({ solved, again }) => {
      asked.solved = solved;
      return createElement(View, { testID: 'host-actions' }, again.round, createElement(Text, null, 'next'));
    },
    exit: { title: 'map', icon: 'map', testID: 'menu-map', onPress: () => undefined },
    ...over,
  } as BellsHost;
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: size.width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: size.height });
  window.dispatchEvent(new Event('resize'));
  const show = (h: BellsHost) =>
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, ...size }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <BellsPlay puzzle={puzzle} lang="zh" host={h} />
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  act(() => show(host));
  // jsdom lays nothing out: the stage is told its size.
  tick(20);
  return rec;
}

const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const now = () => Date.now() - mockStart.at;
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const all = (id: string) => container.querySelectorAll(`[data-testid="${id}"]`).length;
const click = (id: string) => act(() => q(id)!.click());
const bells = () => mockBells.current!;
const ringBell = (n: number) => act(() => bells().onRing(n));
const mark = () => mockLog.length;
const since = (from: number) => mockLog.slice(from).map((l) => l.slice(l.indexOf(' ') + 1));
// How long one phrase's playback takes, to the next phrase being the child's.
const playbackOf = (k: number) => BELLS_PAUSE_MS + beats[k]!.reduce((a, b) => a + b, 0) * CAROL_BEAT_MS + BELLS_NEXT_MS;
const playPhrase = (k: number, from = 0) =>
  phrases[k]!.slice(from).forEach((n) => {
    expect(bells().glow).toBe(n);
    ringBell(n);
    tick(GLOW_BACK_MS + 1);
  });

const realSize = (['offsetWidth', 'offsetHeight'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!] as const);
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 375 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 420 });
});
afterAll(() => realSize.forEach(([k, d]) => Object.defineProperty(HTMLElement.prototype, k, d)));

test('the card and the times: the words for playing, for help, for done; notes by the spec\'s beats, a beat each without them', () => {
  const next = { key: 'feedback.next' as never, params: {} };
  expect([bellsCard(false, 0, next).title.key, bellsCard(false, 1, next).title.key, bellsCard(true, 0, next).title.key]).toEqual(['feedback.start', 'hint.bells.ring', 'feedback.bells.done']);
  expect(bellsCard(true, 0, next).detail).toEqual(next);
  expect(bellTimes([[3, 5, 1]], [[1, 1.5, 0.5]])).toEqual({ notes: [{ n: 3, phrase: 0, index: 0, at: 0 }, { n: 5, phrase: 0, index: 1, at: 300 }, { n: 1, phrase: 0, index: 2, at: 750 }], length: 900 });
  expect(bellTimes([[1], [2]], undefined).notes.map((x) => x.at)).toEqual([0, 300]);
  expect(bellTimes(phrases, beats).length).toBe(32 * CAROL_BEAT_MS);
});

test('six 3s in a row are six lights: each right ring puts the light out for 140 ms and lights one lamp', () => {
  open();
  expect(since(0)).toEqual(['play arrive', 'play look']);
  expect(bells().glow).toBe(3);
  expect(all('bells-dot')).toBe(6);
  for (let i = 1; i <= 5; i += 1) {
    ringBell(3);
    expect(bells().glow).toBeNull();
    // Still shaded in the blink: the other bells do not flash up.
    expect(bells().shaded).toBe(true);
    expect(all('bells-dot-lit')).toBe(i);
    tick(GLOW_BACK_MS - 1);
    expect(bells().glow).toBeNull();
    tick(1);
    expect(bells().glow).toBe(3);
  }
  // Faster than the light: every ring counts.
  expect(since(2)).toEqual(Array.from({ length: 5 }, () => 'ring 3'));
});

test('rung faster than the light comes back, each ring still counts', () => {
  open();
  for (let i = 0; i < 5; i += 1) {
    ringBell(3);
    tick(40);
  }
  expect(all('bells-dot-lit')).toBe(5);
  tick(GLOW_BACK_MS);
  expect(bells().glow).toBe(3);
});

test('a wrong bell sounds and swings; nothing else: the light, the lamps and the card stay, no sound of being wrong, no voice', () => {
  open();
  ringBell(3);
  tick(GLOW_BACK_MS);
  const from = mark();
  const card = container.textContent;
  ringBell(5);
  tick(300);
  expect(since(from)).toEqual(['ring 5']);
  expect(bells().swings[5]).toBeGreaterThan(0);
  expect(bells().glow).toBe(3);
  expect(all('bells-dot-lit')).toBe(1);
  expect(container.textContent).toBe(card);
});

test('a phrase done is played back in its own time, a little softer; then the next is hers', () => {
  open();
  playPhrase(0);
  const end = now() - GLOW_BACK_MS - 1;
  expect(bells().glow).toBeNull();
  expect(bells().shaded).toBe(false);
  const from = mark();
  tick(playbackOf(0) - GLOW_BACK_MS - 2);
  const at = [0, 1, 2, 4, 5, 6].map((b) => end + BELLS_PAUSE_MS + b * CAROL_BEAT_MS);
  expect(mockLog.slice(from)).toEqual(at.map((t) => `${t} ring 3@${BELLS_PLAYBACK_GAIN}`));
  expect(bells().glow).toBeNull();
  tick(2);
  expect(bells().glow).toBe(3);
  expect(bells().phrase).toBe(1);
  expect(all('bells-dot')).toBe(5);
  expect(all('bells-dot-lit')).toBe(0);
  expect(all('round-dot-done')).toBe(1);
});

test('without a running audio clock the playback keeps the same times on its timers', () => {
  mockClock.on = false;
  open();
  playPhrase(0);
  const from = mark();
  tick(playbackOf(0));
  expect(since(from)).toEqual(Array.from({ length: 6 }, () => `ring 3@${BELLS_PLAYBACK_GAIN}`));
  expect(bells().glow).toBe(3);
});

test('a bell struck in the playback stops it at once and is the next phrase\'s first note; a wrong one stops it too and counts for nothing', () => {
  open();
  playPhrase(0);
  tick(BELLS_PAUSE_MS + 2 * CAROL_BEAT_MS - GLOW_BACK_MS);
  let from = mark();
  ringBell(3);
  expect([bells().phrase, bells().lit]).toEqual([1, 1]);
  tick(4000);
  // Nothing of the old phrase after it.
  expect(since(from)).toEqual(['ring 3']);
  expect(bells().glow).toBe(5);
  playPhrase(1, 1);
  tick(BELLS_PAUSE_MS + 10);
  from = mark();
  ringBell(1);
  tick(4000);
  expect(since(from)).toEqual(['ring 1']);
  expect([bells().phrase, bells().lit, bells().glow]).toEqual([2, 0, 4]);
});

function playAll(over: Partial<BellsHost> = {}) {
  const rec = open(over);
  phrases.forEach((p, k) => {
    p.forEach((n, i) => {
      if (k === phrases.length - 1 && i === p.length - 1) {
        return;
      }
      ringBell(n);
      tick(GLOW_BACK_MS + 1);
    });
  });
  expect(rec.solved).toHaveLength(0);
  ringBell(phrases[3]![6]!);
  return rec;
}

test('the last bell finishes the stop at once: saved, the way on out, the whole tune, then the success sound; the bells are hers from then on', () => {
  const rec = playAll();
  expect(rec.solved).toEqual([puzzle.initial]);
  expect(asked.solved).toBe(true);
  expect(container.textContent).toContain('铃儿响叮当！');
  expect(all('round-dot-done')).toBe(4);
  const from = mark();
  const end = now();
  // Ringing along neither stops the tune nor counts.
  tick(1000);
  ringBell(2);
  tick(12_000);
  const tune = bellTimes(phrases, beats).notes;
  const last = tune[tune.length - 1]!;
  expect(mockLog.slice(from).filter((l) => l !== `${end + 1000} ring 2`)).toEqual([...tune.map((x) => `${end + BELLS_PAUSE_MS + x.at} ring ${x.n}@${BELLS_PLAYBACK_GAIN}`), `${end + BELLS_PAUSE_MS + last.at + BELLS_PASS_SOUND_MS} play success`]);
  expect(rec.solved).toHaveLength(1);
  // The cloud plays it again, without another success sound.
  const again = mark();
  click('prompt');
  tick(12_000);
  expect(since(again)).toEqual(tune.map((x) => `ring ${x.n}@${BELLS_PLAYBACK_GAIN}`));
  expect(rec.solved).toHaveLength(1);
});

test('leaving in the middle of the tune: nothing sounds any more', () => {
  playAll();
  tick(BELLS_PAUSE_MS + 700);
  const from = mark();
  act(() => root.unmount());
  jest.advanceTimersByTime(15_000);
  expect(since(from)).toEqual([]);
  root = createRoot(container);
});

test('the menu open stops the playback and the hand; closed, the next phrase is hers', () => {
  open();
  playPhrase(0);
  tick(BELLS_PAUSE_MS + CAROL_BEAT_MS);
  const from = mark();
  click('menu');
  tick(10_000);
  expect(since(from)).toEqual([]);
  expect(bells().enabled).toBe(false);
  click('menu-close');
  tick(10);
  expect([bells().enabled, bells().phrase, bells().glow]).toEqual([true, 1, 3]);
});

test('untouched for 5 s, a hand taps the bell once for each note; help says it and the bell jumps, asked again the hand shows it', () => {
  open();
  const opened = now();
  tick(BELLS_HAND_AFTER_MS - 100);
  expect(q('bells-hand')).toBeNull();
  tick(200);
  expect(q('bells-hand')).not.toBeNull();
  const from = mark();
  tick(BELL_HAND_TAP_MS);
  expect(since(from)).toEqual([`ring 3@${BELLS_PLAYBACK_GAIN}`]);
  expect(all('bells-dot-lit')).toBe(0);
  tick(BELL_HAND_SHOWN_MS);
  expect(q('bells-hand')).toBeNull();
  tick(20_000);
  expect(since(from)).toHaveLength(1);
  expect(now()).toBeGreaterThan(opened);

  const help = mark();
  const jumped = bells().nudge;
  click('menu');
  click('menu-help');
  tick(10);
  expect(since(help)).toEqual(['say 亮的铃铛，敲它']);
  expect(bells().nudge).toBeGreaterThan(jumped);
  expect(q('bells-hand')).toBeNull();
  click('menu');
  click('menu-help');
  tick(10);
  expect(q('bells-hand')).not.toBeNull();
  // A right ring puts the hand and help's words away.
  ringBell(3);
  expect(q('bells-hand')).toBeNull();
  expect(container.textContent).not.toContain('亮的铃铛，敲它');
});

test('opened again when done: no chime, no light to follow, the whole last phrase lit; start over asks the host', () => {
  const rec = open({ finished: true });
  expect(since(0)).toEqual([]);
  expect([bells().glow, bells().shaded, bells().lit]).toEqual([null, false, 7]);
  ringBell(4);
  expect(since(0)).toEqual(['ring 4']);
  expect(rec.solved).toHaveLength(0);
  click('again');
  expect(rec.replays).toBe(1);
});

test('on its side: the column on the left, the same bells', () => {
  open({}, { width: 667, height: 375 });
  expect(q('level-side')).not.toBeNull();
  expect(bells().glow).toBe(3);
});
