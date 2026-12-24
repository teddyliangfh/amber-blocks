// Public surface of the content module. Everything else in this directory is internal.

export type { ChapterId, CopyKey, NodeId } from './ids';
export { chapterId, nodeId } from './ids';

export type { Chapter, FireworkRoundSpec, GarlandRound, GarlandRoundSpec, GarlandScene, JianpuDegree, MelodyInstrument, MelodyRange, NodeSpec, PictureId, Puzzle, PuzzleDisplay, PuzzleRef, QuestionSpec, ShadowSpec, SignLayout, SignRound, SignRoundSpec, SignSide, SignSideView, TuneId } from './schema';

export { BOSS_ENTRANCE, CHAPTERS, CHRISTMAS_ISLAND_POSITION, CONTENT_CHANGES, CONTENT_VERSION, COUNT_TO_PASS, HOLIDAY_ISLANDS, ISLAND_SHOWCASE, MUSIC_ISLAND_POSITION, NEW_YEAR_ISLAND_POSITION, RETIRED_STOPS, ROAD_CHAPTERS, SHAPE_ISLAND_GATE, SHAPE_ISLAND_POSITION, SIDE_ISLANDS, findChapter, findNode } from './catalog';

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

export type { PicturedBulb } from './garland';
export {
  GARLAND_MAX,
  GARLAND_TOP,
  GARLAND_TREE_ROWS,
  garlandAsk,
  garlandBounds,
  garlandCells,
  garlandMaterial,
  garlandRounds,
  garlandTitleKey,
  garlandWork,
  picturedGarland,
  wholeUnits,
} from './garland';

export type { Drop, DropResult, NextMove, PicturedFirework, RoundState } from './firework';
export {
  FIREWORK_FREE,
  FIREWORK_MAX,
  VARIANT_FLIPS,
  dropBar,
  fireworkBounds,
  fireworkFullRows,
  fireworkMaterial,
  fireworkTitleKey,
  fireworkWork,
  nextMove,
  picturedFirework,
  startOf,
  stuckStates,
} from './firework';

export type { Challenge, ChallengeKind } from './challenge';
export { CHALLENGE_RULES, CHALLENGE_SHADOW, challengeCap, nextChallenge } from './challenge';
