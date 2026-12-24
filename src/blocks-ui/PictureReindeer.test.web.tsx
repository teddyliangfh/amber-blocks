/**
 * The little reindeer's eyes and nose (Christmas Island, PRD §5): only over
 * its own shape, each on the block it belongs to.
 */
import { act } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CONTENT_VERSION, chapterId, materialize, nodeId } from '../content';
import { apply } from '../core';
import type { BenchState, Command } from '../core';
import { showcaseGeometry } from './layout';
import { PictureReindeer, reindeerAt } from './PictureReindeer';
import { Stage } from './Stage';
import { WorkPicture } from './WorkPicture';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const show = (node: ReactElement) => act(async () => root.render(<GestureHandlerRootView>{node}</GestureHandlerRootView>));
const all = (id: string) => [...container.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];

const puzzle = materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch8'), nodeId: nodeId('ch8-n8'), attemptVariant: 0, seed: 1 });
const run = (from: BenchState, cmds: ReadonlyArray<Command>): BenchState =>
  cmds.reduce((s, c) => {
    const r = apply(s, c);
    if (!r.ok) {
      throw new Error(r.reason);
    }
    return r.value;
  }, from);
const solved = run(puzzle.initial, puzzle.solution);

test('found by its cells, wherever it stands; not by a part of it or anything else', () => {
  expect(reindeerAt(solved)).toEqual({ x: 0, y: 0 });
  expect(reindeerAt(puzzle.initial)).toBeNull();
  expect(reindeerAt(run(puzzle.initial, puzzle.solution.slice(0, 3)))).toBeNull();
  const moved: BenchState = { ...solved, bench: new Map([...solved.bench].map(([u, c]) => [u, { x: c.x + 2, y: c.y + 1 }])) };
  expect(reindeerAt(moved)).toEqual({ x: 2, y: 1 });
});

test('two eyes 0.75 and 2.25 cells along the face row, one glint on the nose; nothing over another picture', async () => {
  await show(<PictureReindeer work={solved} cell={100} x={10} y={20} />);
  const eyes = all('reindeer-eye').map((e) => [parseFloat(e.style.left) + parseFloat(e.style.width) / 2, parseFloat(e.style.top)]);
  expect(eyes).toEqual([[10 + 75, 20 + 125], [10 + 225, 20 + 125]]);
  expect(all('reindeer-nose')).toHaveLength(1);
  await show(<PictureReindeer work={puzzle.initial} cell={100} x={10} y={20} />);
  expect(all('reindeer-eye')).toHaveLength(0);
});

test('on the stage the eyes ride on the strip they are on and the nose on its block; no strip wears a face', async () => {
  const geometry = showcaseGeometry(300, 300, solved.bounds);
  const stage = (reindeer: boolean) => (
    <Stage state={solved} geometry={geometry} trayObjects={[]} trayHidden enabled={false} countOrder={new Map()} matched mood="happy" celebrateTick={0} reindeer={reindeer} onCommand={() => false} onPreview={() => false} onTapUnit={() => undefined} />
  );
  await show(stage(true));
  const three = all('partner-3')[0]!;
  expect(three.querySelectorAll('[data-testid="reindeer-eye"]')).toHaveLength(2);
  expect(all('partner-1').map((p) => p.querySelectorAll('[data-testid="reindeer-nose"]').length).sort()).toEqual([0, 0, 1]);
  const dressed = container.innerHTML.length;
  await show(stage(false));
  expect(all('reindeer-eye')).toHaveLength(0);
  // Four faces instead.
  expect(container.innerHTML.length).toBeGreaterThan(dressed);
});

test('in the album: eyes and nose over the card, only when asked for', async () => {
  await show(<WorkPicture state={solved} width={160} height={100} reindeer />);
  expect([all('reindeer-eye').length, all('reindeer-nose').length]).toEqual([2, 1]);
  await show(<WorkPicture state={solved} width={160} height={100} />);
  expect(all('reindeer-eye')).toHaveLength(0);
});
