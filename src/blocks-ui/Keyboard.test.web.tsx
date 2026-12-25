/**
 * The piano's keyboard (Phase 25-0) rendered with react-native-web in jsdom:
 * its keys, what they say, the glowing key. Which key a finger is on, two
 * fingers and a glissando are keyboard-layout.test.ts (the same functions the
 * gesture calls) and the Playwright walkthrough (real touches); here the
 * gesture's callbacks are driven as RNGH drives them, through scheduleOnRN.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';

import { GLOW_PALEST, KEY_LABEL, Keyboard, PIANO_COLORS, WRIST_STRIP, keyboardTouches } from './Keyboard';
import { NO_KEYS, keyboardGeometry } from './keyboard-layout';
import type { KeysState, TouchPoint } from './keyboard-layout';
import type { KeyboardProps } from './Keyboard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const sizes = ['offsetWidth', 'offsetHeight'] as const;
const real = Object.fromEntries(sizes.map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)]));

beforeEach(() => {
  // jsdom lays nothing out: every view is an iPhone SE's keys row.
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 667 });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 215 });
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

const SYLLABLES = ['哆', '来', '咪', '发', '唆', '拉', '西', '高音哆'];

async function render(extra: Partial<KeyboardProps> = {}) {
  const props: KeyboardProps = { glow: null, label: 'jianpu', onDown: () => undefined, onUp: () => undefined, ...extra };
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <Keyboard {...props} />
      </GestureHandlerRootView>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const whites = [60, 62, 64, 65, 67, 69, 71, 72];
const blacks = [61, 63, 66, 68, 70];

describe('Keyboard (Phase 25-0, PRD §6.2)', () => {
  test('the defaults: grey numbers, a 12 px wrist strip', () => {
    expect(KEY_LABEL).toBe('jianpu');
    expect(WRIST_STRIP).toBe(12);
  });

  test('a real piano\'s middle: fallboard, felt, 8 white keys and 5 black, in place', async () => {
    await render();
    expect(q('piano')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid^="piano-key-"]')).toHaveLength(13);
    for (const k of [...whites, ...blacks]) {
      expect(q(`piano-key-${k}`)).not.toBeNull();
    }
    // Positioned from the same geometry the gesture hit-tests with: C4 inside the rim, D4 one key and a seam on.
    expect(q('piano-key-60')!.style.left).toBe('10px');
    expect(parseFloat(q('piano-key-62')!.style.left)).toBeCloseTo(10 + 79.125 + 2, 2);
    expect(parseFloat(q('piano-key-61')!.style.height)).toBeCloseTo(215 * 0.61, 1);
  });

  test('what the keys say: small numbers 1 – 7 and 1̇ with its dot; both adds the sung names; none says nothing; black keys never', async () => {
    await render();
    expect(whites.map((k) => q(`piano-key-${k}`)!.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '1']);
    expect(q('key-dot-72')).not.toBeNull();
    expect(q('key-dot-60')).toBeNull();
    expect(blacks.map((k) => q(`piano-key-${k}`)!.textContent)).toEqual(['', '', '', '', '']);
    await render({ label: 'both', syllables: SYLLABLES });
    expect(q('piano-key-64')!.textContent).toBe('3咪');
    expect(q('piano-key-72')!.textContent).toBe('1高音哆');
    await render({ label: 'none' });
    expect(whites.every((k) => q(`piano-key-${k}`)!.textContent === '')).toBe(true);
  });

  test('the key to press glows amber, white or black; only that one', async () => {
    await render({ glow: 64 });
    expect(q('key-glow-64')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid^="key-glow-"]')).toHaveLength(1);
    await render({ glow: 66, reducedMotion: true });
    expect(q('key-glow-66')).not.toBeNull();
    expect(q('key-glow-64')).toBeNull();
    await render({ glow: null });
    expect(container.querySelectorAll('[data-testid^="key-glow-"]')).toHaveLength(0);
  });

  // WCAG 2 contrast of the colours as painted (`face` over the key's ivory at the breath's palest).
  const rgb = (c: string) => (c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/[\d.]+/g)!.slice(0, 3).map(Number));
  const lum = (c: ReadonlyArray<number>) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const over = (top: ReadonlyArray<number>, o: number, under: ReadonlyArray<number>) => top.map((v, i) => v * o + under[i]! * (1 - o));

  test.each([false, true])('ui-3: the key to press stands out from a white key all through its breath (reduced motion %s): a still 4 px edge of 3 : 1 or more, a face plainly not ivory, its number 4.5 : 1', async (reducedMotion) => {
    await render({ glow: 64, reducedMotion });
    const edge = getComputedStyle(q('key-glow-64')!);
    // Only the face breathes: the edge has its full colour at every moment.
    expect(edge.borderTopWidth).toBe('4px');
    expect(q('key-glow-64')!.style.opacity).toBe('');
    const face = getComputedStyle(q('glow-face-64')!);
    expect(face.borderTopWidth || '0px').not.toBe('4px');
    const [ivory, low] = [rgb(PIANO_COLORS.ivory), rgb(PIANO_COLORS.ivoryLow)];
    for (const white of [ivory, low]) {
      expect(contrast(rgb(edge.borderTopColor), white)).toBeGreaterThanOrEqual(3);
    }
    const digit = rgb(getComputedStyle([...q('piano-key-64')!.querySelectorAll('*')].find((e) => e.textContent === '3' && e.children.length === 0)!).color);
    for (const o of reducedMotion ? [1] : [GLOW_PALEST, 1]) {
      const painted = over(rgb(face.backgroundColor), o, ivory);
      expect(contrast(painted, ivory)).toBeGreaterThanOrEqual(1.25);
      expect(contrast(digit, painted)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('ui-3: a key shown down is not taken for the key to press, and a black key\'s glow is as it was', async () => {
    await render({ lit: new Set([64]), glow: 66 });
    expect(q('key-glow-64')).toBeNull();
    expect(q('glow-face-66')).toBeNull();
    const black = getComputedStyle(q('key-glow-66')!);
    expect([black.borderTopWidth, black.borderTopColor]).toEqual(['2px', 'rgb(255, 184, 61)']);
  });

  test('hidden black keys are not drawn', async () => {
    await render({ blackKeys: 'hidden' });
    expect(container.querySelectorAll('[data-testid^="piano-key-"]')).toHaveLength(8);
  });

  test('S8: keys lit from outside show down (sunk), white or black, with no finger; not the amber glow', async () => {
    await render({ lit: new Set([64, 61]) });
    const sunk = (id: string) => (q(id)!.style.transform ?? '').includes('translateY(3px)');
    expect(sunk('key-body-64')).toBe(true);
    expect(sunk('piano-key-61')).toBe(true);
    expect(sunk('key-body-62')).toBe(false);
    expect(container.querySelectorAll('[data-testid^="key-glow-"]')).toHaveLength(0);
    await render({ lit: new Set() });
    expect(sunk('key-body-64')).toBe(false);
  });

  test('S11: the PRD\'s colours: ivory to #F6F2E8, black keys #3B332E to #1A1513', () => {
    expect([PIANO_COLORS.ivory, PIANO_COLORS.ivoryLow, PIANO_COLORS.ebony, PIANO_COLORS.ebonyLow]).toEqual(['#FFFEFA', '#F6F2E8', '#3B332E', '#1A1513']);
  });

  test('I3: the gesture\'s callbacks: onDown on the step the finger lands (not on lift), onUp on lift, RNGH activated then ended', async () => {
    const geo = keyboardGeometry(667, 215);
    const keys = makeMutable<KeysState>(NO_KEYS);
    const heard: string[] = [];
    const touches = keyboardTouches(geo, keys, 12, (k) => heard.push(`down ${k}`), (k) => heard.push(`up ${k}`));
    const m = { begin: () => undefined, activate: () => heard.push('activate'), end: () => heard.push('end'), fail: () => heard.push('fail') };
    const c4: TouchPoint = { id: 1, x: geo.whites[0]!.x + 20, y: 150 };
    const flush = () => act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    touches.down({ allTouches: [c4], changedTouches: [c4] }, m);
    await flush();
    expect(heard).toEqual(['activate', 'down 60']);
    const e4: TouchPoint = { id: 1, x: geo.whites[2]!.x + 20, y: 150 };
    touches.move({ allTouches: [e4], changedTouches: [e4] }, m);
    await flush();
    expect(heard.slice(2)).toEqual(['down 64', 'up 60']);
    touches.up({ allTouches: [e4], changedTouches: [e4] }, m);
    await flush();
    expect(heard.slice(4)).toEqual(['end', 'up 64']);
    expect(keys.get()).toEqual(NO_KEYS);
    touches.cancel({ allTouches: [], changedTouches: [] }, m);
    expect(heard.slice(6)).toEqual(['fail']);
  });
});
