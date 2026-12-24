import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import type { BenchState } from '../core';
import { picturedFirework } from '../content';
import { Bloom, openBloom } from './Bloom';
import { NIGHT } from './Harbour';

// The sparks' halos, and round her own the gold stars, reach this far (radii).
const REACH = { plain: 1.24, mine: 1.36 } as const;

// A Fireworks Island stop as a finished picture (firework PRD §5): the last
// firework it showed, open against the night; one she designed wears its gold
// stars. `open`: undefined, still (the album's cards); else 0 is a dark sky and
// every new number opens it again (the opened work, and a tap on it).
export function PictureFirework({ work, width, height, open }: { readonly work: BenchState; readonly width: number; readonly height: number; readonly open?: number }) {
  const at = useSharedValue(-1);
  useEffect(() => {
    if (open !== undefined && open > 0) {
      openBloom(at);
    }
  }, [open, at]);
  const pictured = picturedFirework(work);
  if (pictured === null) {
    return null;
  }
  // Only hers know which bars made them.
  const mine = pictured.bars.length > 0;
  const size = Math.min(width, height) / 2 / (mine ? REACH.mine : REACH.plain);
  return (
    <View pointerEvents="none" style={[styles.night, { width, height }]} testID="picture-firework">
      <Bloom rows={pictured.rows} size={size} x={width / 2} y={height / 2 - size * 0.02} mine={mine} lite={open === undefined ? true : undefined} at={open === undefined ? undefined : at} />
    </View>
  );
}

const styles = StyleSheet.create({
  night: { overflow: 'hidden', borderRadius: 10, backgroundColor: NIGHT.sky1 },
});
