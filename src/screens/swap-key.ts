import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { useProgress } from './progress-store';

// The key a route draws its screen under (Phase 29, D-210). When the whole
// progress is swapped (progress-store `swaps`) the screen has to start over: a
// stop holds the mat, the timers and the place of the progress that is gone.
// Under the parents' area it is null, draw nothing, until the parent comes
// back: a stop drawn there would enter itself, or find itself locked and send
// the area away with its "undo"; the map would measure itself while hidden and
// open in the wrong place.
export function useSwapKey(): number | null {
  const { swaps } = useProgress();
  const focused = useIsFocused();
  const [drawn, setDrawn] = useState(swaps);
  if (focused && drawn !== swaps) {
    setDrawn(swaps);
  }
  return focused || drawn === swaps ? swaps : null;
}
