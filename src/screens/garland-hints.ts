import { copyKey, garlandAsk } from '../content';
import type { GarlandRound, GarlandScene } from '../content';
import type { AnswerFeedback, Line } from './hints';

// Christmas Island's lights (docs/christmas-island-prd.md §3): what a string
// sings and when, what the card says, what each step of help shows. Pure, like
// sign-hints.ts; GarlandPlay plays it.

// The four ways a string sings, ms a light and the breath between two units.
// listen: the opening, even all the way, so the pattern is hers to find.
// teach: help, a breath after every unit.
// whole: a string just finished.
// tree: the big tree, fifteen lights, always quicker (its opening without the breaths).
export const GARLAND_SONG = {
  listen: { step: 260, unitGap: 0 },
  teach: { step: 260, unitGap: 140 },
  whole: { step: 200, unitGap: 120 },
  tree: { step: 140, unitGap: 100 },
} as const;
export type SongTempo = { readonly step: number; readonly unitGap: number };

// Misses at one socket before help comes by itself, without a word (PRD §3.2).
export const AUTO_HELP_AT = { ribbons: 2, hand: 3 } as const;

// n null: the light is missing, its beat goes by in silence.
export interface SongNote {
  readonly seat: number;
  readonly n: number | null;
  readonly at: number;
}
export interface Song {
  readonly notes: ReadonlyArray<SongNote>;
  // Until the last light's own beat is over.
  readonly length: number;
}

export type Lights = ReadonlyArray<number | null>;

// The lights at `seats`, in that order, sung; the breath comes where one unit ends.
export function songOf(lights: Lights, unit: number, seats: ReadonlyArray<number>, tempo: SongTempo): Song {
  let at = 0;
  const notes = seats.map((seat, i): SongNote => {
    const note = { seat, n: lights[seat] ?? null, at };
    const ends = unit > 0 && (seat + 1) % unit === 0 && i < seats.length - 1;
    at += tempo.step + (ends ? tempo.unitGap : 0);
    return note;
  });
  return { notes, length: at };
}

const range = (from: number, to: number): ReadonlyArray<number> => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

// The opening (PRD §3.1 step 1): with every empty socket at the end, up to the
// first; with lights after a gap, the whole string, the gap's beat silent like
// a missing tooth.
export function openingSong(scene: GarlandScene, round: GarlandRound, lights: Lights): Song {
  const tempo = scene === 'tree' ? { ...GARLAND_SONG.tree, unitGap: 0 } : GARLAND_SONG.listen;
  const first = round.gaps[0] ?? round.length;
  const atEnd = round.gaps.every((g, i) => g === round.length - round.gaps.length + i);
  return songOf(lights, round.unit.length, range(0, atEnd ? first : round.length), tempo);
}

// A full string from its first light; a wreath has no end, so it goes on into
// its first two again.
export function wholeSong(scene: GarlandScene, unit: number, lights: Lights): Song {
  const seats = [...range(0, lights.length), ...(scene === 'wreath' ? [0, 1] : [])];
  return songOf(lights, unit, seats, scene === 'tree' ? GARLAND_SONG.tree : GARLAND_SONG.whole);
}

// After a wrong light, or a second ask: the two units before the empty
// socket's own, then up to it, its beat silent. Not from the start.
export function gapSong(scene: GarlandScene, unit: number, lights: Lights, gap: number, units = 2): Song {
  const from = Math.max(0, (Math.floor(gap / unit) - units) * unit);
  return songOf(lights, unit, range(from, gap + 1), scene === 'tree' ? GARLAND_SONG.tree : GARLAND_SONG.teach);
}

// Help's first step: everything again, a breath after every unit.
export function teachSong(scene: GarlandScene, round: GarlandRound, lights: Lights, gap: number): Song {
  const atEnd = garlandAsk('string', round) === 'next';
  return songOf(lights, round.unit.length, range(0, atEnd ? gap + 1 : round.length), scene === 'tree' ? GARLAND_SONG.tree : GARLAND_SONG.teach);
}

// Help's second step: one whole unit, then at once the empty socket's own, up
// to it. The whole one is the last before it, or, with none before, the first after.
export function unitSong(scene: GarlandScene, unit: number, lights: Lights, gap: number): Song {
  const mine = Math.floor(gap / unit);
  const whole = (k: number) => k >= 0 && (k + 1) * unit <= lights.length && range(k * unit, (k + 1) * unit).every((i) => lights[i] !== null);
  const before = [...range(0, mine)].reverse().find(whole);
  const k = before ?? range(mine + 1, Math.ceil(lights.length / unit)).find(whole);
  const seats = [...(k === undefined ? [] : range(k * unit, (k + 1) * unit)), ...range(mine * unit, gap + 1)];
  return songOf(lights, unit, seats, scene === 'tree' ? GARLAND_SONG.tree : GARLAND_SONG.teach);
}

// The unit her own string repeats, if it truly does (PRD §3.4): 2 to 4 lights,
// at least twice over, every light to the end agreeing, and not all the same.
export function repeatingUnit(bulbs: ReadonlyArray<number>): number | null {
  if (new Set(bulbs).size < 2) {
    return null;
  }
  return [2, 3, 4].find((p) => 2 * p <= bulbs.length && bulbs.every((n, i) => n === bulbs[i % p])) ?? null;
}

const line = (key: string, params: Readonly<Record<string, number>> = {}): Line => ({ key: copyKey(key), params });

// What a round asks (the cloud says it when tapped).
export function garlandTask(scene: GarlandScene, round: GarlandRound): Line {
  return line(`prompt.garland.${garlandAsk(scene, round)}`);
}

export function garlandStartCard(scene: GarlandScene, round: GarlandRound): AnswerFeedback {
  return { tone: 'start', title: line('feedback.start'), detail: garlandTask(scene, round) };
}

// A light that did not come on: what happened, never "wrong".
export function garlandWrongCard(n: number): AnswerFeedback {
  return { tone: 'adjust', title: line('feedback.garland.dark', { n }), detail: line('hint.garland.listen') };
}

// A full string. The middle rounds say there is another; the last says the way
// on, or, on the big tree, that the star is still to go up.
export function garlandRightCard(scene: GarlandScene, free: boolean, last: boolean, starWaits: boolean, next: Line): AnswerFeedback {
  const title = line(!last ? 'feedback.garland.lit' : free ? 'feedback.garland.free' : scene === 'tree' ? 'feedback.garland.tree' : 'feedback.garland.lit');
  return { tone: 'success', title, detail: !last ? line('feedback.garland.next') : starWaits ? line('hint.garland.star') : next };
}

export type HelpStep = 1 | 2 | 3;

export interface GarlandHelp {
  readonly card: AnswerFeedback;
  // Said when she asks; help that comes by itself only shows and sings.
  readonly said: Line;
  readonly song: Song;
  // Every unit's ribbon, a notch at the empty sockets.
  readonly ribbons: boolean;
  // The right light hops in the box and the hand carries it over.
  readonly hand: boolean;
}

// The three steps of help (PRD §3.2) for the socket that is up. 1: everything
// sung again, a breath after every unit. 2: the ribbons, and one whole unit
// then the one with the gap. 3: the light it is. Asked again after 3, 3 again.
export function garlandHelp(scene: GarlandScene, round: GarlandRound, lights: Lights, gap: number, step: HelpStep, wrongBefore: boolean): GarlandHelp {
  const task = garlandTask(scene, round);
  const u = round.unit.length;
  if (step === 1) {
    const said = line(`hint.garland.sing.${garlandAsk(scene, round) === 'next' ? 'next' : 'missing'}`);
    return { card: { tone: wrongBefore ? 'adjust' : 'start', title: said, detail: task }, said, song: teachSong(scene, round, lights, gap), ribbons: false, hand: false };
  }
  if (step === 2) {
    const [a = 1, b = 1, c = 1] = round.unit;
    const said = u === 3 ? line('hint.garland.unit.3', { a, b, c }) : line('hint.garland.unit.2', { a, b });
    return { card: { tone: 'adjust', title: said, detail: task }, said, song: unitSong(scene, u, lights, gap), ribbons: true, hand: false };
  }
  const said = line('hint.garland.hang', { n: round.answer[gap]! });
  return { card: { tone: 'adjust', title: said, detail: task }, said, song: unitSong(scene, u, lights, gap), ribbons: true, hand: true };
}

// The help a miss brings by itself, after this many at one socket.
export function autoHelp(misses: number): HelpStep | null {
  return misses >= AUTO_HELP_AT.hand ? 3 : misses >= AUTO_HELP_AT.ribbons ? 2 : null;
}

// A column on the cloud: a light, null for the one to find (a dashed "?"), or
// 'empty' for another one still missing (dashed, no "?": she is asked for one).
export type CloudColumn = number | 'empty' | null;

// The little columns on the cloud: the lights
// round the socket that is up; a full string's one unit; on the free stop a
// few lights, whatever she hangs.
export function cloudColumns(scene: GarlandScene, round: GarlandRound, lights: Lights, gap: number | null): ReadonlyArray<CloudColumn> {
  if (round.unit.length === 0) {
    return [1, 2, 3];
  }
  if (gap === null) {
    return round.unit;
  }
  // One "?" only: what comes after shows when a light hangs there.
  const after = garlandAsk(scene, round) === 'next' || (lights[gap + 1] ?? null) === null ? 0 : 1;
  const from = Math.max(0, gap - (after === 0 ? 3 : 2));
  return range(from, Math.min(lights.length, gap + 1 + after)).map((i) => (i === gap ? null : (lights[i] ?? 'empty')));
}

// Which socket is up after one is filled: the next empty one, in order; round
// again to the first when only earlier ones are left.
export function nextGap(lights: Lights, after = -1): number | null {
  const empty = lights.flatMap((l, i) => (l === null ? [i] : []));
  return empty.find((i) => i > after) ?? empty[0] ?? null;
}
