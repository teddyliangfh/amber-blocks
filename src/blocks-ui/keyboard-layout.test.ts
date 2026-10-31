import { TABLE_RANGE } from '../music-core';
import { MUSIC_CHROME } from './chrome';
import { PHONES, pianoKeySizeOf } from './devices';
import { BLACK_HEIGHT, MAX_SPAN, NO_KEYS, SECOND_FINGER_SAME_KEY, handleTouches, isPressed, keyAt, keyboardGeometry, keysGesture, keysStep } from './keyboard-layout';
import type { Cell, KeysState, TouchPhase, TouchPoint, TouchesEvent } from './keyboard-layout';

// iPhone SE landscape: the keys row is 667 wide (rim to rim) and 215 tall.
const SE = keyboardGeometry(667, 215);
const centre = (key: number) => {
  const r = [...SE.whites, ...SE.blacks].find((k) => k.key === key)!;
  return r.x + r.width / 2;
};
const LOW = 200;

describe('keyboard layout (Phase 25-0, PRD §6.1 – §6.2)', () => {
  test('eight white keys 79 px wide with 2 px seams inside 10 px rims; five black keys on the seams', () => {
    expect(SE.whites.map((k) => k.key)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(SE.whites[0]!.x).toBe(MUSIC_CHROME.rim);
    expect(SE.whites[0]!.width).toBeCloseTo(79.125);
    expect(SE.whites[7]!.x + SE.whites[7]!.width).toBeCloseTo(667 - MUSIC_CHROME.rim);
    expect(SE.blacks.map((k) => k.key)).toEqual([61, 63, 66, 68, 70]);
    // Centred on the seam between white keys 1-2, 2-3, 4-5, 5-6, 6-7.
    for (const [black, left] of [[61, 0], [63, 1], [66, 3], [68, 4], [70, 5]] as const) {
      const seam = SE.whites[left]!.x + SE.whites[left]!.width + MUSIC_CHROME.keyGap / 2;
      expect(centre(black)).toBeCloseTo(seam);
    }
    expect(SE.blacks[0]!.height).toBeCloseTo(215 * BLACK_HEIGHT);
    expect(SE.blacks[0]!.width).toBeCloseTo(0.58 * (79.125 + 2));
    // 'hidden' draws none; a wider range lays out its own keys.
    expect(keyboardGeometry(667, 215, undefined, 'hidden').blacks).toHaveLength(0);
    expect(keyboardGeometry(900, 215, TABLE_RANGE).whites).toHaveLength(15);
    expect(keyboardGeometry(0, 0).whites[0]!.width).toBe(0);
  });

  test('a finger is on a black key first, else on the white key by x; seams and rims go to the nearer key', () => {
    expect(keyAt(SE, centre(61), 40)).toBe(61);
    // Under the black key's bottom edge: the white key below.
    expect(keyAt(SE, centre(61), 215 * BLACK_HEIGHT + 2)).toBe(62);
    expect(keyAt(SE, centre(60), 40)).toBe(60);
    expect(keyAt(SE, centre(64), LOW)).toBe(64);
    // E and F have no black key between them.
    expect(keyAt(SE, SE.whites[3]!.x - 1, 40)).toBe(65);
    expect(keyAt(SE, SE.whites[3]!.x - 1.5, 40)).toBe(64);
    // The rims and past them: the end keys.
    expect(keyAt(SE, 2, LOW)).toBe(60);
    expect(keyAt(SE, -20, LOW)).toBe(60);
    expect(keyAt(SE, 666, LOW)).toBe(72);
    expect(keyAt(SE, 900, LOW)).toBe(72);
    // Slid up off the keys: none. Below them: still the key.
    expect(keyAt(SE, centre(64), -1)).toBeNull();
    expect(keyAt(SE, centre(64), 230)).toBe(64);
    // 'inert' black keys play the white key under them.
    expect(keyAt(keyboardGeometry(667, 215, undefined, 'inert'), centre(61) - 5, 40)).toBe(60);
    expect(keyAt(keyboardGeometry(0, 0, { low: 61, high: 61 }), 10, 10)).toBeNull();
  });

  const pt = (id: number, key: number, y = LOW): TouchPoint => ({ id, x: centre(key), y });

  test('two fingers are two keys, down on the frame they land; lifting one keeps the other', () => {
    let s: KeysState = NO_KEYS;
    const a = keysStep(SE, s, 'down', [pt(1, 60), pt(2, 67)], [pt(1, 60), pt(2, 67)], 12);
    expect(a.down).toEqual([60, 67]);
    expect(a.up).toEqual([]);
    s = a.state;
    expect(isPressed(s.pressed, SE, 60) && isPressed(s.pressed, SE, 67)).toBe(true);
    // RNGH still lists a lifting finger in `all` on its up event.
    const b = keysStep(SE, s, 'up', [pt(1, 60), pt(2, 67)], [pt(1, 60)], 12);
    expect(b.down).toEqual([]);
    expect(b.up).toEqual([60]);
    const c = keysStep(SE, b.state, 'up', [pt(2, 67)], [pt(2, 67)], 12);
    expect(c.up).toEqual([67]);
    expect(c.state).toEqual(NO_KEYS);
    // Two fingers landing on one key in one event: it goes down once; it goes up when the last leaves.
    const d = keysStep(SE, NO_KEYS, 'down', [pt(1, 64), pt(2, 64)], [pt(1, 64), pt(2, 64)], 12);
    expect(d.down).toEqual([64]);
    expect(keysStep(SE, d.state, 'up', [pt(1, 64), pt(2, 64)], [pt(1, 64)], 12).up).toEqual([]);
  });

  test('S1: a second finger landing on a key another finger holds sounds it again (\'strike\'); \'silent\' keeps quiet; up when the last finger leaves', () => {
    expect(SECOND_FINGER_SAME_KEY).toBe('strike');
    const a = keysStep(SE, NO_KEYS, 'down', [pt(1, 64)], [pt(1, 64)], 12);
    const b = keysStep(SE, a.state, 'down', [pt(1, 64), pt(2, 64)], [pt(2, 64)], 12);
    expect(b.down).toEqual([64]);
    expect(b.state.fingers).toEqual([{ id: 1, key: 64 }, { id: 2, key: 64 }]);
    const c = keysStep(SE, b.state, 'up', [pt(1, 64), pt(2, 64)], [pt(1, 64)], 12);
    expect(c.up).toEqual([]);
    // Lifting and landing again on the key the other finger holds: again.
    const d = keysStep(SE, c.state, 'down', [pt(2, 64), pt(3, 64)], [pt(3, 64)], 12);
    expect(d.down).toEqual([64]);
    const e = keysStep(SE, d.state, 'up', [pt(2, 64), pt(3, 64)], [pt(2, 64), pt(3, 64)], 12);
    expect(e.up).toEqual([64]);
    // A finger sliding onto a key another holds: strikes it, lets its old key go.
    const f = keysStep(SE, NO_KEYS, 'down', [pt(1, 62), pt(2, 64)], [pt(1, 62), pt(2, 64)], 12);
    const g = keysStep(SE, f.state, 'move', [pt(1, 64), pt(2, 64)], [pt(1, 64)], 12);
    expect([g.down, g.up]).toEqual([[64], [62]]);
    // 'silent': a held key is held.
    expect(keysStep(SE, a.state, 'down', [pt(1, 64), pt(2, 64)], [pt(2, 64)], 12, 'silent').down).toEqual([]);
    expect(keysStep(SE, f.state, 'move', [pt(1, 64), pt(2, 64)], [pt(1, 64)], 12, 'silent').down).toEqual([]);
  });

  test('S2: a new gesture\'s first finger starts from nothing (a lost up never swallows the next note); ignored fingers no longer there are forgotten', () => {
    // A stale state: C and E still down from a gesture whose up never came, finger 5 ignored.
    const stale: KeysState = { pressed: (1 << 0) | (1 << 4), fingers: [{ id: 1, key: 60 }, { id: 2, key: 64 }], ignored: [5] };
    for (const second of ['strike', 'silent'] as const) {
      const r = keysStep(SE, stale, 'down', [pt(5, 64)], [pt(5, 64)], 12, second);
      expect(r.down).toEqual([64]);
      expect(r.up).toEqual([60]);
      expect(r.state).toEqual({ pressed: 1 << 4, fingers: [{ id: 5, key: 64 }], ignored: [] });
    }
    // Mid-gesture, an ignored id no longer on the screen is dropped.
    const mid: KeysState = { pressed: 1 << 4, fingers: [{ id: 2, key: 64 }], ignored: [5, 6] };
    expect(keysStep(SE, mid, 'move', [pt(2, 64), { id: 6, x: 10, y: 213 }], [pt(2, 64)], 12).state.ignored).toEqual([6]);
  });

  test('S3: nothing changed (a finger moving inside its key), the same state object back, so nothing is written', () => {
    const a = keysStep(SE, NO_KEYS, 'down', [pt(1, 64)], [pt(1, 64)], 12);
    const moved = { id: 1, x: centre(64) + 6, y: LOW - 20 };
    const b = keysStep(SE, a.state, 'move', [moved], [moved], 12);
    expect(b.state).toBe(a.state);
    expect(keysStep(SE, NO_KEYS, 'move', [], [], 12).state).toBe(NO_KEYS);
    // The same keys down but by other fingers, or another ignored finger: a new state.
    const two = keysStep(SE, NO_KEYS, 'down', [pt(1, 64), pt(2, 67)], [pt(1, 64), pt(2, 67)], 12).state;
    const swapped = keysStep(SE, two, 'move', [pt(1, 67), pt(2, 64)], [pt(1, 67), pt(2, 64)], 12);
    expect(swapped.state).not.toBe(two);
    expect(swapped.state.pressed).toBe(two.pressed);
    const wristA: KeysState = { pressed: 1 << 4, fingers: [{ id: 2, key: 64 }], ignored: [5] };
    const b2 = keysStep(SE, wristA, 'down', [pt(2, 64), { id: 6, x: 10, y: 213 }], [{ id: 6, x: 10, y: 213 }], 12);
    expect(b2.state.ignored).toEqual([6]);
    expect(b2.state).not.toBe(wristA);
  });

  test('S4: no key in a box with no width and no gap; more than 31 keys is refused (the bit mask)', () => {
    expect(keyAt(keyboardGeometry(0, 0, undefined, 'sounding', 0), 10, 10)).toBeNull();
    expect(keyAt(keyboardGeometry(0, 0), 10, 10)).toBe(60);
    expect(MAX_SPAN).toBe(30);
    expect(() => keyboardGeometry(900, 200, { low: 48, high: 48 + MAX_SPAN })).not.toThrow();
    expect(() => keyboardGeometry(900, 200, { low: 48, high: 49 + MAX_SPAN })).toThrow(/31 keys/);
    // The 31st bit works: C#3 – G5, its top key G5 is bit 30.
    const wide = keyboardGeometry(1800, 200, { low: 49, high: 49 + MAX_SPAN }, 'hidden');
    const top = wide.whites[wide.whites.length - 1]!;
    expect(top.key).toBe(49 + MAX_SPAN);
    const r = keysStep(wide, NO_KEYS, 'down', [{ id: 1, x: top.x + 5, y: 100 }], [{ id: 1, x: top.x + 5, y: 100 }], 0);
    expect(r.down).toEqual([49 + MAX_SPAN]);
    expect(isPressed(r.state.pressed, wide, 49 + MAX_SPAN)).toBe(true);
    expect(keysStep(wide, r.state, 'up', [{ id: 1, x: top.x + 5, y: 100 }], [{ id: 1, x: top.x + 5, y: 100 }], 0).up).toEqual([49 + MAX_SPAN]);
  });

  test('a glissando: a finger sliding C4 → E4 plays C, D, E, each key let go as it leaves; a black key on the way counts', () => {
    let s: KeysState = NO_KEYS;
    const heard: number[] = [];
    const let_go: number[] = [];
    const x0 = centre(60);
    const x1 = centre(64);
    const first = keysStep(SE, s, 'down', [{ id: 9, x: x0, y: LOW }], [{ id: 9, x: x0, y: LOW }], 12);
    heard.push(...first.down);
    s = first.state;
    for (let i = 1; i <= 14; i += 1) {
      const p = { id: 9, x: x0 + ((x1 - x0) * i) / 14, y: LOW };
      const r = keysStep(SE, s, 'move', [p], [p], 12);
      heard.push(...r.down);
      let_go.push(...r.up);
      s = r.state;
    }
    expect(heard).toEqual([60, 62, 64]);
    expect(let_go).toEqual([60, 62]);
    // High up the keys the same slide crosses C# and D#.
    s = NO_KEYS;
    const up: number[] = [];
    for (let i = 0; i <= 28; i += 1) {
      const p = { id: 9, x: x0 + ((x1 - x0) * i) / 28, y: 30 };
      const r = keysStep(SE, s, i === 0 ? 'down' : 'move', [p], [p], 12);
      up.push(...r.down);
      s = r.state;
    }
    expect(up).toEqual([60, 61, 62, 63, 64]);
    // Sliding up off the keys lets the key go.
    expect(keysStep(SE, s, 'move', [{ id: 9, x: x1, y: -5 }], [{ id: 9, x: x1, y: -5 }], 12).up).toEqual([64]);
  });

  test('a touch that starts in the bottom wrist strip never plays, even when it moves up; a finger beside it does', () => {
    const wrist = { id: 5, x: centre(62), y: 215 - 6 };
    const a = keysStep(SE, NO_KEYS, 'down', [wrist, pt(6, 69)], [wrist, pt(6, 69)], 12);
    expect(a.down).toEqual([69]);
    expect(a.state.ignored).toEqual([5]);
    const moved = { id: 5, x: centre(62), y: 100 };
    const b = keysStep(SE, a.state, 'move', [moved, pt(6, 69)], [moved], 12);
    expect(b.down).toEqual([]);
    const c = keysStep(SE, b.state, 'up', [moved, pt(6, 69)], [moved], 12);
    expect(c.state.ignored).toEqual([]);
    // Just above the strip is a finger. No strip (dead 0, e.g. a 21 px safe area): every touch plays.
    expect(keysStep(SE, NO_KEYS, 'down', [{ id: 1, x: centre(62), y: 215 - 13 }], [{ id: 1, x: centre(62), y: 215 - 13 }], 12).down).toEqual([62]);
    expect(keysStep(SE, NO_KEYS, 'down', [{ id: 1, x: centre(62), y: 214 }], [{ id: 1, x: centre(62), y: 214 }], 0).down).toEqual([62]);
  });

  test('a cancelled gesture lets every key go and forgets the wrist', () => {
    const wrist = { id: 5, x: centre(62), y: 213 };
    const a = keysStep(SE, NO_KEYS, 'down', [pt(1, 60), pt(2, 72), wrist], [pt(1, 60), pt(2, 72), wrist], 12);
    const b = keysStep(SE, a.state, 'cancel', [pt(1, 60), pt(2, 72), wrist], [], 12);
    expect(b.up).toEqual([60, 72]);
    expect(b.state).toEqual(NO_KEYS);
    // Nothing changed: nothing heard.
    const c = keysStep(SE, a.state, 'move', [pt(1, 60), pt(2, 72), wrist], [pt(1, 60)], 12);
    expect(c.down).toEqual([]);
    expect(c.up).toEqual([]);
  });

  test('every landscape phone gets keys at least 70 × 180 px (four-year-old fingers); the PRD\'s table', () => {
    const landscape = PHONES.filter((d) => d.width > d.height);
    expect(landscape).toHaveLength(4);
    for (const d of landscape) {
      const k = pianoKeySizeOf(d);
      expect(k.width).toBeGreaterThanOrEqual(70);
      expect(k.height).toBeGreaterThanOrEqual(180);
    }
    const sizes = landscape.map((d) => [d.name, Math.floor(pianoKeySizeOf(d).width), pianoKeySizeOf(d).height]);
    expect(sizes).toEqual([
      ['iPhone SE Safari landscape', 79, 215],
      ['iPhone 16 Pro Safari landscape', 89, 227],
      ['Android 640x360 Chrome landscape', 75, 188],
      ['Pixel 7 Chrome landscape', 93, 238],
    ]);
  });

  // I3: the Manual gesture's callbacks, driven as RNGH drives them.
  function rig(g = SE as typeof SE | null) {
    const log: string[] = [];
    let state: KeysState = NO_KEYS;
    let writes = 0;
    const keys: Cell<KeysState> = {
      get: () => state,
      set: (v) => {
        writes += 1;
        state = v;
      },
    };
    const emit = (down: boolean, key: number) => void log.push(`${down ? 'down' : 'up'} ${key}`);
    let reenter: TouchesEvent | null = null;
    const m = {
      activate: () => void log.push('activate'),
      fail: () => void log.push('fail'),
      end: () => {
        log.push('end');
        // RNGH web: end() cancels the tracker's touches at once, the lifting finger still in it.
        if (reenter !== null) {
          const e = reenter;
          reenter = null;
          handleTouches(g, 'cancel', e, m, keys, 12, emit);
        }
      },
    };
    const fire = (phase: TouchPhase, all: ReadonlyArray<TouchPoint>, changed: ReadonlyArray<TouchPoint>) => {
      if (phase === 'up') {
        reenter = { allTouches: all, changedTouches: all };
      }
      handleTouches(g, phase, { allTouches: all, changedTouches: changed }, m, keys, 12, emit);
    };
    return { log, fire, state: () => state, writes: () => writes };
  }

  test('I3: every finger down activates, its key down in that same step; the last finger up ends once; the cancel end() re-enters adds nothing', () => {
    const r = rig();
    r.fire('down', [pt(1, 60)], [pt(1, 60)]);
    expect(r.log).toEqual(['down 60', 'activate']);
    r.fire('down', [pt(1, 60), pt(2, 67)], [pt(2, 67)]);
    expect(r.log.slice(2)).toEqual(['down 67', 'activate']);
    r.fire('up', [pt(1, 60), pt(2, 67)], [pt(1, 60)]);
    expect(r.log.slice(4)).toEqual(['up 60']);
    r.fire('up', [pt(2, 67)], [pt(2, 67)]);
    expect(r.log.slice(5)).toEqual(['up 67', 'end', 'fail']);
    expect(r.state()).toEqual(NO_KEYS);
  });

  test('I3: a cancel lets every key go and fails the gesture; a finger leaving the keys and coming back; a move inside a key writes nothing', () => {
    const r = rig();
    r.fire('down', [pt(1, 60), pt(2, 64)], [pt(1, 60), pt(2, 64)]);
    r.fire('cancel', [pt(1, 60), pt(2, 64)], []);
    expect(r.log).toEqual(['down 60', 'down 64', 'activate', 'up 60', 'up 64', 'fail']);
    const s = rig();
    s.fire('down', [pt(1, 65)], [pt(1, 65)]);
    const writes = s.writes();
    s.fire('move', [{ id: 1, x: centre(65) + 4, y: LOW }], [{ id: 1, x: centre(65) + 4, y: LOW }]);
    expect(s.writes()).toBe(writes);
    s.fire('move', [{ id: 1, x: centre(65), y: -10 }], [{ id: 1, x: centre(65), y: -10 }]);
    s.fire('move', [{ id: 1, x: centre(67), y: 20 }], [{ id: 1, x: centre(67), y: 20 }]);
    s.fire('up', [{ id: 1, x: centre(67), y: 20 }], [{ id: 1, x: centre(67), y: 20 }]);
    expect(s.log).toEqual(['down 65', 'activate', 'up 65', 'down 67', 'up 67', 'end', 'fail']);
  });

  test('I3: not laid out yet: no keys, RNGH still told; what the gesture is told for each phase', () => {
    const r = rig(null);
    r.fire('down', [pt(1, 60)], [pt(1, 60)]);
    r.fire('up', [pt(1, 60)], [pt(1, 60)]);
    expect(r.log).toEqual(['activate', 'end', 'fail']);
    const e = (all: TouchPoint[], changed: TouchPoint[]): TouchesEvent => ({ allTouches: all, changedTouches: changed });
    expect(keysGesture(SE, NO_KEYS, 'move', e([pt(1, 60)], [pt(1, 60)]), 12).control).toBeNull();
    expect(keysGesture(SE, NO_KEYS, 'up', e([pt(1, 60), pt(2, 62)], [pt(1, 60)]), 12).control).toBeNull();
    expect(keysGesture(SE, NO_KEYS, 'up', e([pt(1, 60), pt(2, 62)], [pt(2, 62), pt(1, 60)]), 12).control).toBe('end');
    expect(keysGesture(SE, NO_KEYS, 'cancel', e([], []), 12).control).toBe('fail');
    expect(keysGesture(null, NO_KEYS, 'down', e([pt(1, 60)], [pt(1, 60)]), 12)).toEqual({ state: NO_KEYS, down: [], how: [], up: [], control: 'activate' });
  });

  test('25a B1: how each key went down: a finger landing is \'down\' (with others held, on a held key, two at once), a finger moving onto a key is \'slide\'; handleTouches passes it on', () => {
    // One finger holds E; a second lands on D: down.
    const a = keysStep(SE, NO_KEYS, 'down', [pt(1, 64)], [pt(1, 64)], 12);
    expect(a.how).toEqual(['down']);
    const b = keysStep(SE, a.state, 'down', [pt(1, 64), pt(2, 62)], [pt(2, 62)], 12);
    expect([b.down, b.how]).toEqual([[62], ['down']]);
    // A black key held, a white key pressed: down.
    const black = keysStep(SE, NO_KEYS, 'down', [pt(1, 61, 40)], [pt(1, 61, 40)], 12);
    expect(keysStep(SE, black.state, 'down', [pt(1, 61, 40), pt(2, 64)], [pt(2, 64)], 12).how).toEqual(['down']);
    // A second finger on the key the first holds (3 3 3 by changing fingers): down.
    expect(keysStep(SE, a.state, 'down', [pt(1, 64), pt(2, 64)], [pt(2, 64)], 12).how).toEqual(['down']);
    // Two at once: both down.
    expect(keysStep(SE, NO_KEYS, 'down', [pt(1, 60), pt(2, 67)], [pt(1, 60), pt(2, 67)], 12).how).toEqual(['down', 'down']);
    // A finger sliding from E to F: slide; one sliding down onto the keys from above them: slide.
    expect(keysStep(SE, a.state, 'move', [pt(1, 65)], [pt(1, 65)], 12).how).toEqual(['slide']);
    const above = keysStep(SE, NO_KEYS, 'down', [{ id: 1, x: centre(64), y: -5 }], [{ id: 1, x: centre(64), y: -5 }], 12);
    expect(above.down).toEqual([]);
    expect(keysStep(SE, above.state, 'move', [pt(1, 64)], [pt(1, 64)], 12).how).toEqual(['slide']);
    // A finger landing while another slides in the same event: each its own.
    const c = keysStep(SE, a.state, 'down', [pt(1, 65), pt(2, 60)], [pt(2, 60)], 12);
    expect([c.down, c.how]).toEqual([[60, 65], ['down', 'slide']]);
    // Through handleTouches.
    const log: string[] = [];
    let state: KeysState = NO_KEYS;
    const keys: Cell<KeysState> = { get: () => state, set: (v) => void (state = v) };
    const m = { activate: () => undefined, end: () => undefined, fail: () => undefined };
    const emit = (down: boolean, key: number, how?: string) => void log.push(`${down ? 'down' : 'up'} ${key}${how === undefined ? '' : ` ${how}`}`);
    handleTouches(SE, 'down', { allTouches: [pt(1, 64)], changedTouches: [pt(1, 64)] }, m, keys, 12, emit);
    handleTouches(SE, 'move', { allTouches: [pt(1, 65)], changedTouches: [pt(1, 65)] }, m, keys, 12, emit);
    expect(log).toEqual(['down 64 down', 'down 65 slide', 'up 64']);
  });
});
