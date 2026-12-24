import { View } from 'react-native';

import type { BenchState, Cell } from '../core';
import { THEME } from './palette';

// The little reindeer (Christmas Island, PRD §5): once it is right, its strips
// stop being number characters and turn into one animal. Two eyes on the face
// row and a glint on the red nose, no faces on the strips. The eyes sit where
// a face would, one inside the row's first block and one inside its last, so
// each is drawn by the piece it is on and hops along with it.
// Everything in cells.
const EYE = { left: 0.75, right: 2.25, top: 0.25, width: 0.22, height: 0.32 };
const EYE_SHINE = 0.08;
// Round, below the plastic's own streak of light (at 0.1 – 0.2): beside it the
// two run into one smear.
const NOSE_SHINE = { left: 0.22, top: 0.3, size: 0.2 };

// Two antlers, a face row, a nose: the cells of REINDEER_6 from its corner.
const BODY: ReadonlyArray<Cell> = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
  { x: 2, y: 1 },
  { x: 1, y: 2 },
];

// Where the reindeer's corner is on the mat; null when the blocks there are not
// one. Read from the cells, not from the strips: a face made of a 2 and a 1 is
// as right as a 3, and it gets its eyes too.
export function reindeerAt(work: BenchState): Cell | null {
  const cells = [...work.bench.values()];
  if (cells.length !== BODY.length) {
    return null;
  }
  const at = { x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)) };
  return BODY.every((b) => cells.some((c) => c.x === at.x + b.x && c.y === at.y + b.y)) ? at : null;
}

// Its eyes and the glint, over the blocks. `x`, `y`: where the mat's first cell
// is drawn (as PictureSign). `only`: just what sits on these cells of the mat,
// for a piece that draws its own part.
export function PictureReindeer({ work, cell, x, y, only }: { readonly work: BenchState; readonly cell: number; readonly x: number; readonly y: number; readonly only?: ReadonlyArray<Cell> }) {
  const at = reindeerAt(work);
  if (at === null) {
    return null;
  }
  const on = (dx: number, dy: number) => only === undefined || only.some((c) => c.x === at.x + dx && c.y === at.y + dy);
  const left = x + at.x * cell;
  const top = y + at.y * cell;
  const shine = Math.max(1.5, EYE_SHINE * cell);
  const eye = (centre: number) => (
    <View
      pointerEvents="none"
      testID="reindeer-eye"
      style={{ position: 'absolute', left: left + (centre - EYE.width / 2) * cell, top: top + (1 + EYE.top) * cell, width: EYE.width * cell, height: EYE.height * cell, borderRadius: (EYE.width * cell) / 2, backgroundColor: THEME.faceInk }}>
      <View style={{ position: 'absolute', right: EYE.width * cell * 0.16, top: EYE.height * cell * 0.16, width: shine, height: shine, borderRadius: shine / 2, backgroundColor: THEME.white }} />
    </View>
  );
  return (
    <>
      {on(0, 1) ? eye(EYE.left) : null}
      {on(2, 1) ? eye(EYE.right) : null}
      {on(1, 2) ? (
        <View
          pointerEvents="none"
          testID="reindeer-nose"
          style={{ position: 'absolute', left: left + (1 + NOSE_SHINE.left) * cell, top: top + (2 + NOSE_SHINE.top) * cell, width: NOSE_SHINE.size * cell, height: NOSE_SHINE.size * cell, borderRadius: (NOSE_SHINE.size * cell) / 2, backgroundColor: THEME.white }}
        />
      ) : null}
    </>
  );
}
