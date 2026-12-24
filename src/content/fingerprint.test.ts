import { CHAPTERS, CONTENT_CHANGES, CONTENT_VERSION } from './catalog';
import { materialize } from './generate';
import { fnv1a } from './rng';
import type { Puzzle } from './schema';

// What every stop deals, hashed, for the running content version. Saved work is
// only valid against the exact material it was made from, so changing what a
// stop deals (sizes, order, colours, ids, the question) without bumping
// CONTENT_VERSION silently breaks old saves (2026-10-14 review: 10 / 12 / 17
// changed under version 1). When this fails on purpose: bump CONTENT_VERSION,
// list the changed stops in CONTENT_CHANGES, then update the table below.

// Version 2's material is byte-identical to what the build before the bump
// dealt under version 1 (checked 2026-10-14), so saves from that build keep all
// their work; only saves from before the decoys lose work on 10 / 12 / 17.
// Version 3 (2026-10-15) changed only the mats (fitted per stop): every unit,
// colour, slot and partner is as version 2 dealt it, and 8 and 17 are unchanged.
// Version 4 (2026-10-15) changed only 5, 6, 8 and 9 (the reordered middle leg).
// Version 5 (2026-10-16) changed only 5 (five singles beside the 3, not four).
// Version 6 (2026-10-16, Phase 19) changed only Join Island 5–7 (a partner on
// the mat from the start) and added ch2-n8 (7 made two ways); every other stop,
// Number Island and Join Island 1–4 included, is byte-identical to version 5.
// Version 7 (2026-10-18, Phase 21) added Join Island n9 – n12 between the old
// stops; all twenty stops before are byte-identical to version 6.
// Version 8 (2026-10-19, Phase 22) added Take-away Island (ch3-n1 – n8) after
// Join Island; all twenty-four stops before are byte-identical to version 7.
// Version 9 (2026-10-23, Phase 23a) added six picture stops (ch1-n13 – n17,
// ch2-n13) between the old ones; all thirty-two stops before are
// byte-identical to version 8.
// Version 10 (2026-10-23, Phase 23b) added Shape Island (ch5-n1 – n8) after
// Number Island; all thirty-eight stops before are byte-identical to version 9.
// Version 11 (2026-10-23, Phase 23c) added Compare Island (ch4-n1 – n8) after
// Take-away Island; all forty-six stops before are byte-identical to version 10.
// Version 12 (2026-10-27, Phase 23d) retired ch4 and added the redone Compare
// Island (ch6-n1 – n10); the forty-six other stops are byte-identical to version 11.
// Version 13 (2026-11-01, Phase 25a) added Music Island (ch7-n1 – n17) after
// Shape Island; all fifty-six stops before are byte-identical to version 12.
// Version 14 (2026-12-25) added Christmas Island (ch8-n1 – n12) at the end of
// the map; all seventy-three stops before are byte-identical to version 13 (a
// tune's instrument and beats are only on ch8-n4).
// Version 15 (2026-12-25) added Fireworks Island (ch9-n1 – n9) after it; all
// eighty-five stops before are byte-identical to version 14.
const FINGERPRINT_VERSION = 15;
const FINGERPRINTS: Readonly<Record<string, string>> = {
  'ch1-n1': 'df3b63c2',
  'ch1-n2': '795c9b41',
  'ch1-n3': '78183bce',
  'ch1-n4': '2c830f23',
  'ch1-n5': 'e33c688f',
  'ch1-n6': '01c397fa',
  'ch1-n7': '4caf24b4',
  'ch1-n8': '580b1bb9',
  'ch1-n9': '51186367',
  'ch1-n10': '29e4ff0f',
  'ch1-n11': 'acadc268',
  'ch1-n12': 'a5b67418',
  'ch1-n13': '7698ef0f',
  'ch1-n14': '631429b3',
  'ch1-n15': '98d0336a',
  'ch1-n16': 'd05ee624',
  'ch1-n17': 'd06c3df8',
  'ch2-n1': '3dfffa88',
  'ch2-n2': 'deab7bca',
  'ch2-n3': 'fbd94da1',
  'ch2-n4': 'c9dd5ad8',
  'ch2-n5': '1ddcbdea',
  'ch2-n6': '0d3f2cd6',
  'ch2-n7': 'dfc97337',
  'ch2-n8': '681b29c8',
  'ch2-n9': '86c69617',
  'ch2-n10': '3ec25ced',
  'ch2-n11': '808c3608',
  'ch2-n12': '53dc5454',
  'ch2-n13': 'e82d4a05',
  'ch3-n1': '81eccc44',
  'ch3-n2': '8d97d408',
  'ch3-n3': '46e7ebb8',
  'ch3-n4': 'b6b0991c',
  'ch3-n5': 'fc7dae1d',
  'ch3-n6': '2e58cc53',
  'ch3-n7': '93f43e80',
  'ch3-n8': 'f87bbf98',
  'ch5-n1': '03c789ca',
  'ch5-n2': '4bc53515',
  'ch5-n3': '4e866202',
  'ch5-n4': 'adb13c09',
  'ch5-n5': 'edeb0d66',
  'ch5-n6': 'ba1e51ce',
  'ch5-n7': '871ee45c',
  'ch5-n8': 'c92ed705',
  'ch6-n1': '64299c9c',
  'ch6-n2': 'a2f5a22a',
  'ch6-n3': '4b759c95',
  'ch6-n4': 'a469d944',
  'ch6-n5': '5ace37e2',
  'ch6-n6': '12564009',
  'ch6-n7': '3da1c394',
  'ch6-n8': '22f7d5fe',
  'ch6-n9': '2adbe526',
  'ch6-n10': 'bb2c3987',
  'ch7-n1': 'bf033c05',
  'ch7-n2': 'fcbba17f',
  'ch7-n3': 'a6a0fad8',
  'ch7-n4': 'b3c4e34a',
  'ch7-n5': '45b5e5de',
  'ch7-n6': 'd3ee3732',
  'ch7-n7': 'cb0ada0f',
  'ch7-n8': '59c5947a',
  'ch7-n9': '2f9ff035',
  'ch7-n10': '6689857b',
  'ch7-n11': '26bc5660',
  'ch7-n12': 'ab3599e1',
  'ch7-n13': 'e4370f24',
  'ch7-n14': 'c46e2fa4',
  'ch7-n15': '02b8ce26',
  'ch7-n16': '0f0ae2d1',
  'ch7-n17': '7a9d6ba2',
  'ch8-n1': '8cea077d',
  'ch8-n2': '2fd0fb2a',
  'ch8-n3': 'f33a4a2d',
  'ch8-n4': 'd9f5cebe',
  'ch8-n5': 'bfd4248c',
  'ch8-n6': 'a246dc57',
  'ch8-n7': '48936d5f',
  'ch8-n8': '2b2ddd64',
  'ch8-n9': '5125d570',
  'ch8-n10': 'aafbd539',
  'ch8-n11': 'd2905135',
  'ch8-n12': '9040c226',
  'ch9-n1': '579faf8b',
  'ch9-n2': '0f20ffec',
  'ch9-n3': '2bbd4f5c',
  'ch9-n4': '9e40af50',
  'ch9-n5': '998c8651',
  'ch9-n6': 'ece174b8',
  'ch9-n7': '535a6d73',
  'ch9-n8': '849f23f6',
  'ch9-n9': 'a7e3e102',
};

const REFS = [1, 7, 4242].flatMap((seed) => [0, 1, 2].map((attemptVariant) => ({ seed, attemptVariant })));

function describePuzzle(p: Puzzle): string {
  const s = p.initial;
  return JSON.stringify([
    p.question,
    s.bounds,
    [...s.units.values()].map((u) => [u.id, u.hue]),
    s.tray.map((t) => t.unitId),
    [...s.home.entries()],
    [...s.groups.values()].map((g) => [g.id, g.unitIds, g.shape]),
    p.display,
    p.prompt,
    // Only stops asked in steps carry them, so every other fingerprint is unchanged.
    ...(p.steps === undefined ? [] : [p.steps]),
    // Likewise a sum asked several ways, and a partner that starts on the mat
    // (where it sits is part of what the stop deals) (Phase 19).
    ...(p.ways === undefined ? [] : [p.ways]),
    ...(p.given === undefined ? [] : [p.given, [...s.bench.entries()]]),
    // And partners on the mat to send back (Phase 21).
    ...(p.onMat === undefined ? [] : [p.onMat, [...s.bench.entries()]]),
    // And a take-away's start and take, and a split's / take-away's blocks on the mat (Phase 22).
    ...(p.takeAway === undefined ? [] : [p.takeAway]),
    ...(p.onMat === undefined && s.bench.size > 0 && p.given === undefined ? [[...s.bench.entries()]] : []),
    // And a Shape Island picture and its shadow (Phase 23b).
    ...(p.picture === undefined && p.shadow === undefined ? [] : [p.picture, p.shadow]),
    // And a Compare Island stop's rounds, in this visit's order, and its signs (Phase 23d).
    ...(p.sign === undefined ? [] : [p.sign]),
    // And a Music Island tune (Phase 25a, review #9): its material is only the
    // digits it uses (n6 and n7 deal the same row), so the phrases are hashed too.
    ...(p.melody === undefined ? [] : [p.melody]),
    // And a Christmas Island string's rounds with this visit's numbers (2026-12-25).
    ...(p.garland === undefined ? [] : [p.garland]),
    // And a firework's rounds, and the half this visit lights (2026-12-25).
    ...(p.firework === undefined ? [] : [p.firework]),
  ]);
}

function fingerprint(chapterId: Puzzle['ref']['chapterId'], nodeId: Puzzle['ref']['nodeId']): string {
  const all = REFS.map((r) => describePuzzle(materialize({ contentVersion: CONTENT_VERSION, chapterId, nodeId, ...r }))).join('\n');
  return fnv1a(all).toString(16).padStart(8, '0');
}

describe('content fingerprints', () => {
  const nodes = CHAPTERS.flatMap((c) => c.nodes.map((n) => ({ chapterId: c.id, nodeId: n.id })));

  test('the table is for the running content version, and every version step lists its changes', () => {
    expect(FINGERPRINT_VERSION).toBe(CONTENT_VERSION);
    const known = new Set(nodes.map((n) => n.nodeId as string));
    for (let v = 2; v <= CONTENT_VERSION; v += 1) {
      expect(CONTENT_CHANGES[v]).toBeDefined();
      for (const id of CONTENT_CHANGES[v] ?? []) {
        expect(known.has(id)).toBe(true);
      }
    }
  });

  test.each(nodes.map((n) => [n.nodeId as string, n] as const))('%s deals the material this content version was published with', (id, n) => {
    if (process.env['PRINT_FINGERPRINTS'] === '1') {
      console.log(`FP '${id}': '${fingerprint(n.chapterId, n.nodeId)}',`);
    }
    expect(`${id} ${fingerprint(n.chapterId, n.nodeId)}`).toBe(`${id} ${FINGERPRINTS[id]}`);
  });
});
