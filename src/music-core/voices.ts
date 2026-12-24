// The piano's voices (PRD §2.4, piano-timbre.md §2 / §6): one note rendered
// offline into a buffer, the same playback path a sampled piano would use.
// Pure functions, deterministic (a seeded noise), no audio API: the player
// (audio-i18n/piano.ts) copies the result into an AudioBuffer.
//
// The three recipes are the lab page's (docs/mockups/piano-timbre-lab.html,
// between RECIPES START and END), ported line for line. Output is not
// normalised: the player brings every key to the same peak when it loads it.

// 'celesta' is the bells' (Christmas Island): never the piano's own voice, a
// second player's (screens/sound.ts `ring`).
export type PianoVoice = 'toy' | 'grand' | 'epiano' | 'celesta';

// PRD §11 #1 (Ted listens on the lab page and picks): 'grand' (additive /
// modal: stretched partials, a two-stage decay, a hammer), 'toy' (the concept
// page's music-box sound), 'epiano' (a Rhodes / DX7 E.PIANO 1 sketch). A
// fourth, 'samples' (Salamander, CC-BY 3.0), is a later phase: same path.
export const PIANO_VOICE: PianoVoice = 'grand';
// A touch screen has no velocity (PRD §11 #1): one fixed strike, 0.2 – 1. It
// sets the brightness and the number of partials, not just the loudness.
export const PIANO_VELOCITY = 0.75;

const TAU = Math.PI * 2;
const C4_HZ = 261.63;

// xorshift32: the same "noise" every time, so a note always renders the same.
function makeNoise(seed: number): () => number {
  let s = seed >>> 0 || 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2147483648 - 1;
  };
}

// ---------- toy: the concept page's strikeHz, offline ----------
export const TOY = {
  seconds: 1.3,
  // [ratio, wave, gain]
  partials: [
    [1, 'tri', 1],
    [2, 'sin', 0.42],
    [3, 'sin', 0.16],
    [4.02, 'sin', 0.07],
  ] as ReadonlyArray<readonly [number, 'tri' | 'sin', number]>,
  // Each partial falls from g to 0.08 g over 0.9 s.
  partialFloor: 0.08,
  partialAt: 0.9,
  // A low-pass sweeping f × 7 → f × 2.2 over 0.5 s, Q 0.7.
  lpFrom: 7,
  lpTo: 2.2,
  lpSweep: 0.5,
  q: 0.7,
  // 6 ms linear attack to 0.28, exponential to 0.0001 at 1.25 s.
  attack: 0.006,
  peak: 0.28,
  end: 1.25,
  clickSamples: 600,
  clickGain: 0.05,
} as const;

function renderToy(f0: number, sr: number, v: number): Float32Array {
  const n = Math.round(TOY.seconds * sr);
  const out = new Float32Array(n);
  const kp = Math.log(1 / TOY.partialFloor) / TOY.partialAt;
  const ke = Math.log(TOY.peak / 0.0001) / (TOY.end - TOY.attack);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  // RBJ low-pass biquad.
  const setLp = (fc: number) => {
    const w = (TAU * Math.min(fc, sr * 0.45)) / sr;
    const cw = Math.cos(w);
    const al = Math.sin(w) / (2 * TOY.q);
    const a0 = 1 + al;
    b0 = (1 - cw) / 2 / a0;
    b1 = (1 - cw) / a0;
    b2 = b0;
    a1 = (-2 * cw) / a0;
    a2 = (1 - al) / a0;
  };
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    if ((i & 15) === 0) {
      setLp(f0 * (t < TOY.lpSweep ? TOY.lpFrom * (TOY.lpTo / TOY.lpFrom) ** (t / TOY.lpSweep) : TOY.lpTo));
    }
    let x = 0;
    const dec = Math.exp(-kp * t);
    for (const [r, kind, g] of TOY.partials) {
      const ph = (f0 * r * t) % 1;
      const w = kind === 'tri' ? (ph < 0.25 ? 4 * ph : ph < 0.75 ? 2 - 4 * ph : 4 * ph - 4) : Math.sin(TAU * ph);
      x += g * dec * w;
    }
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    const env = t < TOY.attack ? (TOY.peak * t) / TOY.attack : TOY.peak * Math.exp(-ke * (t - TOY.attack));
    out[i] = y * env * v;
  }
  const noise = makeNoise(7);
  const nc = Math.min(TOY.clickSamples, n);
  for (let j = 0; j < nc; j += 1) {
    out[j] = out[j]! + TOY.clickGain * v * noise() * (1 - j / nc);
  }
  return out;
}

// ---------- grand: additive / modal, stretched partials, two-stage decay ----------
// Each partial is two damped sines (the prompt sound and a slightly detuned
// aftersound), each a two-pole resonator: per sample, two multiplies and an
// add, no Math.sin.
export const GRAND = {
  seconds: 2.6,
  // Inharmonicity B(f0) = bC4 · (f0/C4)^bSlope; f_n = n f0 √(1 + B n²).
  bC4: 3.2e-4,
  bSlope: 1.2,
  // Where the hammer strikes (d/L): amplitude × |sin(n π d/L)|, partials 7 – 8 damped.
  strike: 1 / 7.6,
  // Amplitude ∝ n^-tilt: the harder, the brighter.
  tilt: (v: number) => 1.75 - 1.05 * v,
  // Felt contact as a low-pass 1/(1 + (f/fc)²), fc rising with velocity.
  hammerFc: (v: number) => 800 + 1800 * v,
  // Partials quieter than this are skipped.
  floorDb: -42,
  // C4's fundamental: prompt τ 0.5 s, aftersound τ 3 s.
  tauFastC4: 0.5,
  tauSlowC4: 3.0,
  // τ_n = τ_1 · n^-tauPartial: higher partials go dark first.
  tauPartial: 0.75,
  // τ ∝ (C4/f0)^tauPitch: higher notes are shorter.
  tauPitch: 0.6,
  // The aftersound's share, and its detune in Hz × n.
  after: 0.3,
  afterDetune: 0.35,
  // 1.5 ms linear attack against a click; 7 ms of high-passed hammer noise.
  attack: 0.0015,
  noise: 0.007,
  noiseGain: 0.1,
  // The buffer's tail fades out over its last 0.25 s.
  fade: 0.25,
  gain: 0.5,
} as const;

export interface GrandPartial {
  readonly n: number;
  readonly f: number;
  readonly amp: number;
  readonly tauF: number;
  readonly tauS: number;
}

// The partial table: shared by the renderer, the report and the tests.
export function grandPartials(f0: number, sr: number, v = PIANO_VELOCITY): ReadonlyArray<GrandPartial> {
  const B = GRAND.bC4 * (f0 / C4_HZ) ** GRAND.bSlope;
  const tilt = GRAND.tilt(v);
  const fc = GRAND.hammerFc(v);
  const floor = 10 ** (GRAND.floorDb / 20);
  const pitch = (C4_HZ / f0) ** GRAND.tauPitch;
  const ps: GrandPartial[] = [];
  for (let k = 1; k <= 40; k += 1) {
    const f = k * f0 * Math.sqrt(1 + B * k * k);
    if (f > sr * 0.45) {
      break;
    }
    const amp = (Math.abs(Math.sin(k * Math.PI * GRAND.strike)) * k ** -tilt) / (1 + (f / fc) * (f / fc));
    // Not a break: past a comb notch there are loud partials again.
    if (amp < floor) {
      continue;
    }
    ps.push({ n: k, f, amp, tauF: GRAND.tauFastC4 * pitch * k ** -GRAND.tauPartial, tauS: GRAND.tauSlowC4 * pitch * k ** -GRAND.tauPartial });
  }
  return ps;
}

function renderGrand(f0: number, sr: number, v: number): Float32Array {
  const n = Math.round(GRAND.seconds * sr);
  const out = new Float32Array(n);
  const ps = grandPartials(f0, sr, v);
  const K = ps.length * 2;
  const c1 = new Float64Array(K);
  const c2 = new Float64Array(K);
  const y1 = new Float64Array(K);
  const y2 = new Float64Array(K);
  ps.forEach((p, j) => {
    const stages: ReadonlyArray<readonly [number, number, number]> = [
      [p.f, p.tauF, p.amp * (1 - GRAND.after)],
      [p.f + GRAND.afterDetune * p.n, p.tauS, p.amp * GRAND.after],
    ];
    stages.forEach(([f, tau, a], s) => {
      // y[i] = 2 r cos w · y[i−1] − r² · y[i−2] is a · r^i · sin(w i); starting
      // values for i = −1, −2 make y[0] = 0 (no click).
      const k = j * 2 + s;
      const r = Math.exp(-1 / (tau * sr));
      const w = (TAU * f) / sr;
      c1[k] = 2 * r * Math.cos(w);
      c2[k] = r * r;
      y1[k] = (a * Math.sin(-w)) / r;
      y2[k] = (a * Math.sin(-2 * w)) / (r * r);
    });
  });
  for (let i = 0; i < n; i += 1) {
    let x = 0;
    for (let k = 0; k < K; k += 1) {
      const y = c1[k]! * y1[k]! - c2[k]! * y2[k]!;
      y2[k] = y1[k]!;
      y1[k] = y;
      x += y;
    }
    out[i] = x * GRAND.gain;
  }
  const na = Math.round(GRAND.attack * sr);
  for (let i = 0; i < na; i += 1) {
    out[i] = (out[i]! * i) / na;
  }
  const noise = makeNoise(3);
  const nn = Math.round(GRAND.noise * sr);
  let prev = 0;
  for (let j = 0; j < nn; j += 1) {
    const w = noise();
    out[j] = out[j]! + GRAND.noiseGain * v * (w - prev) * (1 - j / nn);
    prev = w;
  }
  fadeTail(out, Math.round(GRAND.fade * sr));
  return out;
}

// ---------- epiano: a Rhodes / DX7 E.PIANO 1 style two-operator FM ----------
export const EP = {
  seconds: 2.2,
  bodyTauC4: 1.5,
  tauPitch: 0.5,
  // The 1:1 modulation index (velocity → brightness), decaying to 12 % (τ 0.5 s).
  bodyIndex: (v: number) => 0.35 + 1.65 * v,
  bodyIndexTau: 0.5,
  bodyIndexFloor: 0.12,
  // The two body pairs' frequency ratio difference (≈ ±1 cent).
  detune: 0.0012,
  // The 1:14 "ding", its index ∝ v², gone in 0.28 s.
  tineRatio: 14,
  tineIndex: (v: number) => 0.8 * v * v,
  tineTau: 0.28,
  // The cantilever tine's second mode, (4.694/1.875)² ≈ 6.27.
  bellRatio: 6.27,
  bellGain: 0.06,
  bellTau: 0.2,
  // y = x + k x²: the pickup's asymmetry, even harmonics.
  pickup: 0.25,
  tremHz: 5.2,
  tremDepth: 0.2,
  // FM does not get louder with velocity by itself.
  level: (v: number) => 0.4 * (0.55 + 0.45 * v),
  attack: 0.002,
  noise: 0.004,
  noiseGain: 0.04,
  fade: 0.1,
} as const;

function renderEpiano(f0: number, sr: number, v: number): Float32Array {
  const n = Math.round(EP.seconds * sr);
  const out = new Float32Array(n);
  const tauB = EP.bodyTauC4 * (C4_HZ / f0) ** EP.tauPitch;
  const Ib = EP.bodyIndex(v);
  const It = EP.tineIndex(v);
  const fA = f0 * (1 - EP.detune / 2);
  const fB = f0 * (1 + EP.detune / 2);
  let dcx = 0;
  let dcy = 0;
  const dcR = 1 - (TAU * 20) / sr;
  const level = EP.level(v);
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const envB = Math.exp(-t / tauB);
    const ib = Ib * (EP.bodyIndexFloor + (1 - EP.bodyIndexFloor) * Math.exp(-t / EP.bodyIndexTau));
    const body = Math.sin(TAU * fA * t + ib * Math.sin(TAU * fA * t)) + Math.sin(TAU * fB * t + ib * Math.sin(TAU * fB * t));
    const tine = Math.sin(TAU * f0 * t + It * Math.exp(-t / EP.tineTau) * Math.sin(TAU * EP.tineRatio * f0 * t));
    const bell = EP.bellGain * v * Math.sin(TAU * EP.bellRatio * f0 * t) * Math.exp(-t / EP.bellTau);
    let x = (0.5 * body + 0.6 * tine) * envB + bell;
    x = x + EP.pickup * x * x;
    // DC blocker (x² carries DC).
    const y = x - dcx + dcR * dcy;
    dcx = x;
    dcy = y;
    const trem = 1 - EP.tremDepth / 2 + (EP.tremDepth / 2) * Math.cos(TAU * EP.tremHz * t);
    out[i] = y * trem * level;
  }
  const na = Math.round(EP.attack * sr);
  for (let i = 0; i < na; i += 1) {
    out[i] = (out[i]! * i) / na;
  }
  const click = makeNoise(9);
  const nn = Math.round(EP.noise * sr);
  let prev = 0;
  for (let j = 0; j < nn; j += 1) {
    const x = click();
    out[j] = out[j]! + EP.noiseGain * v * (x - prev) * (1 - j / nn);
    prev = x;
  }
  fadeTail(out, Math.round(EP.fade * sr));
  return out;
}

// ---------- celesta: small struck bars, the bells of Christmas Island ----------
// A music box's brightness: one clear fundamental, a strong double octave (the
// bar over its resonator), and a bar's own high modes (2.76, 5.40), which are
// not in tune with the note and so must be gone before the ear hears them as
// one: they are the "ting". One decay, no slow aftersound: notes 140 – 300 ms
// apart (a string of lights sung through) must not smear into each other.
export const CELESTA = {
  seconds: 1.8,
  // The pitch the decays below are written for, C5: the bells' lowest.
  refHz: C4_HZ * 2,
  // [ratio, amplitude, τ in seconds at refHz]
  partials: [
    [1, 1, 0.42],
    [2, 0.12, 0.24],
    [2.756, 0.1, 0.05],
    [4, 0.34, 0.13],
    [5.404, 0.12, 0.03],
  ] as ReadonlyArray<readonly [number, number, number]>,
  // τ ∝ (refHz/f0)^tauPitch: higher bars ring shorter.
  tauPitch: 0.5,
  // Every partial but the first grows with the velocity (0 – 1).
  bright: (v: number) => 0.4 + 0.8 * v,
  // 1 ms linear attack against a click; 4 ms of high-passed hammer noise.
  attack: 0.001,
  noise: 0.004,
  noiseGain: 0.05,
  fade: 0.3,
  gain: 0.5,
} as const;

function renderCelesta(f0: number, sr: number, v: number): Float32Array {
  const n = Math.round(CELESTA.seconds * sr);
  const out = new Float32Array(n);
  const pitch = (CELESTA.refHz / f0) ** CELESTA.tauPitch;
  for (const [ratio, amp, tau] of CELESTA.partials) {
    const f = f0 * ratio;
    if (f > sr * 0.45) {
      continue;
    }
    // The same two-pole resonator as 'grand': a · r^i · sin(w i), from 0.
    const a = amp * (ratio === 1 ? 1 : CELESTA.bright(v)) * CELESTA.gain * (0.4 + 0.6 * v);
    const r = Math.exp(-1 / (tau * pitch * sr));
    const w = (TAU * f) / sr;
    const c1 = 2 * r * Math.cos(w);
    const c2 = r * r;
    let y1 = (a * Math.sin(-w)) / r;
    let y2 = (a * Math.sin(-2 * w)) / (r * r);
    // Past ten τ (−87 dB) a partial is nothing: the high ones cost next to no work.
    const last = Math.min(n, Math.ceil(10 * tau * pitch * sr));
    for (let i = 0; i < last; i += 1) {
      const y = c1 * y1 - c2 * y2;
      y2 = y1;
      y1 = y;
      out[i] = out[i]! + y;
    }
  }
  const na = Math.round(CELESTA.attack * sr);
  for (let i = 0; i < na; i += 1) {
    out[i] = (out[i]! * i) / na;
  }
  const noise = makeNoise(5);
  const nn = Math.round(CELESTA.noise * sr);
  let prev = 0;
  for (let j = 0; j < nn; j += 1) {
    const x = noise();
    out[j] = out[j]! + CELESTA.noiseGain * v * (x - prev) * (1 - j / nn);
    prev = x;
  }
  fadeTail(out, Math.round(CELESTA.fade * sr));
  return out;
}

function fadeTail(out: Float32Array, nf: number): void {
  const n = out.length;
  for (let i = n - nf; i < n; i += 1) {
    out[i] = (out[i]! * (n - i)) / nf;
  }
}

// One note of `voice` at `hz`, `sampleRate` samples a second, struck at
// `velocity` (0.2 – 1): mono, not normalised, ending in silence.
export function renderNote(hz: number, sampleRate: number, voice: PianoVoice = PIANO_VOICE, velocity = PIANO_VELOCITY): Float32Array {
  switch (voice) {
    case 'toy':
      return renderToy(hz, sampleRate, velocity);
    case 'grand':
      return renderGrand(hz, sampleRate, velocity);
    case 'epiano':
      return renderEpiano(hz, sampleRate, velocity);
    case 'celesta':
      return renderCelesta(hz, sampleRate, velocity);
  }
}

// The largest absolute sample: the player scales each key to one peak.
export function peakOf(samples: Float32Array): number {
  let p = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = Math.abs(samples[i]!);
    if (a > p) {
      p = a;
    }
  }
  return p;
}
