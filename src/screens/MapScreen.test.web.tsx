/**
 * The map with the real progress provider, rendered with react-native-web in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CHAPTERS, chapterId, findChapter, materialize, nodeId } from '../content';
import { STORAGE_KEY, createInitialState, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState } from '../progress';
import { ADVANCE, MAP_MUSIC_COLOUR, MAP_MUSIC_LABEL, MAP_SHAPE_LABEL, MAP_SIGN_LABEL, MUSIC_INTRO, MapScreen, PIANO_ENTRY, SKIP_AFTER_MS, advanceOf, labelOf, lightsOf, mapPictureOf, restAt } from './MapScreen';
import { ASLEEP_OPACITY, GATED_OPACITY, lookOf } from './map-looks';
import v6AllFinished from '../progress/__fixtures__/archive-v6-phase20-all-finished.json';
import v7AllFinished from '../progress/__fixtures__/archive-v7-phase21-all-finished.json';
import v13All from '../progress/__fixtures__/archive-v13-phase25-all.json';
import { ProgressProvider } from './progress-store';
import { PARENT_HINT_MS } from './ui';
import { LIGHT_FLY_MS } from './XmasTree';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
const mockParams: { current: Record<string, string> } = { current: {} };
const mockFocus = { on: true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams.current, useIsFocused: () => mockFocus.on }));

const mockSounds: string[] = [];
jest.mock('./sound', () => ({ play: (name: string) => mockSounds.push(name), setSoundMuted: () => undefined, sfx: { isMuted: () => false } }));

let container: HTMLDivElement;
let root: Root;
const sizes = ['offsetWidth', 'offsetHeight'] as const;
const real = Object.fromEntries(sizes.map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]));

beforeEach(() => {
  mockSounds.length = 0;
  mockRouter.replace.mockClear();
  mockRouter.push.mockClear();
  // jsdom lays nothing out: give every view a phone-sized box so the map draws its stops.
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 390 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 844 });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const k of sizes) {
    Object.defineProperty(HTMLElement.prototype, k, real[k]!);
  }
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

function finishedUpTo(upTo: string): ProgressState {
  let s = createInitialState(5);
  const order = ['ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4', 'ch1-n5', 'ch1-n6', 'ch1-n13', 'ch1-n7', 'ch1-n14', 'ch1-n8', 'ch1-n15', 'ch1-n9', 'ch1-n16', 'ch1-n10', 'ch1-n17', 'ch1-n11', 'ch1-n12', 'ch2-n1', 'ch2-n2', 'ch2-n3', 'ch2-n9', 'ch2-n4', 'ch2-n10', 'ch2-n5', 'ch2-n6', 'ch2-n11', 'ch2-n13', 'ch2-n7', 'ch2-n12', 'ch2-n8', 'ch3-n1', 'ch3-n2', 'ch3-n3', 'ch3-n4', 'ch3-n5', 'ch3-n6', 'ch3-n7', 'ch3-n8'];
  for (const id of order.slice(0, order.indexOf(upTo))) {
    const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
    const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}

async function open(state: ProgressState, params: Record<string, string>) {
  mockParams.current = params;
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: serialize(state) })}>
          <MapScreen />
        </ProgressProvider>
      </SafeAreaProvider>,
    );
  });
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
    });
  }
}

const face = (id: string) => container.querySelector(`[data-testid="stop-${id}"] [data-testid^="face-"]`)?.getAttribute('data-testid');

describe('the way on (2026-10-15 review H)', () => {
  test('advanceOf accepts two known stops with the second one open, nothing else', () => {
    const s = finishedUpTo('ch1-n3');
    expect(advanceOf({ from: 'ch1-n2', to: 'ch1-n3' }, s)).toEqual({ from: 'ch1-n2', to: 'ch1-n3' });
    expect(advanceOf({ from: ['ch1-n2'], to: ['ch1-n3'] }, s)).toEqual({ from: 'ch1-n2', to: 'ch1-n3' });
    expect(advanceOf({ from: 'ch1-n2', to: 'ch1-n5' }, s)).toBeNull();
    expect(advanceOf({ from: 'ch1-n2', to: 'nope' }, s)).toBeNull();
    expect(advanceOf({}, s)).toBeNull();
    expect(advanceOf({ from: 'ch1-n2', to: 'ch1-n3' }, null)).toBeNull();
  });

  test('the map rests between the two stops of a hop; where both cannot be in view (Shape Island to Join Island, past the piano, Phase 30), on the one she is going to', () => {
    expect(restAt([400, 620], 640)).toBe(510);
    expect(restAt([510], 640)).toBe(510);
    expect(restAt([400, 2300], 640)).toBe(2300);
    expect(restAt([2300, 400], 640)).toBe(400);
    // A screen apart or a little less, halfway put the stop under the buttons at the bottom: Music Island's stop 4 on 360 × 640, its stop 2 on 667 × 375.
    expect(restAt([400, 890], 640)).toBe(890);
    expect(restAt([400, 698], 375)).toBe(698);
    // From one island to the next (202 px), on the lowest screen too: halfway, as before.
    expect(restAt([400, 602], 320)).toBe(501);
  });

  test('the marker hops, the next stop wakes with a light tick (the stop plays the arrival jingle, once), then it opens by itself', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n3'), { from: 'ch1-n2', to: 'ch1-n3' });
      expect(container.querySelector('[data-testid="travel-marker"]')).not.toBeNull();
      expect(face('ch1-n3')).toBe('face-sleepy');
      expect(mockSounds).toEqual([]);
      const landAt = ADVANCE.startMs + ADVANCE.hops * ADVANCE.hopMs;
      act(() => jest.advanceTimersByTime(landAt));
      expect(face('ch1-n3')).toBe('face-calm');
      expect(mockSounds).toEqual(['tap']);
      expect(mockRouter.replace).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(ADVANCE.enterMs));
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch1-n3' } });
    } finally {
      jest.useRealTimers();
    }
  });

  test('a tap goes straight in, once; review D-1: not a second tap of "next" right as the map opens', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n3'), { from: 'ch1-n2', to: 'ch1-n3' });
      const skip = () => act(() => (container.querySelector('[data-testid="advance-skip"]') as HTMLElement).click());
      // The child's double tap lands within the first moments: the hop still plays.
      skip();
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(container.querySelector('[data-testid="travel-marker"]')).not.toBeNull();
      act(() => jest.advanceTimersByTime(SKIP_AFTER_MS));
      skip();
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch1-n3' } });
      act(() => jest.advanceTimersByTime(5000));
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  test('ux4-1: while the marker is on its way every button of the bottom bar is under the skip layer; on a plain visit nothing is over them', async () => {
    const BUTTONS = ['parent', 'sandbox', 'play', 'piano-entry', 'xmas-entry', 'newyear-entry'];
    const button = (id: string) => container.querySelector(`[data-testid="${id}"]`)!;
    jest.useFakeTimers();
    await open(finishedUpTo('ch1-n3'), { from: 'ch1-n2', to: 'ch1-n3' });
    const skip = button('advance-skip');
    // Later in the page, and not inside the bar: it is what a finger meets first.
    expect(BUTTONS.filter((id) => (button(id).compareDocumentPosition(skip) & Node.DOCUMENT_POSITION_FOLLOWING) === 0)).toEqual([]);
    expect(BUTTONS.filter((id) => button(id).contains(skip))).toEqual([]);
    expect(skip.nextElementSibling).toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    await open(finishedUpTo('ch1-n3'), {});
    expect(button('advance-skip')).toBeNull();
    act(() => (button('sandbox') as HTMLElement).click());
    expect(mockRouter.push).toHaveBeenCalledWith('/sandbox');
    jest.useRealTimers();
  });

  test('a plain visit is the plain map: no hop, no skip layer, nothing opens by itself', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n3'), {});
      expect(container.querySelector('[data-testid="travel-marker"]')).toBeNull();
      expect(container.querySelector('[data-testid="advance-skip"]')).toBeNull();
      expect(face('ch1-n3')).toBe('face-calm');
      act(() => jest.advanceTimersByTime(5000));
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(mockSounds).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });

  test('review I: bunting and a cup only once every island is done', async () => {
    jest.useFakeTimers();
    try {
      // Take-away Island ends at ch3-n8 since Phase 22: everything up to it finished is not yet every island.
      await open(finishedUpTo('ch3-n8'), {});
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      const all = finishedUpTo('ch3-n8');
      const e = reduce(all, { type: 'enter', nodeId: nodeId('ch3-n8') });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId('ch3-n8'), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : e;
      // Phase 23b: Shape Island, off the way, is one of every island too.
      await open(c.ok ? c.value : all, {});
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      let withShapes = c.ok ? c.value : all;
      for (const id of ['ch5-n1', 'ch5-n2', 'ch5-n3', 'ch5-n4', 'ch5-n5', 'ch5-n6', 'ch5-n7', 'ch5-n8']) {
        const r = reduce(withShapes, { type: 'enter', nodeId: nodeId(id) });
        const d = r.ok ? reduce(r.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : r;
        withShapes = d.ok ? d.value : withShapes;
      }
      // Phase 23d: Compare Island (ch6), last on the map, too.
      await open(withShapes, {});
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      for (const id of ['ch6-n1', 'ch6-n2', 'ch6-n3', 'ch6-n4', 'ch6-n5', 'ch6-n6', 'ch6-n7', 'ch6-n8', 'ch6-n9', 'ch6-n10']) {
        const r = reduce(withShapes, { type: 'enter', nodeId: nodeId(id) });
        const d = r.ok ? reduce(r.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : r;
        withShapes = d.ok ? d.value : withShapes;
      }
      // Phase 25a: Music Island (ch7), off the way, too.
      await open(withShapes, {});
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      for (let n = 1; n <= 17; n += 1) {
        const r = reduce(withShapes, { type: 'enter', nodeId: nodeId(`ch7-n${n}`) });
        const d = r.ok ? reduce(r.value, { type: 'complete', nodeId: nodeId(`ch7-n${n}`), verdict: { matched: true, benchCount: 1, reason: 'matched' } }) : r;
        withShapes = d.ok ? d.value : withShapes;
      }
      await open(withShapes, {});
      expect(container.querySelector('[data-testid="map-trophy"]')).not.toBeNull();
      // Phase 20 Q9: the cup opens the last island's page again.
      mockRouter.replace.mockClear();
      act(() => (container.querySelector('[data-testid="map-trophy"]') as HTMLElement).click());
      expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/island/[chapterId]', params: { chapterId: 'ch6' } });
      expect(container.querySelector('[data-testid="map-trophy"]')?.getAttribute('aria-label')).toBe('奖杯');
    } finally {
      jest.useRealTimers();
    }
  });

  test('review K: the parents\' gear opens only when held for 600ms; a tap only clicks and shows the hold hint (2026-10-16 review I-3, D-073)', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n3'), {});
      const gear = container.querySelector('[data-testid="parent"]') as HTMLElement;
      const hint = () => container.querySelector('[data-testid="parent-hint"]')?.textContent ?? null;
      const tap = () =>
        act(() => {
          gear.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          jest.advanceTimersByTime(200);
          gear.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          gear.click();
        });
      mockSounds.length = 0;
      expect(hint()).toBeNull();
      tap();
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(mockSounds).toEqual(['tap']);
      expect(hint()).toBe('按住进入家长区');
      // A second tap keeps it up for another PARENT_HINT_MS from then.
      act(() => jest.advanceTimersByTime(PARENT_HINT_MS - 500));
      tap();
      act(() => jest.advanceTimersByTime(PARENT_HINT_MS - 300));
      expect(hint()).toBe('按住进入家长区');
      act(() => jest.advanceTimersByTime(300));
      expect(hint()).toBeNull();
      // Held: the parents' area, and no bubble left behind.
      tap();
      act(() => {
        gear.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        jest.advanceTimersByTime(650);
        gear.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      });
      expect(mockRouter.push).toHaveBeenCalledWith('/parent');
      expect(hint()).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Phase 23b: Shape Island on the map', () => {
  test('MAP_SHAPE_LABEL: its stops show their pictures (the boat for the corner-then-boat stop); every other stop, Number Island\'s pictures too, its number', () => {
    expect(MAP_SHAPE_LABEL).toBe('picture');
    const shapes = findChapter(chapterId('ch5')).nodes;
    expect(shapes.map((n) => mapPictureOf(n)?.length)).toEqual([4, 5, 5, 5, 7, 5, 6, 6]);
    expect(mapPictureOf(shapes[5]!)).toBe(shapes[5]!.spec.kind === 'quantity_shape' ? shapes[5]!.spec.templates[1]!.cells : null);
    expect(shapes.map((n) => labelOf(n).label)).toEqual(['4', '5', '5', '5', '7', '5', '6', '6']);
    // The holiday islands' pictures too (2026-12-25); no other island's.
    expect(CHAPTERS.filter((c) => c.id !== 'ch5').flatMap((c) => c.nodes).filter((n) => mapPictureOf(n) !== null).map((n) => n.id)).toEqual(['ch8-n2', 'ch8-n8', 'ch8-n10', 'ch9-n8']);
  });

  test('second on the map: open with Number Island done, the marker on its first stop, drawn as pictures; Join Island open beside it', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch2-n1'), {});
      expect(container.querySelector('[data-testid="stop-ch5-n1"]')?.getAttribute('aria-label')).toBe('ch5-n1 available');
      expect(container.querySelector('[data-testid="stop-ch5-n2"]')?.getAttribute('aria-label')).toBe('ch5-n2 locked');
      expect(container.querySelector('[data-testid="stop-ch2-n1"]')?.getAttribute('aria-label')).toBe('ch2-n1 available');
      expect(container.querySelectorAll('[data-testid="island-ch5"] [data-testid="stop-picture"]')).toHaveLength(8);
      expect(container.querySelector('[data-testid="stop-ch5-n1"] [data-testid="stop-picture"]')).not.toBeNull();
      const islands = [...container.querySelectorAll('[data-testid^="stop-ch"]')].map((e) => e.getAttribute('data-testid')!.slice(5, 8));
      expect([...new Set(islands)]).toEqual(['ch1', 'ch5', 'ch7', 'ch2', 'ch3', 'ch6', 'ch8', 'ch9']);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Phase 21: Join Island has twelve stops', () => {
  test('each new stop is labelled with its number: the ten 10, the send-away 7, the stairs 6, the teen 13', () => {
    const labels = findChapter(chapterId('ch2')).nodes.map((n) => labelOf(n).label);
    // Phase 23a: the big stairs (10) after the stairs.
    expect(labels).toEqual(['1+1', '2+1', '2+2', '10', '5', '7', '5', '6', '6', '10', '7', '13', '7']);
    expect(labelOf(findChapter(chapterId('ch2')).nodes[11]!).number).toBe(13);
    // Number Island's new pictures are labelled with their numbers too (PRD §8 #13: 4 4, 8 8, 9 9, 10 10 side by side).
    expect(findChapter(chapterId('ch1')).nodes.map((n) => labelOf(n).label)).toEqual(['1', '2', '4', '3', '5', '4', '4', '6', '5', '8', '8', '9', '9', '10', '10', '12', '17']);
  });

  test('Phase 22: Take-away Island\'s stops read as splits (the whole), take-aways (4−1, in the colour of what is left) and the countdown 5', () => {
    const stops = findChapter(chapterId('ch3')).nodes.map((n) => labelOf(n));
    expect(stops.map((s) => s.label)).toEqual(['3', '4', '4−1', '5', '5−2', '6−2', '7−3', '5']);
    expect(stops.map((s) => s.number)).toEqual([3, 4, 3, 5, 3, 4, 4, 5]);
  });

  test('Phase 23d: Compare Island\'s stops read as their first round and its sign, in the colour of the bigger number (MAP_SIGN_LABEL)', () => {
    const stops = findChapter(chapterId('ch6')).nodes.map((n) => labelOf(n));
    expect(MAP_SIGN_LABEL).toBe('first-pair');
    expect(stops.map((s) => s.label)).toEqual(['4>1', '2=2', '4<5', '6>2', '3<4', '3=3', '7<9', '10>9', '12>10', '6<9']);
    expect(stops.map((s) => s.number)).toEqual([4, 2, 5, 6, 4, 3, 9, 10, 12, 9]);
  });

  test('Phase 22: a finished version 7 archive draws the third island with its first stop awake and the marker on it, the rest asleep, no cup', async () => {
    jest.useFakeTimers();
    try {
      mockParams.current = {};
      await act(async () => {
        root.render(
          <SafeAreaProvider initialMetrics={metrics}>
            <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: JSON.stringify(v7AllFinished) })}>
              <MapScreen />
            </ProgressProvider>
          </SafeAreaProvider>,
        );
      });
      for (let i = 0; i < 4; i += 1) {
        await act(async () => {
          jest.advanceTimersByTime(1);
          await Promise.resolve();
        });
      }
      expect(container.querySelector('[data-testid="stop-ch3-n1"]')?.getAttribute('aria-label')).toBe('ch3-n1 available');
      for (const id of ['ch3-n2', 'ch3-n3', 'ch3-n4', 'ch3-n5', 'ch3-n6', 'ch3-n7', 'ch3-n8']) {
        expect(container.querySelector(`[data-testid="stop-${id}"]`)?.getAttribute('aria-label')).toBe(`${id} locked`);
      }
      expect(container.querySelector('[data-testid="stop-ch2-n8"]')?.getAttribute('aria-label')).toBe('ch2-n8 completed');
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      expect(container.textContent).toContain('拿走岛');
      mockRouter.push.mockClear();
      // ▶ plays where the map rests: ch3-n1 before version 9, Phase 23a's ch1-n13 (the first open new stop) since.
      act(() => (container.querySelector('[data-testid="play"]') as HTMLElement).click());
      expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch1-n13' } });
    } finally {
      jest.useRealTimers();
    }
  });

  test('a finished version 6 archive: all twelve drawn, the marker on the first new stop, the four new ones awake, no cup', async () => {
    jest.useFakeTimers();
    try {
      mockParams.current = {};
      await act(async () => {
        root.render(
          <SafeAreaProvider initialMetrics={metrics}>
            <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: JSON.stringify(v6AllFinished) })}>
              <MapScreen />
            </ProgressProvider>
          </SafeAreaProvider>,
        );
      });
      for (let i = 0; i < 4; i += 1) {
        await act(async () => {
          jest.advanceTimersByTime(1);
          await Promise.resolve();
        });
      }
      for (const n of findChapter(chapterId('ch2')).nodes) {
        expect(container.querySelector(`[data-testid="stop-${n.id}"]`)).not.toBeNull();
      }
      for (const id of ['ch2-n9', 'ch2-n10', 'ch2-n11', 'ch2-n12']) {
        expect(container.querySelector(`[data-testid="stop-${id}"]`)?.getAttribute('aria-label')).toBe(`${id} available`);
      }
      expect(container.querySelector('[data-testid="stop-ch2-n8"]')?.getAttribute('aria-label')).toBe('ch2-n8 completed');
      expect(container.querySelector('[data-testid="map-trophy"]')).toBeNull();
      // ▶ plays where the map rests: ch2-n9 before version 9, Phase 23a's ch1-n13 since.
      mockRouter.push.mockClear();
      act(() => (container.querySelector('[data-testid="play"]') as HTMLElement).click());
      expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch1-n13' } });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Phase 25a: Music Island on the map (PRD §6.5)', () => {
  test('MAP_MUSIC_LABEL \'intro\': the note a stop brings in (1 2 3, 5, 6, 7, 1̇), ♪ on the rest; MAP_MUSIC_COLOUR \'intro\': coloured by that note (high do as do), else by the tune\'s range', () => {
    expect([MAP_MUSIC_LABEL, MAP_MUSIC_COLOUR]).toEqual(['intro', 'intro']);
    const stops = findChapter(chapterId('ch7')).nodes.map((n) => labelOf(n));
    expect(stops.map((s) => s.label)).toEqual(['1', '2', '3', '♪', '5', '♪', '♪', '♪', '♪', '6', '♪', '♪', '7', '1̇', '♪', '♪', '♪']);
    expect(stops.map((s) => s.number)).toEqual([1, 2, 3, 3, 5, 5, 5, 5, 4, 6, 5, 6, 7, 1, 6, 8, 8]);
    expect(Object.keys(MUSIC_INTRO).every((id) => findChapter(chapterId('ch7')).nodes.some((n) => n.id === id))).toBe(true);
  });

  test('third on the map, off the way: Number Island\'s boss opens its first stop and Join Island\'s; three gates on the way to Do-Re-Mi, the piano behind it', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch2-n1'), {});
      const at = (id: string) => container.querySelector(`[data-testid="stop-${id}"]`)?.getAttribute('aria-label');
      expect(['ch5-n1', 'ch7-n1', 'ch7-n2', 'ch2-n1'].map(at)).toEqual(['ch5-n1 available', 'ch7-n1 available', 'ch7-n2 locked', 'ch2-n1 available']);
      const island = container.querySelector('[data-testid="island-ch7"]') as HTMLElement;
      expect([...island.querySelectorAll('[data-testid^="gate-"]')].map((e) => e.getAttribute('data-testid'))).toEqual(['gate-closed', 'gate-closed', 'gate-closed']);
      expect(island.querySelectorAll('[data-testid="landmark-piano"]')).toHaveLength(1);
      expect(island.querySelectorAll('[data-testid="sign-glyph-note"]')).toHaveLength(1);
      // Its stops are number characters with faces (PRD §6.5 keeps them off the island's page and the album only); the first reads 1.
      expect(container.querySelector('[data-testid="stop-ch7-n1"]')?.textContent).toContain('1');
      expect(container.querySelector('[data-testid="stop-ch7-n1"]')!.querySelector('[data-testid^="face-"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="stop-ch7-n14"]')?.textContent).toContain('1̇');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('album entry (2026-10-15 review Q)', () => {
  test('no album button until something is in the album; then a plain tap opens it', async () => {
    jest.useFakeTimers();
    try {
      // Stops finished without a picture (as before the album) and a fresh map: no button.
      await open(finishedUpTo('ch1-n3'), {});
      expect(container.querySelector('[data-testid="album"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      const s = finishedUpTo('ch1-n2');
      const e = reduce(s, { type: 'enter', nodeId: nodeId('ch1-n2') });
      if (!e.ok) {
        throw new Error(e.reason);
      }
      const p = materialize(e.value.nodes.get(nodeId('ch1-n2'))!.ref);
      const [a, b] = [...p.initial.units.keys()];
      const work = { ...p.initial, bench: new Map([[a!, { x: 0, y: 0 }], [b!, { x: 1, y: 0 }]]), tray: p.initial.tray.map((t) => (t.unitId === a || t.unitId === b ? { ...t, unitId: null } : t)) };
      const c = reduce(e.value, { type: 'complete', nodeId: nodeId('ch1-n2'), verdict: { matched: true, benchCount: 2, reason: 'matched' }, work });
      if (!c.ok) {
        throw new Error(c.reason);
      }
      await open(c.value, {});
      const button = container.querySelector('[data-testid="album"]') as HTMLElement;
      expect(button).not.toBeNull();
      act(() => button.click());
      expect(mockRouter.push).toHaveBeenCalledWith('/album');
    } finally {
      jest.useRealTimers();
    }
  });
});


describe('free play entry (2026-10-15 review O)', () => {
  test('always there, nothing to finish first: a fresh map, a map halfway and a finished one; a plain tap opens it', async () => {
    jest.useFakeTimers();
    try {
      await open(createInitialState(5), {});
      const button = container.querySelector('[data-testid="sandbox"]') as HTMLElement;
      expect(button).not.toBeNull();
      expect(button.getAttribute('aria-label')).toBe('自由玩');
      act(() => button.click());
      expect(mockRouter.push).toHaveBeenCalledWith('/sandbox');
      for (const upTo of ['ch1-n5', 'ch2-n7']) {
        act(() => root.unmount());
        root = createRoot(container);
        await open(finishedUpTo(upTo), {});
        expect(container.querySelector('[data-testid="sandbox"]')).not.toBeNull();
      }
      // Beside play, in the right-hand group; the gear and the album keep the left.
      const play = container.querySelector('[data-testid="play"]') as HTMLElement;
      const sandbox = container.querySelector('[data-testid="sandbox"]') as HTMLElement;
      expect(play.parentElement).toBe(sandbox.parentElement);
      expect(sandbox.nextElementSibling).toBe(play);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Phase 25-0: the piano\'s way in (PRD §6.5, §11 #12)', () => {
  test('a ♪ button just above free play, on every map; a plain tap opens the piano; the row keeps free play beside play', async () => {
    expect(PIANO_ENTRY).toBe('map');
    jest.useFakeTimers();
    try {
      for (const state of [createInitialState(5), finishedUpTo('ch2-n7')]) {
        act(() => root.unmount());
        root = createRoot(container);
        await open(state, {});
        const piano = container.querySelector('[data-testid="piano-entry"]') as HTMLElement;
        expect(piano).not.toBeNull();
        expect(piano.getAttribute('aria-label')).toBe('弹琴');
        const sandbox = container.querySelector('[data-testid="sandbox"]') as HTMLElement;
        const play = container.querySelector('[data-testid="play"]') as HTMLElement;
        // In the right-hand group, floating: the sandbox and play buttons stay side by side.
        expect(piano.parentElement!.parentElement).toBe(sandbox.parentElement);
        expect(sandbox.nextElementSibling).toBe(play);
        expect(getComputedStyle(piano.parentElement!).position).toBe('absolute');
        act(() => piano.click());
        expect(mockRouter.push).toHaveBeenLastCalledWith('/piano');
      }
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Phase 24: every island its own look (2026-10-27 review §4.1–4.2)', () => {
  const byId = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const within = (root: HTMLElement | null, sel: string) => [...(root?.querySelectorAll(sel) ?? [])] as HTMLElement[];
  const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

  test('each island is painted from its row: ground, sign picture, scenery kit, trail and landmark; the sign counts stops as dots, no score', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n3'), {});
      const expected = {
        ch1: { glyph: 'block', decor: 'beach', trail: 'stones', landmark: 'mountain' },
        ch5: { glyph: 'shadow', decor: 'meadow', trail: 'slabs', landmark: 'launchpad' },
        ch7: { glyph: 'note', decor: 'stage', trail: 'keys', landmark: 'piano' },
        ch2: { glyph: 'pair', decor: 'dock', trail: 'planks', landmark: 'bridge' },
        ch3: { glyph: 'house', decor: 'camp', trail: 'prints', landmark: 'launchpad' },
        ch6: { glyph: 'scales', decor: 'steps', trail: 'steps', landmark: 'scales' },
        ch8: { glyph: 'xmastree', decor: 'xmas', trail: 'canes', landmark: 'xmastree' },
        ch9: { glyph: 'firework', decor: 'harbour', trail: 'sparks', landmark: 'harbour' },
      } as const;
      for (const [id, want] of Object.entries(expected)) {
        const island = byId(`island-${id}`);
        expect(island).not.toBeNull();
        const ground = island!.firstElementChild as HTMLElement;
        expect(`${id} ${ground.style.backgroundColor}`).toBe(`${id} ${rgb(lookOf(chapterId(id)).ground)}`);
        expect(within(island, `[data-testid="sign-glyph-${want.glyph}"]`)).toHaveLength(1);
        expect(within(island, `[data-testid="decor-${want.decor}"]`).length).toBeGreaterThan(0);
        expect(within(island, '[data-testid^="decor-"]').every((e) => e.getAttribute('data-testid') === `decor-${want.decor}`)).toBe(true);
        expect(within(island, '[data-testid^="trail-"]').every((e) => e.getAttribute('data-testid') === `trail-${want.trail}`)).toBe(true);
        expect(within(island, '[data-testid^="landmark-"]').map((e) => e.getAttribute('data-testid'))).toEqual([`landmark-${want.landmark}`]);
        expect(within(island, '[data-testid="boss-pedestal"]')).toHaveLength(1);
        expect(within(island, '[data-testid^="flag-"]')).toHaveLength(1);
      }
      // The sign: one dot a stop, the done ones filled; the old "3/17" is gone.
      const sign = byId('sign-ch1');
      expect(within(sign, '[data-testid="sign-dot-done"]')).toHaveLength(2);
      expect(within(sign, '[data-testid="sign-dot-todo"]')).toHaveLength(15);
      expect(sign!.textContent).toBe('数字岛');
      expect(container.textContent).not.toContain('3/17');
      expect(within(sign, '[data-testid="sign-bunting"]')).toHaveLength(0);
      // Planks on the boardwalk; stepping stones only on Number Island's sand.
      expect(within(byId('island-ch2'), '[data-testid="trail-planks"]').length).toBe(12);
      expect(within(byId('island-ch1'), '[data-testid="trail-stones"]').length).toBe(16);
      expect(byId('bottom-shade')).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('the gate after a little boss: closed with the stops behind it paler still, until the boss is done; Number Island has two', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch1-n4'), {});
      const gates = within(byId('island-ch1'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'));
      expect(gates).toEqual(['gate-closed', 'gate-closed']);
      expect(within(byId('island-ch5'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'))).toEqual(['gate-closed']);
      // ch1-n4 is awake (not gated); ch1-n5 on, asleep behind the closed gate.
      expect(byId('stop-ch1-n4')!.style.opacity).toBe('1');
      expect(byId('stop-ch1-n5')!.style.opacity).toBe(String(GATED_OPACITY));
      expect(byId('stop-ch1-n12')!.style.opacity).toBe(String(GATED_OPACITY));
      act(() => root.unmount());
      root = createRoot(container);
      // The 3 corner done: its gate open, ch1-n5 awake, ch1-n6 asleep at the plain shade, the 8 brick's gate still closed.
      await open(finishedUpTo('ch1-n5'), {});
      expect(within(byId('island-ch1'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'))).toEqual(['gate-open', 'gate-closed']);
      expect(byId('stop-ch1-n6')!.style.opacity).toBe(String(ASLEEP_OPACITY));
      expect(byId('stop-ch1-n9')!.style.opacity).toBe(String(GATED_OPACITY));
      expect(within(byId('island-ch1'), '[data-testid="flag-down"]')).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  test('the island\'s flag goes up and the sign gets its flags once the last boss is done; the ceremony from a boss waits the extra beat', async () => {
    jest.useFakeTimers();
    try {
      await open(finishedUpTo('ch2-n1'), {});
      expect(within(byId('island-ch1'), '[data-testid="flag-up"]')).toHaveLength(1);
      expect(within(byId('sign-ch1'), '[data-testid="sign-bunting"]')).toHaveLength(2);
      expect(within(byId('island-ch1'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'))).toEqual(['gate-open', 'gate-open']);
      expect(within(byId('island-ch2'), '[data-testid="flag-down"]')).toHaveLength(1);
      act(() => root.unmount());
      root = createRoot(container);
      // Coming from the 17: the flag is still down when the map opens, up once the marker lands, and the next stop opens a beat later than usual.
      await open(finishedUpTo('ch2-n1'), { from: 'ch1-n12', to: 'ch2-n1' });
      expect(within(byId('island-ch1'), '[data-testid="flag-down"]')).toHaveLength(1);
      const landAt = ADVANCE.startMs + ADVANCE.hops * ADVANCE.hopMs;
      act(() => jest.advanceTimersByTime(landAt));
      expect(within(byId('island-ch1'), '[data-testid="flag-up"]')).toHaveLength(1);
      act(() => jest.advanceTimersByTime(ADVANCE.enterMs));
      expect(mockRouter.replace).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(ADVANCE.bossBeatMs));
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch2-n1' } });
      act(() => root.unmount());
      root = createRoot(container);
      // Coming from a little boss: its gate opens as the marker lands.
      await open(finishedUpTo('ch1-n5'), { from: 'ch1-n4', to: 'ch1-n5' });
      expect(within(byId('island-ch1'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'))).toEqual(['gate-closed', 'gate-closed']);
      act(() => jest.advanceTimersByTime(landAt));
      expect(within(byId('island-ch1'), '[data-testid^="gate-"]').map((e) => e.getAttribute('data-testid'))).toEqual(['gate-open', 'gate-closed']);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Christmas Island on the map (2026-12-25, christmas-island-prd.md §6)', () => {
  const byId = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const count = (sel: string) => container.querySelectorAll(sel).length;
  const stop = (id: string) => byId(`stop-${id}`)?.getAttribute('aria-label');
  const lit = () => container.querySelector('[data-testid^="tree-glyph-"]')?.getAttribute('data-testid');
  const matched = { matched: true, benchCount: 1, reason: 'matched' } as const;

  // `from`, with these stops finished on top.
  function plus(from: ProgressState, ids: ReadonlyArray<string>): ProgressState {
    return ids.reduce((s, id) => {
      const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: matched }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      return c.value;
    }, from);
  }
  const xmas = (n: number) => Array.from({ length: n }, (_, i) => `ch8-n${i + 1}`);

  beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.on = true;
  });
  afterEach(() => {
    mockFocus.on = true;
    jest.useRealTimers();
  });

  test('the stops: lights show the part that repeats, a column a light, never digits; the bells a note; my lights 1 2 3', async () => {
    const nodes = findChapter(chapterId('ch8')).nodes;
    expect(nodes.map((n) => lightsOf(n))).toEqual([[1, 3], null, [2, 4], null, [1, 3, 3], [1, 3], [2, 5, 5], null, [1, 3, 5], null, [1, 2, 3], [1, 3]]);
    expect(nodes.map((n) => labelOf(n))).toEqual([3, 10, 4, '♪', 3, 3, 5, 6, 5, 13, 5, 3].map((l) => ({ label: String(l), number: l === '♪' ? 5 : l })));
    expect(findChapter(chapterId('ch6')).nodes.every((n) => lightsOf(n) === null)).toBe(true);
    await open(createInitialState(5), {});
    const n5 = byId('stop-ch8-n5')!;
    expect(n5.textContent).toBe('');
    expect([...n5.querySelector('[data-testid="stop-lights"]')!.children].map((c) => c.children.length)).toEqual([1, 3, 3]);
    expect(byId('stop-ch8-n4')!.textContent).toBe('♪');
    expect(count('[data-testid="island-ch8"] [data-testid="stop-lights"]')).toBe(8);
  });

  test('last on the map; a new player: the marker still on the very first stop, the first Christmas stop open, one crab, no pole', async () => {
    await open(createInitialState(5), {});
    expect([stop('ch1-n1'), stop('ch8-n1'), stop('ch8-n2')]).toEqual(['ch1-n1 available', 'ch8-n1 available', 'ch8-n2 locked']);
    act(() => byId('play')!.click());
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch1-n1' } });
    expect(count('[data-testid="santa-crab"]')).toBe(1);
    expect(count('[data-testid="island-ch8"] [data-testid="flag-down"]')).toBe(1);
    expect(count('[data-testid="tree-light-on"]')).toBe(0);
    expect(count('[data-testid="tree-light-off"]')).toBe(12);
  });

  test('the great tree and the button: a light a stop, the star with the boss', async () => {
    await open(plus(createInitialState(5), xmas(6)), {});
    expect(count('[data-testid="tree-light-on"]')).toBe(6);
    expect(lit()).toBe('tree-glyph-6');
    expect([byId('tree-star-on'), byId('tree-star-off') !== null]).toEqual([null, true]);
    act(() => root.unmount());
    root = createRoot(container);
    await open(plus(createInitialState(5), xmas(12)), {});
    expect(count('[data-testid="tree-light-on"]')).toBe(12);
    expect(count('[data-testid="island-ch8"] [data-testid="flag-up"]')).toBe(1);
    expect(lit()).toBe('tree-glyph-12');
    expect(byId('tree-star-on')).not.toBeNull();
  });

  test('the tree button: sleigh bells, the marker on the first Christmas stop to do, "play" opens it; leaving the map forgets it', async () => {
    const start = plus(createInitialState(5), xmas(2));
    // Back on Number Island before opening the map.
    const e = reduce(start, { type: 'enter', nodeId: nodeId('ch1-n1') });
    await open(e.ok ? e.value : start, {});
    const button = byId('xmas-entry')!;
    expect(button.getAttribute('aria-label')).toBe('去圣诞岛');
    const played = () => {
      act(() => byId('play')!.click());
      return (mockRouter.push.mock.lastCall as [{ params: { nodeId: string } }])[0].params.nodeId;
    };
    expect(played()).toBe('ch1-n1');
    mockSounds.length = 0;
    act(() => button.click());
    expect(mockSounds).toContain('sleigh');
    expect(played()).toBe('ch8-n3');
    // Nothing is opened by the button itself, and nothing is saved.
    expect(mockRouter.replace).not.toHaveBeenCalled();
    mockFocus.on = false;
    await open(e.ok ? e.value : start, {});
    mockFocus.on = true;
    await open(e.ok ? e.value : start, {});
    expect(played()).toBe('ch1-n1');
  });

  test('all of Christmas done: the button points at its first stop again', async () => {
    await open(plus(createInitialState(5), xmas(12)), {});
    act(() => byId('xmas-entry')!.click());
    act(() => byId('play')!.click());
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch8-n1' } });
  });

  test('the button twinkles until the child has been there', async () => {
    await open(createInitialState(5), {});
    expect(byId('tree-twinkle')).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    const e = reduce(createInitialState(5), { type: 'enter', nodeId: nodeId('ch8-n1') });
    await open(e.ok ? e.value : createInitialState(5), {});
    expect(byId('tree-twinkle')).toBeNull();
  });

  test('in the ♪\'s row, over play: neither button moves sandbox and play apart', async () => {
    await open(createInitialState(5), {});
    const holder = byId('xmas-entry')!.parentElement!;
    expect(holder.parentElement).toBe(byId('play')!.parentElement);
    expect(byId('sandbox')!.nextElementSibling).toBe(byId('play'));
    const [tree, piano] = [getComputedStyle(holder), getComputedStyle(byId('piano-entry')!.parentElement!)];
    expect([tree.position, tree.bottom, tree.marginBottom]).toEqual([piano.position, piano.bottom, piano.marginBottom]);
  });

  test('back from a Christmas stop: the light leaves once the marker lands, comes on at the button, and the next stop opens when it always did', async () => {
    await open(plus(createInitialState(5), xmas(3)), { from: 'ch8-n3', to: 'ch8-n4' });
    expect(lit()).toBe('tree-glyph-2');
    expect(count('[data-testid="tree-light-on"]')).toBe(2);
    const landAt = ADVANCE.startMs + ADVANCE.hops * ADVANCE.hopMs;
    act(() => jest.advanceTimersByTime(landAt));
    act(() => jest.advanceTimersByTime(20));
    expect(byId('flying-light')).not.toBeNull();
    expect(count('[data-testid="tree-light-on"]')).toBe(3);
    expect(lit()).toBe('tree-glyph-2');
    act(() => jest.advanceTimersByTime(LIGHT_FLY_MS - 20));
    expect(byId('flying-light')).toBeNull();
    expect(lit()).toBe('tree-glyph-3');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ADVANCE.enterMs - LIGHT_FLY_MS));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch8-n4' } });
  });

  test('any other island\'s stop sends no light', async () => {
    await open(finishedUpTo('ch1-n3'), { from: 'ch1-n2', to: 'ch1-n3' });
    act(() => jest.advanceTimersByTime(ADVANCE.startMs + ADVANCE.hops * ADVANCE.hopMs + 20));
    expect(byId('flying-light')).toBeNull();
    expect(lit()).toBe('tree-glyph-0');
  });

  test('the cup waits for the six islands of the way, not for Christmas; it stands before Christmas Island and opens Compare Island\'s page', async () => {
    // Version 13, everything done before there was a Christmas Island.
    mockParams.current = {};
    await act(async () => {
      root.render(
        <SafeAreaProvider initialMetrics={metrics}>
          <ProgressProvider storage={memoryStorage({ [STORAGE_KEY]: JSON.stringify(v13All) })}>
            <MapScreen />
          </ProgressProvider>
        </SafeAreaProvider>,
      );
    });
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1);
        await Promise.resolve();
      });
    }
    const cup = byId('map-trophy')!;
    expect(cup).not.toBeNull();
    expect(byId('island-ch6')!.compareDocumentPosition(cup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(byId('island-ch8')!.compareDocumentPosition(cup) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    act(() => cup.click());
    expect(mockRouter.replace).toHaveBeenLastCalledWith({ pathname: '/island/[chapterId]', params: { chapterId: 'ch6' } });
    // The map rests on the first Christmas stop.
    act(() => byId('play')!.click());
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/play/[nodeId]', params: { nodeId: 'ch8-n1' } });
    act(() => root.unmount());
    root = createRoot(container);
    // Christmas alone earns no cup.
    await open(plus(createInitialState(5), xmas(12)), {});
    expect(byId('map-trophy')).toBeNull();
  });

  test('the snow falls on Christmas Island only, at most eight flakes, and stops when the island is far off or the map is left', async () => {
    // jsdom lays every island out at 0: in view.
    await open(createInitialState(5), {});
    expect(count('[data-testid="snow"]')).toBe(1);
    expect(byId('island-ch8')!.querySelector('[data-testid="snow"]')).not.toBeNull();
    expect(count('[data-testid="snowflake"]')).toBeLessThanOrEqual(8);
    const scroller = byId('island-ch1')!.parentElement!.parentElement!;
    const scrollTo = (y: number) =>
      act(() => {
        Object.defineProperty(scroller, 'scrollTop', { configurable: true, writable: true, value: y });
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
        jest.advanceTimersByTime(300);
      });
    scrollTo(9000);
    expect(count('[data-testid="snow"]')).toBe(0);
    scrollTo(0);
    expect(count('[data-testid="snow"]')).toBe(1);
    mockFocus.on = false;
    await open(createInitialState(5), {});
    expect(count('[data-testid="snow"]')).toBe(0);
  });

  // Fireworks Island, the second one with a button of its own (firework PRD §4).
  const fire = (n: number) => Array.from({ length: n }, (_, i) => `ch9-n${i + 1}`);
  const inside = (id: string, sel: string) => byId(id)!.querySelectorAll(sel).length;

  test('Fireworks Island: a stop is its first round in a night window, one half lit; hers are whole; "=" and the bridge keep their own pictures', async () => {
    await open(createInitialState(5), {});
    const nodes = findChapter(chapterId('ch9')).nodes;
    expect(nodes.map((n) => labelOf(n))).toEqual([3, 4, '★', 5, '3=3', 3, '★', 10, 5].map((l, i) => ({ label: String(l), number: l === '★' ? 6 : l === '3=3' ? labelOf(nodes[i]!).number : l })));
    expect(['ch9-n1', 'ch9-n4', 'ch9-n3', 'ch9-n7'].map((id) => [inside(`stop-${id}`, '[data-testid="window-on"]'), inside(`stop-${id}`, '[data-testid="window-off"]')])).toEqual([[3, 3], [5, 5], [6, 0], [12, 0]]);
    expect([byId('stop-ch9-n1')!.textContent, byId('stop-ch9-n5')!.textContent]).toEqual(['', '3=3']);
    expect(inside('stop-ch9-n8', '[data-testid="stop-picture"]')).toBe(1);
    expect(count('[data-testid="stop-firework"]')).toBe(7);
    expect(count('[data-testid="cockatoo"]')).toBe(1);
  });

  test('Fireworks Island: its first stop is open to a new player; the harbour\'s lamps come on with the little boss, its firework with the last', async () => {
    const at = async (n: number) => {
      act(() => root.unmount());
      root = createRoot(container);
      await open(plus(createInitialState(5), fire(n)), {});
      return ['lamp-on', 'flag-up', 'flag-down'].map((id) => inside('island-ch9', `[data-testid="${id}"]`));
    };
    expect(await at(0)).toEqual([0, 0, 1]);
    expect([stop('ch9-n1'), stop('ch9-n2')]).toEqual(['ch9-n1 available', 'ch9-n2 locked']);
    expect(await at(4)).toEqual([10, 0, 1]);
    expect(await at(9)).toEqual([10, 1, 0]);
    // Nothing falls on it, and it earns no cup.
    expect(inside('island-ch9', '[data-testid="snow"]')).toBe(0);
    expect(byId('map-trophy')).toBeNull();
  });

  test('two buttons, one over the other: each takes the marker to its own island; ten px between them', async () => {
    await open(plus(createInitialState(5), [...xmas(2), ...fire(1)]), {});
    const [tree, firework] = [byId('xmas-entry')!, byId('newyear-entry')!];
    expect([tree, firework].map((b) => b.getAttribute('aria-label'))).toEqual(['去圣诞岛', '去烟花岛']);
    const lift = (b: HTMLElement) => parseFloat(getComputedStyle(b.parentElement!).marginBottom);
    expect(lift(firework) - lift(tree)).toBe(58 + 10);
    const played = () => {
      act(() => byId('play')!.click());
      return (mockRouter.push.mock.lastCall as [{ params: { nodeId: string } }])[0].params.nodeId;
    };
    mockSounds.length = 0;
    act(() => firework.click());
    expect(mockSounds).toEqual(['whoosh']);
    expect(played()).toBe('ch9-n2');
    act(() => tree.click());
    expect(played()).toBe('ch8-n3');
  });

  test('a phone on its side: the second button stands in the top corner, clear of the stop the map opens on; the tree stays; upright and on a tablet nothing moves', async () => {
    const root0 = document.documentElement;
    const size = (width: number, height: number) =>
      act(() => {
        Object.defineProperty(root0, 'clientWidth', { configurable: true, value: width });
        Object.defineProperty(root0, 'clientHeight', { configurable: true, value: height });
        window.dispatchEvent(new Event('resize'));
      });
    const place = (id: string) => {
      const s = getComputedStyle(byId(id)!.parentElement!);
      return [s.right, s.bottom, s.marginBottom];
    };
    try {
      size(375, 812);
      await open(createInitialState(5), {});
      const tree = place('xmas-entry');
      expect(place('newyear-entry')).toEqual(['6px', '100%', '74px']);
      size(1024, 768);
      expect(place('newyear-entry')).toEqual(['6px', '100%', '74px']);
      size(667, 375);
      // 12 px under the top: 375 − 12 − 58 − 70 − 16.
      expect(place('newyear-entry')).toEqual(['6px', '100%', '219px']);
      expect(place('xmas-entry')).toEqual(tree);
    } finally {
      Reflect.deleteProperty(root0, 'clientWidth');
      Reflect.deleteProperty(root0, 'clientHeight');
      act(() => window.dispatchEvent(new Event('resize')));
    }
  });

  test('each button glows until its own island has been visited', async () => {
    const e = reduce(createInitialState(5), { type: 'enter', nodeId: nodeId('ch9-n1') });
    await open(e.ok ? e.value : createInitialState(5), {});
    expect([byId('firework-twinkle'), byId('tree-twinkle') !== null]).toEqual([null, true]);
    act(() => root.unmount());
    root = createRoot(container);
    await open(createInitialState(5), {});
    expect(byId('firework-twinkle')).not.toBeNull();
  });

  test('back from a Fireworks Island stop: its light flies too, and the tree is as it was', async () => {
    await open(plus(createInitialState(5), [...xmas(2), ...fire(1)]), { from: 'ch9-n1', to: 'ch9-n2' });
    expect(lit()).toBe('tree-glyph-2');
    act(() => jest.advanceTimersByTime(ADVANCE.startMs + ADVANCE.hops * ADVANCE.hopMs));
    act(() => jest.advanceTimersByTime(20));
    expect(byId('flying-light')).not.toBeNull();
    act(() => jest.advanceTimersByTime(LIGHT_FLY_MS));
    expect(byId('flying-light')).toBeNull();
    expect(lit()).toBe('tree-glyph-2');
  });
});
