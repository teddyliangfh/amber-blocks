import { hzOf } from '../music-core';
import type { Degree } from '../music-core';
import { COMPARE_STEP, JOIN_STEP, LOOK_AT, TREE_LIT_STEP, countPitch, createAudioSfx, createSilentSfx, notesFor } from './sfx';
import type { SfxName } from './sfx';

const NAMES: ReadonlyArray<SfxName> = ['pickup', 'drop', 'return', 'blocked', 'count', 'counted', 'adjust', 'success', 'fanfare', 'arrive', 'tap', 'join', 'launch', 'look', 'compare', 'boss-arrive', 'sleigh', 'tree-lit', 'whoosh'];

function fakeContext(state = 'suspended') {
  const started: { f: number; at: number }[] = [];
  const ctx = {
    currentTime: 1,
    state,
    destination: {},
    sampleRate: 48000,
    resumed: 0,
    resume() {
      this.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    },
    createOscillator() {
      let f = 0;
      return {
        type: 'sine' as OscillatorType,
        frequency: { setValueAtTime: (v: number) => (f = v), exponentialRampToValueAtTime: () => undefined },
        connect: () => undefined,
        start: (t: number) => started.push({ f, at: t }),
        stop: () => undefined,
      };
    },
    createGain() {
      return { gain: { setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined };
    },
    createBuffer: (_ch: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({ buffer: null as unknown, connect: () => undefined, start: () => undefined }),
  };
  return { ctx, started };
}

test('every sound is short, audible and different from the others', () => {
  const shapes = new Set<string>();
  for (const name of NAMES) {
    const notes = notesFor(name);
    expect(notes.length).toBeGreaterThan(0);
    const end = Math.max(...notes.map((n) => n.at + n.dur));
    // The big tree lighting up is the one long one (2 s, its PRD §7.3).
    expect(end).toBeLessThanOrEqual(name === 'tree-lit' ? 2.05 : 1.3);
    for (const n of notes) {
      expect(n.f).toBeGreaterThan(100);
      expect(n.dur).toBeGreaterThan(0);
    }
    shapes.add(JSON.stringify(notes));
  }
  expect(shapes.size).toBe(NAMES.length);
});

test('success and adjust never sound alike: success climbs and ends high, adjust stays low', () => {
  const success = notesFor('success');
  const adjust = notesFor('adjust');
  expect(success[success.length - 1]!.f).toBeGreaterThan(1000);
  expect(Math.max(...adjust.map((n) => n.to ?? n.f))).toBeLessThan(500);
  // Pick-up rises, putting back falls.
  expect(notesFor('pickup')[0]!.to!).toBeGreaterThan(notesFor('pickup')[0]!.f);
  expect(notesFor('return')[0]!.to!).toBeLessThan(notesFor('return')[0]!.f);
});

test('the cloud\'s chime (Phase 23-0): two notes going up, under the success sound and shorter; it waits for the pop, the reminder does not and is quieter', () => {
  const open = notesFor('look');
  const again = notesFor('look', 2);
  expect(open[0]!.at).toBe(LOOK_AT);
  expect(again[0]!.at).toBe(0);
  expect(open[1]!.f).toBeGreaterThan(open[0]!.f);
  expect(open[0]!.f).toBeLessThan(notesFor('success')[0]!.f);
  const length = (ns: ReturnType<typeof notesFor>) => Math.max(...ns.map((n) => n.at + n.dur)) - Math.min(...ns.map((n) => n.at));
  expect(length(open)).toBeLessThan(length(notesFor('success')));
  expect(again[0]!.gain!).toBeLessThan(open[0]!.gain!);
});

test('counting climbs a major scale note by note and stays in a comfortable range up to 17', () => {
  let last = 0;
  for (let step = 1; step <= 17; step += 1) {
    const f = countPitch(step);
    expect(f).toBeGreaterThan(last);
    expect(f).toBeLessThan(1400);
    last = f;
  }
  expect(notesFor('count', 3)[0]!.f).toBe(countPitch(3));
});

test('the counting taps and the piano play the same do re mi: countPitch(n) is music-core\'s hzOf({ degree: n }), 8 is high do (Phase 25-0)', () => {
  for (let n = 1; n <= 7; n += 1) {
    expect(countPitch(n)).toBeCloseTo(hzOf({ degree: n as Degree }), 1);
  }
  expect(countPitch(8)).toBeCloseTo(hzOf({ degree: 1, octave: 1 }), 1);
});

test('plays through the context, resumes a suspended one, and respects mute', () => {
  const { ctx, started } = fakeContext();
  const sfx = createAudioSfx(() => ctx);
  // Nothing before the first touch wakes the player.
  sfx.play('success');
  expect(started.length).toBe(0);
  sfx.unlock();
  ctx.state = 'suspended';
  sfx.play('success');
  expect(ctx.resumed).toBe(2);
  expect(started.length).toBe(notesFor('success').length);
  sfx.setMuted(true);
  expect(sfx.isMuted()).toBe(true);
  sfx.play('drop');
  expect(started.length).toBe(notesFor('success').length);
  sfx.setMuted(false);
  sfx.play('drop');
  expect(started.length).toBe(notesFor('success').length + notesFor('drop').length);
});

test('no audio, a refused context or a throwing node is silence, never an error', () => {
  const none = createAudioSfx(() => null);
  none.unlock();
  expect(() => none.play('tap')).not.toThrow();
  const refused = createAudioSfx(() => {
    throw new Error('blocked');
  });
  refused.unlock();
  expect(() => refused.play('tap')).not.toThrow();
  const { ctx } = fakeContext('running');
  const broken = createAudioSfx(() => ({ ...ctx, createOscillator: () => { throw new Error('nope'); } }));
  broken.unlock();
  expect(() => broken.play('fanfare')).not.toThrow();
  const silent = createSilentSfx();
  silent.play('tap');
  silent.unlock();
  silent.setMuted(true);
  expect(silent.isMuted()).toBe(true);
  expect(silent.context()).toBeNull();
});

test('unlock creates the context once and resumes it only when needed', () => {
  const { ctx } = fakeContext();
  let made = 0;
  const sfx = createAudioSfx(() => {
    made += 1;
    return ctx;
  });
  // Asking for the context (the piano does, Phase 25-0) never makes one.
  expect(sfx.context()).toBeNull();
  expect(made).toBe(0);
  sfx.unlock();
  sfx.unlock();
  expect(made).toBe(1);
  expect(ctx.resumed).toBe(1);
  expect(sfx.context()).toBe(ctx);
});

test('Phase 20 F1: a join plays each part\'s counting note in turn, then the total\'s, longer, with its octave on top', () => {
  const notes = notesFor('join', 7, [3, 4]);
  expect(notes.map((n) => n.f)).toEqual([countPitch(3), countPitch(4), countPitch(7), countPitch(7) * 2]);
  expect(notes[1]!.at).toBeCloseTo(JOIN_STEP);
  expect(notes[2]!.at).toBeCloseTo(2 * JOIN_STEP);
  expect(notes[2]!.dur).toBeGreaterThan(notes[0]!.dur);
  // The total is the last thing heard.
  expect(Math.max(...notes.map((n) => n.at))).toBeGreaterThanOrEqual(notes[2]!.at);
  // Three parts (17 = 10 + 5 + 2): three notes, then 17.
  expect(notesFor('join', 17, [10, 5, 2]).map((n) => n.f).slice(0, 3)).toEqual([countPitch(10), countPitch(5), countPitch(2)]);
  // Played with its parts.
  const { ctx, started } = fakeContext('running');
  const sfx = createAudioSfx(() => ctx);
  sfx.unlock();
  sfx.play('join', 2, [1, 1]);
  expect(started.map((n) => n.f)).toEqual([countPitch(1), countPitch(1), countPitch(2), countPitch(2) * 2]);
});


test('Phase 22: the launch runs up the counting scale, note after note, and ends higher than it began', () => {
  const notes = notesFor('launch');
  const run = notes.slice(0, 8).map((n) => n.f);
  expect(run).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(countPitch));
  for (let i = 1; i < run.length; i += 1) {
    expect(run[i]!).toBeGreaterThan(run[i - 1]!);
    expect(notes[i]!.at).toBeGreaterThan(notes[i - 1]!.at);
  }
  const last = notes[notes.length - 1]!;
  expect(last.to).toBeGreaterThan(last.f);
});

test('Phase 23c: a compare is the child\'s note then the rail\'s, a beat apart: high-low for more, low-high for fewer, one note twice for the same; a line-up its three going up', () => {
  const more = notesFor('compare', 2, [4]);
  expect(more.map((n) => n.f)).toEqual([countPitch(4), countPitch(2)]);
  expect(more.map((n) => n.at)).toEqual([0, COMPARE_STEP]);
  expect(notesFor('compare', 4, [2]).map((n) => n.f)).toEqual([countPitch(2), countPitch(4)]);
  const same = notesFor('compare', 3, [3]);
  expect(same[0]!.f).toBe(same[1]!.f);
  expect(notesFor('compare', 4, [1, 3]).map((n) => n.f)).toEqual([1, 3, 4].map(countPitch));
});

test('Phase 24: a boss\'s arrival is the fanfare\'s motif, three notes up and a long one, within 0.6 s and higher than the plain arrive', () => {
  const notes = notesFor('boss-arrive');
  const [a, b, c, d] = notes;
  expect(a!.f).toBeLessThan(b!.f);
  expect(b!.f).toBeLessThan(c!.f);
  expect(c!.f).toBeLessThan(d!.f);
  expect(d!.dur).toBeGreaterThanOrEqual(0.25);
  expect(Math.max(...notes.map((n) => n.at + n.dur))).toBeLessThanOrEqual(0.66);
  // The same first three notes as the boss's fanfare, in the same order.
  expect(notesFor('fanfare').slice(0, 4).map((n) => n.f)).toEqual([523.25, 523.25, 659.25, 783.99]);
  expect([a!.f, b!.f, c!.f]).toEqual([523.25, 659.25, 783.99]);
  expect(Math.max(...notesFor('arrive').map((n) => n.f))).toBeLessThan(d!.f);
});

// The most the notes can add up to at any moment (every oscillator at its top at once), as gains.
function loudest(name: SfxName): number {
  const notes = notesFor(name);
  return Math.max(...notes.map((n) => notes.filter((m) => m.at <= n.at && n.at < m.at + m.dur).reduce((sum, m) => sum + (m.gain ?? 0.5) * (0.0001 / (0.22 * (m.gain ?? 0.5))) ** (Math.max(0, n.at - m.at) / m.dur), 0)));
}

test('Christmas Island: the sleigh bells are high, short and shaken more than once, within 0.6 s, and never louder than a drop', () => {
  const notes = notesFor('sleigh');
  expect(Math.max(...notes.map((n) => n.at + n.dur))).toBeLessThanOrEqual(0.6);
  expect(new Set(notes.map((n) => n.at)).size).toBe(4);
  expect(Math.min(...notes.map((n) => n.f))).toBeGreaterThan(2000);
  expect(Math.max(...notes.map((n) => n.f))).toBeLessThan(5000);
  expect(loudest('sleigh')).toBeLessThanOrEqual(loudest('drop'));
});

test('Christmas Island: the tree lighting up climbs note by note, ends on a long high do with sleigh bells, about 2 s, over the success sound and far from full scale', () => {
  const notes = notesFor('tree-lit');
  const run = notes.slice(0, 6);
  for (let i = 1; i < run.length; i += 1) {
    expect(run[i]!.f).toBeGreaterThan(run[i - 1]!.f);
    expect(run[i]!.at - run[i - 1]!.at).toBeCloseTo(TREE_LIT_STEP);
  }
  const end = Math.max(...notes.map((n) => n.at + n.dur));
  expect(end).toBeGreaterThan(1.8);
  expect(notes.filter((n) => n.f === 1046.5 && n.dur > 1)).toHaveLength(1);
  expect(notes.some((n) => n.f > 2400)).toBe(true);
  expect(loudest('tree-lit')).toBeGreaterThan(loudest('success'));
  expect(0.22 * loudest('tree-lit')).toBeLessThan(0.45);
});

test('Fireworks Island: the spark going up is one soft slide of half a second, easing in, at most 0.12 of full scale and under a drop: nothing in it bangs', () => {
  const notes = notesFor('whoosh');
  expect(notes).toHaveLength(1);
  expect(notes[0]).toMatchObject({ f: 220, to: 660, at: 0, dur: 0.5, type: 'sine', attack: 0.08 });
  expect(0.22 * notes[0]!.gain!).toBeCloseTo(0.12, 3);
  expect(loudest('whoosh')).toBeLessThan(loudest('drop'));
  // The ramp to its loudest takes that long; every other sound comes in as before.
  const ramps: number[] = [];
  const { ctx } = fakeContext('running');
  const sfx = createAudioSfx(() => ({ ...ctx, resume: () => Promise.resolve(), createGain: () => ({ gain: { setValueAtTime: () => undefined, linearRampToValueAtTime: (_v: number, t: number) => ramps.push(t), exponentialRampToValueAtTime: () => undefined }, connect: () => undefined }) }));
  sfx.unlock();
  sfx.play('whoosh');
  sfx.play('tap');
  expect(ramps.map((t) => t - 1.005)).toEqual([expect.closeTo(0.08, 5), expect.closeTo(0.008, 5)]);
});
