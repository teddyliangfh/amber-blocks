import { PIANO_VELOCITY } from '../music-core';
import { CHOKE_MS, PIANO_CEILING, PIANO_COMPRESSOR, PIANO_HEADROOM, PIANO_KNEE, PIANO_LEVEL, PIANO_LIMITER, PIANO_PEAK, PIANO_STALE_MS, PIANO_WAKE_NOTES, SAME_KEY_RESTRIKE, browserIdle, createPiano, createSilentPiano, limiterCurve, softLimit } from './piano';
import type { BusSlot } from './piano';
import { createAudioSfx } from './sfx';

interface FakeNode {
  readonly kind: string;
  readonly to: unknown[];
  connect(n: unknown): void;
}

// A fake AudioContext: records every buffer made, every source started (with
// the gain it played at and the node its gain feeds), every node and what it
// connects to. 8 kHz keeps the renders cheap. `limiters`: which optional
// limiter nodes it offers.
function fakeContext(state = 'running', sampleRate = 8000, limiters: ReadonlyArray<'shaper' | 'compressor'> = ['shaper', 'compressor']) {
  const buffers: { length: number; rate: number; data: Float32Array }[] = [];
  const started: { buffer: unknown; at: number | undefined; gain: number; amp: FakeNode & { targets: number[][] }; stops: (number | undefined)[] }[] = [];
  const nodes: (FakeNode & Record<string, unknown>)[] = [];
  const log = { sources: 0, resumed: 0 };
  const node = <T extends object>(kind: string, extra: T): FakeNode & T => {
    const to: unknown[] = [];
    const n = { kind, to, connect: (x: unknown) => void to.push(x), ...extra };
    nodes.push(n);
    return n;
  };
  const ctx = {
    currentTime: 2,
    state,
    sampleRate,
    destination: { kind: 'destination' },
    resume(): Promise<void> {
      log.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    },
    createOscillator() {
      return { type: 'sine' as OscillatorType, frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined, start: () => undefined, stop: () => undefined };
    },
    createGain() {
      const g = { value: 0 };
      const targets: number[][] = [];
      return node('gain', {
        targets,
        gain: { setValueAtTime: (v: number) => void (g.value = v), linearRampToValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined, setTargetAtTime: (v: number, t: number, tau: number) => void targets.push([v, t, tau]), get value() { return g.value; } },
      });
    },
    createBuffer(_channels: number, length: number, rate: number) {
      const data = new Float32Array(length);
      const b = { length, rate, data, getChannelData: () => data };
      buffers.push(b);
      return b;
    },
    createBufferSource() {
      log.sources += 1;
      const stops: (number | undefined)[] = [];
      const src = node('source', {
        buffer: null as unknown,
        stop: (t?: number) => void stops.push(t),
        start: (t?: number) => {
          const amp = src.to[0] as FakeNode & { targets: number[][]; gain: { value: number } };
          started.push({ buffer: src.buffer, at: t, gain: amp.gain.value, amp, stops });
        },
      });
      return src;
    },
    ...(limiters.includes('shaper') ? { createWaveShaper: () => node('shaper', { curve: null as Float32Array | null, oversample: '4x' as OverSampleType }) } : {}),
    ...(limiters.includes('compressor')
      ? { createDynamicsCompressor: () => node('compressor', { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } }) }
      : {}),
  };
  return { ctx, buffers, started, log, nodes };
}

// Idle moments on demand.
function manualIdle() {
  const queue: (() => void)[] = [];
  return {
    idle: (task: () => void) => {
      queue.push(task);
    },
    runAll: () => {
      while (queue.length > 0) {
        queue.shift()!();
      }
    },
    pending: () => queue.length,
  };
}

describe('piano (Phase 25-0)', () => {
  test('one AudioContext: the piano plays through the one the sounds made, and never makes its own', () => {
    const { ctx, started } = fakeContext('suspended');
    let made = 0;
    const sfx = createAudioSfx(() => {
      made += 1;
      return ctx;
    });
    const { idle } = manualIdle();
    const piano = createPiano(() => sfx.context(), 'grand', { idle });
    // Before a touch: no context yet, so silence (not queued).
    piano.strike(60);
    expect(started).toHaveLength(0);
    expect(made).toBe(0);
    sfx.unlock();
    piano.strike(60);
    piano.strike(64);
    expect(made).toBe(1);
    expect(sfx.context()).toBe(ctx);
  });

  test('a key pressed is rendered at once; the rest of C4 – C5 one per idle moment, 13 in all, at the context\'s rate', () => {
    const { ctx, buffers, started } = fakeContext('running', 8000);
    const q = manualIdle();
    const piano = createPiano(() => ctx, 'grand', { idle: q.idle });
    expect(piano.ready()).toBe(0);
    piano.strike(67);
    expect(buffers).toHaveLength(1);
    expect(started).toHaveLength(1);
    expect(started[0]!.buffer).toBe(buffers[0]);
    expect(buffers[0]!.rate).toBe(8000);
    expect(buffers[0]!.length).toBe(Math.round(2.6 * 8000));
    // Normalised at load: every key peaks at PIANO_PEAK × (0.3 + 0.7 v).
    const peak = Math.max(...Array.from(buffers[0]!.data, Math.abs));
    expect(peak).toBeCloseTo(PIANO_PEAK * (0.3 + 0.7 * PIANO_VELOCITY), 5);
    expect(q.pending()).toBe(1);
    q.runAll();
    expect(piano.ready()).toBe(13);
    expect(buffers).toHaveLength(13);
    // Made once: pressing again reuses it.
    piano.strike(67);
    piano.strike(61);
    expect(buffers).toHaveLength(13);
    expect(started[1]!.buffer).toBe(buffers[0]);
  });

  test('polyphony: across keys, any number of notes at once, each at the piano\'s level', () => {
    const { ctx, started, log } = fakeContext();
    const q = manualIdle();
    const piano = createPiano(() => ctx, 'toy', { idle: q.idle });
    piano.strike(60);
    piano.strike(64);
    piano.strike(67);
    expect(log.sources).toBe(3);
    expect(started.map((s) => s.at)).toEqual([0, 0, 0]);
    expect(started.every((s) => s.gain === PIANO_LEVEL)).toBe(true);
    expect(started.every((s) => s.stops.length === 0)).toBe(true);
    // A quieter strike (the page's first, soft C4).
    piano.strike(62, 0.3);
    expect(started[3]!.gain).toBeCloseTo(PIANO_LEVEL * 0.3);
  });

  test('B1: one bus per context: every note, three fingers or a palm, goes through one soft limiter to the speakers', () => {
    expect(PIANO_LIMITER).toBe('soft-clip');
    const { ctx, started, nodes } = fakeContext();
    const piano = createPiano(() => ctx, 'toy', { idle: () => undefined });
    for (const k of [60, 64, 67, 69, 71]) {
      piano.strike(k);
    }
    const shapers = nodes.filter((n) => n.kind === 'shaper');
    expect(shapers).toHaveLength(1);
    const shaper = shapers[0]!;
    expect(shaper.oversample).toBe('none');
    expect(shaper.to).toEqual([ctx.destination]);
    const bus = nodes.find((n) => n.to.includes(shaper))!;
    expect((bus as unknown as { gain: { value: number } }).gain.value).toBeCloseTo(1 / PIANO_HEADROOM);
    expect(started).toHaveLength(5);
    expect(started.every((s) => s.amp.to.length === 1 && s.amp.to[0] === bus)).toBe(true);
    expect(nodes.filter((n) => n.kind === 'compressor')).toHaveLength(0);
    // Its curve: one key (0.42) passes untouched; two, three fingers and a palm bend under the ceiling; never past it.
    const one = PIANO_LEVEL * PIANO_PEAK * (0.3 + 0.7 * PIANO_VELOCITY);
    expect(one).toBeLessThan(PIANO_KNEE);
    expect(softLimit(one)).toBe(one);
    for (const n of [2, 3, 5, 9]) {
      expect(softLimit(n * one)).toBeLessThan(PIANO_CEILING);
      expect(softLimit(n * one)).toBeGreaterThan(softLimit((n - 1) * one));
    }
    expect(softLimit(-3 * one)).toBeCloseTo(-softLimit(3 * one), 12);
    const curve = shaper.curve as Float32Array;
    expect(curve).toHaveLength(2049);
    expect(Math.max(...Array.from(curve, Math.abs))).toBeLessThanOrEqual(PIANO_CEILING);
    expect(curve[1024]).toBe(0);
    expect(curve[2048]).toBeCloseTo(softLimit(PIANO_HEADROOM), 6);
    expect(limiterCurve(3)).toEqual(new Float32Array([-softLimit(PIANO_HEADROOM), 0, softLimit(PIANO_HEADROOM)]));
    // A second context gets its own bus, once.
    const second = fakeContext();
    let current = ctx;
    const p2 = createPiano(() => current, 'toy', { idle: () => undefined });
    p2.strike(60);
    current = second.ctx;
    p2.strike(60);
    p2.strike(62);
    expect(second.nodes.filter((n) => n.kind === 'shaper')).toHaveLength(1);
  });

  test('B1: the compressor choice, and a context with no limiter node plays straight out', () => {
    const comp = fakeContext();
    createPiano(() => comp.ctx, 'toy', { idle: () => undefined, limiter: 'compressor' }).strike(60);
    const c = comp.nodes.find((n) => n.kind === 'compressor')! as unknown as Record<string, { value: number }>;
    expect(Object.fromEntries(Object.keys(PIANO_COMPRESSOR).map((k) => [k, c[k]!.value]))).toEqual(PIANO_COMPRESSOR);
    expect(comp.started[0]!.amp.to).toEqual([c]);
    expect(comp.nodes.filter((n) => n.kind === 'shaper')).toHaveLength(0);
    for (const limiter of ['soft-clip', 'compressor'] as const) {
      const bare = fakeContext('running', 8000, []);
      const p = createPiano(() => bare.ctx, 'toy', { idle: () => undefined, limiter });
      p.strike(60);
      p.strike(64);
      expect(bare.started.map((s) => s.amp.to[0])).toEqual([bare.ctx.destination, bare.ctx.destination]);
    }
    // A limiter that throws: straight out, still sounding.
    const broken = fakeContext();
    const p = createPiano(() => ({ ...broken.ctx, createWaveShaper: () => { throw new Error('no'); } }), 'toy', { idle: () => undefined });
    p.strike(60);
    expect(broken.started[0]!.amp.to).toEqual([broken.ctx.destination]);
  });

  test('B1: a key struck again while it rings chokes its old note (a 15 ms fade, then stop); other keys ring on', () => {
    expect(SAME_KEY_RESTRIKE).toBe('choke');
    expect(CHOKE_MS).toBe(15);
    const { ctx, started } = fakeContext();
    const piano = createPiano(() => ctx, 'toy', { idle: () => undefined });
    piano.strike(60);
    piano.strike(64);
    ctx.currentTime = 2.2;
    piano.strike(60);
    expect(started).toHaveLength(3);
    expect(started[0]!.amp.targets).toEqual([[0, 2.2, CHOKE_MS / 4000]]);
    expect(started[0]!.stops).toEqual([2.2 + CHOKE_MS / 1000]);
    expect(started[1]!.stops).toEqual([]);
    expect(started[2]!.stops).toEqual([]);
    // Five quick strikes of one key: only the last still rings.
    for (let i = 0; i < 4; i += 1) {
      piano.strike(60);
    }
    expect(started.filter((s, i) => i !== 1 && s.stops.length === 0)).toHaveLength(1);
    // 'layer': both ring.
    const layered = fakeContext();
    const p = createPiano(() => layered.ctx, 'toy', { idle: () => undefined, restrike: 'layer' });
    p.strike(60);
    p.strike(60);
    expect(layered.started.map((s) => s.stops.length)).toEqual([0, 0]);
    // A source that cannot stop (already gone) is no error.
    const gone = fakeContext();
    const g = createPiano(() => ({ ...gone.ctx, createBufferSource: () => ({ ...gone.ctx.createBufferSource(), stop: () => { throw new Error('gone'); } }) }), 'toy', { idle: () => undefined });
    g.strike(60);
    expect(() => g.strike(60)).not.toThrow();
  });

  test('a suspended context is resumed and the note starts once it runs', async () => {
    const { ctx, started, log } = fakeContext('suspended');
    const piano = createPiano(() => ctx, 'epiano', { idle: () => undefined, clock: () => 0 });
    piano.strike(62);
    expect(log.resumed).toBe(1);
    expect(started).toHaveLength(0);
    await Promise.resolve();
    await Promise.resolve();
    expect(started).toHaveLength(1);
  });

  test('I1: strikes that waited on a slow resume longer than PIANO_STALE_MS are dropped, and only the latest waiting one plays: never a burst', async () => {
    expect(PIANO_STALE_MS).toBe(300);
    let now = 0;
    const pending: (() => void)[] = [];
    const slow = (f: ReturnType<typeof fakeContext>) => ({
      ...f.ctx,
      resume: () =>
        new Promise<void>((resolve) => {
          pending.push(() => {
            f.ctx.state = 'running';
            resolve();
          });
        }),
    });
    const flush = async () => {
      while (pending.length > 0) {
        pending.shift()!();
      }
      for (let i = 0; i < 4; i += 1) {
        await Promise.resolve();
      }
    };
    // Three keys slid over while the audio slept; it wakes 500 ms later: none.
    const a = fakeContext('suspended');
    const sa = slow(a);
    const pa = createPiano(() => sa, 'toy', { idle: () => undefined, clock: () => now });
    for (const k of [60, 62, 64]) {
      pa.strike(k);
      now += 50;
    }
    now = 500;
    await flush();
    expect(a.started).toHaveLength(0);
    // It wakes 320 ms after the first: only the fresh one (70 ms) plays.
    now = 0;
    const b = fakeContext('suspended');
    const sb = slow(b);
    const pb = createPiano(() => sb, 'toy', { idle: () => undefined, clock: () => now });
    pb.strike(60);
    now = 250;
    pb.strike(67);
    now = 320;
    await flush();
    expect(b.started.map((s) => b.buffers.indexOf(s.buffer as never))).toEqual([1]);
    // Two strikes 100 ms apart, the audio wakes 150 ms after the first: only the latest.
    expect(PIANO_WAKE_NOTES).toBe(1);
    now = 0;
    const d = fakeContext('suspended');
    const sd = slow(d);
    const pd = createPiano(() => sd, 'toy', { idle: () => undefined, clock: () => now });
    pd.strike(62);
    now = 100;
    pd.strike(64);
    now = 150;
    await flush();
    expect(d.started.map((s) => d.buffers.indexOf(s.buffer as never))).toEqual([1]);
    // A tap whose own lift wakes the audio (well under 300 ms) sounds.
    now = 0;
    const c = fakeContext('suspended');
    const sc = slow(c);
    const pc = createPiano(() => sc, 'toy', { idle: () => undefined, clock: () => now });
    pc.strike(60);
    now = PIANO_STALE_MS;
    await flush();
    expect(c.started).toHaveLength(1);
  });

  test('the default clock is the page\'s performance.now(), Date.now() without one', async () => {
    const { ctx, started } = fakeContext('suspended');
    createPiano(() => ctx, 'toy', { idle: () => undefined }).strike(60);
    await Promise.resolve();
    await Promise.resolve();
    expect(started).toHaveLength(1);
    const g = globalThis as { performance?: unknown };
    const saved = g.performance;
    try {
      Object.defineProperty(globalThis, 'performance', { configurable: true, value: undefined, writable: true });
      const second = fakeContext('suspended');
      createPiano(() => second.ctx, 'toy', { idle: () => undefined }).strike(60);
      await Promise.resolve();
      await Promise.resolve();
      expect(second.started).toHaveLength(1);
    } finally {
      Object.defineProperty(globalThis, 'performance', { configurable: true, value: saved, writable: true });
    }
  });

  test('mute: silent while muted, as the sounds are (the same switch)', () => {
    const { ctx, started } = fakeContext();
    const piano = createPiano(() => ctx, 'grand', { muted: true, idle: () => undefined });
    expect(piano.isMuted()).toBe(true);
    piano.strike(60);
    expect(started).toHaveLength(0);
    piano.setMuted(false);
    piano.strike(60);
    expect(started).toHaveLength(1);
  });

  test('a new context with another sample rate gets new buffers; the fill stops when the context goes', () => {
    const { ctx } = fakeContext('running', 8000);
    const second = fakeContext('running', 11025);
    const q = manualIdle();
    let current: typeof ctx | null = ctx;
    const piano = createPiano(() => current, 'toy', { idle: q.idle });
    piano.strike(60);
    current = second.ctx as unknown as typeof ctx;
    piano.strike(60);
    expect(second.buffers[0]!.rate).toBe(11025);
    current = null;
    q.runAll();
    expect(piano.ready()).toBe(1);
  });

  test('a broken audio stack is silence, never an error', async () => {
    const { ctx } = fakeContext();
    const brokenSource = createPiano(() => ({ ...ctx, createBufferSource: () => { throw new Error('nope'); } }), 'toy', { idle: () => undefined });
    expect(() => brokenSource.strike(60)).not.toThrow();
    const brokenBuffer = createPiano(() => ({ ...ctx, createBuffer: () => { throw new Error('nope'); } }), 'toy', { idle: () => undefined });
    expect(() => brokenBuffer.strike(60)).not.toThrow();
    const refused = fakeContext('suspended');
    const piano = createPiano(() => ({ ...refused.ctx, resume: () => Promise.reject(new Error('no')) }), 'toy', { idle: () => undefined });
    expect(() => piano.strike(60)).not.toThrow();
    await Promise.resolve();
    expect(refused.started).toHaveLength(0);
    // The fill gives up quietly when a buffer cannot be made.
    const q = manualIdle();
    let calls = 0;
    const flaky = createPiano(() => ({ ...ctx, createBuffer: (n: number, l: number, r: number) => { calls += 1; if (calls > 1) { throw new Error('later'); } return ctx.createBuffer(n, l, r); } }), 'toy', { idle: q.idle });
    flaky.strike(60);
    expect(() => q.runAll()).not.toThrow();
    expect(flaky.ready()).toBe(1);
  });

  test('the silent piano (native) plays nothing and keeps its switch', () => {
    const p = createSilentPiano();
    p.strike(60);
    p.setMuted(true);
    expect(p.isMuted()).toBe(true);
    expect(p.ready()).toBe(0);
  });

  test('idle moments: requestIdleCallback where there is one, else a short timeout', () => {
    jest.useFakeTimers();
    try {
      const g = globalThis as { requestIdleCallback?: unknown };
      const saved = g.requestIdleCallback;
      const seen: unknown[] = [];
      g.requestIdleCallback = (cb: () => void, o: unknown) => {
        seen.push(o);
        cb();
        return 1;
      };
      let ran = 0;
      browserIdle()(() => (ran += 1));
      expect(ran).toBe(1);
      expect(seen).toEqual([{ timeout: 500 }]);
      delete g.requestIdleCallback;
      browserIdle()(() => (ran += 1));
      expect(ran).toBe(1);
      jest.advanceTimersByTime(30);
      expect(ran).toBe(2);
      g.requestIdleCallback = saved;
      if (saved === undefined) {
        delete g.requestIdleCallback;
      }
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('piano on the audio clock (Phase 25b, 25a review risk 5)', () => {
  test('a strike for a time ahead starts then; one for a time gone starts now; the same key struck ahead chokes its old note at that time, not now', () => {
    const { ctx, started } = fakeContext();
    const piano = createPiano(() => ctx, 'toy', { idle: () => undefined });
    piano.strike(60, 1, 2.5);
    piano.strike(64, 1, 1.5);
    expect(started.map((s) => s.at)).toEqual([2.5, 2]);
    piano.strike(60, 1, 3);
    expect(started[0]!.amp.targets).toEqual([[0, 3, CHOKE_MS / 4000]]);
    expect(started[0]!.stops).toEqual([3 + CHOKE_MS / 1000]);
    // No time: now, as before (start(0)).
    piano.strike(67);
    expect(started[3]!.at).toBe(0);
  });

  test('a note taken back before its time never sounds and chokes nothing later; after its time it rings on; muted or with no context the return is harmless', () => {
    const { ctx, started } = fakeContext();
    const piano = createPiano(() => ctx, 'toy', { idle: () => undefined });
    const cancel = piano.strike(62, 1, 2.4);
    cancel();
    expect(started[0]!.stops).toEqual([0]);
    // The key's next note has nothing to choke.
    piano.strike(62);
    expect(started[0]!.amp.targets).toEqual([]);
    expect(started[0]!.stops).toEqual([0]);
    // Already sounding: taken back too late, it rings on.
    const late = piano.strike(65, 1, 2.1);
    ctx.currentTime = 2.2;
    late();
    expect(started[2]!.stops).toEqual([]);
    // Taking back twice, muted, silent: nothing breaks.
    expect(() => cancel()).not.toThrow();
    piano.setMuted(true);
    expect(() => piano.strike(60, 1, 3)()).not.toThrow();
    expect(() => createPiano(() => null).strike(60, 1, 3)()).not.toThrow();
    expect(() => createSilentPiano().strike(60, 1, 3)()).not.toThrow();
    // A source that cannot stop is no error either.
    const gone = fakeContext();
    const g = createPiano(() => ({ ...gone.ctx, createBufferSource: () => ({ ...gone.ctx.createBufferSource(), stop: () => { throw new Error('gone'); } }) }), 'toy', { idle: () => undefined });
    expect(() => g.strike(60, 1, 5)()).not.toThrow();
  });

  test('25b review S1 (case B): the same key pressed now, while a note of Amber\'s handed over early is still to start, never silences it: both sound; that note stays the key\'s, and the next strike after it chokes it', () => {
    const { ctx, started } = fakeContext();
    const piano = createPiano(() => ctx, 'toy', { idle: () => undefined });
    // Amber's E, handed over 150 ms ahead; the child's E lands 50 ms later.
    piano.strike(64, 0.75, 2.15);
    ctx.currentTime = 2.05;
    piano.strike(64);
    expect(started.map((s) => s.at)).toEqual([2.15, 0]);
    expect(started[0]!.stops).toEqual([]);
    expect(started[0]!.amp.targets).toEqual([]);
    // Once both ring, a new E chokes Amber's (the key's note); the child's earlier one rings out.
    ctx.currentTime = 2.5;
    piano.strike(64);
    expect(started[0]!.amp.targets).toEqual([[0, 2.5, CHOKE_MS / 4000]]);
    expect(started[0]!.stops).toEqual([2.5 + CHOKE_MS / 1000]);
    expect(started[1]!.stops).toEqual([]);
    // A strike for the very same time as the note ahead still chokes it, as before.
    piano.strike(67, 1, 3);
    piano.strike(67, 1, 3);
    expect(started[3]!.stops).toEqual([3 + CHOKE_MS / 1000]);
  });

  test('a context not running: the time means nothing (its clock stood still), the note plays as it wakes; taken back while it waits, it never does', async () => {
    const a = fakeContext('suspended');
    const piano = createPiano(() => a.ctx, 'toy', { idle: () => undefined, clock: () => 0 });
    piano.strike(60, 1, 9);
    await Promise.resolve();
    await Promise.resolve();
    expect(a.started.map((s) => s.at)).toEqual([0]);
    const b = fakeContext('suspended');
    const p = createPiano(() => b.ctx, 'toy', { idle: () => undefined, clock: () => 0 });
    p.strike(60, 1, 9)();
    await Promise.resolve();
    await Promise.resolve();
    expect(b.started).toHaveLength(0);
  });

  test('Christmas Island: a second player on the same bus slot plays into the piano\'s own limiter; without one it has its own', () => {
    const { ctx, started, nodes } = fakeContext();
    const { idle } = manualIdle();
    const bus: BusSlot = { current: null };
    const piano = createPiano(() => ctx, 'grand', { idle, bus });
    const bells = createPiano(() => ctx, 'celesta', { idle, bus });
    piano.strike(72);
    bells.strike(72);
    expect(nodes.filter((n) => n.kind === 'shaper')).toHaveLength(1);
    expect(started[0]!.amp.to[0]).toBe(started[1]!.amp.to[0]);
    // The same key on the other player is another string: nothing is choked.
    expect(started[0]!.stops).toEqual([]);
    createPiano(() => ctx, 'grand', { idle }).strike(60);
    expect(nodes.filter((n) => n.kind === 'shaper')).toHaveLength(2);
  });

  test('Christmas Island: warm makes the range\'s buffers before any strike, once, and nothing without a context', () => {
    const { ctx, buffers, started } = fakeContext();
    const q = manualIdle();
    let c: typeof ctx | null = null;
    const bells = createPiano(() => c, 'celesta', { idle: q.idle, range: { low: 72, high: 84 } });
    bells.warm();
    expect(q.pending()).toBe(0);
    c = ctx;
    bells.warm();
    bells.warm();
    expect(q.pending()).toBe(1);
    q.runAll();
    expect(buffers).toHaveLength(13);
    expect(started).toHaveLength(0);
    bells.strike(76);
    q.runAll();
    expect(buffers).toHaveLength(13);
    expect(started).toHaveLength(1);
    createSilentPiano().warm();
  });
});
