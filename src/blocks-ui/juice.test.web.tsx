/**
 * Music Island's motion in jsdom (Phase 25b review I1, S2, S7): jsdom has no
 * physics, so the springs each move asks for are recorded (withSpring and
 * withTiming wrapped), and the scale a view starts at is read from its style.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import Animated from 'react-native-reanimated';

import { BEAT_SETTLE, MUSIC_SPRING, POP_ENTRANCE_RISE_MS, POP_GROW_SPRING, POP_RISE_MS, POP_ROCK_SPRING, useBeat, usePop, useShake } from './juice';
import { DIGIT_FADE_MS, DIGIT_HOP_SPRING, DIGIT_TILT_SPRING, SCORE_ENTRANCE_FROM, ScoreLine } from './ScoreLine';
import type { ScoreLineProps } from './ScoreLine';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockReduced = { on: false };
const mockSprings: unknown[] = [];
const mockTimings: number[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReduced.on,
    withSpring: (to: number, config?: unknown, cb?: unknown) => {
      mockSprings.push(config);
      return actual.withSpring(to, config, cb);
    },
    withTiming: (to: number, config?: { duration?: number }, cb?: unknown) => {
      mockTimings.push(config?.duration ?? -1);
      return actual.withTiming(to, config, cb);
    },
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockReduced.on = false;
  mockSprings.length = 0;
  mockTimings.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Amber({ shake, beat }: { readonly shake: number; readonly beat: number }) {
  const shaking = useShake(shake);
  const beating = useBeat(beat);
  return (
    <Animated.View style={shaking}>
      <Animated.View style={beating} />
    </Animated.View>
  );
}

function Pop({ tick, music, rest }: { readonly tick: number; readonly music: boolean; readonly rest?: number }) {
  const style = usePop(tick, 1.4, 0.6, 0, music ? MUSIC_SPRING : undefined, rest);
  return <Animated.View style={style} testID="pop" />;
}

const transform = (id: string) => (container.querySelector(`[data-testid="${id}"]`) as HTMLElement).style.transform;

const score: ScoreLineProps = { digits: [3, 2, 1], phrase: 0, phrases: 2, phrasesDone: 0, now: 0, sung: 0, title: '哆来咪', boss: true, hop: null, tilt: null, drop: null, caption: null, reducedMotion: false };

describe('Music Island\'s springs (Phase 25b review I1)', () => {
  test('mass 1, the damping and stiffness kept: Amber\'s shake and beat, the score\'s pop and star, its digits\' hop and tilt', () => {
    expect(MUSIC_SPRING).toEqual({ mass: 1 });
    expect(BEAT_SETTLE).toEqual({ damping: 9, stiffness: 240, mass: 1 });
    expect(DIGIT_HOP_SPRING).toEqual({ damping: 9, stiffness: 260, mass: 1 });
    expect(DIGIT_TILT_SPRING).toEqual({ damping: 8, stiffness: 220, mass: 1 });
    act(() => root.render(<Amber shake={1} beat={1} />));
    expect(mockSprings).toEqual([BEAT_SETTLE, BEAT_SETTLE, BEAT_SETTLE, BEAT_SETTLE]);
    mockSprings.length = 0;
    mockTimings.length = 0;
    act(() => root.render(<Pop tick={1} music />));
    expect(mockSprings).toEqual([{ ...POP_GROW_SPRING, mass: 1 }, { ...POP_ROCK_SPRING, mass: 1 }]);
    // An entrance rises in POP_ENTRANCE_RISE_MS (melody-hints times the opening from it, review S3).
    expect(mockTimings[0]).toBe(POP_ENTRANCE_RISE_MS);
    // The score: the star's pop and the strip's entrance with mass 1; a digit's hop and tilt too.
    act(() => root.unmount());
    root = createRoot(container);
    mockSprings.length = 0;
    act(() => root.render(<ScoreLine {...score} starPops={1} entrance={1} />));
    expect(mockSprings).toHaveLength(4);
    expect(mockSprings.every((c) => (c as { mass?: number }).mass === 1)).toBe(true);
    mockSprings.length = 0;
    act(() => root.render(<ScoreLine {...score} starPops={1} entrance={1} hop={{ index: 0, tick: 1 }} tilt={{ index: 1, tick: 1 }} />));
    expect(mockSprings).toEqual([DIGIT_HOP_SPRING, DIGIT_TILT_SPRING]);
  });

  test('every other caller is unchanged: usePop with no spring asks for no mass (Reanimated\'s own), a pop rises in POP_RISE_MS; a re-render never replays it', () => {
    act(() => root.render(<Pop tick={1} music={false} />));
    expect(mockSprings).toEqual([POP_GROW_SPRING, POP_ROCK_SPRING]);
    expect(POP_GROW_SPRING).not.toHaveProperty('mass');
    expect(POP_RISE_MS).toBe(140);
    mockSprings.length = 0;
    act(() => root.render(<Pop tick={1} music={false} />));
    act(() => root.render(<Pop tick={1} music />));
    act(() => root.render(<Pop tick={1} music />));
    // Only the change of mass played it again, once.
    expect(mockSprings).toHaveLength(2);
  });
});

describe('reduced motion (25b review S7): the hooks themselves do nothing', () => {
  test('no shake, no beat, no pop: not one spring or timing asked for; the score strip stands at 1, its entrance or not', () => {
    mockReduced.on = true;
    act(() => root.render(<Amber shake={3} beat={5} />));
    act(() => root.render(<Pop tick={2} music rest={0.6} />));
    expect(transform('pop')).toContain('scale(1)');
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<ScoreLine {...score} reducedMotion starPops={1} entrance={1} entranceAhead hop={{ index: 0, tick: 1 }} tilt={{ index: 1, tick: 1 }} />));
    expect(transform('score-paper')).toContain('scale(1)');
    expect(mockSprings).toEqual([]);
    expect(mockTimings).toEqual([]);
  });
});

describe('the score\'s entrance (25b review S2)', () => {
  test('while its entrance is still to come the strip waits small, never full size first, its digits hidden until it pops; with none to come (a finished stop), or with reduced motion, it is full size and shown', () => {
    const opacity = () => (container.querySelector('[data-testid="score-digits"]') as HTMLElement).style.opacity;
    act(() => root.render(<ScoreLine {...score} entrance={0} entranceDelay={230} entranceAhead />));
    expect(transform('score-paper')).toContain(`scale(${SCORE_ENTRANCE_FROM})`);
    // Its digits out of sight until it pops, on the pop's own clock.
    expect(opacity()).toBe('0');
    mockTimings.length = 0;
    act(() => root.render(<ScoreLine {...score} entrance={1} entranceDelay={230} />));
    expect(mockTimings).toContain(DIGIT_FADE_MS);
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<ScoreLine {...score} entrance={0} />));
    expect(transform('score-paper')).toContain('scale(1)');
    expect(opacity()).toBe('1');
    // Reduced motion: full size, digits shown, from the start.
    act(() => root.unmount());
    root = createRoot(container);
    mockReduced.on = true;
    act(() => root.render(<ScoreLine {...score} reducedMotion entrance={0} entranceDelay={230} entranceAhead />));
    expect(transform('score-paper')).toContain('scale(1)');
    expect(opacity()).toBe('1');
  });
});
