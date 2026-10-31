import { copyKey } from '../copy';
import { chapterId, nodeId } from '../ids';
import type { Chapter, JianpuDegree, MelodyRange, NodeSpec, TuneId } from '../schema';

// Music Island (Phase 25a, docs/music-island-prd.md v0.2 §5): one piano, the
// same eight white keys (C4 – C5) on every stop; the difficulty is in the
// knobs (PRD §4.2): which digits the tune uses (`range`), whether the key to
// press lights by itself (`cue: 'glow'`, the stops that bring in a note), how
// long a phrase is, how many phrases. From one note to three (★4 Hot Cross
// Buns: the first song, the keys no longer light), five notes and the scale
// (★8 Mary: seven to a phrase), 6 and skips (★12 Twinkle, all six phrases:
// BOSS_TUNE_LENGTH 'full'), 7 and high do, and Do-Re-Mi phrase by phrase up
// to ★17, all eight phrases, 56 notes, saved phrase by phrase. Digits: 1 – 7
// are do … ti, 8 is high do (1̇). Every tune is in C major, white keys only,
// no low notes. Stops, phrases and order are defaults for Ted (PRD §11 #18).

// The whole of Do-Re-Mi (PRD §5): each phrase starts on the note it names,
// Doe = 1 … Tea = 7, back to Do = 1̇.
const DO_RE_MI: ReadonlyArray<ReadonlyArray<JianpuDegree>> = [
  [1, 2, 3, 1, 3, 1, 3],
  [2, 3, 4, 4, 3, 2, 4],
  [3, 4, 5, 3, 5, 3, 5],
  [4, 5, 6, 6, 5, 4, 6],
  [5, 1, 2, 3, 4, 5, 6],
  [6, 2, 3, 4, 5, 6, 7],
  [7, 3, 4, 5, 6, 7, 8],
  [8, 7, 6, 4, 7, 5, 8],
];

// Saved phrase by phrase when the child leaves (PRD §11 #7: ★12, n15, n16, ★17).
const RESUME = { resume: true } as const;

// ★12, Twinkle (PRD §11 #8): 'full', all six phrases (42 notes, saved phrase
// by phrase); 'half', its first two (14 notes, nothing to save). Changing it
// changes what the stop deals: bump CONTENT_VERSION and list ch7-n12.
export const BOSS_TUNE_LENGTH: 'full' | 'half' = 'full';

const TWINKLE: ReadonlyArray<ReadonlyArray<JianpuDegree>> = [
  [1, 1, 5, 5, 6, 6, 5],
  [4, 4, 3, 3, 2, 2, 1],
  [5, 5, 4, 4, 3, 3, 2],
  [5, 5, 4, 4, 3, 3, 2],
  [1, 1, 5, 5, 6, 6, 5],
  [4, 4, 3, 3, 2, 2, 1],
];

function stop(
  n: number,
  role: NodeSpec['role'],
  range: MelodyRange,
  cue: 'glow' | 'digit',
  phrases: ReadonlyArray<ReadonlyArray<JianpuDegree>>,
  extra: { readonly tune?: TuneId; readonly resume?: true } = {},
): NodeSpec {
  return { id: nodeId(`ch7-n${n}`), role, spec: { kind: 'melody', range, cue, phrases, ...extra } };
}

export const CHAPTER_7: Chapter = {
  id: chapterId('ch7'),
  title: copyKey('chapter.ch7.title'),
  nodes: [
    // One note a phrase: listen, the key lights, press it.
    stop(1, 'normal', 3, 'glow', [[1], [2], [3], [1], [3], [2]]),
    // Two to a phrase, left to right.
    stop(2, 'normal', 3, 'glow', [[1, 2], [2, 3], [3, 2], [1, 3], [3, 1]]),
    // Three to a phrase.
    stop(3, 'normal', 3, 'glow', [[3, 2, 1], [1, 2, 3], [2, 3, 2], [3, 2, 1]]),
    // ★ The first song; the keys no longer light by themselves; the whole tune played back.
    stop(4, 'boss', 3, 'digit', [[3, 2, 1], [3, 2, 1], [1, 1, 1, 1, 2, 2, 2, 2], [3, 2, 1]], { tune: 'hotcrossbuns' }),
    // 4 and 5 (two new notes on one stop: the pedagogy's one exception, PRD review #14).
    stop(5, 'normal', 5, 'glow', [[4], [5], [4, 5], [5, 4], [3, 4, 5]]),
    // The scale is the sound of counting.
    stop(6, 'normal', 5, 'digit', [[1, 2, 3, 4, 5], [5, 4, 3, 2, 1]]),
    // Skipping a key.
    stop(7, 'normal', 5, 'digit', [[1, 3, 5], [5, 3, 1], [1, 3], [3, 5], [5, 1], [1, 5]]),
    // ★ The second song, seven to a phrase.
    stop(8, 'boss', 5, 'digit', [[3, 2, 1, 2, 3, 3, 3], [2, 2, 2, 3, 5, 5], [3, 2, 1, 2, 3, 3, 3, 3], [2, 2, 3, 2, 1]], { tune: 'mary' }),
    // Do-Re-Mi's first two phrases.
    stop(9, 'normal', 4, 'digit', DO_RE_MI.slice(0, 2)),
    // 6, and Do-Re-Mi's third and fourth phrases.
    stop(10, 'normal', 6, 'glow', [[6], [5, 6], [6, 5], DO_RE_MI[2]!, DO_RE_MI[3]!]),
    // The third song, many skips.
    stop(11, 'normal', 5, 'digit', [[5, 3, 5, 3, 5, 3, 1], [2, 4, 3, 2, 5], [5, 3, 5, 3, 5, 3, 1], [2, 4, 3, 2, 1]], { tune: 'painter' }),
    // ★ The whole of Twinkle, six phrases (BOSS_TUNE_LENGTH 'full').
    BOSS_TUNE_LENGTH === 'full' ? stop(12, 'boss', 6, 'digit', TWINKLE, { tune: 'twinkle', ...RESUME }) : stop(12, 'boss', 6, 'digit', TWINKLE.slice(0, 2), { tune: 'twinkle' }),
    // 7, and Do-Re-Mi's sixth phrase.
    stop(13, 'normal', 7, 'glow', [[7], [6, 7], [7, 6], [5, 6, 7], DO_RE_MI[5]!]),
    // High do, the dot above its head for the first time, so the keys light
    // (PRD review #14); eight to a phrase; Do-Re-Mi's seventh phrase.
    stop(14, 'normal', 8, 'glow', [[1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1], DO_RE_MI[6]!]),
    // Do-Re-Mi's first four phrases in a row.
    stop(15, 'normal', 6, 'digit', DO_RE_MI.slice(0, 4), RESUME),
    // Its last four: every one of the eight keys, the leap from 5 down to 1.
    stop(16, 'normal', 8, 'digit', DO_RE_MI.slice(4), RESUME),
    // ★ The whole song, 56 notes, saved phrase by phrase.
    stop(17, 'boss', 8, 'digit', DO_RE_MI, { tune: 'doremi', ...RESUME }),
  ],
};
