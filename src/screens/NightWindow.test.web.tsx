/**
 * The window on Fireworks Island's page (firework PRD §5), with react-native-web in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { CONTENT_VERSION, chapterId, findChapter, fireworkWork, materialize, nodeId } from '../content';
import type { NodeId } from '../content';
import type { BenchState } from '../core';
import { NightWindow } from './NightWindow';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockSounds: string[] = [];
jest.mock('./sound', () => ({ play: (name: string) => mockSounds.push(name) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  jest.useFakeTimers();
  mockSounds.length = 0;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});

const chapter = findChapter(chapterId('ch9'));
const lit = (id: string, rows: ReadonlyArray<ReadonlyArray<number>>): [NodeId, BenchState] => [nodeId(id), fireworkWork(materialize({ contentVersion: CONTENT_VERSION, chapterId: chapter.id, nodeId: nodeId(id), attemptVariant: 0, seed: 5 }), rows)];
const show = (album: ReadonlyMap<NodeId, BenchState>) => act(() => root.render(<NightWindow album={album} chapter={chapter} width={327} height={240} lang="zh" />));
const all = (sel: string) => [...host.querySelectorAll<HTMLElement>(sel)];
const tap = () => act(() => all('[data-testid="night-window"]')[0]!.click());

test('her two: the small one beside, the big one in the middle, both in gold stars; every lamp on', () => {
  // The bars are places in the stop's tray: 5, then 3 and 2.
  show(new Map([lit('ch9-n3', [[0], [1]]), lit('ch9-n7', [[0], [1, 2], [3]])]));
  expect(all('[data-testid="window-small"] [data-testid="bloom-head"]')).toHaveLength(6);
  expect(all('[data-testid="window-big"] [data-testid="bloom-head"]')).toHaveLength(24);
  expect([all('[data-testid="window-small"] [data-testid="bloom-star"]').length, all('[data-testid="window-big"] [data-testid="bloom-star"]').length]).toEqual([10, 10]);
  expect([all('[data-testid="lamp-on"]').length, all('[data-testid="lamp-off"]').length]).toEqual([10, 0]);
  expect(all('[data-testid="night-window"]')[0]!.getAttribute('aria-label')).toBe('我的烟花');
});

test('a stop she never lit (a parent skipped it): the reference one stands in, and wears no stars', () => {
  show(new Map());
  expect(all('[data-testid="bloom-head"]').length).toBeGreaterThan(0);
  expect(all('[data-testid="bloom-star"]')).toHaveLength(0);
});

test('out of sight nothing opens and nothing sounds; back again they open afresh, one after the other, and a tap waits for both', () => {
  const see = (state: 'visible' | 'hidden') =>
    act(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  try {
    show(new Map());
    act(() => jest.advanceTimersByTime(3500));
    tap();
    act(() => jest.advanceTimersByTime(500));
    expect(mockSounds).toEqual(['whoosh']);
    // Away before the second one: it never sounds.
    see('hidden');
    act(() => jest.advanceTimersByTime(5000));
    expect(mockSounds).toEqual(['whoosh']);
    see('visible');
    const clear = (id: string) => all(`[data-testid="${id}"] [data-testid="bloom-ring"]`)[0]!.style.opacity;
    act(() => jest.advanceTimersByTime(50));
    expect([clear('window-small'), clear('window-big')]).toEqual(['0', '0']);
    tap();
    act(() => jest.advanceTimersByTime(3000));
    // Opened again, quietly; the tap came too soon.
    expect(mockSounds).toEqual(['whoosh']);
    tap();
    act(() => jest.advanceTimersByTime(300));
    expect(mockSounds).toHaveLength(2);
  } finally {
    see('visible');
  }
});

test('a phone that hung through both waits still opens them one after the other', () => {
  show(new Map());
  act(() => jest.advanceTimersByTime(3500));
  tap();
  const now = jest.spyOn(Date, 'now');
  try {
    // The first opens four seconds late by the clock; the second still waits its turn.
    const late = Date.now() + 4000;
    now.mockImplementation(() => late);
    act(() => jest.advanceTimersByTime(300));
    expect(mockSounds).toHaveLength(1);
    tap();
    act(() => jest.advanceTimersByTime(1000));
    expect(mockSounds).toHaveLength(1);
    act(() => jest.advanceTimersByTime(300));
    expect(mockSounds).toHaveLength(2);
  } finally {
    now.mockRestore();
  }
});

test('they open quietly with the page; a tap opens both again, once each, and a second tap meanwhile changes nothing; leaving stops it', () => {
  show(new Map());
  tap();
  act(() => jest.advanceTimersByTime(3500));
  expect(mockSounds).toEqual([]);
  tap();
  tap();
  act(() => jest.advanceTimersByTime(300));
  expect(mockSounds).toEqual(['whoosh']);
  act(() => jest.advanceTimersByTime(3000));
  expect(mockSounds).toEqual(['whoosh', 'whoosh']);
  tap();
  act(() => root.unmount());
  act(() => jest.advanceTimersByTime(3000));
  expect(mockSounds).toHaveLength(2);
  root = createRoot(host);
});
