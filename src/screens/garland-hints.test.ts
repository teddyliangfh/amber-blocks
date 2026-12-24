import { CHAPTERS, COPY, garlandRounds } from '../content';
import type { GarlandRound, QuestionSpec } from '../content';
import { GARLAND_SONG, autoHelp, cloudColumns, gapSong, garlandHelp, garlandRightCard, garlandStartCard, garlandWrongCard, nextGap, openingSong, repeatingUnit, songOf, unitSong, wholeSong } from './garland-hints';
import type { Lights, Song } from './garland-hints';

type GarlandSpec = Extract<QuestionSpec, { kind: 'garland' }>;
const specOf = (id: string) => CHAPTERS.flatMap((c) => c.nodes).find((n) => n.id === id)!.spec as GarlandSpec;
const roundsOf = (id: string) => garlandRounds({ nodeId: id, attemptVariant: 0 } as unknown as Parameters<typeof garlandRounds>[0], specOf(id));
const opened = (r: GarlandRound): Lights => r.answer.map((n, i) => (r.gaps.includes(i) ? null : n));
const seats = (s: Song) => s.notes.map((x) => x.seat);
const sung = (s: Song) => s.notes.map((x) => x.n ?? '_').join('');
const next = { key: 'feedback.next', params: {} } as unknown as Parameters<typeof garlandRightCard>[4];

test('the opening stops at the first empty socket, or sings on past a gap and leaves its beat silent', () => {
  const [first] = roundsOf('ch8-n1');
  expect(sung(openingSong('string', first!, opened(first!)))).toBe('13131');
  const [middle] = roundsOf('ch8-n3');
  const song = openingSong('string', middle!, opened(middle!));
  expect(sung(song)).toBe('242_2424');
  // Even all the way: the units are hers to find.
  expect(song.notes.map((x) => x.at)).toEqual(song.notes.map((_, i) => i * 260));
  // The tree's gaps are in the middle, and it goes quicker.
  const tree = roundsOf('ch8-n12')[0]!;
  expect(openingSong('tree', tree, opened(tree)).notes.at(-1)).toEqual({ seat: 14, n: 1, at: 14 * 140 });
});

test('a finished string breathes between units; a wreath runs on into its first two', () => {
  const s = wholeSong('string', 2, [1, 3, 1, 3]);
  expect(s.notes.map((x) => x.at)).toEqual([0, 200, 520, 720]);
  expect(s.length).toBe(920);
  const w = roundsOf('ch8-n6')[2]!;
  expect(seats(wholeSong('wreath', 3, w.answer))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1]);
  expect(songOf([1, 3], 0, [0, 1], GARLAND_SONG.whole).length).toBe(400);
});

test('after a wrong light it sings the two units before the gap, not the whole string', () => {
  const r = roundsOf('ch8-n1')[2]!;
  const s = gapSong('string', 2, opened(r), 5);
  expect(seats(s)).toEqual([0, 1, 2, 3, 4, 5]);
  const later = gapSong('string', 2, [3, 1, 3, 1, 3, 1, 3, null], 7);
  expect(seats(later)).toEqual([2, 3, 4, 5, 6, 7]);
  expect(later.notes.at(-1)!.n).toBeNull();
});

test('help sings one whole unit, then the one with the gap, up to it', () => {
  const missing = roundsOf('ch8-n7')[0]!;
  expect(seats(unitSong('string', 3, opened(missing), 3))).toEqual([0, 1, 2, 3]);
  const second = roundsOf('ch8-n7')[1]!;
  expect(seats(unitSong('string', 3, opened(second), 5))).toEqual([0, 1, 2, 3, 4, 5]);
  // No whole unit before the gap: the first after it.
  expect(seats(unitSong('string', 2, [null, 3, 1, 3], 0))).toEqual([2, 3, 0]);
});

test('three steps: sing along, the ribbons and the unit, the light it is', () => {
  const r = roundsOf('ch8-n5')[0]!;
  const help = (step: 1 | 2 | 3) => garlandHelp('string', r, opened(r), 6, step, false);
  expect(help(1).said.key).toBe('hint.garland.sing.next');
  expect([help(1).ribbons, help(1).hand, help(1).card.tone]).toEqual([false, false, 'start']);
  expect(help(2).said).toEqual({ key: 'hint.garland.unit.3', params: { a: 1, b: 3, c: 3 } });
  expect([help(2).ribbons, help(2).hand]).toEqual([true, false]);
  expect(help(3).said).toEqual({ key: 'hint.garland.hang', params: { n: 1 } });
  expect(help(3).hand).toBe(true);
  const ring = roundsOf('ch8-n6')[0]!;
  expect(garlandHelp('wreath', ring, opened(ring), 7, 1, true).said.key).toBe('hint.garland.sing.missing');
  expect(garlandHelp('wreath', ring, opened(ring), 7, 2, true).said.key).toBe('hint.garland.unit.2');
  expect([1, 2, 3, 4].map(autoHelp)).toEqual([null, 2, 3, 3]);
});

test('the cards say what happened, never "wrong"', () => {
  const r = roundsOf('ch8-n1')[0]!;
  expect(garlandStartCard('string', r)).toEqual({ tone: 'start', title: { key: 'feedback.start', params: {} }, detail: { key: 'prompt.garland.next', params: {} } });
  expect(garlandWrongCard(3).title).toEqual({ key: 'feedback.garland.dark', params: { n: 3 } });
  expect(garlandRightCard('string', false, false, false, next).detail.key).toBe('feedback.garland.next');
  expect(garlandRightCard('wreath', false, true, false, next)).toEqual({ tone: 'success', title: { key: 'feedback.garland.lit', params: {} }, detail: next });
  expect(garlandRightCard('tree', false, true, true, next).detail.key).toBe('hint.garland.star');
  expect(garlandRightCard('tree', false, true, false, next).title.key).toBe('feedback.garland.tree');
  expect(garlandRightCard('string', true, true, false, next).title.key).toBe('feedback.garland.free');
  for (const key of ['feedback.garland.next', 'feedback.garland.dark', 'hint.garland.star']) {
    expect(COPY[key as keyof typeof COPY]).toBeDefined();
  }
});

test('her own string has a unit only when it truly repeats', () => {
  expect(repeatingUnit([1, 3, 1, 3, 1, 3, 1, 3])).toBe(2);
  expect(repeatingUnit([1, 3, 3, 1, 3, 3, 1, 3])).toBe(3);
  expect(repeatingUnit([1, 2, 3, 4, 1, 2, 3, 4])).toBe(4);
  expect(repeatingUnit([2, 2, 2, 2, 2, 2, 2, 2])).toBeNull();
  expect(repeatingUnit([1, 3, 1, 3, 1, 3, 1, 5])).toBeNull();
});

test('the cloud shows the lights round the gap, then the unit; the next socket goes in order and comes round', () => {
  const r = roundsOf('ch8-n1')[0]!;
  expect(cloudColumns('string', r, opened(r), 5)).toEqual([1, 3, 1, null]);
  expect(cloudColumns('string', r, r.answer, null)).toEqual([1, 3]);
  const m = roundsOf('ch8-n3')[0]!;
  expect(cloudColumns('string', m, opened(m), 3)).toEqual([4, 2, null, 2]);
  const tree = roundsOf('ch8-n12')[0]!;
  // Two empty side by side: one "?".
  expect(cloudColumns('tree', tree, opened(tree), 7)).toEqual([3, 1, 3, null].map((n, i) => (i === 3 ? null : tree.answer[4 + i])));
  // A later socket tapped while earlier ones are empty: still one "?", the others just missing.
  expect(cloudColumns('string', r, [1, 3, 1, null, null, null], 5)).toEqual([1, 'empty', 'empty', null]);
  expect(cloudColumns('string', { ...r, unit: [], answer: [] }, [null], 0)).toEqual([1, 2, 3]);
  expect(nextGap([null, 1, null], 0)).toBe(2);
  expect(nextGap([null, 1, 1], 2)).toBe(0);
  expect(nextGap([1, 1])).toBeNull();
});
