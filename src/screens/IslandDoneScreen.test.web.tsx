/**
 * The island page with the real progress provider and the real stage, in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { apply } from '../core';
import type { BenchState } from '../core';
import { CHAPTERS, materialize, nodeId } from '../content';
import { STORAGE_KEY, createInitialState, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState } from '../progress';
import { ISLAND_CROWD, ISLAND_SKIP_AFTER_MS, IslandDoneScreen, SHAPE_ISLAND_WAYS, crowdOf } from './IslandDoneScreen';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
const mockSaid: string[] = [];
jest.mock('./voice', () => {
  const { format } = jest.requireActual('../content');
  return {
    say: (lang: 'zh' | 'en', key: string, params: Record<string, string | number> = {}) => mockSaid.push(format(key, lang, params)),
    voice: { say: () => undefined, stop: () => undefined, isSupported: () => false },
  };
});
const mockSounds: string[] = [];
jest.mock('./sound', () => ({ play: (name: string) => mockSounds.push(name), setSoundMuted: () => undefined, sfx: { isMuted: () => false } }));
// Christmas Island's chorus: how often it was started and stopped.
const mockCarol = { started: 0, stopped: 0 };
const mockAuld = { started: 0, stopped: 0 };
jest.mock('./auld', () => ({
  ...jest.requireActual('./auld'),
  playAuld: () => {
    mockAuld.started += 1;
    return { durationMs: 1000, cancel: () => (mockAuld.stopped += 1) };
  },
}));
jest.mock('./carol', () => ({
  playCarol: () => {
    mockCarol.started += 1;
    return { durationMs: 1000, cancel: () => (mockCarol.stopped += 1) };
  },
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // The clock (and Date.now) runs as usual; a test can also skip ahead.
  jest.useFakeTimers({ advanceTimers: 1 });
  mockSaid.length = 0;
  mockSounds.length = 0;
  mockCarol.started = 0;
  mockCarol.stopped = 0;
  mockRouter.replace.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  phone(0, 0);
  jest.useRealTimers();
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const ORDER = ['ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4', 'ch1-n5', 'ch1-n6', 'ch1-n13', 'ch1-n7', 'ch1-n14', 'ch1-n8', 'ch1-n15', 'ch1-n9', 'ch1-n16', 'ch1-n10', 'ch1-n17', 'ch1-n11', 'ch1-n12', 'ch2-n1', 'ch2-n2', 'ch2-n3', 'ch2-n9', 'ch2-n4', 'ch2-n10', 'ch2-n5', 'ch2-n6', 'ch2-n11', 'ch2-n13', 'ch2-n7', 'ch2-n12', 'ch2-n8', 'ch3-n1', 'ch3-n2', 'ch3-n3', 'ch3-n4', 'ch3-n5', 'ch3-n6', 'ch3-n7', 'ch3-n8', 'ch6-n1', 'ch6-n2', 'ch6-n3', 'ch6-n4', 'ch6-n5', 'ch6-n6', 'ch6-n7', 'ch6-n8', 'ch6-n9', 'ch6-n10'];

function finished(count: number, language: 'zh' | 'en' = 'zh'): ProgressState {
  let s = { ...createInitialState(5), language };
  for (const id of ORDER.slice(0, count)) {
    const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
    const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}

async function open(state: ProgressState, chapterId: string) {
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={metrics}>
          <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: serialize(state) })}>
            <IslandDoneScreen chapterId={chapterId} />
          </ProgressProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function phone(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => void window.dispatchEvent(new Event('resize')));
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('island page (2026-10-15 review I)', () => {
  test('Number Island done: everyone cheers, the boss work is on show, the line speaks only when tapped, the button hops on to Shape Island (Phase 23b; Join Island before)', async () => {
    await open(finished(17), 'ch1');
    expect(q('island-done')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="island-cheer"]')).toHaveLength(17);
    expect(container.querySelectorAll('[data-testid="island-cheer"] [data-testid="face-happy"]')).toHaveLength(17);
    // 17 = 10 + 5 + 2 on the mat, read only: no sandbox.
    expect(q('island-work')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="island-work"] [data-testid^="partner-"]').length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector('[data-testid="island-work"] [data-testid="tray"]')).toBeNull();
    expect(q('island-line')?.textContent).toBe('数字岛完成了，去造型岛吧');
    expect(mockSounds).toEqual(['fanfare']);
    expect(mockSaid).toEqual([]);
    await act(async () => q('island-line')!.click());
    expect(mockSaid).toEqual(['数字岛完成了，去造型岛吧']);
    expect(q('island-go')?.textContent).toBe('去造型岛');
    // Phase 20 Q9: a tap carried over from the last stop's button does nothing.
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch1-n12', to: 'ch5-n1' } });
  });

  test('Phase 23b: Shape Island done: its eight cheer, the rocket is on show, on to Music Island (Phase 25a; Join Island before)', async () => {
    let s = finished(17, 'en');
    for (const id of ['ch5-n1', 'ch5-n2', 'ch5-n3', 'ch5-n4', 'ch5-n5', 'ch5-n6', 'ch5-n7', 'ch5-n8']) {
      const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    await open(s, 'ch5');
    expect(container.querySelectorAll('[data-testid="island-cheer"]')).toHaveLength(8);
    expect(q('island-work')).not.toBeNull();
    // Phase 30: two ways on (the group below); the second is Music Island, as before.
    expect(q('island-line')?.textContent).toBe('Shape Island is done! Join Island or Music Island?');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go-ch7')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch5-n8', to: 'ch7-n1' } });
  });

  test('Phase 25a: Music Island done: no number characters (ISLAND_CROWD \'keys\'): a little piano lights its eight keys; Do-Re-Mi\'s row of notes with their digits on show; on to Join Island', async () => {
    expect(crowdOf('ch7')).toBe('keys');
    expect(crowdOf('ch1')).toBe('buddies');
    // Review S13: a misspelt island in the table would fall back to 'buddies' without a word.
    expect(Object.keys(ISLAND_CROWD).every((id) => CHAPTERS.some((c) => c.id === id))).toBe(true);
    let s = finished(17, 'en');
    for (let n = 1; n <= 17; n += 1) {
      const id = `ch7-n${n}`;
      const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work: materialize(e.value.nodes.get(nodeId(id))!.ref).initial }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    await open(s, 'ch7');
    expect(container.querySelectorAll('[data-testid="island-cheer"]')).toHaveLength(0);
    expect(q('island-keys')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="island-key"]')).toHaveLength(8);
    expect(container.querySelector('[data-testid="island-work"] [data-testid="melody-picture"]')).not.toBeNull();
    expect([...container.querySelectorAll('[data-testid="island-work"] [data-testid^="melody-digit-"]')].map((e) => e.getAttribute('data-testid'))).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((d) => `melody-digit-${d}`));
    expect(container.querySelectorAll('[data-testid="island-work"] [data-testid="melody-high-dot"]')).toHaveLength(1);
    // No faces anywhere on the page.
    expect(container.querySelectorAll('[data-testid^="face-"]')).toHaveLength(0);
    expect(q('island-line')?.textContent).toBe('Music Island is done. On to Join Island!');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch7-n17', to: 'ch2-n1' } });
  });

  test('Join Island done: on to Take-away Island (Phase 22); its boss is 7 made two ways, drawn as the last way when there is no picture', async () => {
    await open(finished(30, 'en'), 'ch2');
    expect(container.querySelectorAll('[data-testid="island-cheer"]')).toHaveLength(13);
    // No album picture and no saved work: the reference answer's end, the second way (5 + 2, Phase 19).
    expect([...container.querySelectorAll('[data-testid="island-work"] [data-testid^="partner-"]')].map((p) => p.getAttribute('data-testid')).filter((t) => /^partner-\d+$/.test(t!)).sort()).toEqual(['partner-2', 'partner-5']);
    expect(q('island-line')?.textContent).toBe('Join Island is done. On to Take-away Island!');
    expect(q('island-go')?.textContent).toBe('On to Take-away Island');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch2-n8', to: 'ch3-n1' } });
  });

  test('Phase 22: Take-away Island shows its mini boss, 5 split two ways (ISLAND_SHOWCASE), not the countdown\'s lone 1; on to Compare Island (Phase 23d)', async () => {
    await open(finished(38, 'en'), 'ch3');
    const cheers = [...container.querySelectorAll('[data-testid="island-cheer"]')];
    expect(cheers).toHaveLength(8);
    expect(cheers.map((c) => c.textContent)).toEqual(['3', '4', '4−1', '5', '5−2', '6−2', '7−3', '5']);
    // No album picture and no saved work: the reference answer's end, 2 + 3 (two piles of single blocks, no partner).
    const blocks = container.querySelectorAll('[data-testid="island-work"] [data-testid="block"]');
    expect(blocks.length).toBe(5);
    expect(container.querySelectorAll('[data-testid="island-work"] [data-testid^="partner-"]')).toHaveLength(0);
    expect(q('island-line')?.textContent).toBe('Take-away Island is done. On to Compare Island!');
    expect(q('island-go')?.textContent).toBe('On to Compare Island');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch3-n8', to: 'ch6-n1' } });
    // In Chinese: 拿走岛.
    act(() => root.unmount());
    root = createRoot(container);
    await open(finished(38), 'ch3');
    expect(q('island-line')?.textContent).toBe('拿走岛完成了，去比一比岛吧');
    expect(container.querySelector('[data-testid="island-done"]')?.textContent).toContain('★ 拿走岛 ★');
  });

  test('Phase 23d, the last island: Compare Island done, every island done, back to the map; its boss\'s last round, 14 and 13, with its sign between', async () => {
    await open(finished(48, 'en'), 'ch6');
    const cheers = [...container.querySelectorAll('[data-testid="island-cheer"]')];
    expect(cheers.map((c) => c.textContent)).toEqual(['4>1', '2=2', '4<5', '6>2', '3<4', '3=3', '7<9', '10>9', '12>10', '6<9']);
    // No album picture and no saved work: the boss's material, its last round on the mat (two 7s, 10 and 3), and its sign.
    const partners = [...container.querySelectorAll('[data-testid="island-work"] [data-testid^="partner-"]')].map((p) => p.getAttribute('data-testid')).filter((t) => /^partner-\d+$/.test(t!));
    expect(partners.sort()).toEqual(['partner-10', 'partner-3', 'partner-7', 'partner-7']);
    expect(container.querySelector('[data-testid="island-work"] [data-testid="sign-block->"]')).not.toBeNull();
    expect(q('island-line')?.textContent).toBe('Every island is done!');
    expect(q('island-go')?.textContent).toBe('Back to map');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
    act(() => root.unmount());
    root = createRoot(container);
    await open(finished(48), 'ch6');
    expect(q('island-line')?.textContent).toBe('所有的岛都完成了！');
    expect(container.querySelector('[data-testid="island-done"]')?.textContent).toContain('★ 比一比岛 ★');
  });

  test('Christmas Island (2026-12-25, christmas-island-prd.md §6): Amber in her hat says Merry Christmas under the snow, the whole tree is lit, the chorus plays instead of the fanfare and stops on leaving; back to the map, never on to another island', async () => {
    // Done by a new player: Christmas Island waits for no other island.
    let s: ProgressState = createInitialState(5);
    for (let n = 1; n <= 12; n += 1) {
      const id = nodeId(`ch8-n${n}`);
      const e = reduce(s, { type: 'enter', nodeId: id });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: id, verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    // jsdom has no layout: the snow needs a screen to fall on.
    phone(375, 812);
    await open(s, 'ch8');
    expect(q('island-line')?.textContent).toBe('圣诞快乐！');
    expect(q('amber-hat')).not.toBeNull();
    expect(q('snow')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="island-cheer"]')).toHaveLength(12);
    // The boss's tree as a picture of lights, not number blocks on a mat.
    expect(q('island-work')).not.toBeNull();
    expect(container.querySelector('[data-testid="island-work"] [data-testid="bench"]')).toBeNull();
    expect(container.querySelector('[data-testid="island-work"] [data-testid="picture-garland"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="island-work"] [data-testid^="picture-bulb-"]')).toHaveLength(15);
    // Music, once, and no words until the bubble is tapped.
    expect(mockSounds).toEqual([]);
    expect(mockCarol).toEqual({ started: 1, stopped: 0 });
    expect(mockSaid).toEqual([]);
    await act(async () => q('island-line')!.click());
    expect(mockSaid).toEqual(['圣诞快乐！']);
    expect(q('island-go')?.textContent).toBe('回地图');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
    act(() => root.unmount());
    expect(mockCarol).toEqual({ started: 1, stopped: 1 });
    // In English; and the other islands have none of it.
    root = createRoot(container);
    await open({ ...s, language: 'en' }, 'ch8');
    expect(q('island-line')?.textContent).toBe('Merry Christmas!');
    act(() => root.unmount());
    root = createRoot(container);
    await open(finished(17), 'ch1');
    expect([q('snow'), q('amber-hat')]).toEqual([null, null]);
    expect(mockSounds).toEqual(['fanfare']);
    expect(mockCarol.started).toBe(2);
  });

  test('Fireworks Island: Happy New Year without a hat or snow, a night window for the crowd, its own tune once and stopped on leaving; count down again, or back to the map', async () => {
    let s: ProgressState = createInitialState(5);
    for (let n = 1; n <= 9; n += 1) {
      const id = nodeId(`ch9-n${n}`);
      const e = reduce(s, { type: 'enter', nodeId: id });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: id, verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    phone(375, 812);
    await open(s, 'ch9');
    expect(crowdOf('ch9')).toBe('window');
    expect(q('island-line')?.textContent).toBe('新年快乐！');
    expect([q('amber-hat'), q('snow'), q('island-work'), q('island-cheer')]).toEqual([null, null, null, null]);
    expect(q('amber-guide')).not.toBeNull();
    expect(q('night-window')).not.toBeNull();
    expect(mockSounds).toEqual([]);
    expect([mockAuld, mockCarol.started]).toEqual([{ started: 1, stopped: 0 }, 0]);
    expect(mockSaid).toEqual([]);
    expect([q('island-again')?.textContent, q('island-go')?.textContent]).toEqual(['再倒数一次', '回地图']);
    // The tap that opened the page does not leave it.
    await act(async () => q('island-again')!.click());
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-again')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch9-n9' } });
    await act(async () => q('island-go')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
    act(() => root.unmount());
    expect(mockAuld).toEqual({ started: 1, stopped: 1 });
    root = createRoot(container);
  });

  test('an unfinished or unknown island has no page: back to the map, nothing thrown', async () => {
    await open(finished(5), 'ch1');
    expect(q('island-done')).toBeNull();
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
    // Join Island with everything but its new boss done (a version 5 archive after the upgrade, Phase 19).
    mockRouter.replace.mockClear();
    act(() => root.unmount());
    root = createRoot(container);
    await open(finished(19), 'ch2');
    expect(q('island-done')).toBeNull();
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
    mockRouter.replace.mockClear();
    act(() => root.unmount());
    root = createRoot(container);
    await open(finished(20), '[chapterId]');
    expect(q('island-done')).toBeNull();
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/');
  });

  test('review Q: the boss shown is the album picture, on its own mat, before the saved work or the reference answer', async () => {
    const state = finished(17);
    const p = materialize(state.nodes.get(nodeId('ch1-n12'))!.ref);
    const solved = p.solution.reduce<BenchState>((w, cmd) => {
      const r = apply(w, cmd);
      return r.ok ? r.value : w;
    }, p.initial);
    const benchWidth = () => (container.querySelector('[data-testid="island-work"] [data-testid="bench"]') as HTMLElement).style.width;
    await open(state, 'ch1');
    const reference = benchWidth();
    // The same 17, two columns further right on a wider (older) mat: only the picture can draw that.
    const picture: BenchState = { ...solved, bounds: { cols: solved.bounds.cols + 2, rows: solved.bounds.rows }, bench: new Map([...solved.bench].map(([u, c]) => [u, { x: c.x + 2, y: c.y }])) };
    act(() => root.unmount());
    root = createRoot(container);
    await open({ ...state, album: new Map([[nodeId('ch1-n12'), picture]]) }, 'ch1');
    expect(benchWidth()).not.toBe(reference);
    expect(parseFloat(benchWidth()) / parseFloat(reference)).toBeCloseTo((solved.bounds.cols + 2) / solved.bounds.cols, 1);
    expect(container.querySelectorAll('[data-testid="island-work"] [data-testid^="partner-"]').length).toBeGreaterThanOrEqual(3);
  });
});

describe('Shape Island done: two ways on (Phase 30, gameplay-1)', () => {
  // Number and Shape Island finished, then these stops too.
  const after = (more: ReadonlyArray<string>, language: 'zh' | 'en' = 'zh') => {
    let s = finished(17, language);
    for (const id of [...CHAPTERS.find((c) => c.id === 'ch5')!.nodes.map((n) => n.id), ...more.map(nodeId)]) {
      const e = reduce(s, { type: 'enter', nodeId: id });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: id, verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    return s;
  };
  const stops = (id: string) => CHAPTERS.find((c) => c.id === id)!.nodes.map((n) => n.id as string);
  const buttons = () => [...container.querySelectorAll('[data-testid^="island-go"]')].map((e) => [e.getAttribute('data-testid'), e.textContent]);

  test('Join Island first, then Music Island; the same size and colour, each with its own picture; Amber asks which', async () => {
    expect(SHAPE_ISLAND_WAYS).toEqual(['ch2', 'ch7']);
    for (const [lang, line, join, music] of [['zh', '造型岛完成了！去合体岛，还是去音乐岛？', '去合体岛', '去音乐岛'], ['en', 'Shape Island is done! Join Island or Music Island?', 'On to Join Island', 'On to Music Island']] as const) {
      await open(after([], lang), 'ch5');
      expect(buttons()).toEqual([['island-go-ch2', join], ['island-go-ch7', music]]);
      expect(q('island-go-ch2')!.querySelector('[data-testid="way-join"]')).not.toBeNull();
      expect(q('island-go-ch7')!.querySelector('[data-testid="sign-glyph-note"]')).not.toBeNull();
      const looks = ['island-go-ch2', 'island-go-ch7'].map((id) => [getComputedStyle(q(id)!).backgroundColor, getComputedStyle(q(id)!.parentElement!).width]);
      expect(looks[0]).toEqual(looks[1]);
      expect(q('island-line')!.textContent).toBe(line);
      mockSaid.length = 0;
      await act(async () => q('island-line')!.click());
      expect(mockSaid).toEqual([line]);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  test('a tap carried over from the stop counts on neither; then each hops to its own island', async () => {
    await open(after([]), 'ch5');
    for (const id of ['island-go-ch2', 'island-go-ch7']) {
      await act(async () => q(id)!.click());
    }
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go-ch2')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch5-n8', to: 'ch2-n1' } });
    await act(async () => q('island-go-ch7')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch5-n8', to: 'ch7-n1' } });
  });

  test('an island begun is gone on with from its first stop still to play', async () => {
    await open(after(['ch2-n1', 'ch2-n2']), 'ch5');
    act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
    await act(async () => q('island-go-ch2')!.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch5-n8', to: 'ch2-n3' } });
  });

  test('one of them done: only the other, and the old line; both done: as before, on to Music Island', async () => {
    for (const [more, line, go, to] of [
      [stops('ch2'), '造型岛完成了，去音乐岛吧', '去音乐岛', 'ch7-n1'],
      [stops('ch7'), '造型岛完成了，去合体岛吧', '去合体岛', 'ch2-n1'],
      [[...stops('ch2'), ...stops('ch7')], '造型岛完成了，去音乐岛吧', '去音乐岛', 'ch7-n1'],
    ] as const) {
      await open(after(more), 'ch5');
      expect(buttons()).toEqual([['island-go', go]]);
      expect(q('island-line')!.textContent).toBe(line);
      act(() => jest.advanceTimersByTime(ISLAND_SKIP_AFTER_MS));
      await act(async () => q('island-go')!.click());
      expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/', params: { from: 'ch5-n8', to } });
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  test('where the two buttons stand one above the other her work is drawn smaller, so that it ends above them; everywhere else at its usual size', async () => {
    const height = async (w: number, h: number, s: ProgressState) => {
      phone(w, h);
      await open(s, 'ch5');
      const px = parseFloat(q('island-work')!.style.height);
      act(() => root.unmount());
      root = createRoot(container);
      return px;
    };
    // Measured on the page in English: the work starts 337px down (341 at 375
    // wide), the buttons' row 140px from the bottom.
    expect(337 + (await height(360, 640, after([], 'en')))).toBeLessThanOrEqual(640 - 140);
    expect(341 + (await height(375, 667, after([], 'en')))).toBeLessThanOrEqual(667 - 140);
    // Room enough; side by side; one button.
    expect(await height(375, 812, after([], 'en'))).toBe(216);
    expect(await height(360, 640, after([]))).toBe(216);
    expect(await height(360, 640, after(stops('ch2'), 'en'))).toBe(216);
  });

  test('every other island keeps its one button and its own line', async () => {
    const all = after(CHAPTERS.flatMap((c) => (c.id === 'ch1' || c.id === 'ch5' ? [] : c.nodes.map((n) => n.id as string))));
    const seen: Record<string, unknown> = {};
    for (const { id } of CHAPTERS.filter((c) => c.id !== 'ch5')) {
      await open(all, id);
      seen[id] = [q('island-line')!.textContent, ...buttons().map((b) => b[1])];
      act(() => root.unmount());
      root = createRoot(container);
    }
    expect(seen).toEqual({
      ch1: ['数字岛完成了，去造型岛吧', '去造型岛'],
      ch7: ['音乐岛完成了，去合体岛吧', '去合体岛'],
      ch2: ['合体岛完成了，去拿走岛吧', '去拿走岛'],
      ch3: ['拿走岛完成了，去比一比岛吧', '去比一比岛'],
      ch6: ['所有的岛都完成了！', '回地图'],
      ch8: ['圣诞快乐！', '回地图'],
      ch9: ['新年快乐！', '回地图'],
    });
    // Number Island with nothing else done: still on to Shape Island alone (D-113).
    await open(finished(17), 'ch1');
    expect([q('island-line')!.textContent, ...buttons()]).toEqual(['数字岛完成了，去造型岛吧', ['island-go', '去造型岛']]);
  });
});
