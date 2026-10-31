/**
 * Music Island's score (Phase 25a, PRD §6.1 – §6.2) in jsdom.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

import { NOW_SCALE, SCORE_COLORS, ScoreLine } from './ScoreLine';
import type { ScoreLineProps } from './ScoreLine';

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

const base: ScoreLineProps = { digits: [7, 3, 4, 5, 6, 7, 8], phrase: 6, phrases: 8, phrasesDone: 6, now: 2, sung: 2, title: '哆来咪', boss: true, hop: null, tilt: null, drop: null, caption: '接着上次弹', reducedMotion: true };

function render(props: Partial<ScoreLineProps> = {}) {
  act(() => root.render(<ScoreLine {...base} {...props} />));
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const states = () => [...container.querySelectorAll('[data-testid^="score-digit-"]')].map((e) => e.getAttribute('data-testid')!.replace('score-digit-', ''));
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

describe('ScoreLine (Phase 25a)', () => {
  test('sung grey, now black a size up with the amber line, the rest faint; high do is a 1 with a dot; the name small, the boss star, a dot a phrase, the line under it', () => {
    render();
    expect(states()).toEqual(['0-sung', '1-sung', '2-now', '3-ahead', '4-ahead', '5-ahead', '6-ahead']);
    const text = (i: number, st: string) => q(`score-digit-${i}-${st}`)!.querySelector('div[dir="auto"]') as HTMLElement;
    expect(text(0, 'sung').textContent).toBe('7');
    expect(text(0, 'sung').style.color).toBe(rgb(SCORE_COLORS.sung));
    expect(text(2, 'now').style.color).toBe(rgb(SCORE_COLORS.ink));
    expect(text(3, 'ahead').style.color).toBe(SCORE_COLORS.ahead.replace(/,/g, ', '));
    expect(q('score-digit-2-now')!.innerHTML).toContain(`scale(${NOW_SCALE})`);
    expect(text(6, 'ahead').textContent).toBe('1');
    expect(q('score-high-6')).not.toBeNull();
    expect(q('score-digit-6-ahead')!.getAttribute('aria-label')).toBe('1̇');
    expect(q('score-title')!.textContent).toBe('哆来咪');
    expect(q('score-star-0')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(6);
    expect(container.querySelectorAll('[data-testid="phrase-dot-now"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-testid="phrase-dot"]')).toHaveLength(1);
    expect(q('score-caption')!.textContent).toBe('接着上次弹');
  });

  test('done: every digit sung, no line; no boss star, no caption on a plain stop', () => {
    render({ now: null, boss: false, caption: null, phrasesDone: 8 });
    expect(states().every((s) => s.endsWith('sung'))).toBe(true);
    expect(container.querySelector('[data-testid^="score-star-"]')).toBeNull();
    expect(q('score-caption')).toBeNull();
    expect(container.querySelectorAll('[data-testid="phrase-dot-done"]')).toHaveLength(8);
  });

  test('a digit tapped reports its index; the caption tapped reports too; hop, tilt and drop ticks render without motion when reduced', () => {
    const taps: number[] = [];
    let said = 0;
    render({ onTapDigit: (i) => taps.push(i), onTapCaption: () => (said += 1), hop: { index: 1, tick: 2 }, tilt: { index: 2, tick: 3 }, drop: { index: 2, tick: 4 } });
    act(() => q('score-digit-4-ahead')!.click());
    act(() => q('score-caption')!.click());
    expect(taps).toEqual([4]);
    expect(said).toBe(1);
    render({ reducedMotion: false, hop: { index: 0, tick: 5 }, tilt: { index: 2, tick: 6 }, drop: { index: 2, tick: 7 }, starPops: 1 });
    expect(states()).toHaveLength(7);
    expect(q('score-star-1')).not.toBeNull();
  });
});
