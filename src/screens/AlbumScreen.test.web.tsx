/**
 * The album page with the real progress provider, the real pictures and the
 * real stage for an opened work, in jsdom (2026-10-15 review Q).
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CHAPTERS, fireworkWork, garlandWork, materialize, nodeId } from '../content';
import { apply, judge } from '../core';
import type { BenchState } from '../core';
import { STORAGE_KEY, createInitialState, memoryStorage, reduce, serialize } from '../progress';
import type { ProgressState, ProgressStorage } from '../progress';
import { AlbumScreen, CHEER_AFTER_MS, albumGroups } from './AlbumScreen';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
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
const mockRung: number[] = [];
jest.mock('./sound', () => ({ play: (name: string) => mockSounds.push(name), audioNow: () => null, ring: (n: number) => (mockRung.push(n), () => undefined), setSoundMuted: () => undefined, sfx: { isMuted: () => false } }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockSaid.length = 0;
  mockSounds.length = 0;
  mockRung.length = 0;
  mockRouter.dismissTo.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const ORDER = ['ch1-n1', 'ch1-n2', 'ch1-n3', 'ch1-n4', 'ch1-n5', 'ch1-n6', 'ch1-n13', 'ch1-n7', 'ch1-n14', 'ch1-n8', 'ch1-n15', 'ch1-n9', 'ch1-n16', 'ch1-n10', 'ch1-n17', 'ch1-n11', 'ch1-n12', 'ch2-n1', 'ch2-n2', 'ch2-n3', 'ch2-n9', 'ch2-n4', 'ch2-n10', 'ch2-n5', 'ch2-n6', 'ch2-n11', 'ch2-n13', 'ch2-n7', 'ch2-n12', 'ch2-n8'];

function solvedWork(state: ProgressState, id: string): BenchState {
  const p = materialize(state.nodes.get(nodeId(id))!.ref);
  return p.solution.reduce((w, cmd) => {
    const r = apply(w, cmd);
    if (!r.ok) {
      throw new Error(r.reason);
    }
    return r.value;
  }, p.initial);
}

// Every stop finished; only `pictured` were finished with their mat (the rest as before the album).
function played(pictured: ReadonlyArray<string>, language: 'zh' | 'en' = 'zh'): ProgressState {
  let s = { ...createInitialState(5), language };
  for (const id of ORDER) {
    const e = reduce(s, { type: 'enter', nodeId: nodeId(id) });
    if (!e.ok) {
      throw new Error(e.reason);
    }
    s = e.value;
    const work = pictured.includes(id) ? solvedWork(s, id) : undefined;
    const c = reduce(s, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work });
    if (!c.ok) {
      throw new Error(c.reason);
    }
    s = c.value;
  }
  return s;
}

async function open(storage: ProgressStorage) {
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={metrics}>
          <ProgressProvider storage={storage}>
            <AlbumScreen />
          </ProgressProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      jest.advanceTimersByTime(1);
      await Promise.resolve();
    });
  }
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const all = (selector: string) => [...container.querySelectorAll(selector)] as HTMLElement[];

describe('album page (2026-10-15 review Q)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('albumGroups: islands in map order, stops in map order, an island with nothing in it left out', () => {
    const s = played(['ch2-n7', 'ch1-n12', 'ch1-n2']);
    const groups = albumGroups(s.album);
    expect(groups.map((g) => g.chapter.id)).toEqual(['ch1', 'ch2']);
    expect(groups.map((g) => g.entries.map((e) => e.node.id))).toEqual([['ch1-n2', 'ch1-n12'], ['ch2-n7']]);
    expect(groups[0]!.entries[1]!.work).toBe(s.album.get(nodeId('ch1-n12')));
    expect(albumGroups(played(['ch2-n1']).album).map((g) => g.chapter.id)).toEqual(['ch2']);
    expect(albumGroups(new Map(), CHAPTERS)).toEqual([]);
  });

  test('only what was built is shown, by island: a card per picture with its number, no counts or empty frames', async () => {
    // The Join Island boss is 7 made two ways since Phase 19 (ch2-n8); its picture is the last way.
    await open(memoryStorage({ [STORAGE_KEY]: serialize(played(['ch2-n8', 'ch1-n12', 'ch1-n2'])) }));
    expect(q('album-screen')).not.toBeNull();
    expect(all('[data-testid^="album-group-"]').map((g) => g.dataset.testid)).toEqual(['album-group-ch1', 'album-group-ch2']);
    expect(all('[data-testid^="album-card-"]').map((c) => c.dataset.testid)).toEqual(['album-card-ch1-n2', 'album-card-ch1-n12', 'album-card-ch2-n8']);
    expect(all('[data-testid^="album-card-"]').map((c) => c.textContent)).toEqual(['2', '17★', '7★']);
    // Each picture: one face per character, all smiling (2 singles together; 10 + 5 + 2
    // and 5 + 2 joined into one 17 and one 7, Phase 20 F1).
    const faces = (id: string) => all(`[data-testid="album-card-${id}"] [data-testid^="face-"]`).map((f) => f.dataset.testid);
    expect(faces('ch1-n2')).toEqual(['face-happy']);
    expect(faces('ch1-n12')).toEqual(['face-happy']);
    expect(faces('ch2-n8')).toEqual(['face-happy']);
    // Nothing to collect: no "3 of 19", no frame for a stop not built yet.
    expect(container.textContent).not.toMatch(/\d+\s*\/\s*\d+/);
    expect(q('album-card-ch1-n1')).toBeNull();
    expect(q('album-empty')).toBeNull();
    expect(q('album-zoom')).toBeNull();
    expect(mockSaid).toEqual([]);
    expect(mockSounds).toEqual([]);
  });

  test('nothing yet: a dozing block and a way back to the map', async () => {
    await open(memoryStorage({ [STORAGE_KEY]: serialize(played([], 'en')) }));
    expect(q('album-empty')).not.toBeNull();
    expect(all('[data-testid="album-empty"] [data-testid="face-sleepy"]')).toHaveLength(1);
    expect(all('[data-testid^="album-card-"]')).toHaveLength(0);
    expect(container.textContent).toContain('My builds');
    act(() => q('album-map')!.click());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  test('a card opens the work big on its own mat; it does its move once with the success sound; the number speaks only when tapped; it closes', async () => {
    // A join that names its sum: 2 + 2 (the 3 + 4 join, ch2-n7, is a "who's missing?" sum since Phase 19).
    const s = played(['ch1-n12', 'ch2-n3']);
    await open(memoryStorage({ [STORAGE_KEY]: serialize(s) }));
    act(() => q('album-card-ch1-n12')!.click());
    expect(q('album-zoom')).not.toBeNull();
    // The real stage, read only: the 10, 5 and 2 on the mat, no sandbox.
    expect(all('[data-testid="album-zoom-work"] [data-testid^="partner-"]').map((p) => p.dataset.testid).filter((t) => /^partner-\d+$/.test(t!)).sort()).toEqual(['partner-10', 'partner-2', 'partner-5']);
    expect(container.querySelector('[data-testid="album-zoom-work"] [data-testid="tray"]')).toBeNull();
    expect(judge(s.album.get(nodeId('ch1-n12'))!, materialize(s.nodes.get(nodeId('ch1-n12'))!.ref).question).matched).toBe(true);
    // (A click has no press-in, so no button tap sound here.)
    expect(mockSounds).toEqual([]);
    act(() => jest.advanceTimersByTime(CHEER_AFTER_MS));
    expect(mockSounds).toEqual(['success']);
    act(() => jest.advanceTimersByTime(5000));
    expect(mockSounds).toEqual(['success']);
    expect(mockSaid).toEqual([]);
    act(() => q('album-zoom-number')!.click());
    expect(mockSaid).toEqual(['十七']);
    act(() => q('album-zoom-close')!.click());
    expect(q('album-zoom')).toBeNull();
    // A join says its sum; the backdrop closes too.
    act(() => q('album-card-ch2-n3')!.click());
    expect(q('album-zoom-number')!.textContent).toContain('2+2');
    act(() => q('album-zoom-number')!.click());
    expect(mockSaid).toEqual(['十七', '2 加 2，一共 4']);
    act(() => q('album-zoom-backdrop')!.click());
    expect(q('album-zoom')).toBeNull();
  });

  test('Phase 25a: a Music Island tune is its row of notes, the digits over them (high do with its dot), no faces; big, the same; its name is what it says', async () => {
    let s = played(['ch1-n12'], 'en');
    for (const id of ['ch7-n1', 'ch7-n14']) {
      const e = reduce({ ...s, current: nodeId(id) }, { type: 'enter', nodeId: nodeId(id) });
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work: solvedWork(e.value, id) }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    await open(memoryStorage({ [STORAGE_KEY]: serialize(s) }));
    expect(q('album-group-ch7')).not.toBeNull();
    const card = q('album-card-ch7-n14')!;
    expect([...card.querySelectorAll('[data-testid^="melody-digit-"]')].map((e) => e.getAttribute('data-testid'))).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((d) => `melody-digit-${d}`));
    expect(card.querySelectorAll('[data-testid="melody-high-dot"]')).toHaveLength(1);
    // Review S4: each digit in its block's text colour: ink on 2, 3, 4; white on 1, 5, 6, 7 and high do.
    const ink = (d: number) => getComputedStyle(card.querySelector(`[data-testid="melody-ink-${d}"]`)!).color;
    expect([1, 2, 3, 4, 5, 8].map(ink)).toEqual(['rgb(255, 255, 255)', 'rgb(43, 26, 8)', 'rgb(58, 46, 5)', 'rgb(15, 46, 20)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
    expect(card.querySelectorAll('[data-testid^="face-"]')).toHaveLength(0);
    expect(card.textContent).toContain('1̇');
    expect(q('album-card-ch7-n1')!.querySelectorAll('[data-testid^="melody-digit-"]')).toHaveLength(3);
    act(() => q('album-card-ch7-n14')!.click());
    expect(container.querySelectorAll('[data-testid="album-zoom-work"] [data-testid^="melody-digit-"]')).toHaveLength(8);
    expect(container.querySelectorAll('[data-testid="album-zoom-work"] [data-testid^="face-"]')).toHaveLength(0);
    act(() => q('album-zoom-number')!.click());
    expect(mockSaid[mockSaid.length - 1]).toBe('The big stairs');
    act(() => q('album-zoom-close')!.click());
  });

  test('Christmas Island: the reindeer has its two eyes and its nose, on its card and big; no face on its strips', async () => {
    const from = played(['ch1-n12']);
    const e = reduce({ ...from, current: nodeId('ch8-n8') }, { type: 'enter', nodeId: nodeId('ch8-n8') });
    const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId('ch8-n8'), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work: solvedWork(e.value, 'ch8-n8') }) : e;
    if (!c.ok) {
      throw new Error(c.reason);
    }
    await open(memoryStorage({ [STORAGE_KEY]: serialize(c.value) }));
    const parts = (where: string) => ['reindeer-eye', 'reindeer-nose'].map((id) => all(`${where} [data-testid="${id}"]`).length);
    expect(parts('[data-testid="album-card-ch8-n8"]')).toEqual([2, 1]);
    expect(all('[data-testid="album-card-ch8-n8"] [data-testid^="face-"]')).toHaveLength(0);
    expect(parts('[data-testid="album-card-ch1-n12"]')).toEqual([0, 0]);
    act(() => q('album-card-ch8-n8')!.click());
    expect(parts('[data-testid="album-zoom-work"]')).toEqual([2, 1]);
    // Its strips stay four, each its own number: not one 6.
    expect(all('[data-testid="album-zoom-work"] [data-testid^="partner-"]').map((p) => p.dataset.testid).filter((t) => /^partner-\d+$/.test(t!)).sort()).toEqual(['partner-1', 'partner-1', 'partner-1', 'partner-3']);
    act(() => q('album-zoom-close')!.click());
  });

  test('Christmas Island: a string, a wreath, a tree of lights, on their cards and big; only her own string sings when opened, again when tapped, and stops when closed', async () => {
    let s = played(['ch1-n12']);
    const mine = [1, 3, 5, 1, 3, 5, 1, 3];
    for (const id of ['ch8-n1', 'ch8-n6', 'ch8-n11', 'ch8-n12']) {
      const e = reduce({ ...s, current: nodeId(id) }, { type: 'enter', nodeId: nodeId(id) });
      const work = e.ok ? garlandWork(materialize(e.value.nodes.get(nodeId(id))!.ref), mine) : undefined;
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    await open(memoryStorage({ [STORAGE_KEY]: serialize(s) }));
    const bulbs = (where: string) => all(`${where} [data-testid^="picture-bulb-"]`).length;
    expect(['ch8-n1', 'ch8-n6', 'ch8-n11', 'ch8-n12'].map((id) => bulbs(`[data-testid="album-card-${id}"]`))).toEqual([8, 9, 8, 15]);
    act(() => q('album-card-ch8-n12')!.click());
    expect(bulbs('[data-testid="album-zoom-work"]')).toBe(15);
    act(() => jest.advanceTimersByTime(CHEER_AFTER_MS + 3000));
    expect([mockSounds.filter((n) => n === 'success').length, mockRung]).toEqual([1, []]);
    act(() => q('album-zoom-close')!.click());
    act(() => q('album-card-ch8-n11')!.click());
    act(() => jest.advanceTimersByTime(CHEER_AFTER_MS + 5000));
    expect(mockRung).toEqual(mine);
    expect(mockSounds.filter((n) => n === 'success')).toHaveLength(1);
    act(() => q('album-zoom-work')!.click());
    act(() => jest.advanceTimersByTime(300));
    const some = mockRung.length;
    expect(some).toBeGreaterThan(mine.length);
    act(() => q('album-zoom-close')!.click());
    act(() => jest.advanceTimersByTime(5000));
    expect(mockRung).toHaveLength(some);
  });

  test('Fireworks Island: each firework open against the night on its card; big, it opens on its rising sound and again when tapped; her own wears gold stars and says it is hers', async () => {
    let s = played(['ch1-n12']);
    for (const id of ['ch9-n2', 'ch9-n3']) {
      const e = reduce({ ...s, current: nodeId(id) }, { type: 'enter', nodeId: nodeId(id) });
      // Her own from the bars at places 0 and 1 of its tray: 1 and 2.
      const work = e.ok ? fireworkWork(materialize(e.value.nodes.get(nodeId(id))!.ref), [[0], [1]]) : undefined;
      const c = e.ok ? reduce(e.value, { type: 'complete', nodeId: nodeId(id), verdict: { matched: true, benchCount: 1, reason: 'matched' }, work }) : e;
      if (!c.ok) {
        throw new Error(c.reason);
      }
      s = c.value;
    }
    await open(memoryStorage({ [STORAGE_KEY]: serialize(s) }));
    const count = (where: string, what: string) => all(`[data-testid="${where}"] [data-testid="${what}"]`).length;
    // The last round of n2 is 3 and 2 a side: ten.
    expect([count('album-card-ch9-n2', 'bloom-head'), count('album-card-ch9-n3', 'bloom-head')]).toEqual([10, 6]);
    expect([count('album-card-ch9-n2', 'bloom-star'), count('album-card-ch9-n3', 'bloom-star')]).toEqual([0, 10]);
    expect(count('album-card-ch9-n2', 'bloom-ring')).toBe(0);
    // The number under it is the picture's: 5 on each side (its first round had 4), and hers has none.
    expect(['ch9-n2', 'ch9-n3'].map((id) => q(`album-card-${id}`)!.getAttribute('aria-label'))).toEqual(['5', '★']);
    act(() => q('album-card-ch9-n3')!.click());
    expect(all('[data-testid="album-zoom-work"] [data-testid^="partner-"]')).toHaveLength(0);
    expect(count('album-zoom-work', 'bloom-ring')).toBe(2);
    act(() => jest.advanceTimersByTime(CHEER_AFTER_MS));
    expect(mockSounds.filter((n) => n === 'whoosh')).toHaveLength(1);
    // Too soon: it is still opening.
    act(() => q('album-zoom-work')!.click());
    expect(mockSounds.filter((n) => n === 'whoosh')).toHaveLength(1);
    act(() => jest.advanceTimersByTime(1300));
    act(() => q('album-zoom-work')!.click());
    expect(mockSounds.filter((n) => n === 'whoosh')).toHaveLength(2);
    expect(mockSounds).not.toContain('success');
    act(() => q('album-zoom-number')!.click());
    expect(mockSaid).toEqual(['我的烟花']);
  });

  test('before progress loads (the static export renders it so) nothing is drawn and nothing throws', async () => {
    const pending: ProgressStorage = { ...memoryStorage(), getItem: () => new Promise<string | null>(() => undefined) };
    await open(pending);
    expect(q('album-screen')).toBeNull();
  });
});
