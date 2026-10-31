// Public surface of the content module. Everything else in this directory is internal.

export type { ChapterId, CopyKey, NodeId } from './ids';
export { chapterId, nodeId } from './ids';

export type { Chapter, JianpuDegree, MelodyRange, NodeSpec, PictureId, Puzzle, PuzzleDisplay, PuzzleRef, QuestionSpec, ShadowSpec, SignLayout, SignRound, SignRoundSpec, SignSide, SignSideView, TuneId } from './schema';

export { BOSS_ENTRANCE, CHAPTERS, CONTENT_CHANGES, CONTENT_VERSION, COUNT_TO_PASS, ISLAND_SHOWCASE, MUSIC_ISLAND_POSITION, RETIRED_STOPS, SHAPE_ISLAND_GATE, SHAPE_ISLAND_POSITION, SIDE_ISLANDS, findChapter, findNode } from './catalog';

export { materialize, materializeNode } from './generate';
export { validate } from './validate';

export type { Pair } from './steps';
export { benchPair, questionAt, samePair, stepCount } from './steps';

export type { CopyEntry, FormatOptions, Lang } from './copy';
export { COPY, MAX_NUMBER_WORD, copyKey, format, numberWord } from './copy';

export { bodyOf, handlesFor, hueFor } from './material';

export { BENCH_MARGIN, MIN_BENCH, benchFor, fitBench } from './bench';

export { SANDBOX, sandboxMaterial } from './sandbox';

export type { SideShape } from './sign';
export { ALL_SIGNS, SIGN_MAX_ROWS, picturedSides, roundOf, roundOrder, sideOf, sideShape, signBounds, signMaterial } from './sign';

export { digitHue, digitsOf, melodyBounds, melodyMaterial, melodyTitleKey, picturedDigits } from './melody';
export { MELODY_MAX_PHRASE } from './validate';

export type { Challenge, ChallengeKind } from './challenge';
export { CHALLENGE_RULES, CHALLENGE_SHADOW, challengeCap, nextChallenge } from './challenge';
