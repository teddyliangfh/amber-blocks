/**
 * The app's one sound player and its unlock (Phase 25-0, PRD review #4): the
 * real sound.ts in jsdom, with a fake AudioContext constructor on the page.
 */
import { PIANO_LEVEL } from '../audio-i18n';

type SoundModule = typeof import('./sound');

const made: FakeContext[] = [];

class FakeContext {
  state = 'suspended';
  currentTime = 1;
  sampleRate = 8000;
  destination = {};
  resumed = 0;
  sources = 0;
  started = 0;
  oscillators = 0;
  // Every level a gain node was set to (the piano's notes among them).
  levels: number[] = [];
  constructor() {
    made.push(this);
  }
  resume() {
    this.resumed += 1;
    this.state = 'running';
    return Promise.resolve();
  }
  createOscillator() {
    this.oscillators += 1;
    return { type: 'sine', frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined, start: () => undefined, stop: () => undefined };
  }
  createGain() {
    return { gain: { setValueAtTime: (v: number) => void this.levels.push(v), linearRampToValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: () => undefined };
  }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    this.sources += 1;
    return { buffer: null, connect: () => undefined, start: () => (this.started += 1) };
  }
}

function load(): SoundModule {
  let mod: SoundModule | null = null;
  jest.isolateModules(() => {
    mod = jest.requireActual('./sound') as SoundModule;
  });
  return mod!;
}

const g = globalThis as { AudioContext?: unknown };

beforeEach(() => {
  made.length = 0;
  g.AudioContext = FakeContext;
  jest.useFakeTimers();
});

afterEach(() => {
  delete g.AudioContext;
  jest.useRealTimers();
});

const fire = (type: string, target: EventTarget = document) => target.dispatchEvent(new Event(type));

describe('sound unlock (Phase 25-0)', () => {
  test('the unlock list: the activation events (touchend, pointerup, click, keydown) and the finger going down too (it activates nothing, but wakes a page already activated at once)', () => {
    const { UNLOCK_EVENTS } = load();
    expect(UNLOCK_EVENTS).toEqual(['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown']);
  });

  test('one AudioContext for the whole page: the first touch makes it, the sounds and the piano both play through it', async () => {
    const sound = load();
    const off = sound.installSoundUnlock();
    // Before any touch: nothing is made, nothing plays.
    sound.strike(60);
    sound.play('tap');
    expect(made).toHaveLength(0);
    fire('pointerdown');
    expect(made).toHaveLength(1);
    const ctx = made[0]!;
    expect(ctx.resumed).toBe(1);
    sound.strike(60);
    sound.strike(64);
    sound.play('tap');
    for (const e of ['touchstart', 'touchend', 'pointerup', 'click', 'keydown', 'pointerdown']) {
      fire(e);
    }
    sound.strike(67);
    expect(made).toHaveLength(1);
    expect(ctx.sources).toBe(3);
    expect(ctx.started).toBe(3);
    expect(ctx.oscillators).toBeGreaterThan(0);
    // The same switch mutes both.
    sound.setSoundMuted(true);
    sound.strike(60);
    expect(ctx.sources).toBe(3);
    expect(sound.piano.isMuted()).toBe(true);
    expect(sound.sfx.isMuted()).toBe(true);
    sound.setSoundMuted(false);
    off();
  });

  test('Phase 28: sound off or on for now reaches every player and is never kept; null is the parents\' area setting again', () => {
    localStorage.removeItem('amber-blocks/sfx-muted');
    const sound = load();
    const all = () => [sound.sfx.isMuted(), sound.piano.isMuted(), sound.chimes.isMuted()];
    sound.muteForNow(true);
    expect(all()).toEqual([true, true, true]);
    expect(localStorage.getItem('amber-blocks/sfx-muted')).toBeNull();
    sound.muteForNow(null);
    expect(all()).toEqual([false, false, false]);
    // The parents have it off: on for now, then off again, still off on the next visit.
    sound.setSoundMuted(true);
    sound.muteForNow(false);
    expect(all()).toEqual([false, false, false]);
    expect(localStorage.getItem('amber-blocks/sfx-muted')).toBe('1');
    sound.muteForNow(null);
    expect(all()).toEqual([true, true, true]);
    const again = load();
    again.muteForNow(false);
    again.muteForNow(null);
    expect(again.piano.isMuted()).toBe(true);
    again.setSoundMuted(false);
  });

  test('coming back to the page resumes a context a touch made, and makes none before that', () => {
    const sound = load();
    const off = sound.installSoundUnlock();
    fire('visibilitychange');
    fire('pageshow', window);
    expect(made).toHaveLength(0);
    fire('touchstart');
    const ctx = made[0]!;
    ctx.state = 'interrupted';
    fire('visibilitychange');
    expect(ctx.resumed).toBe(2);
    ctx.state = 'suspended';
    fire('pageshow', window);
    expect(ctx.resumed).toBe(3);
    off();
    // Taken down: nothing listens any more.
    ctx.state = 'suspended';
    fire('pointerdown');
    fire('pageshow', window);
    fire('visibilitychange');
    expect(ctx.resumed).toBe(3);
  });

  test('Phase 25b: the piano\'s volume, a parents\' area switch kept in localStorage (never the archive), turns every note down; it is read back on the next visit', () => {
    localStorage.removeItem('amber-blocks/piano-gain');
    const sound = load();
    expect([sound.PIANO_GAIN_KEY, sound.PIANO_GAIN, sound.PIANO_GAINS]).toEqual(['amber-blocks/piano-gain', 1, [0.5, 0.75, 1]]);
    expect(sound.pianoGain()).toBe(1);
    const off = sound.installSoundUnlock();
    fire('pointerdown');
    const ctx = made[0]!;
    sound.setPianoGain(0.5);
    expect(localStorage.getItem('amber-blocks/piano-gain')).toBe('0.5');
    ctx.levels.length = 0;
    sound.strike(60, 0.8);
    expect(ctx.levels).toContain(PIANO_LEVEL * 0.4);
    off();
    // The next visit starts at the saved volume; a value it never offered is the default.
    expect(load().pianoGain()).toBe(0.5);
    localStorage.setItem('amber-blocks/piano-gain', '0.3');
    expect(load().pianoGain()).toBe(1);
    localStorage.removeItem('amber-blocks/piano-gain');
  });

  test('Christmas Island: a bell plays through the same context, under the same mute switch and the same volume; warming them makes no sound', () => {
    localStorage.removeItem('amber-blocks/piano-gain');
    const sound = load();
    const off = sound.installSoundUnlock();
    sound.warmBells();
    sound.ring(3);
    expect(made).toHaveLength(0);
    fire('pointerdown');
    const ctx = made[0]!;
    sound.warmBells();
    jest.runOnlyPendingTimers();
    expect(sound.chimes.ready()).toBeGreaterThan(0);
    expect(ctx.started).toBe(0);
    sound.ring(3);
    expect(made).toHaveLength(1);
    expect(ctx.started).toBe(1);
    expect(ctx.levels.at(-1)).toBeCloseTo(PIANO_LEVEL * sound.RING_LEVEL);
    sound.setPianoGain(0.5);
    sound.ring(8, 0.8, 5);
    expect(ctx.levels.at(-1)).toBeCloseTo(PIANO_LEVEL * sound.RING_LEVEL * 0.4);
    sound.setSoundMuted(true);
    sound.ring(1);
    expect(ctx.started).toBe(2);
    expect(sound.chimes.isMuted()).toBe(true);
    sound.setSoundMuted(false);
    off();
    localStorage.removeItem('amber-blocks/piano-gain');
  });

  test('New Year\'s Eve: the bells ring by the key too, as loud, and warming them reaches the so below do', () => {
    localStorage.removeItem('amber-blocks/piano-gain');
    const sound = load();
    const off = sound.installSoundUnlock();
    fire('pointerdown');
    const ctx = made[0]!;
    sound.warmBells();
    for (let i = 0; i < 40; i += 1) {
      jest.runOnlyPendingTimers();
    }
    expect([sound.BELL_LOW, sound.chimes.ready()]).toEqual([67, 18]);
    expect(ctx.started).toBe(0);
    sound.ringKey(sound.BELL_LOW, 0.5, 5);
    expect(ctx.started).toBe(1);
    expect(ctx.levels.at(-1)).toBeCloseTo(PIANO_LEVEL * sound.RING_LEVEL * 0.5);
    expect(sound.chimes.ready()).toBe(18);
    sound.setSoundMuted(true);
    sound.ringKey(sound.BELL_DO);
    expect(ctx.started).toBe(1);
    sound.setSoundMuted(false);
    off();
  });

  test('Phase 25b: the audio clock to schedule on is there only while the context runs', () => {
    const sound = load();
    const off = sound.installSoundUnlock();
    expect(sound.audioNow()).toBeNull();
    fire('pointerdown');
    expect(sound.audioNow()).toBe(1);
    made[0]!.state = 'suspended';
    expect(sound.audioNow()).toBeNull();
    off();
  });

  test('Phase 25b (WARM_SPEECH, review I2): the first touchend, click or keydown speaks one silent blank, once; a finger going down does not, nor its pointerup (iOS may not count it)', () => {
    const spoken: { text: string; volume: number | undefined }[] = [];
    const page = globalThis as { speechSynthesis?: unknown; SpeechSynthesisUtterance?: unknown };
    page.speechSynthesis = { speak: (u: { text: string; volume?: number }) => spoken.push({ text: u.text, volume: u.volume }), cancel: () => undefined, getVoices: () => [] };
    page.SpeechSynthesisUtterance = class {
      lang = '';
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      volume?: number;
      constructor(public text: string) {}
    };
    try {
      const sound = load();
      expect(sound.SPEECH_WARM_EVENTS).toEqual(['touchend', 'click', 'keydown']);
      const off = sound.installSoundUnlock();
      // A finger: pointerdown, touchstart, pointerup, touchend, click.
      fire('pointerdown');
      fire('touchstart');
      fire('pointerup');
      expect(spoken).toEqual([]);
      fire('touchend');
      expect(spoken).toEqual([{ text: ' ', volume: 0 }]);
      fire('click');
      fire('keydown');
      fire('touchend');
      expect(spoken).toHaveLength(1);
      off();
      // A new visit (the modules loaded afresh) warms once again, here on a
      // mouse's click; taken down, nothing listens.
      const again = load();
      const off2 = again.installSoundUnlock();
      fire('pointerup');
      expect(spoken).toHaveLength(1);
      fire('click');
      expect(spoken).toHaveLength(2);
      off2();
      const third = load();
      third.installSoundUnlock()();
      fire('keydown');
      expect(spoken).toHaveLength(2);
    } finally {
      delete page.speechSynthesis;
      delete page.SpeechSynthesisUtterance;
    }
  });
});
