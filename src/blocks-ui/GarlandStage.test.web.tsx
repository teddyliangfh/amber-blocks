/**
 * Christmas Island's real stage (its PRD §3.3) in jsdom: the window, the
 * lights' three looks, the empty sockets, the box, the star, the ribbons.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CONTENT_VERSION, chapterId, materialize, nodeId } from '../content';
import type { GarlandRound } from '../content';
import { GarlandStage, SING_MS, SUCK_MS, WRONG_HANGS_MS } from './GarlandStage';
import type { GarlandStageProps, HungLight } from './GarlandStage';
import { garlandGeometry } from './garland-layout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockReduced = { on: false };
// Every wait asked for, and whether it is kept with reduced motion on.
const mockWaits: { readonly ms: number; readonly kept: boolean }[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReduced.on,
    withDelay: (ms: number, next: unknown, reduceMotion?: string) => {
      mockWaits.push({ ms, kept: reduceMotion === actual.ReduceMotion.Never });
      return actual.withDelay(ms, next, reduceMotion);
    },
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockReduced.on = false;
  mockWaits.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const all = (testID: string) => [...container.querySelectorAll(`[data-testid="${testID}"]`)] as HTMLElement[];
const garland = (id: string) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId(id), attemptVariant: 0, seed: 1 }).garland!;
const opened = (r: GarlandRound): ReadonlyArray<HungLight | null> => r.answer.map((n, i) => (r.gaps.includes(i) ? null : { key: `${i}`, n, lit: true, from: null }));

function render(id: string, k: number, extra: Partial<GarlandStageProps> = {}) {
  const { scene, rounds } = garland(id);
  const r = rounds[k]!;
  const calls: string[] = [];
  const props: GarlandStageProps = {
    geometry: garlandGeometry(375, 532, scene, rounds),
    roundKey: `0-${k}`,
    first: true,
    unit: r.unit.length,
    lights: opened(r),
    wrong: null,
    current: r.gaps[0] ?? null,
    sing: null,
    beat: null,
    jolt: null,
    ribbons: [],
    strips: [],
    stripTick: 0,
    bulbs: r.bulbs,
    uses: {},
    boxOpen: true,
    enabled: true,
    loose: false,
    bulbHop: null,
    demo: null,
    star: null,
    sweep: 0,
    warm: false,
    breathing: false,
    labels: { bulb: (n) => `light ${n}`, socket: (i, n) => `socket ${i} ${n ?? 'empty'}`, star: 'star' },
    onTapBulb: (n) => calls.push(`tap ${n}`),
    onDropBulb: () => 'rejected',
    onTapSeat: (i) => calls.push(`seat ${i}`),
    onDropLight: () => 'rejected',
    aim: () => null,
    onStar: () => calls.push('star'),
    onLift: () => undefined,
    ...extra,
  };
  act(() => {
    root.render(
      <GestureHandlerRootView>
        <GarlandStage {...props} />
      </GestureHandlerRootView>,
    );
  });
  return calls;
}

test('every socket keeps its name and its touch, light or no light; the one that is up has the ring', () => {
  const calls = render('ch8-n1', 1);
  expect([0, 1, 2, 3, 4, 5].map((i) => all(`socket-${i}`)[0]!.getAttribute('aria-label'))).toEqual(['socket 0 5', 'socket 1 2', 'socket 2 5', 'socket 3 2', 'socket 4 empty', 'socket 5 empty']);
  expect([all('socket-now').length, all('socket-empty').length]).toEqual([1, 1]);
  act(() => all('socket-4')[0]!.click());
  act(() => all('socket-1')[0]!.click());
  expect(calls).toEqual(['seat 4', 'seat 1']);
});

test('an empty socket is one size, whatever it is for: it never tells the answer by its height', () => {
  const sizes = [0, 1, 2].flatMap((k) => {
    render('ch8-n1', k);
    return [...all('socket-now'), ...all('socket-empty')].map((e) => `${e.style.width} ${e.style.height}`);
  });
  expect(sizes).toHaveLength(6);
  expect(new Set(sizes).size).toBe(1);
});

test('a light is told by more than its colour: lit it smiles, dark it sleeps, the wrong one wonders, in the box it is awake', () => {
  const { rounds } = garland('ch8-n1');
  const lights = opened(rounds[0]!).map((l, i) => (l !== null && i > 0 ? { ...l, lit: false } : l));
  render('ch8-n1', 0, { lights, wrong: { key: 'w', seat: 5, n: 1, from: { x: 0, y: 0, ms: 120 } } });
  expect([all('light-on').length, all('light-off').length]).toEqual([1, 4]);
  expect(all('light-on')[0]!.querySelector('[data-testid="face-happy"]')).not.toBeNull();
  // Under every hung light its dark self, eyes shut.
  expect(all('bulb-face-asleep')).toHaveLength(5);
  expect(all('bulb-wrong')[0]!.querySelector('[data-testid="bulb-face-puzzled"]')).not.toBeNull();
  // Its socket waits behind it.
  expect(all('socket-now')).toHaveLength(0);
  expect(all('bulb-3')[0]!.querySelector('[data-testid="face-calm"]')).not.toBeNull();
});

test('reduced motion: the wrong light still hangs there to be seen, and a singing light still has its ring (Reanimated drops waits by itself)', () => {
  mockReduced.on = true;
  render('ch8-n1', 0, { wrong: { key: 'w', seat: 5, n: 1, from: { x: 0, y: 0, ms: SUCK_MS } } });
  expect(mockWaits).toEqual([{ ms: SUCK_MS + WRONG_HANGS_MS, kept: true }]);
  mockWaits.length = 0;
  render('ch8-n1', 0, { sing: { seat: 0, tick: 1 } });
  expect(mockWaits).toEqual([{ ms: SING_MS, kept: true }]);
});

test('the box never runs out: each kind stands under the one a finger takes; closed, only the star is in it', () => {
  render('ch8-n3', 1);
  expect([1, 3, 5].map((n) => all(`bulb-${n}`)[0]!.getAttribute('aria-label'))).toEqual(['light 1', 'light 3', 'light 5']);
  expect(all('bulb-box')).toHaveLength(6);
  render('ch8-n12', 2, { boxOpen: false, star: { at: 'box' } });
  expect(all('bulb-box')).toHaveLength(0);
  expect(all('garland-star')[0]!.getAttribute('aria-label')).toBe('star');
  render('ch8-n12', 2, { star: { at: 'top', from: null } });
  expect([all('garland-star').length, all('garland-star-top').length]).toEqual([0, 1]);
});

test('what a mouse drags is no role="button": gesture-handler would let go of it half way', () => {
  render('ch8-n12', 2, { loose: true, star: { at: 'box' } });
  for (const id of ['bulb-1', 'socket-0', 'garland-star']) {
    expect(all(id)[0]!.getAttribute('role')).not.toBe('button');
  }
});

test('the ribbons, one a unit, with a hole at each empty socket; the finished strings hang small above, a light each', () => {
  render('ch8-n1', 1, { ribbons: [0, 1, 2], strips: [[1, 3, 1, 3, 1, 3]] });
  expect([all('garland-ribbon').length, all('ribbon-hole').length]).toEqual([3, 2]);
  expect(all('garland-strip')).toHaveLength(1);
  expect(all('strip-light')).toHaveLength(6);
});

test('the warm window snows; with reduced motion it is warm and still', () => {
  render('ch8-n12', 2, { warm: true });
  expect(all('window-warm')).toHaveLength(1);
  expect(container.querySelectorAll('[data-testid^="snow"]').length).toBeGreaterThan(0);
  const moving = container.innerHTML.length;
  act(() => root.unmount());
  root = createRoot(container);
  mockReduced.on = true;
  render('ch8-n12', 2, { warm: true });
  expect(all('window-warm')).toHaveLength(1);
  expect(container.innerHTML.length).toBeLessThan(moving);
});
