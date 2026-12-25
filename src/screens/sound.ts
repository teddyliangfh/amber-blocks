import { Platform } from 'react-native';

import { createPiano, createSilentPiano, createSilentSfx, createWebSfx } from '../audio-i18n';
import type { BusSlot, CancelStrike, Piano, Sfx, SfxName } from '../audio-i18n';
import { C5, keyOfNote } from '../music-core';
import type { Key, MelodyNote } from '../music-core';
import { warmVoice } from './voice';

// One sound-effect player for the whole app. Web: synthesized with Web Audio;
// native: silent until it gets its own player. The mute switch is a per-device
// convenience in localStorage, outside the progress archive.
export const SFX_MUTED_KEY = 'amber-blocks/sfx-muted';

function readMuted(): boolean {
  try {
    return globalThis.localStorage?.getItem(SFX_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export const sfx: Sfx = Platform.OS === 'web' ? createWebSfx(readMuted()) : createSilentSfx();

// The piano (Phase 25-0): through the sounds' own AudioContext (one context,
// one unlock), behind the same mute switch.
// Its bus (and limiter) is the bells' too: whatever rings together is limited together.
const strikeBus: BusSlot = { current: null };
export const piano: Piano = Platform.OS === 'web' ? createPiano(() => sfx.context(), undefined, { muted: readMuted(), bus: strikeBus }) : createSilentPiano();

// Christmas Island's bells (its PRD §7.3): a player of its own, since one has
// one voice and one buffer per key, but the same context, bus, mute switch and
// volume as the piano. An octave above it: do is C5.
export const BELL_DO: Key = C5;
// The lowest one: the so below do, where New Year's Eve's tune starts (auld.ts).
export const BELL_LOW: Key = BELL_DO - 5;
export const chimes: Piano = Platform.OS === 'web' ? createPiano(() => sfx.context(), 'celesta', { muted: readMuted(), range: { low: BELL_LOW, high: BELL_DO + 12 }, bus: strikeBus }) : createSilentPiano();

// The piano's volume, a parents' area switch (Phase 25b, PRD §10.3): every
// note, the child's and Amber's, at this share of its level. Kept like the
// mute switch: in localStorage on this device, never in the archive. 1 is the
// piano as Phase 25-0 / 25a built it; 0.5 and 0.75 are the quieter choices.
export const PIANO_GAIN_KEY = 'amber-blocks/piano-gain';
export type PianoGain = 0.5 | 0.75 | 1;
export const PIANO_GAINS: ReadonlyArray<PianoGain> = [0.5, 0.75, 1];
export const PIANO_GAIN: PianoGain = 1;

function readPianoGain(): PianoGain {
  try {
    const v = Number(globalThis.localStorage?.getItem(PIANO_GAIN_KEY));
    return PIANO_GAINS.find((g) => g === v) ?? PIANO_GAIN;
  } catch {
    return PIANO_GAIN;
  }
}

let pianoGainNow: PianoGain = readPianoGain();

export function pianoGain(): PianoGain {
  return pianoGainNow;
}

export function setPianoGain(gain: PianoGain): void {
  pianoGainNow = gain;
  try {
    globalThis.localStorage?.setItem(PIANO_GAIN_KEY, String(gain));
  } catch {
    // Private mode: the switch still holds for this visit.
  }
}

export function play(name: SfxName, step?: number, parts?: ReadonlyArray<number>): void {
  sfx.play(name, step, parts);
}

// A key: now, or at `when` on the audio clock (audioNow; Phase 25b). The
// return takes a note scheduled ahead back.
export function strike(key: Key, gain = 1, when?: number): CancelStrike {
  return piano.strike(key, gain * pianoGainNow, when);
}

// The bells' level against the piano's: at the same peak a celesta is 3 dB
// louder to the ear (K-weighted, measured offline), so `ring(n)` and
// `strike(key)` at gain 1 now sound equally loud.
export const RING_LEVEL = 0.7;

// A bell: `n` is the degree, do = 1 … 8 high do (a number partner's own note);
// now, or at `when` on the audio clock, as `strike`.
export function ring(n: MelodyNote, gain = 1, when?: number): CancelStrike {
  return chimes.strike(keyOfNote(n, BELL_DO), gain * RING_LEVEL * pianoGainNow, when);
}

// The same bells by the key itself, for a tune that goes below do.
export function ringKey(key: Key, gain = 1, when?: number): CancelStrike {
  return chimes.strike(key, gain * RING_LEVEL * pianoGainNow, when);
}

// A screen whose bells are about to ring: their notes rendered now, in idle
// moments, so the first one does not wait.
export function warmBells(): void {
  chimes.warm();
}

// The audio clock (seconds) to schedule notes on, while it runs: null before
// a touch has made it, while it is suspended (its clock stands still), and
// on native. Then a strike is simply now.
export function audioNow(): number | null {
  const c = sfx.context();
  return c !== null && c.state === 'running' ? c.currentTime : null;
}

// The parents' area switch, as last set (the players may be on a page's own
// choice instead: muteForNow).
let mutedSetting = readMuted();

function applyMuted(muted: boolean): void {
  sfx.setMuted(muted);
  piano.setMuted(muted);
  chimes.setMuted(muted);
}

// The parents' area switch: kept on this device.
export function setSoundMuted(muted: boolean): void {
  mutedSetting = muted;
  applyMuted(muted);
  try {
    globalThis.localStorage?.setItem(SFX_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Private mode: the switch still holds for this visit.
  }
}

// A child's own switch (free play on the piano): sound off or on for now, never
// kept; null gives the parents' area setting back.
export function muteForNow(muted: boolean | null): void {
  applyMuted(muted ?? mutedSetting);
}

// The touches that wake the player. Only some of these count as user
// activation under the autoplay policy (HTML: keydown, a mouse's pointerdown
// / mousedown, a finger's pointerup / touchend, click); a finger's pointerdown
// and touchstart do not. They are listened to anyway (Phase 25-0): harmless,
// and they wake the audio at once on a page already activated (the tap on the
// map's button that led here) or with a mouse. On a page never activated
// (opened straight at /piano, reloaded) the first touch's resume() waits for
// its lift on Chrome, and its note is dropped if that takes longer than
// PIANO_STALE_MS (piano.ts, review I1 / I2); iOS is unverified (Safari may
// refuse a resume() outside a gesture outright: that note is lost).
export const UNLOCK_EVENTS = ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown'] as const;
// The touches that warm the voice (voice.ts WARM_SPEECH, Phase 25b): only the
// ones every browser surely counts as a user gesture, since a warm-up outside
// one is what iOS may drop. Not pointerup (25b review I2): a finger's comes
// first (pointerup → touchend → click) and iOS WebKit may not treat a
// pointerup made from a touch as a gesture for speech, so warming there
// would spend the one warm-up where it is least sure to count. touchend
// always reaches the page (click may not, if a touchstart was cancelled), a
// mouse has click, a keyboard keydown.
export const SPEECH_WARM_EVENTS = ['touchend', 'click', 'keydown'] as const;

// iOS Safari starts audio only from inside a touch, so the first touches of a
// visit wake the player (cheap once it runs); the sounds and the piano share
// it, so one wake is both. Coming back to the page (a call, the app switcher,
// back-forward cache) resumes a context a touch already made. Speech plays
// with the ringer switch on silent; 'playback' lets the sounds do the same
// (Safari 17+, needs a real-device check).
export function installSoundUnlock(): () => void {
  const doc = (globalThis as { document?: Document }).document;
  if (Platform.OS !== 'web' || doc === undefined) {
    return () => undefined;
  }
  try {
    const session = (globalThis as { navigator?: { audioSession?: { type: string } } }).navigator?.audioSession;
    if (session !== undefined) {
      session.type = 'playback';
    }
  } catch {
    // Not offered: the default session.
  }
  const wake = () => sfx.unlock();
  for (const e of UNLOCK_EVENTS) {
    doc.addEventListener(e, wake, { passive: true, capture: true });
  }
  // The first gesture also warms the voice, once (a sung name Amber says
  // from a timer is then not the page's first speech).
  const warm = () => {
    warmVoice();
    for (const e of SPEECH_WARM_EVENTS) {
      doc.removeEventListener(e, warm, { capture: true });
    }
  };
  for (const e of SPEECH_WARM_EVENTS) {
    doc.addEventListener(e, warm, { passive: true, capture: true });
  }
  const back = () => {
    if (doc.visibilityState !== 'hidden' && sfx.context() !== null) {
      sfx.unlock();
    }
  };
  const page = globalThis as { addEventListener?: (t: string, cb: () => void) => void; removeEventListener?: (t: string, cb: () => void) => void };
  doc.addEventListener('visibilitychange', back);
  page.addEventListener?.('pageshow', back);
  return () => {
    for (const e of UNLOCK_EVENTS) {
      doc.removeEventListener(e, wake, { capture: true });
    }
    for (const e of SPEECH_WARM_EVENTS) {
      doc.removeEventListener(e, warm, { capture: true });
    }
    doc.removeEventListener('visibilitychange', back);
    page.removeEventListener?.('pageshow', back);
  };
}
