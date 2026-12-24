// The piano (Phase 25-0, PRD §9.1, review #4): each key a buffer rendered by
// music-core, played with an AudioBufferSourceNode, through the sound
// effects' own AudioContext, so the one unlock that wakes the sounds wakes the
// piano and there is never a second context. Buffers are made lazily: the key
// pressed first, at once (≈ 5 ms for 'grand' on a desktop), the rest one at a
// time when the browser is idle. Every note rings out its own 2.6 s; across
// keys any number at once. All of them sum on one bus per context that never
// goes past full scale (review B1), and a key struck again while it still
// rings chokes its old note first (SAME_KEY_RESTRIKE). Native is silent
// (createSilentPiano).

import { KEYBOARD_RANGE, PIANO_VELOCITY, PIANO_VOICE, hzOf, peakOf, renderNote } from '../music-core';
import type { Key, KeyRange, PianoVoice } from '../music-core';
import type { AudioLike } from './sfx';

// Takes back a strike that has not sounded yet (a note scheduled ahead).
export type CancelStrike = () => void;

export interface Piano {
  // Sounds `key` (`gain` 0 – 1 on top of the piano's level): now, or at
  // `when` on the audio context's clock (seconds, Phase 25b: Amber's playing
  // is scheduled on that clock, not on timers). Before a touch has made the
  // audio context, or while muted, nothing. The return takes the note back
  // if it has not started yet (and is harmless after).
  readonly strike: (key: Key, gain?: number, when?: number) => CancelStrike;
  readonly setMuted: (muted: boolean) => void;
  readonly isMuted: () => boolean;
  // Makes the range's buffers now, one per idle moment, instead of after the
  // first strike: a screen that will play soon calls it as it opens. Nothing
  // before a touch has made the audio context.
  readonly warm: () => void;
  // How many keys have their buffer made (for tests and the walkthrough).
  readonly ready: () => number;
}

// Each key's buffer is scaled at load so its peak is PIANO_PEAK × (0.3 + 0.7 v)
// (piano-timbre.md §6): every key equally loud, the velocity still heard.
export const PIANO_PEAK = 0.85;
// The gain every strike plays at: one key peaks at 0.6 × 0.70 = 0.42. Two keys
// can reach 0.84, three 1.26 and a palm on five 2.1, and one key struck five
// times a second stacks its tails towards 1.9: the sum alone would clip, so it
// goes through the bus below, which never does.
export const PIANO_LEVEL = 0.6;

// Review B1: how the bus keeps the sum of every note under full scale.
// 'soft-clip': a WaveShaper curve, straight up to PIANO_KNEE (one key, 0.42,
// passes untouched), then bending smoothly towards PIANO_CEILING and never
// past it; no delay. 'compressor': a DynamicsCompressorNode (PIANO_COMPRESSOR),
// gentler on big chords but ≈ 6 ms of look-ahead in Chromium and no hard
// guarantee on a fast transient. A context without the node plays straight out.
export type PianoLimiter = 'soft-clip' | 'compressor';
export const PIANO_LIMITER: PianoLimiter = 'soft-clip';
export const PIANO_KNEE = 0.5;
export const PIANO_CEILING = 0.95;
// The sum, in full scales, the curve is drawn over (≈ 9 keys at their peaks at
// once); a WaveShaper holds anything louder at the curve's end, the ceiling.
export const PIANO_HEADROOM = 4;
export const PIANO_COMPRESSOR = { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.15 } as const;

// Review B1 (tech-feasibility §1): a key struck again while its last note still
// rings. 'choke': the old note fades out over CHOKE_MS and the new one starts,
// as a real piano's hammer re-strikes its own string. 'layer': both ring, as
// the brief's "every note decays on its own" read literally (louder, the bus
// still limits). Across different keys notes always layer.
export type SameKeyRestrike = 'choke' | 'layer';
export const SAME_KEY_RESTRIKE: SameKeyRestrike = 'choke';
export const CHOKE_MS = 15;

// Review I1: a strike that waits on a resume() (the context not running yet:
// a page not yet activated, an iOS interruption) is dropped if the resume
// takes longer than this. A tap that wakes the audio on its own lift still
// sounds (a tap lasts 80 – 200 ms); keys slid over while the audio slept do
// not all burst out together when it wakes.
export const PIANO_STALE_MS = 300;
// And of the strikes still waiting when the resume lands, only the latest this
// many play: a finger sliding over three keys on a page never touched before
// (its audio wakes only on the lift, Chrome) gives one note, not a chord. The
// cost: two fingers as the very first touch of such a page give one note.
export const PIANO_WAKE_NOTES = 1;

// The soft-clip curve: the output for a summed input x (any sign).
export function softLimit(x: number): number {
  const a = Math.abs(x);
  if (a <= PIANO_KNEE) {
    return x;
  }
  const room = PIANO_CEILING - PIANO_KNEE;
  return Math.sign(x) * (PIANO_KNEE + room * Math.tanh((a - PIANO_KNEE) / room));
}

// The WaveShaper's table: its input −1 … 1 is the bus's sum ÷ PIANO_HEADROOM.
export function limiterCurve(points = 2049): Float32Array {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i += 1) {
    curve[i] = softLimit((-1 + (2 * i) / (points - 1)) * PIANO_HEADROOM);
  }
  return curve;
}

// Runs a task when the browser has a moment: requestIdleCallback where there
// is one (Chrome, Android), a short timeout elsewhere (Safari).
export type Idle = (task: () => void) => void;

export function browserIdle(): Idle {
  const g = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (typeof g.requestIdleCallback === 'function') {
    const ric = g.requestIdleCallback;
    return (task) => {
      ric(task, { timeout: 500 });
    };
  }
  return (task) => {
    setTimeout(task, 30);
  };
}

export interface PianoOptions {
  readonly velocity?: number;
  // The keys made in the background after the first strike.
  readonly range?: KeyRange;
  readonly muted?: boolean;
  readonly idle?: Idle;
  // ms, for PIANO_STALE_MS (tests hand in their own).
  readonly clock?: () => number;
  readonly limiter?: PianoLimiter;
  readonly restrike?: SameKeyRestrike;
  // The bus this player plays into: hand the same slot to two players (the
  // piano and Christmas Island's bells) and their sum is limited once,
  // together. Left out: a bus of its own.
  readonly bus?: BusSlot;
}

// The bus of the current context, made by the first player to need it.
export interface BusSlot {
  current: { readonly c: AudioLike; readonly input: unknown } | null;
}

function browserClock(): number {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf !== undefined ? perf.now() : Date.now();
}

type Source = ReturnType<AudioLike['createBufferSource']>;
type Amp = ReturnType<AudioLike['createGain']>;

// The bus every note of one context goes into: a gain, then the limiter, then
// the speakers. Made once per context; if the limiter cannot be made, the gain
// goes straight out.
function makeBus(c: AudioLike, limiter: PianoLimiter): unknown {
  try {
    if (limiter === 'soft-clip' && c.createWaveShaper !== undefined) {
      const input = c.createGain();
      input.gain.setValueAtTime(1 / PIANO_HEADROOM, c.currentTime);
      const shaper = c.createWaveShaper();
      shaper.curve = limiterCurve();
      shaper.oversample = 'none';
      input.connect(shaper);
      shaper.connect(c.destination);
      return input;
    }
    if (limiter === 'compressor' && c.createDynamicsCompressor !== undefined) {
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = PIANO_COMPRESSOR.threshold;
      comp.knee.value = PIANO_COMPRESSOR.knee;
      comp.ratio.value = PIANO_COMPRESSOR.ratio;
      comp.attack.value = PIANO_COMPRESSOR.attack;
      comp.release.value = PIANO_COMPRESSOR.release;
      comp.connect(c.destination);
      return comp;
    }
  } catch {
    // A broken node: straight out, as a context without one.
  }
  return c.destination;
}

export function createPiano(context: () => AudioLike | null, voice: PianoVoice = PIANO_VOICE, options: PianoOptions = {}): Piano {
  const velocity = options.velocity ?? PIANO_VELOCITY;
  const range = options.range ?? KEYBOARD_RANGE;
  const idle = options.idle ?? browserIdle();
  const clock = options.clock ?? browserClock;
  const limiter = options.limiter ?? PIANO_LIMITER;
  const restrike = options.restrike ?? SAME_KEY_RESTRIKE;
  let muted = options.muted ?? false;
  // Strikes that waited on a resume, numbered (PIANO_WAKE_NOTES).
  let waiting = 0;
  // The bus and the ringing note of each key, for the current context.
  const slot: BusSlot = options.bus ?? { current: null };
  let voicesOf: AudioLike | null = null;
  // `t`: when the note starts on the audio clock (later than now for one of
  // Amber's, handed over SCHEDULE_AHEAD_MS early).
  const voices = new Map<Key, { readonly src: Source; readonly amp: Amp; readonly t: number }>();
  const busFor = (c: AudioLike): unknown => {
    if (voicesOf !== c) {
      voices.clear();
      voicesOf = c;
    }
    if (slot.current === null || slot.current.c !== c) {
      slot.current = { c, input: makeBus(c, limiter) };
    }
    return slot.current.input;
  };
  // The old note of a key struck again fades out over CHOKE_MS from `t` (when
  // the new one starts), then stops, and the new one is the key's ringing note
  // (true). An old note that has not started yet and starts after `t` (one of
  // Amber's, handed over early, and the child presses the same key in the
  // 150 ms before it: 25b review S1, case B) is left alone and stays the key's
  // note (false): both sound, the bus keeps the sum under full scale, and
  // Amber's note is not silenced by a press that came first.
  const choke = (c: AudioLike, key: Key, t: number): boolean => {
    const old = voices.get(key);
    if (old === undefined) {
      return true;
    }
    if (old.t > t) {
      return false;
    }
    voices.delete(key);
    try {
      old.amp.gain.setTargetAtTime?.(0, t, CHOKE_MS / 4000);
      old.src.stop?.(t + CHOKE_MS / 1000);
    } catch {
      // Already stopped: nothing to choke.
    }
    return true;
  };
  // Key → buffer, for one sample rate (a new context with another rate starts over).
  const buffers = new Map<Key, unknown>();
  let rate = 0;
  let filling = false;

  const bufferFor = (c: AudioLike, key: Key): unknown => {
    if (c.sampleRate !== rate) {
      buffers.clear();
      rate = c.sampleRate;
    }
    const made = buffers.get(key);
    if (made !== undefined) {
      return made;
    }
    const data = renderNote(hzOf(key), c.sampleRate, voice, velocity);
    const peak = peakOf(data);
    const scale = peak > 0 ? (PIANO_PEAK * (0.3 + 0.7 * velocity)) / peak : 0;
    for (let i = 0; i < data.length; i += 1) {
      data[i] = data[i]! * scale;
    }
    const buffer = c.createBuffer(1, data.length, c.sampleRate);
    buffer.getChannelData(0).set(data);
    buffers.set(key, buffer);
    return buffer;
  };

  // One missing key per idle moment, so no single task runs long.
  const fillNext = () => {
    const c = context();
    let next: Key | null = null;
    for (let k = range.low; k <= range.high && c !== null; k += 1) {
      if (!buffers.has(k) || c.sampleRate !== rate) {
        next = k;
        break;
      }
    }
    if (c === null || next === null) {
      filling = false;
      return;
    }
    try {
      bufferFor(c, next);
    } catch {
      filling = false;
      return;
    }
    idle(fillNext);
  };

  const warm = () => {
    if (!filling && context() !== null) {
      filling = true;
      idle(fillNext);
    }
  };

  const none: CancelStrike = () => undefined;
  const strike = (key: Key, gain = 1, when?: number): CancelStrike => {
    const c = context();
    if (muted || c === null) {
      return none;
    }
    const at = clock();
    let cancelled = false;
    // `when`, until a resume makes it mean nothing.
    let due = when;
    let scheduled: { readonly src: Source; readonly t: number } | null = null;
    try {
      const buffer = bufferFor(c, key);
      const start = () => {
        if (cancelled) {
          return;
        }
        try {
          const out = busFor(c);
          // On time: `when` if it is still ahead (a late timer plays at once).
          const t = due === undefined ? c.currentTime : Math.max(due, c.currentTime);
          const own = restrike === 'choke' ? choke(c, key, t) : true;
          const src = c.createBufferSource();
          src.buffer = buffer;
          const amp = c.createGain();
          amp.gain.setValueAtTime(PIANO_LEVEL * Math.max(0, Math.min(1, gain)), c.currentTime);
          src.connect(amp);
          amp.connect(out);
          src.start(due === undefined ? 0 : t);
          if (own) {
            voices.set(key, { src, amp, t });
          }
          scheduled = { src, t };
        } catch {
          // A broken audio stack must never break play.
        }
      };
      // Not running yet (a page with no activation yet, an iOS interruption):
      // resume, and start once it runs unless that took longer than
      // PIANO_STALE_MS or a later strike is waiting too (PIANO_WAKE_NOTES,
      // review I1); `when` no longer means anything then (the clock stood
      // still), the note plays as it wakes. A refused resume is silence.
      if (c.state === 'running') {
        start();
      } else {
        waiting += 1;
        const mine = waiting;
        c.resume().then(
          () => {
            if (clock() - at <= PIANO_STALE_MS && waiting - mine < PIANO_WAKE_NOTES) {
              due = undefined;
              start();
            }
          },
          () => undefined,
        );
      }
    } catch {
      return none;
    }
    warm();
    return () => {
      cancelled = true;
      const s = scheduled;
      if (s === null) {
        return;
      }
      // Only a note still ahead is taken back; one already ringing rings on.
      try {
        if (c.currentTime < s.t) {
          s.src.stop?.(0);
          if (voices.get(key)?.src === s.src) {
            voices.delete(key);
          }
        }
      } catch {
        // Gone already.
      }
    };
  };

  return {
    strike,
    setMuted: (m) => {
      muted = m;
    },
    isMuted: () => muted,
    warm,
    ready: () => buffers.size,
  };
}

export function createSilentPiano(): Piano {
  let muted = false;
  return {
    strike: () => () => undefined,
    setMuted: (m) => {
      muted = m;
    },
    isMuted: () => muted,
    warm: () => undefined,
    ready: () => 0,
  };
}
