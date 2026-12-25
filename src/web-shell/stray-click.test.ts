import { swallowStrayClick } from './stray-click';

type Heard = { detail: number; stopped: boolean; prevented: boolean; stopPropagation: () => void; preventDefault: () => void };
type Cb = (e: Heard) => void;

function page() {
  const on: { type: string; cb: Cb; capture: boolean }[] = [];
  return {
    on,
    addEventListener: (type: string, cb: Cb, capture: boolean) => void on.push({ type, cb, capture }),
    removeEventListener: (type: string, cb: Cb, capture: boolean) => {
      const i = on.findIndex((l) => l.type === type && l.cb === cb && l.capture === capture);
      if (i >= 0) {
        on.splice(i, 1);
      }
    },
    fire: (type: string, detail = 1) => {
      const e: Heard = { detail, stopped: false, prevented: false, stopPropagation: () => { e.stopped = true; }, preventDefault: () => { e.prevented = true; } };
      [...on].filter((l) => l.type === type).forEach((l) => l.cb(e));
      return e.stopped && e.prevented;
    },
  };
}

test('the click of the finger still down is swallowed, before the page sees it; the next one is not', () => {
  const d = page();
  swallowStrayClick(d);
  expect(d.on.every((l) => l.capture)).toBe(true);
  expect(d.fire('click')).toBe(true);
  expect(d.fire('click')).toBe(false);
  expect(d.on).toEqual([]);
});

test('no click came of it (a real long press): the next touch counts as usual', () => {
  const d = page();
  swallowStrayClick(d);
  expect(d.fire('pointerdown')).toBe(false);
  expect(d.fire('click')).toBe(false);
  expect(d.on).toEqual([]);
});

test('a key or a script passes, and the finger\'s click after it is still swallowed', () => {
  const d = page();
  swallowStrayClick(d);
  expect(d.fire('click', 0)).toBe(false);
  expect(d.fire('click', 0)).toBe(false);
  expect(d.fire('click', 1)).toBe(true);
});

test('stopped: nothing is left listening; stopping again, or after the click, is harmless', () => {
  const d = page();
  const stop = swallowStrayClick(d);
  stop();
  expect(d.on).toEqual([]);
  expect(d.fire('click')).toBe(false);
  const again = swallowStrayClick(d);
  d.fire('click');
  again();
  again();
  expect(d.on).toEqual([]);
});

test('without a page (native) it does nothing', () => {
  expect(() => swallowStrayClick()()).not.toThrow();
  expect(() => swallowStrayClick({})()).not.toThrow();
});
