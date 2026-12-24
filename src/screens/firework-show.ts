import { CONTENT_VERSION, fireworkFullRows, nodeId, picturedFirework } from '../content';
import type { Chapter, NodeId } from '../content';
import type { BenchState } from '../core';
import { AULD_BEAT_MS } from './auld';

// The end of New Year's Eve (its PRD §3.6): which fireworks go up, when and
// where. Pure, so the safety rule can be proved by a test: never more than two
// new ones in any second (§3.7), and none of the show's off the screen.

// A firework as it is shown: each row the bars from the line of light outwards.
export interface Shell {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  // Designed by the child (from the album), not the stop's own.
  readonly mine: boolean;
}

// A new firework, the show's or a tap's, at least this long after the last
// one. Three in a second is what flashing-light guidance starts to warn about:
// this may only grow.
export const ONSET_GAP_MS = 700;
// No more than this many in the sky; one more sends the oldest away.
export const SKY_MAX = 3;

interface Cue {
  readonly beat: number;
  readonly stop: NodeId;
  // Which of the stop's rounds; hers have none.
  readonly round: number | null;
  // Its heart, as shares of the width and of the sky; its radius over `base`.
  readonly x: number;
  readonly y: number;
  readonly r: number;
  // On an upright phone, where its heart is instead.
  readonly tall?: { readonly x: number; readonly y: number };
}

const cue = (beat: number, stop: string, round: number | null, x: number, y: number, r: number, tall?: Cue['tall']): Cue => ({ beat, stop: nodeId(stop), round, x, y, r, ...(tall === undefined ? {} : { tall }) });

// The island over again, one to a bar of the tune, hers in the middle and last.
// The last three stay up with "Happy New Year!": an upright phone has it above
// them (the drawing 4-finale), one on its side has it at the left.
const CUES: ReadonlyArray<Cue> = [
  cue(1, 'ch9-n1', 2, 0.28, 0.3, 0.165),
  cue(5, 'ch9-n2', 2, 0.72, 0.24, 0.176),
  cue(9, 'ch9-n3', null, 0.5, 0.36, 0.28),
  cue(13, 'ch9-n4', 1, 0.24, 0.22, 0.176),
  cue(17, 'ch9-n6', 2, 0.76, 0.3, 0.176),
  cue(21, 'ch9-n9', 0, 0.38, 0.24, 0.187, { x: 0.22, y: 0.37 }),
  cue(25, 'ch9-n9', 1, 0.68, 0.2, 0.176, { x: 0.79, y: 0.31 }),
  cue(29, 'ch9-n7', null, 0.5, 0.44, 0.35, { x: 0.5, y: 0.57 }),
];

// Her two in the show, small one first: what a tap on the sky sends up in turn.
export const HERS: ReadonlyArray<number> = CUES.flatMap((c, i) => (c.round === null ? [i] : []));

// The eight fireworks. Hers come from the album, as she last lit them; a stop
// a parent skipped has none there, and its bars in reading order stand in
// (`mine` false: nothing then says she made it).
export function showOf(album: ReadonlyMap<NodeId, BenchState>, chapter: Chapter): ReadonlyArray<Shell> {
  return CUES.map(({ stop, round }) => {
    const spec = chapter.nodes.find((n) => n.id === stop)?.spec;
    if (spec?.kind !== 'firework') {
      throw new Error(`content ${CONTENT_VERSION}: the show wants a firework at ${stop}`);
    }
    if (round !== null) {
      return { rows: spec.rounds[round]!.rows.map((n) => [n]), mine: false };
    }
    const kept = album.get(stop);
    const hers = kept === undefined ? null : (picturedFirework(kept)?.rows.filter((bars) => bars.length > 0) ?? null);
    if (hers !== null && hers.length > 0) {
      return { rows: hers, mine: true };
    }
    const tray = spec.rounds[0]!.tray;
    return { rows: fireworkFullRows(tray).map((bars) => bars.map((bar) => tray[bar]!)), mine: false };
  });
}

export interface Win {
  readonly width: number;
  readonly height: number;
}

// The water's edge once the bridge is up close.
export function showWaterline({ height }: Win): number {
  return Math.round(height - Math.max(100, 0.2 * height));
}

// What the fireworks' sizes are shares of.
function base(win: Win): number {
  return Math.min(win.width, 0.85 * showWaterline(win));
}

export interface Shot {
  // From the start of the tune.
  readonly atMs: number;
  // Its place in the show (showOf).
  readonly shell: number;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export function program(win: Win): ReadonlyArray<Shot> {
  const sky = showWaterline(win);
  return CUES.map((c, shell) => {
    const { x, y } = win.height > win.width ? (c.tall ?? c) : c;
    return { atMs: c.beat * AULD_BEAT_MS, shell, x: Math.round(x * win.width), y: Math.round(y * sky), r: Math.round(c.r * base(win)) };
  });
}

// When each goes up, whatever the window: turning the phone does not start the show again.
export const SHOT_TIMES: ReadonlyArray<number> = CUES.map((c) => c.beat * AULD_BEAT_MS);

// With reduced motion the end is one still picture (PRD §3.7): a small one
// either side, then her big one, each only fading in, and as far apart as any
// others, where the show's last three are.
const STILL_SHELLS = [3, 6, 7] as const;
export const STILL_TIMES: ReadonlyArray<number> = STILL_SHELLS.map((_, i) => i * ONSET_GAP_MS);

export function stillProgram(win: Win): ReadonlyArray<Shot> {
  const last = program(win).slice(-STILL_SHELLS.length);
  return STILL_SHELLS.map((shell, i) => ({ ...last[i]!, shell, atMs: STILL_TIMES[i]! }));
}

// Where a tap's firework opens: under her finger, but whole.
export function tapShot(win: Win, at: { readonly x: number; readonly y: number }): { readonly x: number; readonly y: number; readonly r: number } {
  const r = Math.round(0.2 * base(win));
  const within = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
  return { x: within(at.x, r, win.width - r), y: within(at.y, r, showWaterline(win) - r), r };
}

// Whether one of hers may go up now: far enough from the last one and from the
// show's next (null: none to come).
export function mayLaunch(nowMs: number, lastMs: number, nextShotMs: number | null): boolean {
  return nowMs - lastMs >= ONSET_GAP_MS && (nextShotMs === null || nextShotMs - nowMs >= ONSET_GAP_MS);
}

// One in the sky, as the queue sees it.
export interface InSky {
  readonly id: number;
  // The show's last one stays to the end, with its line.
  readonly stays: boolean;
}

// The ones that must go so that one more leaves SKY_MAX: the oldest first.
export function makeRoom(sky: ReadonlyArray<InSky>): ReadonlyArray<number> {
  const over = sky.length + 1 - SKY_MAX;
  return over <= 0 ? [] : sky.filter((s) => !s.stays).slice(0, over).map((s) => s.id);
}

// ---------- the countdown ----------

// Ten taps, a lamp each (PRD §9; 5 would want five lamps on the bridge).
export const COUNTDOWN_FROM = 10;
// One tap a lamp: two fingers on the button do not swallow a number.
export const COUNT_GAP_MS = 350;
// The bell under each number, do do re re mi … high do: up, as the lamps go up the arch.
export const COUNT_BELLS = [1, 1, 2, 2, 3, 4, 5, 6, 7, 8] as const;
