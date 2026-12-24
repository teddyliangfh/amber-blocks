/**
 * Amber's Santa hat (Christmas Island, PRD §7.2), rendered with react-native-web in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { AmberGuide } from './AmberGuide';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Jest gives a picture no address, and without one nothing is ever loaded.
jest.mock('../../assets/images/amber-girl.png', () => 'amber-girl.png');

let container: HTMLDivElement;
let root: Root;
const win = { width: window.innerWidth, height: window.innerHeight };

function turn(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  turn(win.width, win.height);
});

const at = (id: string) => container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const px = (v: string) => Number.parseFloat(v);

test('no hat unless asked, and nothing moves her then', () => {
  turn(667, 375);
  act(() => root.render(<AmberGuide size={44} cue={null} />));
  expect(at('amber-hat')).toBeNull();
  expect(at('amber-guide')!.style.marginTop).toBe('');
});

test('the hat sits where the PRD puts it, in shares of her side, at every size she is drawn', () => {
  turn(375, 812);
  for (const size of [40, 44, 48, 92]) {
    act(() => root.render(<AmberGuide size={size} cue={null} hat />));
    const hat = at('amber-hat')!;
    expect(px(hat.style.left)).toBeCloseTo(0.2 * size, 5);
    expect(px(hat.style.top)).toBeCloseTo(-0.17 * size, 5);
    expect(px(hat.style.width)).toBeCloseTo(0.6 * size, 5);
    expect(hat.style.transform).toContain('-7deg');
    // Portrait: she stays where she was.
    expect(at('amber-guide')!.style.marginTop).toBe('');
  }
});

test('landscape: she comes down so the hat clears the top of the screen, and her slot stays 48 px', () => {
  turn(667, 375);
  act(() => root.render(<AmberGuide size={44} cue={null} hat />));
  const guide = at('amber-guide')!;
  const top = px(guide.style.marginTop);
  // 4 px of padding above her (LevelScreen and SignPlay's side column), 1.5 px of float.
  expect(4 + top - 0.17 * 44 - 1.5).toBeGreaterThanOrEqual(0);
  expect(top + 44 + px(guide.style.marginBottom)).toBe(48);
});

test('the hat shows only once her picture has loaded: never a hat alone in the air', async () => {
  turn(375, 812);
  const pictures: { onload: (() => void) | null }[] = [];
  const RealImage = window.Image;
  // jsdom loads no pictures: this one loads when the test says so.
  window.Image = class {
    onload: (() => void) | null = null;
    constructor() {
      pictures.push(this);
    }
    decode = () => Promise.resolve();
  } as unknown as typeof window.Image;
  try {
    act(() => root.render(<AmberGuide size={48} cue={null} hat />));
    expect(at('amber-hat')!.style.opacity).toBe('0');
    expect(pictures.length).toBeGreaterThan(0);
    await act(async () => pictures.forEach((p) => p.onload?.()));
    expect(at('amber-hat')!.style.opacity).toBe('1');
  } finally {
    window.Image = RealImage;
  }
});
