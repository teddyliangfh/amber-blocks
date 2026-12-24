import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BenchState, UnitId } from '../core';
import type { GarlandScene } from '../content';
import { BlockBody } from './Block';
import { THEME, colorsFor } from './palette';
import { pictureOf } from './picture';
import { MelodyPicture } from './MelodyPicture';
import type { SeatTick } from './garland-layout';
import { GARLAND_NIGHT } from './garland-look';
import { GARLAND_MARGIN, PictureGarland } from './PictureGarland';
import { PictureFirework } from './PictureFirework';
import { PictureReindeer, reindeerAt } from './PictureReindeer';
import { PictureSign } from './SignBlock';

const FRAME = 4;
// Felt around the blocks, in cells on each side.
const MARGIN = 0.4;
const MAX_CELL = 40;

// A finished mat to look at, not to play with (the album's cards, 2026-10-15
// review Q): the blocks in their colours with the head faces smiling, on a
// little felt mat in a wooden frame cut to fit them. No gestures, no tray, no
// counting. Measured at 360 × 640 with the CPU slowed 4×: nineteen stages as
// cards (a gesture handler per piece) opened with long tasks of up to 180 ms;
// nineteen of these with none. `apart`: as pictureOf. `signed`: a Compare
// Island picture, its sign drawn between the two numbers (Phase 23d).
// `melody`: a Music Island picture (Phase 25a): each block in its own
// digit's colour, no faces (the island keeps number characters away from its
// notes), the digits drawn over them. `garland`: a Christmas Island string of
// lights: no blocks at all (loose ones would join up into one colour), only the
// lights on their wire, wreath or tree, against the night (`sing`: the light
// that sings now). `reindeer`: that
// picture's own two eyes and nose instead of a face on every strip. `firework`:
// a Fireworks Island one, open against the night, the whole frame its sky
// (`open`: PictureFirework's).
export function WorkPicture({ state, width, height, apart, signed = false, melody = false, garland, sing = null, reindeer = false, firework = false, open, testID }: { readonly state: BenchState; readonly width: number; readonly height: number; readonly apart?: ReadonlyArray<ReadonlyArray<UnitId>>; readonly signed?: boolean; readonly melody?: boolean; readonly garland?: GarlandScene; readonly sing?: SeatTick | null; readonly reindeer?: boolean; readonly firework?: boolean; readonly open?: number; readonly testID?: string }) {
  const picture = useMemo(() => {
    const p = pictureOf(state, apart);
    return melody ? { ...p, blocks: p.blocks.map((b) => ({ ...b, hue: state.units.get(b.unitId)?.hue ?? b.hue, face: false })) } : p;
  }, [state, apart, melody]);
  if (firework) {
    return (
      <View pointerEvents="none" style={{ width, height }} testID={testID}>
        <View style={[styles.frame, { left: 0, top: 0, width, height }]} />
        <View style={{ position: 'absolute', left: FRAME, top: FRAME }}>
          <PictureFirework work={state} width={width - 2 * FRAME} height={height - 2 * FRAME} open={open} />
        </View>
      </View>
    );
  }
  const dressed = reindeer && reindeerAt(state) !== null;
  const margin = garland === undefined ? { side: MARGIN, top: MARGIN, bottom: MARGIN } : GARLAND_MARGIN[garland];
  const span = { w: picture.cols + 2 * margin.side, h: picture.rows + margin.top + margin.bottom };
  const cell = Math.max(4, Math.min(MAX_CELL, Math.floor((width - 2 * FRAME) / span.w), Math.floor((height - 2 * FRAME) / span.h)));
  const mat = { width: cell * span.w, height: cell * span.h };
  const left = (width - mat.width) / 2;
  const top = (height - mat.height) / 2;
  return (
    <View pointerEvents="none" style={{ width, height }} testID={testID}>
      <View style={[styles.frame, { left: left - FRAME, top: top - FRAME, width: mat.width + 2 * FRAME, height: mat.height + 2 * FRAME }]} />
      <View style={[styles.felt, { left, top, width: mat.width, height: mat.height }, garland === undefined ? null : styles.night]} />
      {(garland === undefined ? picture.blocks : []).map((b) => (
        <BlockBody
          key={b.unitId as string}
          cell={cell}
          x={left + (b.cell.x - picture.origin.x + MARGIN) * cell}
          y={top + (b.cell.y - picture.origin.y + MARGIN) * cell}
          colors={colorsFor(b.hue)}
          face={b.face && !dressed}
          mood="happy"
          count={null}
        />
      ))}
      {dressed ? <PictureReindeer work={state} cell={cell} x={left + (MARGIN - picture.origin.x) * cell} y={top + (MARGIN - picture.origin.y) * cell} /> : null}
      {signed ? <PictureSign work={state} cell={cell} x={left + (MARGIN - picture.origin.x) * cell} y={top + (MARGIN - picture.origin.y) * cell} /> : null}
      {melody ? <MelodyPicture work={state} cell={cell} x={left + (MARGIN - picture.origin.x) * cell} y={top + (MARGIN - picture.origin.y) * cell} /> : null}
      {garland === undefined ? null : <PictureGarland work={state} scene={garland} cell={cell} x={left + (margin.side - picture.origin.x) * cell} y={top + (margin.top - picture.origin.y) * cell} sing={sing} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', backgroundColor: THEME.wood, borderRadius: 14, boxShadow: `0 3px 0 ${THEME.woodDeep}` },
  felt: { position: 'absolute', backgroundColor: THEME.felt, borderRadius: 10 },
  night: { backgroundColor: GARLAND_NIGHT },
});
