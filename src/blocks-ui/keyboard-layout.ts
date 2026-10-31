import { KEYBOARD_RANGE, blackKeysBetween, whiteKeys } from '../music-core';
import type { Key, KeyRange } from '../music-core';
import { MUSIC_CHROME } from './chrome';

// Where the piano's keys are and which one a finger is on (Phase 25-0, PRD
// §6.1 – §6.2, tech-feasibility §2). Pure: the Keyboard draws from it, its one
// gesture hit-tests with it, and the tests check it without a renderer. The
// functions a gesture calls are worklets (they run on the UI thread natively).

// A black key is 58 % of a white key's pitch (key + gap) wide and 61 % of the
// keys' height tall, centred on its seam (PRD §6.2).
export const BLACK_WIDTH = 0.58;
export const BLACK_HEIGHT = 0.61;

// PRD §11 #3: black keys are drawn and sound ('sounding'), are drawn but play
// the white key under them ('inert'), or are not there ('hidden').
export type BlackKeys = 'sounding' | 'inert' | 'hidden';

// Review S1 (decided by default, for Ted): a second finger landing on a key
// another finger (or a resting palm) already holds. 'strike': it sounds the
// key again, as each finger is its own (the piano chokes the old note,
// SAME_KEY_RESTRIKE), so 3 3 3 in "Mary" played by changing fingers is heard
// three times. 'silent': a key held is a key held; nothing until every finger
// has left it. Settle before 25a's judging builds on onDown.
export type SecondFingerSameKey = 'strike' | 'silent';
export const SECOND_FINGER_SAME_KEY: SecondFingerSameKey = 'strike';

// Which keys are down is a bit mask (bit key − low) in one 32-bit int: at most
// 31 keys, low to low + 30 (review S4). Phase one is 13; G3 – G5 is 25.
export const MAX_SPAN = 30;

export interface KeyRect {
  readonly key: Key;
  readonly black: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface KeyboardGeometry {
  readonly low: Key;
  // The gesture's box: the keys plus a rim either side.
  readonly width: number;
  readonly height: number;
  readonly rim: number;
  readonly gap: number;
  readonly whites: ReadonlyArray<KeyRect>;
  readonly blacks: ReadonlyArray<KeyRect>;
  readonly sounding: boolean;
}

// The keys of `range` laid out in a box `width` × `height` (the rows under the
// felt, rim to rim).
export function keyboardGeometry(width: number, height: number, range: KeyRange = KEYBOARD_RANGE, blackKeys: BlackKeys = 'sounding', gap: number = MUSIC_CHROME.keyGap, rim: number = MUSIC_CHROME.rim): KeyboardGeometry {
  if (range.high - range.low > MAX_SPAN) {
    throw new Error(`keyboardGeometry: ${range.low}–${range.high} is more than ${MAX_SPAN + 1} keys (the pressed bit mask)`);
  }
  const keys = whiteKeys(range);
  const n = keys.length;
  const w = Math.max(0, (width - 2 * rim - (n - 1) * gap) / n);
  const whites = keys.map((key, i) => ({ key, black: false, x: rim + i * (w + gap), y: 0, width: w, height }));
  const bw = BLACK_WIDTH * (w + gap);
  const blacks =
    blackKeys === 'hidden'
      ? []
      : blackKeysBetween(range).map(({ key, after }) => ({ key, black: true, x: rim + (after + 1) * (w + gap) - gap / 2 - bw / 2, y: 0, width: bw, height: BLACK_HEIGHT * height }));
  return { low: range.low, width, height, rim, gap, whites, blacks, sounding: blackKeys === 'sounding' };
}

// The key under (x, y) in the box: a black key's rectangle first, else the
// white key by x alone (a seam belongs to the nearer key; past the rims, the
// end keys). Above the keys (a finger slid up off them): none.
export function keyAt(g: KeyboardGeometry, x: number, y: number): Key | null {
  'worklet';
  if (y < 0 || g.whites.length === 0) {
    return null;
  }
  if (g.sounding && y < g.height * BLACK_HEIGHT) {
    for (const b of g.blacks) {
      if (x >= b.x && x <= b.x + b.width) {
        return b.key;
      }
    }
  }
  const first = g.whites[0]!;
  const pitch = first.width + g.gap;
  // Not laid out yet (0 × 0 while the page is upright) with no gap: no key.
  if (!(pitch > 0)) {
    return null;
  }
  const i = Math.floor((x - g.rim + g.gap / 2) / pitch);
  return g.whites[Math.max(0, Math.min(g.whites.length - 1, i))]!.key;
}

export interface TouchPoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

// What the keyboard knows between touch events: which keys are down (bit
// key − low, for drawing), which finger is on which key (review S1: per finger,
// so a second finger on a held key is its own), and the fingers it ignores
// (they began in the wrist strip).
export interface Finger {
  readonly id: number;
  readonly key: Key;
}

export interface KeysState {
  readonly pressed: number;
  readonly fingers: ReadonlyArray<Finger>;
  readonly ignored: ReadonlyArray<number>;
}

export const NO_KEYS: KeysState = { pressed: 0, fingers: [], ignored: [] };

export type TouchPhase = 'down' | 'move' | 'up' | 'cancel';

// How a key went down (25a review B1): 'down', a finger landed on it (a new
// touch); 'slide', a finger already on the keys moved onto it (a glissando,
// or one that slid down onto the keys from above them). Music Island judges
// only 'down'.
export type KeyDownSource = 'down' | 'slide';

export interface KeysStepResult {
  readonly state: KeysState;
  readonly down: ReadonlyArray<Key>;
  // How each key in `down` went down, index for index.
  readonly how: ReadonlyArray<KeyDownSource>;
  readonly up: ReadonlyArray<Key>;
}

function sameIds(a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean {
  'worklet';
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function sameFingers(a: ReadonlyArray<Finger>, b: ReadonlyArray<Finger>): boolean {
  'worklet';
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i]!.id !== b[i]!.id || a[i]!.key !== b[i]!.key) {
      return false;
    }
  }
  return true;
}

// One touch event in, the new state and the keys that went down and up out.
// `all` are every finger on the box (on 'up' still including the ones
// lifting, as RNGH reports them), `changed` the ones this event is about.
// `dead`: px at the box's bottom where a finger that starts there is ignored
// for as long as it stays down (a wrist resting on the screen's edge).
// Two fingers are two keys; a finger sliding onto another key releases the
// old one and presses the new (a glissando); keys go down in the event the
// finger lands, never on lift. A finger arriving on a key another finger holds
// sounds it again under 'strike' (S1); a key goes up when its last finger
// leaves. A key goes down at most once per event: 'down' when a finger this
// event is about landed on it, else 'slide' (B1). The first finger of a new
// gesture starts from nothing, so a lost up never swallows the next note, and
// ignored fingers no longer on the screen are forgotten (review S2). Nothing
// changed: the same state object back (review S3: no write).
export function keysStep(g: KeyboardGeometry, s: KeysState, phase: TouchPhase, all: ReadonlyArray<TouchPoint>, changed: ReadonlyArray<TouchPoint>, dead: number, second: SecondFingerSameKey = SECOND_FINGER_SAME_KEY): KeysStepResult {
  'worklet';
  const fresh = phase === 'down' && all.length === changed.length;
  const before = fresh ? NO_KEYS.fingers : s.fingers;
  const present = all.map((t) => t.id);
  let ignored = (fresh ? NO_KEYS.ignored : s.ignored).filter((id) => present.includes(id));
  if (phase === 'down') {
    const wrist = changed.filter((t) => dead > 0 && t.y >= g.height - dead && !ignored.includes(t.id)).map((t) => t.id);
    if (wrist.length > 0) {
      ignored = [...ignored, ...wrist];
    }
  }
  const gone = phase === 'cancel' ? present : phase === 'up' ? changed.map((t) => t.id) : [];
  const fingers: Finger[] = [];
  const arrived: Key[] = [];
  const landed: Key[] = [];
  let pressed = 0;
  for (const t of all) {
    if (gone.includes(t.id) || ignored.includes(t.id)) {
      continue;
    }
    const key = keyAt(g, t.x, t.y);
    if (key === null) {
      continue;
    }
    fingers.push({ id: t.id, key });
    pressed |= 1 << (key - g.low);
    const was = before.find((f) => f.id === t.id);
    if (was === undefined || was.key !== key) {
      arrived.push(key);
      if (phase === 'down' && changed.some((c) => c.id === t.id)) {
        landed.push(key);
      }
    }
  }
  if (gone.length > 0) {
    ignored = phase === 'cancel' ? [] : ignored.filter((id) => !gone.includes(id));
  }
  const down: Key[] = [];
  const how: KeyDownSource[] = [];
  const up: Key[] = [];
  const base = fresh ? 0 : s.pressed;
  const span = g.whites.length === 0 ? 0 : g.whites[g.whites.length - 1]!.key - g.low;
  for (let bit = 0; bit <= span; bit += 1) {
    const key = g.low + bit;
    const was = (s.pressed >> bit) & 1;
    const is = (pressed >> bit) & 1;
    if (is === 1 && arrived.includes(key) && (second === 'strike' || ((base >> bit) & 1) === 0)) {
      down.push(key);
      how.push(landed.includes(key) ? 'down' : 'slide');
    } else if (is === 0 && was === 1) {
      up.push(key);
    }
  }
  const state = pressed === s.pressed && sameFingers(fingers, s.fingers) && sameIds(ignored, s.ignored) ? s : { pressed, fingers, ignored };
  return { state, down, how, up };
}

// What the gesture should tell RNGH after an event: every finger down
// activates it (the first one makes it ACTIVE), the last finger up ends it, a
// cancel fails it.
export type GestureControl = 'activate' | 'end' | 'fail' | null;

export interface TouchesEvent {
  readonly allTouches: ReadonlyArray<TouchPoint>;
  readonly changedTouches: ReadonlyArray<TouchPoint>;
}

// One of the Manual gesture's four touch callbacks, as a pure function (review
// I3): the event and the state before in; the state after, the keys down and
// up and what to tell RNGH out. `g` null: not laid out yet, so no keys (RNGH
// is still told).
export function keysGesture(g: KeyboardGeometry | null, s: KeysState, phase: TouchPhase, e: TouchesEvent, dead: number, second: SecondFingerSameKey = SECOND_FINGER_SAME_KEY): KeysStepResult & { readonly control: GestureControl } {
  'worklet';
  const control: GestureControl =
    phase === 'down' ? 'activate' : phase === 'cancel' ? 'fail' : phase === 'up' && e.allTouches.every((t) => e.changedTouches.some((c) => c.id === t.id)) ? 'end' : null;
  if (g === null) {
    return { state: s, down: [], how: [], up: [], control };
  }
  return { ...keysStep(g, s, phase, e.allTouches, e.changedTouches, dead, second), control };
}

// The parts of RNGH the callbacks touch: its state manager, a shared value.
export interface GestureManagerLike {
  activate(): void;
  end(): void;
  fail(): void;
}

export interface Cell<T> {
  get(): T;
  set(value: T): void;
}

// The whole callback: step, write the state only if it changed (review S3),
// report the keys, then tell RNGH. The state is written before RNGH is told:
// on web, end() re-enters the cancel callback at once (its tracker still holds
// the lifting finger), and that cancel must find the finger already gone.
export function handleTouches(g: KeyboardGeometry | null, phase: TouchPhase, e: TouchesEvent, m: GestureManagerLike, keys: Cell<KeysState>, dead: number, emit: (down: boolean, key: Key, how?: KeyDownSource) => void, second: SecondFingerSameKey = SECOND_FINGER_SAME_KEY): void {
  'worklet';
  const before = keys.get();
  const r = keysGesture(g, before, phase, e, dead, second);
  if (r.state !== before) {
    keys.set(r.state);
  }
  for (let i = 0; i < r.down.length; i += 1) {
    emit(true, r.down[i]!, r.how[i]);
  }
  for (const k of r.up) {
    emit(false, k);
  }
  if (r.control === 'activate') {
    m.activate();
  } else if (r.control === 'end') {
    m.end();
  } else if (r.control === 'fail') {
    m.fail();
  }
}

export function isPressed(pressed: number, g: KeyboardGeometry, key: Key): boolean {
  'worklet';
  return ((pressed >> (key - g.low)) & 1) === 1;
}
