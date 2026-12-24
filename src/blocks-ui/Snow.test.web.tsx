/**
 * The snow (Christmas Island, PRD §6), rendered with react-native-web in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { SNOW_FLAKES, Snow, flakesOf } from './Snow';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockReduced = { on: false };
const mockLoops = { started: 0, cancelled: 0 };
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReduced.on,
    withRepeat: (...args: unknown[]) => {
      mockLoops.started += 1;
      return actual.withRepeat(...args);
    },
    cancelAnimation: (v: unknown) => {
      mockLoops.cancelled += 1;
      return actual.cancelAnimation(v);
    },
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockReduced.on = false;
  mockLoops.started = 0;
  mockLoops.cancelled = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const flakes = () => container.querySelectorAll('[data-testid="snowflake"]');

test('never more than eight flakes, spread out, each a whole number of laps (the clock restarts unseen)', () => {
  expect(SNOW_FLAKES).toBe(8);
  expect(flakesOf(100)).toHaveLength(8);
  expect(flakesOf(3)).toHaveLength(3);
  expect(flakesOf(-1)).toHaveLength(0);
  const all = flakesOf(8);
  expect(all.every((f) => Number.isInteger(f.laps) && f.laps > 0)).toBe(true);
  expect(all.every((f) => f.x > 0 && f.x < 1 && f.phase >= 0 && f.phase < 1)).toBe(true);
  const xs = all.map((f) => f.x).sort((a, b) => a - b);
  expect(Math.min(...xs.slice(1).map((x, i) => x - xs[i]!))).toBeGreaterThan(0.04);
  expect(flakesOf(8)).toEqual(all);
});

test('on: one clock for all the flakes, no touches; off or gone: nothing drawn and the clock stopped', () => {
  act(() => root.render(<Snow width={300} height={600} />));
  expect(flakes()).toHaveLength(8);
  expect(mockLoops.started).toBe(1);
  expect(getComputedStyle(container.querySelector('[data-testid="snow"]')!).pointerEvents).toBe('none');
  act(() => root.render(<Snow width={300} height={600} on={false} />));
  expect(flakes()).toHaveLength(0);
  expect(mockLoops.cancelled).toBe(1);
  act(() => root.render(<Snow width={300} height={600} count={4} />));
  expect(flakes()).toHaveLength(4);
  act(() => root.unmount());
  expect(mockLoops.cancelled).toBe(2);
  root = createRoot(container);
  // Not measured yet.
  act(() => root.render(<Snow width={0} height={0} />));
  expect(flakes()).toHaveLength(0);
});

test('reduced motion: the flakes are there and nothing runs', () => {
  mockReduced.on = true;
  act(() => root.render(<Snow width={300} height={600} />));
  expect(flakes()).toHaveLength(8);
  expect(mockLoops.started).toBe(0);
});
