import { CHAPTERS, CONTENT_VERSION, format, materialize } from '../content';
import type { Puzzle } from '../content';
import { groupSize, mirrorX } from '../core';
import type { Cell, Command, GroupId, UnitId } from '../core';
import { asksForHelp, feedbackFor, helpAt } from './hints';
import type { AskedHelp } from './hints';
import { commitCommand, revealShadow, shadowView, startSession } from './level-session';
import type { LevelSession } from './level-session';
import { fill, nearestWay, shadowCells } from './shadow';

// Phase 28 (review pedagogy-1, pedagogy-3): at a picture with a shadow, every
// ask for help lights something, and the step it names can be done and leads to
// the picture, whatever is on the mat. Walked here, stop by stop: every mat with
// one piece down, and a share of those with two and more.
const SHARE = 60;
const DEEP = 5;

const STOPS = CHAPTERS.flatMap((c) => c.nodes.filter((n) => 'shadow' in n.spec && n.spec.shadow !== undefined).map((n) => n.id as string));

function puzzleOf(id: string): Puzzle {
  const chapter = CHAPTERS.find((c) => c.nodes.some((n) => n.id === id))!;
  return materialize({ contentVersion: CONTENT_VERSION, chapterId: chapter.id, nodeId: chapter.nodes.find((n) => n.id === id)!.id, attemptVariant: 0, seed: 5 });
}

function put(s: LevelSession, size: number, x: number, y: number): LevelSession {
  const st = s.history.state;
  const g = [...st.groups.values()].find((it) => groupSize(it) === size && it.unitIds.every((u) => !st.bench.has(u)))!;
  const left = Math.min(...g.shape.map((c) => c.x));
  const r = commitCommand(s, { type: 'takeGroup', groupId: g.id, origin: { x: x - left, y } });
  if (!r.ok) {
    throw new Error(r.reason);
  }
  return r.session;
}

const zh = (h: { readonly line: { key: string; params: Readonly<Record<string, number>> } }) => format(h.line.key as never, 'zh', h.line.params);
const cells = (list: ReadonlyArray<Cell> | undefined) => (list ?? []).map((c) => `${c.x},${c.y}`).join(' ');
const isLit = (h: AskedHelp) => h.focus.objects.length > 0 || (h.focus.cells?.length ?? 0) > 0 || h.focus.template || h.countUp || h.reveal === true;

// One of each kind of piece in the tray, on every free place.
function pieces(s: LevelSession): ReadonlyArray<Command> {
  const { state } = s.history;
  const inGroup = new Set([...state.groups.values()].flatMap((g) => g.unitIds));
  const spots = Array.from({ length: state.bounds.cols * state.bounds.rows }, (_, i) => ({ x: i % state.bounds.cols, y: Math.floor(i / state.bounds.cols) }));
  const kinds = new Map([...state.groups.values()].filter((g) => g.unitIds.every((u) => !state.bench.has(u))).map((g) => [JSON.stringify(g.shape), g.id]));
  const spare = state.tray.find((t) => t.unitId !== null && !inGroup.has(t.unitId))?.unitId ?? null;
  return spots.flatMap((at): Command[] => [
    ...[...kinds.values()].map((groupId): Command => ({ type: 'takeGroup', groupId, origin: at })),
    ...(spare === null ? [] : [{ type: 'take', unitId: spare, to: at } as const]),
  ]);
}

// What is where: two ways to the same mat are one.
function matKey(s: LevelSession): string {
  const { state } = s.history;
  const owner = new Map([...state.groups.values()].flatMap((g) => g.unitIds.map((u) => [u, g.id as string] as const)));
  return JSON.stringify([s.step, s.shadow, [...state.bench.entries()].map(([u, c]) => `${owner.get(u) ?? u} ${c.x},${c.y}`).sort()]);
}

// The one step the words name, on what is lit: this piece to these cells, or
// this one back to the tray. Any other line ("push the blocks together") names
// none, and a block of a partner is not hers to take on its own.
const GOES_THERE = ['hint.shadow.in', 'hint.shadow.piece', 'hint.shadow.put'];
const GOES_BACK = ['hint.send', 'hint.swap.pair', 'hint.count-mismatch.more'];
function stepOf(s: LevelSession, h: AskedHelp): Command | null {
  const { state } = s.history;
  const inPartner = new Set<string>([...state.groups.values()].flatMap((g) => g.unitIds));
  if (!(h.focus.cells === undefined ? GOES_BACK : GOES_THERE).includes(h.line.key) || h.focus.objects.some((o) => inPartner.has(o))) {
    return null;
  }
  const on = (id: string) => (state.groups.get(id as GroupId)?.unitIds ?? [id as UnitId]).every((u) => state.bench.has(u));
  const id = h.focus.objects.find(on) ?? h.focus.objects[0];
  if (id === undefined) {
    return null;
  }
  const group = state.groups.get(id as GroupId);
  const to = h.focus.cells ?? [];
  if (to.length === 0) {
    return !on(id) ? null : group === undefined ? { type: 'return', unitId: id as UnitId } : { type: 'returnGroup', groupId: group.id };
  }
  const corner = (list: ReadonlyArray<Cell>) => ({ x: Math.min(...list.map((c) => c.x)), y: Math.min(...list.map((c) => c.y)) });
  if (group === undefined) {
    return { type: on(id) ? 'move' : 'take', unitId: id as UnitId, to: to[0]! };
  }
  const from = corner(on(id) ? group.unitIds.map((u) => state.bench.get(u)!) : group.shape);
  const delta = { x: corner(to).x - from.x, y: corner(to).y - from.y };
  return on(id) ? { type: 'moveGroup', groupId: group.id, delta } : { type: 'takeGroup', groupId: group.id, origin: delta };
}

// Steps from this mat to the picture, doing only what help names; what went wrong, if it does.
function walkOn(start: LevelSession, known: Map<string, number>): number | string {
  const trail: string[] = [];
  let s = start;
  while (!s.verdict.matched && !known.has(matKey(s))) {
    trail.push(matKey(s));
    if (trail.length > 12) {
      return `never gets there from ${trail[0]}`;
    }
    let step: Command | null = null;
    for (let asks = 1; asks <= 3; asks += 1) {
      const h = helpAt(s, asks);
      if (!asksForHelp(s) || !isLit(h)) {
        return `ask ${asks} lights nothing: ${zh(h)} at ${matKey(s)}`;
      }
      s = h.reveal === true ? revealShadow(s) : s;
      step = asks === 1 ? null : stepOf(s, h);
    }
    const r = step === null ? null : commitCommand(s, step);
    if (r === null || !r.ok) {
      return `the third ask names ${step === null ? `no step (${zh(helpAt(s, 3))})` : `a step that cannot be done (${step.type})`} at ${matKey(s)}`;
    }
    s = r.session;
  }
  const rest = s.verdict.matched ? 0 : known.get(matKey(s))!;
  trail.forEach((k, i) => known.set(k, rest + trail.length - i));
  return rest + trail.length;
}

describe('help at a picture with a shadow never goes dark, and leads there', () => {
  test('the stops walked: Shape Island\'s eight, Christmas Island\'s three pictures, Fireworks Island\'s bridge', () => {
    expect(STOPS).toEqual(['ch5-n1', 'ch5-n2', 'ch5-n3', 'ch5-n4', 'ch5-n5', 'ch5-n6', 'ch5-n7', 'ch5-n8', 'ch8-n2', 'ch8-n8', 'ch8-n10', 'ch9-n8']);
  });

  test.each(STOPS)('%s', (id) => {
    const known = new Map<string, number>();
    const seen = new Set<string>();
    // (One more on the stop of single blocks: a block too many.)
    const deep = id === 'ch5-n6' ? DEEP + 1 : DEEP;
    let turn = 0;
    let level: ReadonlyArray<LevelSession> = [startSession(puzzleOf(id), null)];
    for (let down = 0; down <= deep; down += 1) {
      const next: LevelSession[] = [];
      for (const s of level) {
        turn += down < 2 ? 0 : 1;
        if (s.verdict.matched || (down >= 2 && turn % SHARE !== 0)) {
          continue;
        }
        const steps = walkOn(s, known);
        // Never a long way round: at most every piece sent home and the picture built.
        expect(typeof steps === 'string' ? steps : steps <= 12).toBe(true);
        for (const cmd of down === deep ? [] : pieces(s)) {
          const r = commitCommand(s, cmd);
          if (r.ok && !seen.has(matKey(r.session))) {
            seen.add(matKey(r.session));
            next.push(r.session);
          }
        }
      }
      level = next;
    }
  }, 60000);
});

describe('what it says (review pedagogy-1, pedagogy-3)', () => {
  test('the rocket, a 3 already down: the little picture, then the shadow with the next piece and its place, then the hand; the card stays as it was', () => {
    const s = put(startSession(puzzleOf('ch5-n8'), null), 3, 1, 3);
    const f = feedbackFor(s);
    expect([f.tone, format(f.title.key, 'zh', f.title.params)]).toEqual(['building', '还差 3 块']);
    const one = helpAt(s, 1);
    expect([zh(one), one.focus.template, one.reveal]).toEqual(['照着小图拼小火箭', true, undefined]);
    const two = helpAt(s, 2);
    expect([zh(two), two.reveal, two.focus.objects.length, two.focus.cells?.length]).toEqual(['把 1 放到这里', true, 1, 1]);
    const shown = revealShadow(s);
    // The card says what the voice said, now that the shadow is drawn.
    expect(helpAt(shown, 2)).toEqual({ ...two, reveal: undefined });
    expect([zh(helpAt(shown, 3)), helpAt(shown, 3).demo]).toEqual(['把 1 放到这里', true]);
    // Too many blocks: still "put one back", not the shadow.
    const over = put(put(put(s, 2, 0, 0), 1, 5, 0), 1, 5, 4);
    expect(over.verdict.benchCount).toBe(7);
    expect(helpAt(over, 2).reveal).toBeUndefined();
  });

  test('the boat, the 1 in the 3\'s place: what is missing, then the 1 and where it goes', () => {
    const start = startSession(puzzleOf('ch5-n4'), null);
    // Wherever the 1 went first in the shadow: only in the bottom row's middle is it in the way.
    const inShadow = shadowView(start)!.cells.map((c) => put(start, 1, c.x, c.y));
    const isMoved = (it: LevelSession) => it.history.state.groups.get(helpAt(it, 2).focus.objects[0] as GroupId)?.unitIds.every((u) => it.history.state.bench.has(u));
    const [s, ...others] = inShadow.filter(isMoved) as [LevelSession, ...LevelSession[]];
    expect(others).toHaveLength(0);
    expect(cells([...s.history.state.bench.values()])).toBe(cells([shadowView(start)!.cells[3]!]));
    expect(cells(helpAt(s, 1).focus.cells).split(' ')).toHaveLength(4);
    const two = helpAt(s, 2);
    // It is in the shadow already, on the wrong cell: "here", not "into the shadow".
    expect(zh(two)).toBe('把 1 放到这里');
    expect(two.focus.objects).toHaveLength(1);
    expect(two.focus.cells).toHaveLength(1);
    expect(two.demo).toBe(false);
    expect(helpAt(s, 3).focus).toEqual(two.focus);
  });

  test('a first piece the shadow cannot come to: the empty shadow, then the piece and its place; a decoy goes back', () => {
    const s = put(startSession(puzzleOf('ch8-n10'), null), 5, 0, 3);
    expect([zh(helpAt(s, 1)), helpAt(s, 1).focus.cells?.length]).toEqual(['把它挪进影子里', 10]);
    expect([zh(helpAt(s, 2)), helpAt(s, 2).focus.cells?.length]).toEqual(['把 5 挪进影子里', 5]);
    // The 4 fits nowhere in the boat: it is what is in the way.
    const four = put(startSession(puzzleOf('ch5-n4'), null), 4, 0, 3);
    expect([zh(helpAt(four, 1)), zh(helpAt(four, 2)), helpAt(four, 2).focus.objects.length]).toEqual(['还差这里', '把 4 送回去', 1]);
  });

  test('the nearest way: what lies right stays, what is on the mat is moved before another is brought, a spare is in the way', () => {
    const row = [0, 1, 2, 3].map((x) => ({ x, y: 0 }));
    const bar = (n: number) => Array.from({ length: n }, (_, x) => ({ x, y: 0 }));
    const ids = (list: ReturnType<typeof nearestWay>) => list?.map((p) => `${p.id}@${p.origin.x}`);
    expect(ids(nearestWay(row, [{ id: 'three', shape: bar(3), at: { x: 1, y: 0 } }, { id: 'one', shape: bar(1), at: null }, { id: 'four', shape: bar(4), at: null }]))).toEqual(['one@0', 'three@1']);
    expect(ids(nearestWay(row, [{ id: 'three', shape: bar(3), at: null }, { id: 'one', shape: bar(1), at: null }, { id: 'out', shape: bar(1), at: { x: 9, y: 0 } }]))).toEqual(['three@0', 'out@3']);
    expect(ids(nearestWay(row, [{ id: 'three', shape: bar(3), at: null }, { id: 'in', shape: bar(1), at: { x: 1, y: 0 } }]))).toEqual(['three@0', 'in@3']);
    expect(nearestWay(row, [{ id: 'three', shape: bar(3), at: null }])).toBeNull();
    // As many steps either way: the 2 beside the shadow is moved in, not sent back for a 4.
    expect(ids(nearestWay(row, [{ id: 'four', shape: bar(4), at: null }, { id: 'two', shape: bar(2), at: { x: 9, y: 0 } }, { id: 'pair', shape: bar(2), at: null }]))).toEqual(['two@0', 'pair@2']);
  });
});

describe('the second look at it (the review of these fixes)', () => {
  // Every way to have built part of the picture rightly before the shadow came.
  test.each(['ch5-n7', 'ch5-n8'])('%s: the shadow comes to what she has built, wherever and in whatever order: nothing right is moved or sent back', (id) => {
    const start = startSession(puzzleOf(id), null);
    const { cols, rows } = start.history.state.bounds;
    const q = start.puzzle.question;
    const due = (start.whole.shadow as { onHelp: number }).onHelp;
    if (q.kind !== 'quantity_shape') {
      throw new Error(id);
    }
    const wrong: string[] = [];
    let mats = 0;
    for (let i = 0; i < cols * rows; i += 1) {
      const corner = { x: i % cols, y: Math.floor(i / cols) };
      const at = shadowCells(q.template, corner);
      if (at.some((c) => c.x >= cols || c.y >= rows)) {
        continue;
      }
      const plan = fill(at, [...start.history.state.groups.values()].map((g) => ({ id: g.id, shape: g.shape })))!;
      for (const first of plan) {
        const rest = plan.filter((p) => p !== first);
        for (let some = 0; some < 2 ** rest.length - 1; some += 1) {
          const down = [first, ...rest.filter((_, k) => (some >> k) % 2 === 1)];
          let s = start;
          for (const p of down) {
            const r = commitCommand(s, { type: 'takeGroup', groupId: p.id as GroupId, origin: p.origin });
            if (!r.ok) {
              throw new Error(r.reason);
            }
            s = r.session;
          }
          mats += 1;
          // (The dog's shadow comes on the first ask, which names no piece yet.)
          expect(helpAt(s, due).reveal).toBe(true);
          const h = helpAt(revealShadow(s), 2);
          const left = at.filter((c) => !down.some((p) => p.cells.some((x) => x.x === c.x && x.y === c.y)));
          const isRight = h.line.key === 'hint.shadow.put' && (down.length < plan.length - 1 || cells(h.focus.cells) === cells(left));
          if (!isRight) {
            wrong.push(`${down.map((p) => `${p.cells.length} at ${p.origin.x},${p.origin.y}`).join('; ')}: ${zh(h)} ${cells(h.focus.cells)}`);
          }
        }
      }
    }
    expect(mats).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  // The rest right and one piece in the wrong place, whichever went down first
  // (it lays the shadow), wherever on the mat.
  test.each(['ch5-n7', 'ch5-n8'])('%s: one piece wrong and the rest right: the shadow comes to the rest, and the one step it names makes the picture', (id) => {
    const start = startSession(puzzleOf(id), null);
    const { cols, rows } = start.history.state.bounds;
    const q = start.puzzle.question;
    if (q.kind !== 'quantity_shape') {
      throw new Error(id);
    }
    const spots = Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) }));
    const isOnMat = (list: ReadonlyArray<Cell>) => list.every((c) => c.x >= 0 && c.x < cols && c.y < rows);
    const laidOut = (order: ReadonlyArray<{ readonly id: string; readonly origin: Cell }>) => order.reduce<LevelSession | null>((s, p) => {
      const r = s === null ? null : commitCommand(s, { type: 'takeGroup', groupId: p.id as GroupId, origin: p.origin });
      return r !== null && r.ok ? r.session : null;
    }, start);
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const corner of spots.filter((c) => isOnMat(shadowCells(q.template, c)))) {
      const plan = fill(shadowCells(q.template, corner), [...start.history.state.groups.values()].map((g) => ({ id: g.id, shape: g.shape })))!;
      for (const bad of plan) {
        const rest = plan.filter((p) => p !== bad);
        for (const at of spots) {
          for (const order of [[{ id: bad.id, origin: at }, ...rest], [...rest, { id: bad.id, origin: at }]]) {
            const s = laidOut(order);
            if (s === null || s.verdict.matched || seen.has(matKey(s))) {
              continue;
            }
            seen.add(matKey(s));
            const shown = revealShadow(s);
            const h = helpAt(shown, 2);
            const step = stepOf(shown, h);
            const r = step === null ? null : commitCommand(shown, step);
            if (r === null || !r.ok || !r.session.verdict.matched) {
              wrong.push(`${order.map((p) => `${p.id} at ${p.origin.x},${p.origin.y}`).join('; ')}: ${zh(h)} ${cells(h.focus.cells)}`);
            }
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThan(500);
    expect(wrong).toEqual([]);
  });

  // (The judge takes the dog looking the other way; the shadow is drawn one way only.)
  test('ch5-n7 built mirrored, one piece short: two steps at most, the last one and one to turn it round', () => {
    const start = startSession(puzzleOf('ch5-n7'), null);
    const { cols, rows } = start.history.state.bounds;
    const q = start.puzzle.question;
    if (q.kind !== 'quantity_shape') {
      throw new Error('ch5-n7');
    }
    const flipped = mirrorX(q.template.cells);
    const left = Math.min(...flipped.map((c) => c.x));
    const long: string[] = [];
    let mats = 0;
    for (let i = 0; i < cols * rows; i += 1) {
      const at = flipped.map((c) => ({ x: c.x - left + (i % cols), y: c.y + Math.floor(i / cols) }));
      if (at.some((c) => c.x >= cols || c.y >= rows)) {
        continue;
      }
      const plan = fill(at, [...start.history.state.groups.values()].map((g) => ({ id: g.id, shape: g.shape })))!;
      for (const last of plan) {
        for (const first of plan.filter((p) => p !== last)) {
          const s = [first, ...plan.filter((p) => p !== last && p !== first)].reduce((now, p) => {
            const r = commitCommand(now, { type: 'takeGroup', groupId: p.id as GroupId, origin: p.origin });
            if (!r.ok) {
              throw new Error(r.reason);
            }
            return r.session;
          }, start);
          mats += 1;
          const steps = walkOn(s, new Map());
          if (typeof steps === 'string' || steps > 2) {
            long.push(`${steps} from ${matKey(s)}`);
          }
        }
      }
    }
    expect(mats).toBeGreaterThan(50);
    expect(long).toEqual([]);
  });

  test('ch5-n4, the right count of the wrong partners, apart: what is missing, then what to move or send back, never "push them together"', () => {
    const start = startSession(puzzleOf('ch5-n4'), null);
    for (const [big, small, says] of [[3, 2, '把 2 送回去'], [4, 1, '把 1 挪进影子里']] as const) {
      const s = put(put(start, big, 1, 3), small, 4, 0);
      expect(s.verdict).toMatchObject({ benchCount: 5, reason: 'not-one-cluster' });
      expect([zh(helpAt(s, 1)), (helpAt(s, 1).focus.cells?.length ?? 0) > 0]).toEqual(['还差这里', true]);
      for (const asks of [2, 3, 4]) {
        expect([zh(helpAt(s, asks)), helpAt(s, asks).focus.objects.length]).toEqual([says, 1]);
      }
    }
    // Before the shadow has come, the little picture: pushed together they are no rocket.
    const rocket = put(put(put(startSession(puzzleOf('ch5-n8'), null), 2, 0, 0), 3, 0, 3), 1, 5, 0);
    expect(rocket.verdict).toMatchObject({ benchCount: 6, reason: 'not-one-cluster' });
    expect(zh(helpAt(rocket, 1))).toBe('照着小图拼小火箭');
  });

  test('ch5-n6: a block by the edge, left and come back to, or the first picture built there: the whole shadow lies on the mat', () => {
    const p = puzzleOf('ch5-n6');
    const { cols, rows } = p.initial.bounds;
    const isOnMat = (s: LevelSession) => shadowView(s)!.cells.every((c) => c.x < cols && c.y < rows);
    const unit = p.initial.tray.find((t) => t.unitId !== null)!.unitId!;
    for (let i = 0; i < cols * rows; i += 1) {
      const at = { x: i % cols, y: Math.floor(i / cols) };
      const r = commitCommand(startSession(p, null), { type: 'take', unitId: unit, to: at });
      if (!r.ok) {
        throw new Error(r.reason);
      }
      const again = startSession(p, r.session.history.state, true);
      expect([at, again.step, isOnMat(again)]).toEqual([at, 1, true]);
    }
    const first = startSession(p, null).puzzle.question;
    if (first.kind !== 'quantity_shape') {
      throw new Error('ch5-n6');
    }
    for (let i = 0; i < cols * rows; i += 1) {
      const at = shadowCells(first.template, { x: i % cols, y: Math.floor(i / cols) });
      if (at.some((c) => c.x >= cols || c.y >= rows)) {
        continue;
      }
      const s = at.reduce((now, to) => {
        const r = commitCommand(now, { type: 'take', unitId: now.history.state.tray.find((t) => t.unitId !== null)!.unitId!, to });
        return r.ok ? r.session : now;
      }, startSession(p, null));
      expect([cells(at), s.step, isOnMat(s)]).toEqual([cells(at), 1, true]);
    }
  });
});
