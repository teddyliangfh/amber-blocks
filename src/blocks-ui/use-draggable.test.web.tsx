/**
 * The one drag every piece shares: where the held point is on the screen, and
 * where the piece is let go. The gesture's own handlers, called as it calls them.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { useDraggable } from './use-draggable';
import type { DraggableOptions, DropResult, Translation } from './use-draggable';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Touch {
  readonly x: number;
  readonly y: number;
  readonly absoluteX: number;
  readonly absoluteY: number;
}
// What the pan was given, and the block's own style, as they are now.
const mockPan: { begin?: (e: Touch) => void; start?: (e: Touch) => void; update?: (e: Touch) => void; end?: (e: Touch) => void } = {};
let mockStyle: (() => { transform: ReadonlyArray<Record<string, number | string>> }) | null = null;
// Springs asked for and not let run: a value keeps where it is until arrived().
let mockHeld = false;
const mockLater: (() => void)[] = [];

jest.mock('react-native-gesture-handler', () => {
  const chain = (into: Record<string, unknown> | null) => {
    const g: Record<string, unknown> = {};
    for (const k of ['enabled', 'minDistance', 'maxDuration', 'maxDistance', 'onFinalize']) {
      g[k] = () => g;
    }
    for (const [k, name] of [['onBegin', 'begin'], ['onStart', 'start'], ['onUpdate', 'update'], ['onEnd', 'end']] as const) {
      g[k] = (fn: unknown) => {
        if (into !== null) {
          into[name] = fn;
        }
        return g;
      };
    }
    return g;
  };
  return { Gesture: { Pan: () => chain(mockPan as Record<string, unknown>), Tap: () => chain(null), Exclusive: (a: unknown) => a } };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...a: unknown[]) => void, ...a: unknown[]) => fn(...a) }));
jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const spring = (to: number) => ({ to });
  const value = (v: number) => {
    const at = { v };
    return {
      get: () => at.v,
      set: (next: number | { to: number }) => {
        if (typeof next === 'number') {
          at.v = next;
        } else if (mockHeld) {
          mockLater.push(() => { at.v = next.to; });
        } else {
          at.v = next.to;
        }
      },
    };
  };
  let styles = 0;
  return {
    Easing: { bezier: () => null },
    useReducedMotion: () => false,
    useSharedValue: (v: number) => useState(() => value(v))[0],
    // The first style of a render is the piece's place; the second its squash.
    useAnimatedStyle: (fn: never) => {
      if (styles % 2 === 0) {
        mockStyle = fn;
      }
      styles += 1;
      return {};
    },
    withDelay: (_ms: number, next: unknown) => next,
    withSequence: (...all: unknown[]) => all[all.length - 1],
    withSpring: spring,
    withTiming: spring,
  };
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
  mockHeld = false;
  mockLater.length = 0;
});
afterEach(() => act(() => root.unmount()));

const CELL = 60;
const REST = { x: 20, y: 400 };

function Piece({ options }: { readonly options: DraggableOptions }) {
  useDraggable(options);
  return null;
}

function render(over: Partial<DraggableOptions> = {}, drop: DropResult = 'moved') {
  const dropped: Translation[] = [];
  const moved: Translation[] = [];
  const options: DraggableOptions = {
    rest: REST,
    restScale: 0.55,
    liftScale: 1,
    cellSize: CELL,
    enabled: true,
    onDrop: (t) => { dropped.push(t); return drop; },
    onMove: (t) => moved.push(t),
    ...over,
  };
  act(() => root.render(<Piece options={options} />));
  return { dropped, moved };
}

// Where a point of the piece (px from its top-left at full size) is on the
// screen: rest, then what its style does to it, about its top-left corner.
function onScreen(point: { readonly x: number; readonly y: number }, rest = REST) {
  const t = Object.assign({}, ...mockStyle!().transform) as { translateX: number; translateY: number; scale: number; rotate: string };
  const a = (Number.parseFloat(t.rotate) * Math.PI) / 180;
  return {
    x: rest.x + t.translateX + t.scale * (point.x * Math.cos(a) - point.y * Math.sin(a)),
    y: rest.y + t.translateY + t.scale * (point.x * Math.sin(a) + point.y * Math.cos(a)),
  };
}

// A finger on `point` of the piece where it waits, and there on by d. The
// gesture says where it is on the piece in the piece's own px, however small it
// is drawn (seen in the browser: Gesture Handler divides by the scale).
function finger(point: { readonly x: number; readonly y: number }, restScale: number) {
  const from = { x: REST.x + point.x * restScale, y: REST.y + point.y * restScale };
  return (dx: number, dy: number): Touch => ({ x: point.x, y: point.y, absoluteX: from.x + dx, absoluteY: from.y + dy });
}

// The last block of a 5, and the piece's far corner of a tall one.
const LAST = { x: 4.5 * CELL, y: 0.5 * CELL };

describe('a piece waiting small in the tray (Phase 28, review ui-2)', () => {
  test('picked up by its last block it grows to full size with that block under the finger, all the way across the mat', () => {
    render();
    const at = finger(LAST, 0.55);
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); });
    for (const [dx, dy] of [[4, -6], [80, -120], [200, -310], [-15, -40]] as const) {
      act(() => mockPan.update!(at(dx, dy)));
      const p = onScreen(LAST);
      expect(p.x).toBeCloseTo(at(dx, dy).absoluteX, 5);
      expect(p.y).toBeCloseTo(at(dx, dy).absoluteY, 5);
    }
  });

  test('while it is still growing too: at every size and tilt on the way', () => {
    render();
    const at = finger(LAST, 0.55);
    mockHeld = true;
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); mockPan.update!(at(60, -90)); });
    // Not grown at all yet, then arrived.
    expect(onScreen(LAST).x).toBeCloseTo(at(60, -90).absoluteX, 5);
    mockLater.splice(0).forEach((f) => f());
    expect(onScreen(LAST).x).toBeCloseTo(at(60, -90).absoluteX, 5);
    expect(onScreen(LAST).y).toBeCloseTo(at(60, -90).absoluteY, 5);
  });

  test('let go, it lands where it is seen: full size, the held block under the finger; the ghost on the way says the same', () => {
    const { dropped, moved } = render();
    const at = finger(LAST, 0.55);
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); mockPan.update!(at(150, -240)); mockPan.end!(at(150, -240)); });
    const [t] = dropped as [Translation];
    expect(REST.x + t.dx + LAST.x).toBeCloseTo(at(150, -240).absoluteX, 5);
    expect(REST.y + t.dy + LAST.y).toBeCloseTo(at(150, -240).absoluteY, 5);
    expect(moved.at(-1)).toEqual(t);
  });

  test('taken by the mat, it does not jump: seen where it was let go, then home to its cell; and it is the same piece from then on', () => {
    render();
    const at = finger(LAST, 0.55);
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); mockPan.update!(at(150, -240)); });
    const held = onScreen(LAST);
    mockHeld = true;
    act(() => mockPan.end!(at(150, -240)));
    const cell = { x: 60, y: 120 };
    render({ rest: cell, restScale: 1, liftScale: 1.04 });
    const seen = onScreen(LAST, cell);
    expect(seen.x).toBeCloseTo(held.x, 5);
    expect(seen.y).toBeCloseTo(held.y, 5);
    mockLater.splice(0).forEach((f) => f());
    expect(onScreen({ x: 0, y: 0 }, cell)).toEqual(cell);
    expect(onScreen(LAST, cell)).toEqual({ x: cell.x + LAST.x, y: cell.y + LAST.y });
  });

  test('let go nowhere, it is back in the tray, small, where it was', () => {
    render({}, 'rejected');
    const at = finger(LAST, 0.55);
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); mockPan.update!(at(90, -30)); mockPan.end!(at(90, -30)); });
    const home = onScreen({ x: 0, y: 0 });
    expect(home.x).toBeCloseTo(REST.x, 5);
    expect(home.y).toBeCloseTo(REST.y, 5);
    expect(onScreen(LAST).x).toBeCloseTo(REST.x + LAST.x * 0.55, 5);
  });
});

describe('a piece at its full size (every other drag) is moved and let go exactly as before', () => {
  test.each([['a block on the mat', 1.08], ['a partner on the mat', 1.04], ['a light', 1.1]])('%s', (_, liftScale) => {
    const { dropped, moved } = render({ restScale: 1, liftScale }, 'rejected');
    const at = finger(LAST, 1);
    act(() => { mockPan.begin!(at(0, 0)); mockPan.start!(at(4, -6)); mockPan.update!(at(70, -45)); });
    expect(mockStyle!().transform).toEqual([{ translateX: 70 }, { translateY: -45 }, { scale: liftScale }, { rotate: '3deg' }]);
    act(() => mockPan.end!(at(70, -45)));
    expect(moved).toEqual([{ dx: 70, dy: -45 }]);
    expect(dropped).toEqual([{ dx: 70, dy: -45 }]);
    expect(mockStyle!().transform).toEqual([{ translateX: 0 }, { translateY: 0 }, { scale: 1 }, { rotate: '0deg' }]);
  });
});
