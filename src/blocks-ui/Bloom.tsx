import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { hueFor } from '../content/material';
import { FONT, THEME, colorsFor } from './palette';
import { usePop } from './juice';

// Fireworks Island's firework (PRD §3.4), the one drawing the stops, the
// countdown's show, the album, the island page and the map share. A row of the
// stop is a ring, the top row the outermost; a row of m cells is m big sparks
// on the right and their m mirror images on the left, so a ring holds exactly
// 2m and she can count them. The pale specks between them are only light: one
// colour, under a fifth of a spark's size.
//
// Sparks never move on their own: a ring is one box, and only the box moves.
// Mount it before it opens (`at` below 0 is clear), so nothing is built in the
// frame it opens in.

// Whether a spark big enough to carry one has a smile (PRD §9; Ted's call).
export const HEADS_HAVE_FACES = true;
// The tails: 'lite' keeps one line and one dot a spark and drops the pale
// specks, for slow phones, or if she counts the specks too (PRD §9, §10).
export const BLOOM_TRAILS: 'full' | 'lite' = 'full';

export const BLOOM_LIGHT = '#FFF3C4';
const GOLD = '#FFD36B';

// From the first ring's start to the last one open; what `at` runs to.
const RING_MS = 900;
const RING_LATER_MS = 140;
const RING_FADE_MS = 250;
export const BLOOM_MS = RING_MS + 2 * RING_LATER_MS;
// With reduced motion the whole firework only fades in.
const STILL_FADE_MS = 600;
// How far it sinks as it goes (`gone`), px.
const SINK = 30;

const RADII: Readonly<Record<number, ReadonlyArray<number>>> = { 1: [0.82], 2: [1, 0.56], 3: [1, 0.68, 0.37] };
const SHRINK: Readonly<Record<number, ReadonlyArray<number>>> = { 1: [1], 2: [1, 0.9], 3: [0.86, 0.8, 0.72] };
// More sparks than this are drawn smaller and light.
const FULL_HEADS = 12;
const FACE_FROM = 14;
// The box around it, in radii: the gold stars of her own stand at 1.24.
const REACH = 1.36;

export type BloomRows = ReadonlyArray<ReadonlyArray<number>>;

export interface BloomHead {
  // The centre, from the firework's own; and the spark's radius.
  readonly x: number;
  readonly y: number;
  readonly r: number;
  // The number friend it comes from: its colour.
  readonly n: number;
  readonly ring: number;
  // Straight up is 0, clockwise, in radians.
  readonly angle: number;
}

// Her own rows may be empty: an empty row is no ring.
function ringsOf(rows: BloomRows): ReadonlyArray<ReadonlyArray<number>> {
  return rows.map((bars) => bars.flatMap((n) => Array.from({ length: n }, () => n))).filter((cells) => cells.length > 0).slice(0, 3);
}

// Every big spark, ring by ring from the outside, each ring clockwise from the
// top: the order to count them in. For touches: the sparks take none.
export function bloomHeads(rows: BloomRows, size: number): ReadonlyArray<BloomHead> {
  const rings = ringsOf(rows);
  const total = 2 * rings.reduce((a, r) => a + r.length, 0);
  const base = size * (total > FULL_HEADS ? 0.105 : 0.14);
  return rings.flatMap((cells, ring) => {
    const reach = size * RADII[rings.length]![ring]!;
    const r = base * SHRINK[rings.length]![ring]!;
    const right = cells.map((n, j) => ({ n, angle: ((j + 0.5) / cells.length) * Math.PI }));
    const left = [...right].reverse().map((h) => ({ n: h.n, angle: 2 * Math.PI - h.angle }));
    return [...right, ...left].map(({ n, angle }) => ({ n, angle, ring, r, x: Math.sin(angle) * reach, y: -Math.cos(angle) * reach + size * 0.045 }));
  });
}

// One ring at `ms` after the firework opened, `gone` (0..1) of its way out.
export function ringAt(ms: number, ring: number, gone: number, reduced: boolean): { readonly opacity: number; readonly scale: number; readonly y: number } {
  'worklet';
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  if (reduced) {
    return { opacity: clamp(ms / STILL_FADE_MS) * (1 - gone), scale: 1, y: 0 };
  }
  const t = ms - ring * RING_LATER_MS;
  const open = 1 - (1 - clamp(t / RING_MS)) ** 3;
  return { opacity: clamp(t / RING_FADE_MS) * (1 - gone), scale: 0.08 + 0.92 * open, y: SINK * gone };
}

// Opens one: runs its `at` from 0. With reduced motion too: withTiming on its own
// would then jump to the end, and the firework flash on instead of fading in.
// FireworkPlay's onFuse runs the same after a wait of its own: change both.
export function openBloom(at: SharedValue<number>): void {
  at.set(0);
  at.set(withTiming(BLOOM_MS, { duration: BLOOM_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
}

interface Point {
  readonly x: number;
  readonly y: number;
}

function Dot({ at, r, color, opacity = 1 }: { readonly at: Point; readonly r: number; readonly color: string; readonly opacity?: number }) {
  return <View style={{ position: 'absolute', left: at.x - r, top: at.y - r, width: 2 * r, height: 2 * r, borderRadius: r, backgroundColor: color, opacity }} />;
}

function Streak({ from, to, thick, color, opacity }: { readonly from: Point; readonly to: Point; readonly thick: number; readonly color: string; readonly opacity: number }) {
  const long = Math.hypot(to.x - from.x, to.y - from.y) + thick;
  const deg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return <View style={{ position: 'absolute', left: (from.x + to.x - long) / 2, top: (from.y + to.y - thick) / 2, width: long, height: thick, borderRadius: thick / 2, backgroundColor: color, opacity, transform: [{ rotate: `${deg}deg` }] }} />;
}

// The block's happy face in five plain Views: `Face` carries its blink and its
// lift along, sixteen Views and nine hooks, for every spark in the sky.
function Smile({ size, blush }: { readonly size: number; readonly blush: string }) {
  const arc = size * 0.18;
  const line = Math.max(1.5, size * 0.045);
  const eye = (k: -1 | 1) => <View key={`e${k}`} style={{ position: 'absolute', left: size / 2 + k * size * 0.17 - arc / 2, top: size * 0.37, width: arc, height: arc, borderRadius: arc / 2, borderWidth: line, borderColor: 'transparent', borderTopColor: THEME.faceInk }} />;
  const cheek = (k: -1 | 1) => <View key={`c${k}`} style={{ position: 'absolute', left: size / 2 + k * size * 0.3 - size * 0.085, top: size * 0.52, width: size * 0.17, height: size * 0.09, borderRadius: size * 0.045, backgroundColor: blush }} />;
  return (
    <>
      {([-1, 1] as const).map(cheek)}
      {([-1, 1] as const).map(eye)}
      <View style={{ position: 'absolute', left: size * 0.37, top: size * 0.54, width: size * 0.26, height: size * 0.15, borderTopLeftRadius: 2, borderTopRightRadius: 2, borderBottomLeftRadius: size * 0.13, borderBottomRightRadius: size * 0.13, backgroundColor: THEME.faceInk }} />
    </>
  );
}

function Spark({ head, inner, c, size, lite, count }: { readonly head: BloomHead; readonly inner: number; readonly c: number; readonly size: number; readonly lite: boolean; readonly count: number | undefined }) {
  const colors = colorsFor(hueFor(head.n));
  const reach = Math.hypot(head.x, head.y - size * 0.045);
  const at = (t: number): Point => {
    const d = inner + (reach - inner) * t;
    return { x: c + Math.sin(head.angle) * d, y: c - Math.cos(head.angle) * d + t * t * size * 0.045 };
  };
  const me = { x: c + head.x, y: c + head.y };
  const r = head.r;
  const face = HEADS_HAVE_FACES && !lite && r >= FACE_FROM;
  const rim = Math.max(1, r * 0.13);
  const plain = (BLOOM_TRAILS as string) === 'lite';
  const short = lite || plain;
  return (
    <>
      {short ? (
        <>
          <Streak from={at(0.1)} to={at(0.95)} thick={r * 0.36} color={colors.fill} opacity={0.55} />
          <Dot at={at(0.7)} r={r * 0.42} color={colors.fill} opacity={0.9} />
          {plain ? null : <Dot at={at(0.42)} r={r * 0.3} color={colors.fill} opacity={0.9} />}
          {plain ? null : <Dot at={at(0.18)} r={r * 0.2} color={colors.pale} opacity={0.75} />}
        </>
      ) : (
        <>
          <Streak from={at(0)} to={at(0.6)} thick={r * 0.2} color={colors.pale} opacity={0.5} />
          <Streak from={at(0.35)} to={at(0.95)} thick={r * 0.5} color={colors.fill} opacity={0.6} />
          <Dot at={at(0.16)} r={r * 0.16} color={colors.pale} opacity={0.7} />
          <Dot at={at(0.36)} r={r * 0.22} color={colors.pale} opacity={0.8} />
          <Dot at={at(0.56)} r={r * 0.3} color={colors.fill} opacity={0.9} />
          <Dot at={at(0.76)} r={r * 0.4} color={colors.fill} opacity={0.95} />
          {Array.from({ length: 6 }, (_, k) => {
            const b = (k / 6) * 2 * Math.PI + head.angle;
            return <Dot key={k} at={{ x: me.x + Math.sin(b) * r * 1.75, y: me.y - Math.cos(b) * r * 1.75 }} r={r * 0.13} color={colors.pale} />;
          })}
        </>
      )}
      <View testID="bloom-head" style={{ position: 'absolute', left: me.x - r, top: me.y - r, width: 2 * r, height: 2 * r, borderRadius: r, borderWidth: rim, borderColor: colors.pale, backgroundColor: colors.fill, boxShadow: `0 0 0 ${r * 0.45}px ${colors.fill}38` }}>
        {count !== undefined ? <Text style={[styles.count, { color: colors.text, fontSize: r * 1.15, lineHeight: 2 * (r - rim) }]}>{count}</Text> : face ? <Smile size={2 * (r - rim)} blush={colors.blush} /> : <View style={{ position: 'absolute', left: r * 0.36, top: r * 0.3, width: r * 0.5, height: r * 0.5, borderRadius: r * 0.25, backgroundColor: THEME.white, opacity: 0.9 }} />}
      </View>
    </>
  );
}

// The glow at the heart, the specks between the rings, and the gold stars
// round one of her own. They ride with the outer ring.
function Glow({ c, size, dust, mine }: { readonly c: number; readonly size: number; readonly dust: number; readonly mine: boolean }) {
  return (
    <>
      <Dot at={{ x: c, y: c }} r={size * 1.12} color="rgba(255,243,196,0.045)" />
      <Dot at={{ x: c, y: c }} r={size * 0.72} color="rgba(255,243,196,0.05)" />
      {Array.from({ length: dust }, (_, k) => {
        const a = ((k + 0.5) / dust) * 2 * Math.PI;
        const far = size * (k % 2 === 1 ? 1.1 : 0.84);
        return <Dot key={k} at={{ x: c + Math.sin(a) * far, y: c - Math.cos(a) * far + size * 0.03 }} r={Math.max(1.2, size * (k % 2 === 1 ? 0.012 : 0.018))} color={BLOOM_LIGHT} opacity={k % 2 === 1 ? 0.75 : 0.5} />;
      })}
      <Dot at={{ x: c, y: c }} r={size * 0.09} color="rgba(255,243,196,0.35)" />
      <Dot at={{ x: c, y: c }} r={size * 0.05} color={BLOOM_LIGHT} />
      {mine
        ? Array.from({ length: 10 }, (_, k) => {
            const a = ((k + 0.5) / 10) * 2 * Math.PI;
            const px = Math.max(8, size * 0.125);
            return (
              <Text key={k} testID="bloom-star" style={[styles.star, { left: c + Math.sin(a) * size * 1.24 - px, top: c - Math.cos(a) * size * 1.24 - px * 0.6, width: 2 * px, fontSize: px, lineHeight: px * 1.2 }]}>
                ★
              </Text>
            );
          })
        : null}
    </>
  );
}

function MovingRing({ ring, at, gone, children }: { readonly ring: number; readonly at: SharedValue<number>; readonly gone: SharedValue<number> | undefined; readonly children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const p = ringAt(at.get(), ring, gone?.get() ?? 0, reduced);
    return { opacity: p.opacity, transform: [{ translateY: p.y }, { scale: p.scale }] };
  });
  return (
    <Animated.View testID="bloom-ring" style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}

// A counted spark hops: a copy of its head over the ring, one moving View.
function Hop({ head, c, size, tick, count }: { readonly head: BloomHead; readonly c: number; readonly size: number; readonly tick: number; readonly count: number | undefined }) {
  const pop = usePop(tick, 1.3);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${c + head.x}px ${c + head.y}px` }, pop]}>
      <Spark head={{ ...head }} inner={Math.hypot(head.x, head.y)} c={c} size={size} lite count={count} />
    </Animated.View>
  );
}

export interface BloomProps {
  // The rows, top to bottom = outside in; each its number friends, from the
  // line of light outwards.
  readonly rows: BloomRows;
  // The outer radius, px.
  readonly size: number;
  // Where its heart is in the parent (px); without it, the box stands in the layout.
  readonly x?: number;
  readonly y?: number;
  // Light: a shorter tail, no specks round a spark, no smiles.
  // On by itself over twelve sparks.
  readonly lite?: boolean;
  // One she designed: ten gold stars round it.
  readonly mine?: boolean;
  // Open and still, whatever `at` says.
  readonly still?: boolean;
  // Milliseconds since it opened: below 0 clear (mounted, not seen), open at
  // BLOOM_MS. openBloom(at) runs it. Without it the firework is open.
  readonly at?: SharedValue<number>;
  // 0..1 on its way out: it sinks and fades.
  readonly gone?: SharedValue<number>;
  // Numbers said so far, by place in bloomHeads: drawn on the sparks instead
  // of a smile. `hop`: the one just counted (a new `tick` for every tap).
  readonly counts?: ReadonlyMap<number, number>;
  readonly hop?: { readonly head: number; readonly tick: number } | null;
  readonly testID?: string;
}

export function Bloom({ rows, size, x, y, lite, mine = false, still = false, at, gone, counts, hop = null, testID = 'bloom' }: BloomProps) {
  const heads = bloomHeads(rows, size);
  const light = lite ?? heads.length > FULL_HEADS;
  const c = size * REACH;
  const rings = heads.length === 0 ? 0 : heads[heads.length - 1]!.ring + 1;
  const place = x === undefined || y === undefined ? null : ({ position: 'absolute', left: x - c, top: y - c } as const);
  const hopped = hop === null ? undefined : heads[hop.head];
  return (
    <View pointerEvents="none" testID={testID} style={[{ width: 2 * c, height: 2 * c }, place]}>
      {Array.from({ length: rings }, (_, ring) => {
        // Tails start clear of the ring inside.
        const inner = size * (ring < rings - 1 ? 0.3 : 0.12);
        const body = (
          <>
            {ring === 0 ? <Glow c={c} size={size} dust={(BLOOM_TRAILS as string) === 'lite' ? 0 : light ? 14 : 22} mine={mine} /> : null}
            {heads.map((h, i) => (h.ring === ring ? <Spark key={i} head={h} inner={inner} c={c} size={size} lite={light} count={counts?.get(i)} /> : null))}
          </>
        );
        return at === undefined || still ? (
          <View key={ring} style={StyleSheet.absoluteFill}>
            {body}
          </View>
        ) : (
          <MovingRing key={ring} ring={ring} at={at} gone={gone}>
            {body}
          </MovingRing>
        );
      })}
      {hop !== null && hopped !== undefined ? <Hop key={hop.head} head={hopped} c={c} size={size} tick={hop.tick} count={counts?.get(hop.head)} /> : null}
    </View>
  );
}

// The little one: just its dots round the line of light. The task cloud, a
// stop's window on the map, the rounds done in the corner of the sky. `lit`:
// which half is there; the other half's dots are only outlines.
export function Rosette({ rows, size, lit = 'both', dot = size * 0.16, line = true, on = 'night', x, y }: { readonly rows: BloomRows; readonly size: number; readonly lit?: 'left' | 'right' | 'both'; readonly dot?: number; readonly line?: boolean; readonly on?: 'night' | 'cloud'; readonly x?: number; readonly y?: number }) {
  const c = size + dot + 1;
  const rings = ringsOf(rows).length;
  const place = x === undefined || y === undefined ? null : ({ position: 'absolute', left: x - c, top: y - c } as const);
  return (
    <View pointerEvents="none" testID={`rosette-${lit}`} style={[{ width: 2 * c, height: 2 * c }, place]}>
      {line ? <View style={{ position: 'absolute', left: c - 1, top: 0, width: 2, height: 2 * c, borderRadius: 1, backgroundColor: on === 'night' ? BLOOM_LIGHT : '#F2C46B' }} /> : null}
      {bloomHeads(rows, size).map((h, i) => {
        const there = lit === 'both' || (h.x < 0) === (lit === 'left');
        const colors = colorsFor(hueFor(h.n));
        const r = dot * (rings > 2 ? 0.8 : 1);
        // Without the big one's droop: it is a sign here, not a light in the sky.
        return <View key={i} testID={there ? 'rosette-on' : 'rosette-off'} style={[{ position: 'absolute', left: c + h.x - r, top: c + h.y - size * 0.045 - r, width: 2 * r, height: 2 * r, borderRadius: r, borderWidth: 1 }, there ? { backgroundColor: colors.fill, borderColor: on === 'night' ? colors.pale : colors.edge } : { borderStyle: on === 'night' ? 'solid' : 'dashed', borderColor: on === 'night' ? '#B9C5E8' : '#8794B5' }]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  star: { position: 'absolute', textAlign: 'center', color: GOLD },
  count: { textAlign: 'center', fontFamily: FONT.display },
});
