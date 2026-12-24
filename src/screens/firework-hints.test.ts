import { CONTENT_VERSION, chapterId, format, fireworkWork, materialize, nodeId } from '../content';
import type { FireworkRoundSpec } from '../content';
import { fireworkHelp, fireworkLongCard, fireworkMoreCard, fireworkReadyCard, fireworkRightCard, fireworkStartCard, freshBars, numbersOf, openRows, putBar, putOwn, rowSum, takeOut } from './firework-hints';
import type { Bars, HelpStep } from './firework-hints';
import type { AnswerFeedback, Line } from './hints';

const STOPS = ['ch9-n1', 'ch9-n2', 'ch9-n4', 'ch9-n6', 'ch9-n9'];
const puzzleOf = (id: string, attemptVariant = 0) => materialize({ contentVersion: CONTENT_VERSION, chapterId: chapterId('ch9'), nodeId: nodeId(id), attemptVariant, seed: 1 });
const rounds: ReadonlyArray<readonly [string, FireworkRoundSpec]> = STOPS.flatMap((id) => [0, 1, 2].flatMap((v) => puzzleOf(id, v).firework!.rounds.map((r, i) => [`${id} v${v} round ${i + 1}`, r] as const)));
const zh = (l: Line) => format(l.key, 'zh', l.params);
const both = (c: AnswerFeedback) => [c.tone, zh(c.title), zh(c.detail)];
const done = (goal: ReadonlyArray<number>, tray: ReadonlyArray<number>, bars: Bars) => goal.every((want, row) => rowSum(bars, tray, row) === want);

describe('her bars', () => {
  const goal = [3, 2];
  const tray = [2, 1, 1, 4, 3];
  test('fresh: every bar on the barge, by its place in the tray', () => {
    expect(freshBars(2, tray)).toEqual({ rows: [[], []], tray: [0, 1, 2, 3, 4] });
  });
  test('short stays; the next one goes beside it; as many: full', () => {
    const a = putBar(goal, tray, freshBars(2, tray), 0, 0);
    expect(a).toEqual({ bars: { rows: [[0], []], tray: [1, 2, 3, 4] }, result: 'short', back: [] });
    const b = putBar(goal, tray, a.bars, 2, 0);
    expect(b).toEqual({ bars: { rows: [[0, 2], []], tray: [1, 3, 4] }, result: 'full', back: [] });
    expect(numbersOf(b.bars, tray)).toEqual([[2, 1], []]);
  });
  test('no room beside what is there: they swap, and that may fill the row', () => {
    const a = putBar(goal, tray, freshBars(2, tray), 0, 0).bars;
    const b = putBar(goal, tray, a, 4, 0);
    expect(b.result).toBe('full');
    expect(b.back).toEqual([0]);
    expect(b.bars).toEqual({ rows: [[4], []], tray: [1, 2, 3, 0] });
    const c = putBar([2, 2], [1, 2], putBar([2, 2], [1, 2], freshBars(2, [1, 2]), 0, 0).bars, 1, 0);
    expect(c.back).toEqual([0]);
  });
  test('too long: nothing else changes, and the bar is on the barge', () => {
    const a = putBar(goal, tray, freshBars(2, tray), 1, 0).bars;
    const b = putBar(goal, tray, a, 3, 0);
    expect(b).toEqual({ bars: a, result: 'too-long', back: [] });
  });
  test('from one row into another, and out: its old row closes up to the line', () => {
    const a = putBar(goal, tray, putBar(goal, tray, freshBars(2, tray), 1, 0).bars, 2, 0).bars;
    expect(a.rows).toEqual([[1, 2], []]);
    expect(putBar(goal, tray, a, 1, 1).bars).toEqual({ rows: [[2], [1]], tray: [0, 3, 4] });
    expect(takeOut(a, 1)).toEqual({ rows: [[2], []], tray: [0, 3, 4, 1] });
    expect(takeOut(a, 4)).toBe(a);
  });
  test('the rows a bar may go to: not the full ones; on her own firework, the ones with room', () => {
    const a = putBar(goal, tray, freshBars(2, tray), 4, 0).bars;
    expect(openRows(goal, tray, a, 0)).toEqual([1]);
    expect(openRows(goal, tray, a, null)).toEqual([1]);
    const own = putOwn(tray, putOwn(tray, freshBars(3, tray), 3, 0), 4, 1);
    expect(openRows(null, tray, own, 0)).toEqual([1, 2]);
    expect(openRows(null, tray, own, 1)).toEqual([0, 1, 2]);
    // Its own row counts without it.
    expect(openRows(null, tray, own, 3)).toEqual([0, 2]);
  });
});

describe('help', () => {
  test.each(rounds)('%s: following the hand always gets there, from the start and from any one bar put down first', (_, { rows: goal, tray }) => {
    const starts = [freshBars(goal.length, tray), ...tray.flatMap((_n, bar) => goal.map((_g, row) => putBar(goal, tray, freshBars(goal.length, tray), bar, row).bars))];
    for (const start of starts) {
      let bars = start;
      let moves = 0;
      while (!done(goal, tray, bars)) {
        const help = fireworkHelp(goal, tray, bars, 3)!;
        expect(help.bar).not.toBeNull();
        expect(openRows(goal, tray, bars, help.bar!)).toContain(help.row);
        const put = putBar(goal, tray, bars, help.bar!, help.row);
        expect(put.result).not.toBe('too-long');
        bars = put.bars;
        moves += 1;
        expect(moves).toBeLessThan(9);
      }
      expect(fireworkHelp(goal, tray, bars, 3)).toBeNull();
    }
  });
  test('three steps: count the lit row, show its places, bring a bar', () => {
    const [goal, tray] = [[2, 3], [1, 1, 3, 4]];
    const step = (n: HelpStep) => fireworkHelp(goal, tray, freshBars(2, tray), n)!;
    expect(step(1)).toMatchObject({ row: 0, count: true, ghosts: false, bar: null });
    expect(step(1).said.map(zh)).toEqual(['对面放一样多的。', '这一排是 2']);
    expect(step(2)).toMatchObject({ row: 0, count: false, ghosts: true, bar: null });
    expect(step(3)).toMatchObject({ row: 0, count: false, ghosts: true, bar: 0 });
    expect(zh(step(3).card.title)).toBe('用 1 和 1 拼');
    expect(zh(fireworkHelp([3], [3, 1], freshBars(1, [3, 1]), 3)!.card.title)).toBe('把 3 放到对面');
  });
});

describe('the card', () => {
  test('never says wrong: how many are missing, how many stick out', () => {
    expect(both(fireworkStartCard(false))).toEqual(['start', '对面放一样多的。', '拖一个朋友过去']);
    expect(both(fireworkMoreCard(2))).toEqual(['adjust', '还差 2 个', '两边要一样多']);
    expect(both(fireworkLongCard(1))).toEqual(['adjust', '多了 1 个', '两边要一样多']);
    expect(both(fireworkReadyCard(false))).toEqual(['success', '点火！', '两边一样多！']);
  });
  test('open: n and n, the bridge, her own; the last says the way on', () => {
    expect(both(fireworkRightCard({ side: 5, free: false, bridge: false, next: null }))).toEqual(['success', '5 和 5 是 10', '两边一样多！']);
    expect(zh(fireworkRightCard({ side: 5, free: false, bridge: true, next: null }).title)).toBe('大桥亮灯啦！');
    const own = fireworkRightCard({ side: 0, free: true, bridge: false, next: fireworkStartCard(true).title });
    expect(zh(own.title)).toBe('这是你设计的！');
    expect(own.detail).toEqual(fireworkStartCard(true).title);
  });
});

test('her own firework is saved with the places of its bars', () => {
  const puzzle = puzzleOf('ch9-n7');
  const { tray } = puzzle.firework!.rounds[0]!;
  const bars = putOwn(tray, putOwn(tray, freshBars(3, tray), 0, 0), 2, 2);
  expect(() => fireworkWork(puzzle, bars.rows)).not.toThrow();
});
