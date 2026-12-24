import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { CONTENT_VERSION, chapterId, garlandWork, materialize, nodeId } from '../content';
import { WorkPicture } from './WorkPicture';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function show(id: string, bulbs: ReadonlyArray<number> = []) {
  const puzzle = materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId(id), attemptVariant: 0, seed: 1 });
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  act(() => root.render(<WorkPicture state={garlandWork(puzzle, bulbs)} width={320} height={220} garland={puzzle.garland!.scene} />));
  const read = Array.from({ length: 15 }, (_, i) => host.querySelector(`[data-testid="picture-bulb-${i}"]`)?.textContent ?? '').join('');
  act(() => root.unmount());
  host.remove();
  return read;
}

test('a finished string shows its lights in order, on a wire, a wreath and a tree', () => {
  expect(show('ch8-n1')).toBe('31313131');
  expect(show('ch8-n6')).toBe('133133133');
  expect(show('ch8-n12')).toBe('123123123123123');
});

test('her own string shows the lights she hung', () => {
  expect(show('ch8-n11', [5, 1, 1, 2, 4, 3, 5, 5])).toBe('51124355');
});
