/**
 * Fireworks Island's shared drawings (firework PRD §3.4), with react-native-web in jsdom.
 */
import { act } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { useSharedValue } from 'react-native-reanimated';

import { BLOOM_MS, Bloom, Rosette, bloomHeads, ringAt } from './Bloom';
import type { BloomRows } from './Bloom';
import { Harbour, LAMP_ORDER, Reflection } from './Harbour';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (ui: ReactNode) => act(() => root.render(ui));
const all = (id: string) => [...host.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const views = (id: string) => all(id).map((e) => e.querySelectorAll('*').length);

describe('bloomHeads', () => {
  test('a ring holds twice its row, the right half mirrored on the left, the first row outermost', () => {
    const heads = bloomHeads([[3], [2]], 150);
    expect(heads.map((h) => h.n)).toEqual([3, 3, 3, 3, 3, 3, 2, 2, 2, 2]);
    expect(heads.map((h) => h.ring)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
    for (const h of heads) {
      expect(heads.some((o) => o.ring === h.ring && Math.abs(o.x + h.x) < 1e-6 && Math.abs(o.y - h.y) < 1e-6)).toBe(true);
    }
    // Counted clockwise from the top.
    const outer = heads.filter((h) => h.ring === 0).map((h) => h.angle);
    expect(outer).toEqual([...outer].sort((a, b) => a - b));
  });

  test('two friends in one row keep their own colours, mirrored; an empty row is no ring', () => {
    expect(bloomHeads([[2, 1], []], 100).map((h) => h.n)).toEqual([2, 2, 1, 1, 2, 2]);
    expect(bloomHeads([[], [], []], 100)).toEqual([]);
  });

  test('no two sparks touch, for every row a stop or her own firework can have', () => {
    const rows: BloomRows[] = [[[3]], [[2]], [[4]], [[5]], [[1], [3]], [[2], [1]], [[3], [2]], [[2], [1], [2]], [[1], [3], [1]], [[2], [3]], [[1], [2], [2]], [[5], [5], [5]], [[1], [1], [5]], [[5]]];
    for (const r of rows) {
      const heads = bloomHeads(r, 100);
      heads.forEach((a, i) => heads.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r)));
    }
  });
});

describe('ringAt: how it opens', () => {
  test('clear until it opens, never in under 250 ms, the inner ring later, all open at BLOOM_MS', () => {
    expect(ringAt(-1, 0, 0, false)).toMatchObject({ opacity: 0, scale: 0.08 });
    expect(ringAt(125, 0, 0, false).opacity).toBeCloseTo(0.5);
    expect(ringAt(125, 1, 0, false).opacity).toBe(0);
    for (const ring of [0, 1, 2]) {
      expect(ringAt(BLOOM_MS, ring, 0, false)).toEqual({ opacity: 1, scale: 1, y: 0 });
    }
  });

  test('on its way out it sinks and fades; with reduced motion it only fades', () => {
    expect(ringAt(BLOOM_MS, 0, 1, false)).toEqual({ opacity: 0, scale: 1, y: 30 });
    expect(ringAt(300, 2, 0, true)).toEqual({ opacity: 0.5, scale: 1, y: 0 });
    expect(ringAt(BLOOM_MS, 2, 1, true)).toEqual({ opacity: 0, scale: 1, y: 0 });
  });
});

function Moving({ rows, mine }: { readonly rows: BloomRows; readonly mine?: boolean }) {
  const at = useSharedValue(-1);
  return <Bloom rows={rows} size={131} at={at} mine={mine} />;
}

describe('what a firework costs (PRD §3.4)', () => {
  test('one moving box a ring, at most three; at most 240 Views, her thirty sparks too', () => {
    show(<Moving rows={[[3], [2]]} />);
    expect(all('bloom-ring')).toHaveLength(2);
    show(<Moving rows={[[2], [1], [2]]} />);
    expect(all('bloom-ring')).toHaveLength(3);
    expect(views('bloom')[0]).toBeLessThanOrEqual(240);
    show(<Moving rows={[[5], [4, 1], [3, 2]]} mine />);
    expect(all('bloom-ring')).toHaveLength(3);
    expect(all('bloom-head')).toHaveLength(30);
    expect(all('bloom-star')).toHaveLength(10);
    expect(views('bloom')[0]).toBeLessThanOrEqual(240);
  });

  test('three at once in the finale: at most 480 Views', () => {
    show(
      <>
        <Moving rows={[[5], [5], [5]]} mine />
        <Bloom rows={[[2], [3]]} size={70} lite />
        <Bloom rows={[[1], [2], [2]]} size={66} lite />
      </>,
    );
    expect(views('bloom').reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(480);
  });

  test('mounted before it opens, every spark there and clear', () => {
    show(<Moving rows={[[4]]} />);
    expect(all('bloom-head')).toHaveLength(8);
    expect(all('bloom-ring')[0]!.style.opacity).toBe('0');
  });

  test('without a clock, or held still, nothing moves', () => {
    show(<Bloom rows={[[3], [2]]} size={60} />);
    expect(all('bloom-ring')).toHaveLength(0);
    expect(all('bloom-head')).toHaveLength(10);
  });
});

test('counting: the numbers said stand on their sparks', () => {
  show(<Bloom rows={[[2]]} size={120} counts={new Map([[0, 1], [3, 2]])} hop={{ head: 3, tick: 1 }} />);
  // Four sparks, and the copy that hops.
  expect(all('bloom-head').map((e) => e.textContent)).toEqual(['1', '', '', '2', '2']);
});

test('Rosette: her half still to come is only outlines, and the lit half can be either side', () => {
  show(<Rosette rows={[[3], [2]]} size={20} lit="left" />);
  expect([all('rosette-on').length, all('rosette-off').length]).toEqual([5, 5]);
  const left = Math.max(...all('rosette-on').map((e) => parseFloat(e.style.left)));
  expect(left).toBeLessThan(Math.min(...all('rosette-off').map((e) => parseFloat(e.style.left))));
  show(<Rosette rows={[[3], [2]]} size={20} />);
  expect([all('rosette-on').length, all('rosette-off').length]).toEqual([10, 0]);
});

describe('Harbour', () => {
  test('the lamps light in pairs from the feet of the arch to its top', () => {
    expect([...LAMP_ORDER].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    show(<Harbour width={375} height={532} waterline={440} bridge={247} lamps={4} />);
    const x = (e: HTMLElement) => parseFloat(e.style.left) + parseFloat(e.style.width) / 2;
    const on = all('lamp-on').map(x).sort((a, b) => a - b);
    expect(on).toHaveLength(4);
    expect(all('lamp-off')).toHaveLength(6);
    // The two outermost each side, mirror images.
    expect(on[0]! + on[3]!).toBeCloseTo(0, 5);
    expect(on[1]! + on[2]!).toBeCloseTo(0, 5);
    expect(Math.max(...all('lamp-off').map((e) => Math.abs(x(e))))).toBeLessThan(Math.abs(on[1]!));
  });

  test('fireworks stand in the sky, behind the bridge and the water; the opera house only when asked', () => {
    show(
      <Harbour width={375} height={812} waterline={650} bridge={225} lamps={10}>
        <Bloom rows={[[3]]} size={60} x={100} y={100} />
      </Harbour>,
    );
    const after = (a: string, b: string) => Boolean(all(a)[0]!.compareDocumentPosition(all(b)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect([after('night-sky', 'bloom'), after('bloom', 'bridge'), after('bridge', 'water')]).toEqual([true, true, true]);
    expect(all('opera-house')).toHaveLength(0);
    show(<Harbour width={375} height={812} waterline={650} bridge={225} lamps={10} opera />);
    expect(all('opera-house')).toHaveLength(1);
  });

  test('a reflection is one box of six bars', () => {
    show(<Reflection x={100} top={650} width={80} color="#F9D23C" />);
    expect(all('reflection')[0]!.children).toHaveLength(6);
  });
});
