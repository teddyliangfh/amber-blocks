/**
 * Christmas Island's bells rendered with react-native-web in jsdom: the lamps,
 * the light, what a screen reader is told, the hand. The gesture's callbacks
 * are driven as RNGH drives them; real touches are the browser walk-through's.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Bells, bellTouches } from './Bells';
import type { BellsProps } from './Bells';
import { bellsGeometry } from './bells-layout';
import type { TouchPoint } from './keyboard-layout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
async function render(extra: Partial<BellsProps> = {}) {
  const props: BellsProps = { width: 375, height: 420, notes: [3, 3, 5], phrase: 0, lit: 1, glow: 3, shaded: true, swings: {}, hop: null, nudge: 0, hand: null, enabled: true, labels: ['哆', '来', '咪', '发', '唆'], onRing: () => undefined, ...extra };
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <Bells {...props} />
      </GestureHandlerRootView>,
    );
  });
  await flush();
}
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const count = (sel: string) => container.querySelectorAll(sel).length;

test('five bells with their digits and names; a lamp a note, lit as far as played; only the bell to ring glows', async () => {
  await render();
  expect([1, 2, 3, 4, 5].map((n) => q(`bell-${n}`)!.textContent)).toEqual(['1', '2', '3', '4', '5']);
  expect(q('bell-5')!.getAttribute('aria-label')).toBe('唆');
  expect([count('[data-testid="bells-dot-lit"]'), count('[data-testid="bells-dot"]')]).toEqual([1, 2]);
  expect(count('[data-testid^="bell-glow-"]')).toBe(1);
  expect(q('bell-glow-3')).not.toBeNull();
  await render({ glow: null, lit: 3 });
  expect(count('[data-testid^="bell-glow-"]')).toBe(0);
  expect(count('[data-testid="bells-dot"]')).toBe(0);
});

test('the hand comes up at the bell it was given', async () => {
  await render({ hand: { bell: 3, tick: 1 } });
  expect(q('bells-hand')).not.toBeNull();
  await render({ hand: null });
  expect(q('bells-hand')).toBeNull();
});

test('every finger rings the bell it lands on, two at once are two; between the bells and with the menu open nothing rings', async () => {
  const geo = bellsGeometry(375, 420);
  const heard: string[] = [];
  const m = { begin: () => undefined, activate: () => heard.push('activate'), end: () => heard.push('end'), fail: () => heard.push('fail') };
  const on = (id: number, n: number): TouchPoint => {
    const b = geo.bells.find((x) => x.n === n)!;
    return { id, x: b.cx, y: b.top + b.w * 0.6 };
  };
  const touches = bellTouches(geo, true, (n) => heard.push(`ring ${n}`));
  touches.down({ allTouches: [on(1, 1), on(2, 5)], changedTouches: [on(1, 1), on(2, 5)] }, m);
  await flush();
  expect(heard).toEqual(['activate', 'ring 1', 'ring 5']);
  // One finger up: the other still down, the gesture goes on.
  touches.up({ allTouches: [on(1, 1), on(2, 5)], changedTouches: [on(1, 1)] }, m);
  expect(heard).toHaveLength(3);
  touches.up({ allTouches: [on(2, 5)], changedTouches: [on(2, 5)] }, m);
  expect(heard.slice(3)).toEqual(['end']);
  touches.down({ allTouches: [{ id: 3, x: 2, y: 2 }], changedTouches: [{ id: 3, x: 2, y: 2 }] }, m);
  bellTouches(geo, false, (n) => heard.push(`ring ${n}`)).down({ allTouches: [on(4, 2)], changedTouches: [on(4, 2)] }, m);
  await flush();
  expect(heard.slice(4)).toEqual(['activate', 'activate']);
});
