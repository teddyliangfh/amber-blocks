import { CHAPTERS, copyKey, nodeId } from '../content';
import type { CopyKey, NodeId, Puzzle } from '../content';
import { DEFAULT_SYMMETRY, areTouching, clusters, variants } from '../core';
import type { BenchState, Cell, Command, Group, GroupId, Question, UnitId } from '../core';
import { demoMove, matOf, onlyGiven, onlyOnMat, onlyPreset, revealShadow, roomBeside, sameWayAgain, shadowView, solvedParts, takeAwayAt } from './level-session';
import type { LevelSession } from './level-session';
import { fill, nearestWay } from './shadow';
import type { Piece, PieceAt, Placement } from './shadow';

// On a take-away of single blocks, the card says how many more to send home
// ("1 more to go home") up to and including this stop in map order; after it
// (and on every take-away from partners) only "not 2 gone yet", as the free
// sums do not say the gap (D-078). Phase 22, design §9 #8; a default for Ted.
export const GAP_TOLD_UNTIL: NodeId = nodeId('ch3-n5');

function gapTold(session: LevelSession): boolean {
  const order = CHAPTERS.flatMap((c) => c.nodes.map((n) => n.id as string));
  const at = order.indexOf(session.whole.ref.nodeId);
  return at === -1 || at <= order.indexOf(GAP_TOLD_UNTIL);
}

// What the help button says, chosen from the current verdict and from what is
// actually on the bench and in the tray, so a hint never asks for a move the
// material cannot make (no "take one more block" when only partners are left).

export interface Line {
  readonly key: CopyKey;
  readonly params: Readonly<Record<string, number>>;
}

export interface AnswerFeedback {
  readonly tone: 'start' | 'building' | 'adjust' | 'success';
  readonly title: Line;
  readonly detail: Line;
}

// The numbers the stop's task line needs: the two to put together, the
// partner already on the mat and the sum (Phase 19), the start and how many go
// home (a take-away, Phase 22: its first step), a split's whole, or the number to make.
export function promptParams(puzzle: Puzzle): Record<string, number> {
  const q = puzzle.question;
  if (q.kind === 'addition_exact') {
    return { a: q.operands[0], b: q.operands[1] };
  }
  const away = puzzle.takeAway;
  if (away !== undefined) {
    const first = puzzle.steps?.[0];
    return { n: away.start, k: first?.kind === 'quantity' ? away.start - first.target : away.take };
  }
  const given = puzzle.given === undefined ? undefined : puzzle.initial.groups.get(puzzle.given);
  if (q.kind === 'sum_composition' && given !== undefined) {
    return { a: given.unitIds.length, n: q.sum };
  }
  return { n: q.kind === 'sum_composition' ? q.sum : q.kind === 'split' ? q.total : q.target };
}

// The task as the cloud says it now: on a countdown, this step's start and
// take ("4 here. Send 1 home"); elsewhere the stop's own line.
export function promptLine(session: LevelSession): Line {
  const { whole } = session;
  const away = takeAwayAt(session);
  return { key: whole.prompt, params: away === null ? promptParams(whole) : { n: away.start, k: away.take } };
}

// The answer set of a take-away from partners (Phase 22): the sizes that go
// home (validate() makes sure one set of sizes is the take), matched against
// the partners now in the tray. `wrong`: partners sent home that are not of
// those sizes; `due`: sizes still to send, with a partner of each on the mat.
function partnerTakeAway(session: LevelSession): { readonly wrong: ReadonlyArray<Group>; readonly due: ReadonlyArray<Group> } | null {
  const { whole } = session;
  const away = whole.takeAway;
  if (away === undefined || whole.onMat === undefined) {
    return null;
  }
  const state = session.history.state;
  const dealt = whole.onMat.map((id) => state.groups.get(id)!);
  const sizes = dealt.map(size);
  const sets = sizes.reduce<ReadonlyArray<ReadonlyArray<number>>>((all, n) => [...all, ...all.map((set) => [...set, n])], [[]]);
  const answer = [...(sets.find((set) => set.reduce((a, b) => a + b, 0) === away.take) ?? [])];
  const wrong: Group[] = [];
  for (const g of dealt.filter((x) => !x.unitIds.every((u) => state.bench.has(u)))) {
    const i = answer.indexOf(size(g));
    if (i === -1) {
      wrong.push(g);
    } else {
      answer.splice(i, 1);
    }
  }
  const onMat = dealt.filter((x) => x.unitIds.every((u) => state.bench.has(u)));
  const taken = new Set<string>();
  const due = answer.flatMap((n) => {
    const g = onMat.find((x) => size(x) === n && !taken.has(x.id));
    if (g === undefined) {
      return [];
    }
    taken.add(g.id);
    return [g];
  });
  return { wrong, due };
}

// The full help on a take-away from partners: bring the wrong one back and
// send the right one; or just the one of those that is left to do.
function partnerTakeAwayLine(session: LevelSession): Guidance | null {
  const plan = partnerTakeAway(session);
  if (plan === null) {
    return null;
  }
  const [wrong] = plan.wrong;
  const [due] = plan.due;
  if (wrong !== undefined && due !== undefined) {
    return { line: { key: copyKey('hint.call.back'), params: { a: size(wrong), b: size(due) } }, focus: { objects: [wrong.id, due.id], template: false } };
  }
  if (wrong !== undefined) {
    return { line: { key: copyKey('hint.call.back.one'), params: { a: size(wrong) } }, focus: { objects: [wrong.id], template: false } };
  }
  if (due !== undefined) {
    return { line: { key: copyKey('hint.send'), params: { a: size(due) } }, focus: { objects: [due.id], template: false } };
  }
  return null;
}

// The cards of a split (Phase 22, design §5.1): the task while the row is
// whole; "split it another way" past a split made; blocks in the tray are a
// correction (keep them all here); more than two piles is building.
function splitFeedback(session: LevelSession, line: (name: string, params?: Readonly<Record<string, number>>) => Line): AnswerFeedback {
  const { verdict } = session;
  const q = session.puzzle.question;
  const total = q.kind === 'split' ? q.total : 0;
  const again = { tone: 'building' as const, title: line('prompt.split.again'), detail: line('hint.split.another') };
  if (onlyPreset(session)) {
    return session.used.length > 0 ? again : { tone: 'start', title: line('feedback.start'), detail: line('prompt.split', { n: total }) };
  }
  if (verdict.reason === 'split-used') {
    return again;
  }
  if (verdict.reason === 'count-mismatch') {
    return { tone: 'adjust', title: line('feedback.split.keep'), detail: line('hint.bring.back', { k: total - verdict.benchCount }) };
  }
  return { tone: 'building', title: line('feedback.split.three', { k: clusters(session.history.state).length }), detail: line('hint.split.two') };
}

// The cards of a take-away (Phase 22, design §5.2): the task while nothing has
// gone; a countdown's next step; more to send (the gap told on the first
// stops, GAP_TOLD_UNTIL; from partners never); too many sent (bring some
// back), or the wrong partner sent (bring it back, send the right one).
function takeAwayFeedback(session: LevelSession, line: (name: string, params?: Readonly<Record<string, number>>) => Line): AnswerFeedback {
  const { verdict } = session;
  const away = takeAwayAt(session)!;
  const left = away.start - away.take;
  const count = verdict.benchCount;
  const partners = session.whole.onMat !== undefined;
  const task = promptLine(session);
  if (onlyPreset(session) || onlyOnMat(session)) {
    return { tone: 'start', title: line('feedback.start'), detail: task };
  }
  if (session.step > 0 && count === away.start) {
    return { tone: 'building', title: line('prompt.countdown'), detail: task };
  }
  if (count > left) {
    if (partners) {
      return { tone: 'building', title: line('feedback.send.notyet', { k: away.take }), detail: partnerTakeAwayLine(session)?.line ?? task };
    }
    const gap = count - left;
    return gapTold(session)
      ? { tone: 'building', title: line('feedback.send.more', { k: gap }), detail: line('hint.send.home', { k: gap }) }
      : { tone: 'building', title: line('feedback.send.notyet', { k: away.take }), detail: task };
  }
  if (partners) {
    return { tone: 'adjust', title: line('feedback.send.wrong', { x: away.start - count, k: away.take }), detail: partnerTakeAwayLine(session)?.line ?? task };
  }
  return { tone: 'adjust', title: line('feedback.send.toomany', { k: left - count }), detail: line('hint.bring.back', { k: left - count }) };
}

// Feedback describes a committed answer, not an in-flight drag. An incomplete
// collection is encouragement; enough blocks in the wrong arrangement gets an
// actionable correction. Colours alone never carry the verdict.
export function feedbackFor(session: LevelSession): AnswerFeedback {
  const { puzzle, verdict } = session;
  const q = puzzle.question;
  const target = q.kind === 'addition_exact' ? q.operands[0] + q.operands[1] : q.kind === 'sum_composition' ? q.sum : q.kind === 'split' ? q.total : q.target;
  const line = (name: string, params: Readonly<Record<string, number>> = {}): Line => ({ key: copyKey(name), params });
  if (verdict.matched) {
    return { tone: 'success', title: line('feedback.success'), detail: matchedFeedback(session) };
  }
  // Take-away Island (Phase 22) has its own cards.
  if (q.kind === 'split') {
    return splitFeedback(session, line);
  }
  if (session.whole.takeAway !== undefined) {
    return takeAwayFeedback(session, line);
  }
  // One way made on a stop asked two ways, still on the mat (alone, or left
  // standing while the next way is built beside it): build another (like "now
  // a new shape!" for a stop in steps, review L).
  if (sameWayAgain(session)) {
    return { tone: 'building', title: line('feedback.another'), detail: line('hint.another-way', { n: target }) };
  }
  // A "who's missing?" stop opens with a partner on the mat, and a "send the
  // extra away" stop with too many (Phase 21): that is the start too. Once they
  // have gone back, "here is 2" (or "too many") is no longer true, so an empty
  // mat there asks for two partners.
  const opening = onlyGiven(session) || onlyOnMat(session);
  if (verdict.benchCount === 0 || opening) {
    const dealt = puzzle.given !== undefined || puzzle.onMat !== undefined;
    // A Shape Island picture (Phase 23b): into the shadow, or, with no shadow
    // yet, like the little picture.
    const picture = pictureOpening(session);
    return {
      tone: 'start',
      title: line('feedback.start'),
      detail: picture ?? (dealt && !opening ? line('prompt.sum_composition', { n: target }) : { key: puzzle.prompt, params: promptParams(puzzle) }),
    };
  }
  // A picture's shadow on the mat (Phase 23b, PRD §4.2.5): part of it still
  // empty, or a piece sticking out of it. Building, not mistakes: the judge
  // takes the picture anywhere, so neither sounds the "hmm".
  const inShadow = shadowCard(session);
  if (inShadow !== null) {
    return inShadow;
  }
  // Two other partners joined that make the same total (3 + 1 on a 2 + 2 stop):
  // a discovery, said as one (Phase 20, play review F5), then which two to find.
  const found = verdict.reason === 'groups-mismatch' ? sameSum(session) : null;
  if (found !== null) {
    const { x, y, n, a, b } = found.line.params as Readonly<Record<'x' | 'y' | 'n' | 'a' | 'b', number>>;
    return { tone: 'building', title: line('feedback.same-sum', { x, y, n }), detail: line('hint.find', { a, b }) };
  }
  const detail = hintFor(session);
  if (verdict.reason === 'count-mismatch') {
    const fewer = verdict.benchCount < target;
    if (fewer && (q.kind === 'addition_exact' || q.kind === 'sum_composition')) {
      const mat = matOf(session);
      const selected = [...mat.groups.values()]
        .filter((g) => g.unitIds.every((u) => mat.bench.has(u)))
        .map((g) => g.unitIds.length);
      const pairs = q.kind === 'addition_exact' ? [q.operands] : q.allowed;
      const canFinish = pairs.some((pair) => {
        const remaining: number[] = [...pair];
        return selected.every((size) => {
          const i = remaining.indexOf(size);
          if (i === -1) {
            return false;
          }
          remaining.splice(i, 1);
          return true;
        });
      });
      if (!canFinish) {
        return { tone: 'adjust', title: line('feedback.swap'), detail };
      }
    }
    // A quantity stop can be stuck short too: nothing left in the tray adds up
    // to exactly what is missing, so adding alone cannot finish it.
    if (fewer && (detail.key === 'hint.stuck.block' || detail.key === 'hint.swap.partner')) {
      return { tone: 'adjust', title: line('feedback.stuck', { n: target }), detail };
    }
    // "3 more blocks to go" beside a 2 on a make-5 stop is the answer: say only
    // "not 5 yet". So it is on every free sum (Phase 20, play review Q5: a 1 on
    // the make-5 boss said "4 more to go" beside a 4 in the tray).
    if (fewer && (puzzle.given !== undefined || q.kind === 'sum_composition')) {
      return { tone: 'building', title: line('feedback.notyet', { n: target }), detail };
    }
    const difference = Math.abs(target - verdict.benchCount);
    const key = `${fewer ? 'feedback.fewer' : 'feedback.more'}${difference === 1 ? '.one' : ''}`;
    return { tone: fewer ? 'building' : 'adjust', title: line(key, { n: difference }), detail };
  }
  // A step done, the next picture to make with the same blocks: that is the
  // next thing to build, not a mistake.
  if (session.step > 0 && verdict.reason === 'shape-mismatch') {
    return { tone: 'building', title: line('feedback.change'), detail };
  }
  // Right count, but partners that cannot make the picture however they are
  // moved (2 + 4 on the stairs, Phase 21): the partners need changing, not the shape.
  const key = verdict.reason === 'shape-mismatch' ? (shapeInReach(session) ? 'feedback.shape' : 'feedback.partners')
    : verdict.reason === 'groups-mismatch' ? 'feedback.partners' : 'feedback.join';
  return { tone: 'adjust', title: line(key), detail };
}

// The card's line on an empty mat at a Shape Island picture: into the shadow
// while it is drawn; else build it like the little picture (n7, n8 before
// help brings the shadow). Null on every other stop, and on a picture in steps.
function pictureOpening(session: LevelSession): Line | null {
  const { whole, shadow } = session;
  if (shadow === null) {
    return null;
  }
  if (shadow.shown) {
    return { key: copyKey('hint.shadow.start'), params: {} };
  }
  return whole.picture === undefined ? null : { key: copyKey(`hint.picture.look.${whole.picture}`), params: {} };
}

// What is on the mat against the shadow: the pieces (partners whole, single
// blocks one by one) with a block outside it, and how many lie inside.
interface ShadowMat {
  readonly cells: ReadonlyArray<Cell>;
  readonly gap: ReadonlyArray<Cell>;
  readonly out: ReadonlyArray<Piece>;
  readonly inside: number;
}

function shadowMat(session: LevelSession): ShadowMat | null {
  const view = shadowView(session);
  if (view === null || session.verdict.matched) {
    return null;
  }
  const state = matOf(session);
  const shadow = new Set(view.cells.map((c) => `${c.x},${c.y}`));
  const inGroup = grouped(state);
  const pieces: Piece[] = [
    ...benchPartners(state).map((g) => ({ id: g.id as string, shape: g.unitIds.map((u) => state.bench.get(u)!) })),
    ...[...state.bench.entries()].filter(([u]) => !inGroup.has(u)).map(([u, c]) => ({ id: u as string, shape: [c] })),
  ];
  const isIn = (p: Piece) => p.shape.every((c) => shadow.has(`${c.x},${c.y}`));
  const filled = new Set([...state.bench.values()].map((c) => `${c.x},${c.y}`));
  return { cells: view.cells, gap: view.cells.filter((c) => !filled.has(`${c.x},${c.y}`)), out: pieces.filter((p) => !isIn(p)), inside: pieces.filter(isIn).length };
}

// The shadow's cards (PRD §4.2.5). Too many, or the right count of partners
// that cannot make the picture, keep their own cards (a decoy to send back).
function shadowCard(session: LevelSession): AnswerFeedback | null {
  const mat = shadowMat(session);
  const q = session.puzzle.question;
  // (Past a step, the right count on the last picture's blocks is "now a new shape!".)
  if (mat === null || q.kind !== 'quantity_shape' || session.verdict.benchCount > q.target || (session.verdict.benchCount === q.target && (!shapeInReach(session) || session.step > 0))) {
    return null;
  }
  if (mat.out.length > 0 && mat.inside > 0) {
    return { tone: 'building', title: { key: copyKey('feedback.shadow.out'), params: {} }, detail: { key: copyKey('hint.shadow.move'), params: {} } };
  }
  if (mat.out.length === 0 && session.verdict.benchCount < q.target) {
    return { tone: 'building', title: { key: copyKey('feedback.shadow.gap'), params: {} }, detail: { key: copyKey('hint.shadow.here'), params: {} } };
  }
  return null;
}

// What is still in the tray, as pieces to fill the shadow with: each partner
// (its shape from its top-left) and each single block.
function trayPieces(state: BenchState): ReadonlyArray<Piece> {
  const inGroup = grouped(state);
  return [
    ...trayPartners(state).map((g) => ({ id: g.id as string, shape: g.shape })),
    ...state.tray.flatMap((t) => (t.unitId === null || inGroup.has(t.unitId) ? [] : [{ id: t.unitId as string, shape: [{ x: 0, y: 0 }] }])),
  ];
}

// The next step into the shadow: a piece to bring, one on the mat to move, or
// one to send back (a decoy, or two pieces each on the other's place).
type ShadowStep = (Placement & { readonly kind: 'bring' | 'move' }) | { readonly kind: 'send'; readonly id: string; readonly n: number };

// While pieces from the tray fill what is empty, the biggest of them first (the
// rocket's fins before the 1s on top; PRD §4.2.5). Else something on the mat is
// in the way (Phase 28, review pedagogy-3: help went dark there): the nearest
// way to the picture (shadow.ts nearestWay) says what to move into the shadow,
// and where, or what to send back; then what to bring.
function shadowStep(session: LevelSession): ShadowStep | null {
  const mat = shadowMat(session);
  if (mat === null) {
    return null;
  }
  const state = session.history.state;
  const biggest = (list: ReadonlyArray<Placement>) => list.reduce((best, p) => (p.cells.length > best.cells.length ? p : best));
  const plan = mat.out.length > 0 ? null : fill(mat.gap, trayPieces(state));
  if (plan !== null) {
    return { ...biggest(plan), kind: 'bring' };
  }
  const inGroup = grouped(state);
  const laid: ReadonlyArray<PieceAt> = [
    ...benchPartners(state).map((g) => {
      // (A shape's own corner need not be 0,0: a lone block dealt as the head of its row.)
      const least = (cells: ReadonlyArray<Cell>, axis: 'x' | 'y') => Math.min(...cells.map((c) => c[axis]));
      const on = g.unitIds.map((u) => state.bench.get(u)!);
      return { id: g.id as string, shape: g.shape, at: { x: least(on, 'x') - least(g.shape, 'x'), y: least(on, 'y') - least(g.shape, 'y') } };
    }),
    ...[...state.bench.entries()].filter(([u]) => !inGroup.has(u)).map(([u, c]) => ({ id: u as string, shape: [{ x: 0, y: 0 }], at: c })),
  ];
  const way = nearestWay(mat.cells, [...laid, ...trayPieces(state).map((p) => ({ ...p, at: null }))]);
  if (way === null) {
    return null;
  }
  const cellsOf = (p: PieceAt) => p.shape.map((c) => ({ x: c.x + p.at!.x, y: c.y + p.at!.y }));
  const wrong = laid.filter((p) => !way.some((w) => w.id === p.id && w.origin.x === p.at!.x && w.origin.y === p.at!.y));
  const isFree = (p: PieceAt, c: Cell) => laid.every((o) => o === p || cellsOf(o).every((x) => x.x !== c.x || x.y !== c.y));
  const goes = wrong.flatMap((p) => way.filter((w) => w.id === p.id && w.cells.every((c) => isFree(p, c))));
  if (goes.length > 0) {
    return { ...biggest(goes), kind: 'move' };
  }
  const [back] = [...wrong].sort((a, b) => Number(way.some((w) => w.id === a.id)) - Number(way.some((w) => w.id === b.id)));
  if (back !== undefined) {
    return { kind: 'send', id: back.id, n: back.shape.length };
  }
  return { ...biggest(way.filter((w) => laid.every((p) => p.id !== w.id))), kind: 'bring' };
}

// The next piece into the shadow, and where ("put the 3 in the shadow", "put
// the 1 here", "move the 4 into the shadow"); null when there is none, or
// something is to be sent back first.
export function shadowNext(session: LevelSession): Placement | null {
  const step = shadowStep(session);
  return step === null || step.kind === 'send' ? null : { id: step.id, origin: step.origin, cells: step.cells };
}

// Can these pieces cover an accepted turn of the picture exactly, moved but
// never turned (a partner is rigid, and its shape is the one it was dealt
// with): every partner inside, single blocks on the cells left? A shape stop
// built from partners can have the right count and no way to the picture
// (Phase 21: 2 + 4 is 6 blocks, and no stairs).
export function covers(shapes: ReadonlyArray<ReadonlyArray<Cell>>, loose: number, q: Extract<Question, { kind: 'quantity_shape' }>): boolean {
  if (shapes.reduce((a, x) => a + x.length, loose) !== q.template.cells.length) {
    return false;
  }
  const key = (c: Cell) => `${c.x},${c.y}`;
  return variants(q.template, q.symmetry ?? DEFAULT_SYMMETRY).some((cells) => {
    const inside = new Set(cells.map(key));
    const place = (left: ReadonlyArray<ReadonlyArray<Cell>>, taken: ReadonlySet<string>): boolean => {
      const [shape, ...rest] = left;
      if (shape === undefined) {
        return true;
      }
      const head = shape[0]!;
      return cells.some((c) => {
        const mine = shape.map((x) => key({ x: x.x - head.x + c.x, y: x.y - head.y + c.y }));
        return mine.every((k) => inside.has(k) && !taken.has(k)) && place(rest, new Set([...taken, ...mine]));
      });
    };
    return place(shapes, new Set());
  });
}

// The mat as it is could make the picture, if moved about.
function shapeInReach(session: LevelSession): boolean {
  const q = session.puzzle.question;
  if (q.kind !== 'quantity_shape') {
    return true;
  }
  const state = matOf(session);
  const partners = benchPartners(state);
  const inGroup = grouped(state);
  return covers(partners.map((g) => g.shape), [...state.bench.keys()].filter((u) => !inGroup.has(u)).length, q);
}

function grouped(state: BenchState): ReadonlySet<UnitId> {
  const out = new Set<UnitId>();
  for (const g of state.groups.values()) {
    for (const u of g.unitIds) {
      out.add(u);
    }
  }
  return out;
}

// The success line names what was built; a free sum names the pair the child chose,
// matching the badge (2 + 3 = 5), not just the total.
export function matchedFeedback(session: LevelSession): Line {
  const q = session.puzzle.question;
  // A take-away reads as it happened (Phase 22): "5 take away 2 leaves 3"; a split names its piles.
  const away = takeAwayAt(session);
  if (away !== null) {
    return { key: copyKey('feedback.matched.take_away'), params: { n: away.start, k: away.take, r: away.start - away.take } };
  }
  if (q.kind === 'split') {
    const parts = solvedParts(session);
    return parts === null ? { key: copyKey('feedback.matched.quantity'), params: { n: q.total } } : { key: copyKey('feedback.matched.split'), params: { n: q.total, a: parts[0], b: parts[1] } };
  }
  if (q.kind === 'quantity' || q.kind === 'quantity_shape') {
    // The last picture of a stop in steps: the same blocks, a new shape (Phase 20, F5).
    if (session.step > 0 && session.whole.steps !== undefined) {
      return { key: copyKey('feedback.matched.same'), params: { n: q.target } };
    }
    // A Shape Island picture says what it is (Phase 23b): "A mushroom!"; the
    // rocket blasts off. Its parts are said when the card is tapped (partsLine).
    const picture = session.whole.picture;
    if (picture !== undefined) {
      return { key: copyKey(picture === 'rocket' ? 'feedback.launch' : `feedback.matched.picture.${picture}`), params: {} };
    }
    // Made of parts (a 5, a 3 and a 1): name them, left to right (Phase 20, F5).
    const parts = partsOf(session.history.state);
    if (parts.length >= 2 && parts.length <= MAX_PARTS) {
      const names = ['a', 'b', 'c', 'd', 'e'];
      return { key: copyKey(`feedback.matched.parts.${parts.length}`), params: Object.fromEntries([...parts.map((n, i) => [names[i]!, n]), ['n', q.target]]) };
    }
    if (q.kind === 'quantity_shape') {
      return { key: copyKey('feedback.matched.shape'), params: { n: q.target } };
    }
    return { key: copyKey(q.target === 1 ? 'feedback.matched.quantity.one' : 'feedback.matched.quantity'), params: { n: q.target } };
  }
  const total = q.kind === 'sum_composition' ? q.sum : q.operands[0] + q.operands[1];
  const parts = solvedParts(session);
  return parts === null
    ? { key: copyKey('feedback.matched.quantity'), params: { n: total } }
    : { key: copyKey('feedback.matched.addition'), params: { a: parts[0], b: parts[1], n: total } };
}

// What a right picture is made of, said when the card is tapped (PRD §4.2.6,
// SHAPE_CLOUD_ON_PASS 'count'): "3, 1, 1 and 1, 6 in all"; null for one piece
// or more than MAX_PARTS.
export function partsLine(session: LevelSession): Line | null {
  const q = session.puzzle.question;
  const parts = partsOf(session.history.state);
  if (q.kind !== 'quantity_shape' || parts.length < 2 || parts.length > MAX_PARTS) {
    return null;
  }
  const names = ['a', 'b', 'c', 'd', 'e'];
  return { key: copyKey(`feedback.matched.parts.${parts.length}`), params: Object.fromEntries([...parts.map((n, i) => [names[i]!, n]), ['n', q.target]]) };
}

// The longest list of parts a success line names (feedback.matched.parts.2 … 5).
const MAX_PARTS = 5;

// The parts of a right quantity: each partner on the mat, and each group of
// touching single blocks, left (then top) first.
export function partsOf(state: BenchState): ReadonlyArray<number> {
  const inGroup = grouped(state);
  const at = (units: ReadonlyArray<UnitId>) => {
    const cells = units.map((u) => state.bench.get(u)!);
    return { x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)) };
  };
  const partners = benchPartners(state).map((g) => ({ n: size(g), ...at(g.unitIds) }));
  const loose = clusters(state)
    .map((c) => c.unitIds.filter((u) => !inGroup.has(u)))
    .filter((units) => units.length > 0)
    .map((units) => ({ n: units.length, ...at(units) }));
  return [...partners, ...loose].sort((a, b) => a.x - b.x || a.y - b.y).map((p) => p.n);
}

// Can exactly `gap` more blocks be added from what is left in the tray: some of
// these partners plus at most `loose` single blocks? Trays hold a handful of
// partners, so trying every subset is cheap.
function canFill(gap: number, partners: ReadonlyArray<number>, loose: number): boolean {
  if (gap >= 0 && gap <= loose) {
    return true;
  }
  return partners.some((size, i) => size <= gap && canFill(gap - size, partners.filter((_, j) => j !== i), loose));
}

// Too few or too many for a quantity stop, phrased by the material that can fix it.
// A "keep adding" hint is only given when adding can still reach the target;
// otherwise the hint makes room first, so a hint never leads into a dead end.
function countHint(state: BenchState, target: number, count: number): Line {
  const inGroup = grouped(state);
  const looseOnBench = [...state.bench.keys()].filter((u) => !inGroup.has(u)).length;
  if (count > target) {
    return { key: copyKey(looseOnBench > 0 ? 'hint.count-mismatch.more' : 'hint.more.partner'), params: { n: target } };
  }
  const missing = target - count;
  const inTray = new Set(state.tray.flatMap((s) => (s.unitId === null ? [] : [s.unitId])));
  const partners = [...state.groups.values()].filter((g) => g.unitIds.every((u) => inTray.has(u))).map((g) => g.unitIds.length);
  const loose = [...inTray].filter((u) => !inGroup.has(u)).length;
  if (canFill(missing, partners, loose)) {
    const partnerStep = partners.some((size, i) => size <= missing && canFill(missing - size, partners.filter((_, j) => j !== i), loose));
    // Single blocks only: as many as the title says are missing (Phase 20, Q6).
    return partnerStep
      ? { key: copyKey('hint.fewer.partner'), params: { n: target } }
      : missing === 1
        ? { key: copyKey('hint.count-mismatch.fewer'), params: { n: target } }
        : { key: copyKey('hint.fewer.blocks'), params: { n: target, k: missing } };
  }
  // Stuck short: put single blocks back when that makes room for a partner
  // (they return to the tray, so they count as loose again); else trade a partner.
  for (let k = 1; k <= looseOnBench; k += 1) {
    if (canFill(missing + k, partners, loose + k)) {
      return { key: copyKey('hint.stuck.block'), params: {} };
    }
  }
  return { key: copyKey('hint.swap.partner'), params: { n: target } };
}

// Partners on the bench, left (then top) first: the order the badge shows them in.
function leftToRight(state: BenchState, groups: ReadonlyArray<Group>): ReadonlyArray<Group> {
  const at = (g: Group) => {
    const cells = g.unitIds.map((u) => state.bench.get(u)!);
    return { x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)) };
  };
  return [...groups].sort((a, b) => at(a).x - at(b).x || at(a).y - at(b).y);
}

// Two right partners on the bench that still have to touch: their sizes, left
// (then top) first, the order the badge will show them in.
function apartPair(state: BenchState): readonly [number, number] {
  const parts = leftToRight(state, benchPartners(state));
  return [parts[0]?.unitIds.length ?? 0, parts[1]?.unitIds.length ?? 0];
}

// The line the card shows and the voice says on its own (help level 1). It
// names the move, never which partner: choosing is the child's thinking. It may
// point at what it talks about when that gives nothing away (see guidanceFor).
export function hintFor(session: LevelSession): Line {
  const { verdict, puzzle } = session;
  const state = matOf(session);
  const q = puzzle.question;
  if (verdict.matched) {
    return matchedFeedback(session);
  }
  // Take-away Island's cards carry their own line (Phase 22).
  if (q.kind === 'split' || session.whole.takeAway !== undefined) {
    return feedbackFor(session).detail;
  }
  switch (q.kind) {
    case 'quantity':
    case 'quantity_shape':
      if (verdict.reason === 'count-mismatch') {
        return countHint(state, q.target, verdict.benchCount);
      }
      // Partners that cannot make the picture: change one (asked-for help names which).
      if (verdict.reason === 'shape-mismatch' && !shapeInReach(session)) {
        return { key: copyKey('feedback.swap'), params: {} };
      }
      return { key: copyKey(verdict.reason === 'not-one-cluster' ? 'hint.not-one-cluster' : 'hint.shape-mismatch'), params: {} };
    case 'addition_exact': {
      const [a, b] = q.operands;
      if (verdict.reason === 'count-mismatch' && verdict.benchCount > a + b) {
        return { key: copyKey('hint.more.partner'), params: { n: a + b } };
      }
      if (verdict.reason === 'not-merged') {
        const [x, y] = apartPair(state);
        return { key: copyKey('hint.not-merged'), params: { a: x, b: y } };
      }
      return { key: copyKey('hint.groups-mismatch'), params: { a, b } };
    }
    case 'sum_composition':
      if (verdict.reason === 'count-mismatch' && verdict.benchCount > q.sum) {
        return { key: copyKey('hint.more.partner'), params: { n: q.sum } };
      }
      if (verdict.reason === 'not-merged') {
        const [x, y] = apartPair(state);
        return { key: copyKey('hint.not-merged'), params: { a: x, b: y } };
      }
      return { key: copyKey('hint.sum-pair'), params: { n: q.sum } };
  }
}

// What the screen lights up while a line is said: partners (group ids) and
// single blocks (unit ids) on the bench or in the tray, and the little shape
// picture beside the target.
export interface AnswerFocus {
  readonly objects: ReadonlyArray<string>;
  readonly template: boolean;
  // Cells of a picture's shadow to glow (Phase 23b: "this bit is missing").
  readonly cells?: ReadonlyArray<Cell>;
}

export interface Guidance {
  readonly line: Line;
  readonly focus: AnswerFocus;
}

const NO_FOCUS: AnswerFocus = { objects: [], template: false };

function benchPartners(state: BenchState): ReadonlyArray<Group> {
  return [...state.groups.values()].filter((g) => g.unitIds.every((u) => state.bench.has(u)));
}

function trayPartners(state: BenchState): ReadonlyArray<Group> {
  return [...state.groups.values()].filter((g) => g.unitIds.every((u) => !state.bench.has(u)));
}

// Loose blocks on the bench, last in reading order first (the likeliest to put back).
function benchLoose(state: BenchState): ReadonlyArray<UnitId> {
  const inGroup = grouped(state);
  return [...state.bench.entries()]
    .filter(([u]) => !inGroup.has(u))
    .sort(([, a], [, b]) => b.y - a.y || b.x - a.x)
    .map(([u]) => u);
}

function trayLooseCount(state: BenchState): number {
  const inGroup = grouped(state);
  return state.tray.filter((t) => t.unitId !== null && !inGroup.has(t.unitId)).length;
}

const size = (g: Group): number => g.unitIds.length;

// Level 1, pointing only where that gives nothing away: the shape picture for
// a shape stop, the blocks that stand apart, the two partners that must touch.
function lookHere(session: LevelSession): AnswerFocus {
  const { puzzle, verdict } = session;
  const state = matOf(session);
  if (verdict.matched) {
    return NO_FOCUS;
  }
  const template = puzzle.question.kind === 'quantity_shape' && (verdict.benchCount === 0 || (verdict.reason === 'shape-mismatch' && shapeInReach(session)));
  // A split (Phase 22): the whole row while it is whole; the smallest pile when
  // there are too many; the blocks in the tray when some went home. A take-away
  // from partners: the partners on the mat (and their badges).
  if (puzzle.question.kind === 'split') {
    if (onlyPreset(session)) {
      return { objects: [...state.bench.keys()], template: false };
    }
    if (verdict.reason === 'parts-mismatch') {
      const smallest = clusters(state).reduce((a, b) => (b.unitIds.length < a.unitIds.length ? b : a));
      return { objects: [...smallest.unitIds], template: false };
    }
    if (verdict.reason === 'count-mismatch') {
      return { objects: state.tray.flatMap((t) => (t.unitId === null ? [] : [t.unitId])), template: false };
    }
    return NO_FOCUS;
  }
  if (session.whole.takeAway !== undefined && session.whole.onMat !== undefined) {
    return { objects: benchPartners(state).map((g) => g.id), template: false };
  }
  if (verdict.reason === 'not-one-cluster') {
    // Everything outside the biggest group of touching blocks.
    const parts = clusters(state).map((c) => c.unitIds);
    const biggest = parts.reduce((a, b) => (b.length > a.length ? b : a), [] as ReadonlyArray<UnitId>);
    return { objects: parts.filter((c) => c !== biggest).flat(), template };
  }
  if (verdict.reason === 'not-merged') {
    return { objects: benchPartners(state).map((g) => g.id), template };
  }
  return { objects: [], template };
}

// A quantity stop: the shortest run of whole moves (send a partner back, bring
// one, put a block back, take one) that makes the count right, found by a
// breadth-first search over what is where (a handful of partners and spares,
// so this is tiny). The help names its first step: what to send back or put
// back, and the partner to bring right after, if that is next. Null when the
// next step is only to keep adding (that is building, not a correction).
// `accepts`: whether the partners and single blocks of an end state could
// make what the stop asks (a shape stop: cover its picture); every count is
// fine for a quantity stop.
function quantityPlan(state: BenchState, target: number, accepts: (shapes: ReadonlyArray<ReadonlyArray<Cell>>, loose: number) => boolean = () => true): Guidance | null {
  const groups = [...state.groups.values()];
  const onBench = groups.map((g) => g.unitIds.every((u) => state.bench.has(u)));
  const loose = benchLoose(state);
  const totalLoose = loose.length + trayLooseCount(state);
  type Move = { readonly kind: 'send' | 'bring'; readonly i: number } | { readonly kind: 'return' | 'take' };
  const key = (mask: number, k: number) => mask * 64 + k;
  const startMask = onBench.reduce((m, on, i) => (on ? m | (1 << i) : m), 0);
  const total = (mask: number, k: number) => groups.reduce((sum, g, i) => (mask & (1 << i) ? sum + size(g) : sum), 0) + k;
  const done = (mask: number, k: number) => total(mask, k) === target && accepts(groups.filter((_, i) => mask & (1 << i)).map((g) => g.shape), k);
  const seen = new Map<number, ReadonlyArray<Move>>([[key(startMask, loose.length), []]]);
  const queue: [number, number][] = [[startMask, loose.length]];
  let path: ReadonlyArray<Move> | null = done(startMask, loose.length) ? [] : null;
  while (path === null && queue.length > 0) {
    const [mask, k] = queue.shift()!;
    const sofar = seen.get(key(mask, k))!;
    // Taking away before adding: among equally short plans the help starts with
    // what to send back, then says what to bring.
    const next: [number, number, Move][] = [];
    groups.forEach((_, i) => {
      if (mask & (1 << i)) {
        next.push([mask & ~(1 << i), k, { kind: 'send', i }]);
      }
    });
    if (k > 0) {
      next.push([mask, k - 1, { kind: 'return' }]);
    }
    groups.forEach((_, i) => {
      if ((mask & (1 << i)) === 0) {
        next.push([mask | (1 << i), k, { kind: 'bring', i }]);
      }
    });
    if (k < totalLoose) {
      next.push([mask, k + 1, { kind: 'take' }]);
    }
    for (const [m, kk, move] of next) {
      if (seen.has(key(m, kk))) {
        continue;
      }
      const moves = [...sofar, move];
      seen.set(key(m, kk), moves);
      if (done(m, kk)) {
        path = moves;
        break;
      }
      queue.push([m, kk]);
    }
  }
  if (path === null) {
    return null;
  }
  const removals = path.slice(0, path.findIndex((m) => m.kind === 'bring' || m.kind === 'take') === -1 ? path.length : path.findIndex((m) => m.kind === 'bring' || m.kind === 'take'));
  if (removals.length === 0) {
    return null;
  }
  const sends = removals.flatMap((m) => (m.kind === 'send' ? [groups[m.i]!] : []));
  const returns = removals.filter((m) => m.kind === 'return').length;
  const after = path[removals.length];
  const bring = after?.kind === 'bring' ? groups[after.i]! : null;
  const line = (name: string, params: Readonly<Record<string, number>>): Line => ({ key: copyKey(name), params });
  const focus = (objects: ReadonlyArray<string>): AnswerFocus => ({ objects, template: false });
  if (sends.length === 0) {
    return bring === null
      ? { line: line('hint.count-mismatch.more', { n: target }), focus: focus(loose.slice(0, returns)) }
      : { line: line('hint.stuck.named', { k: returns, a: size(bring) }), focus: focus([...loose.slice(0, returns), bring.id]) };
  }
  const [first] = sends;
  if (sends.length === 1 && returns === 0 && bring !== null) {
    return { line: line('hint.swap.pair', { a: size(first!), b: size(bring) }), focus: focus([first!.id, bring.id]) };
  }
  return { line: line('hint.send', { a: size(first!) }), focus: focus([first!.id]) };
}

// Two-partner stops: the allowed pair the bench is closest to, and the partners
// to send back and bring to reach it.
function pairPlan(state: BenchState, pairs: ReadonlyArray<readonly [number, number]>): Guidance | null {
  const bench = benchPartners(state);
  const tray = trayPartners(state);
  let best: { send: Group[]; bring: Group[] } | null = null;
  for (const pair of pairs) {
    const wanted = [...pair];
    const send: Group[] = [];
    for (const g of bench) {
      const i = wanted.indexOf(size(g));
      if (i === -1) {
        send.push(g);
      } else {
        wanted.splice(i, 1);
      }
    }
    const pool = [...tray];
    const bring: Group[] = [];
    for (const n of wanted) {
      const i = pool.findIndex((g) => size(g) === n);
      if (i === -1) {
        bring.length = 0;
        break;
      }
      bring.push(pool[i]!);
      pool.splice(i, 1);
    }
    if (bring.length !== wanted.length) {
      continue;
    }
    if (best === null || send.length + bring.length < best.send.length + best.bring.length) {
      best = { send, bring };
    }
  }
  if (best === null) {
    return null;
  }
  // Nothing to send back, one partner to bring: only the other half is
  // missing (a "who's missing?" stop that is not there yet). Name it, light it.
  if (best.send.length === 0) {
    const [bring] = best.bring;
    return best.bring.length === 1 ? { line: { key: copyKey('hint.bring'), params: { a: size(bring!) } }, focus: { objects: [bring!.id], template: false } } : null;
  }
  // Two other partners that make the same total (5 + 2 on a 3 + 4 stop): say
  // so, then which two to find, and light all four: the pair to send back on
  // the mat and the pair to bring from the tray (2026-10-16 review A-4 / C-2:
  // the child got the total right and saw nothing lit at all).
  const total = (pairs[0]?.[0] ?? 0) + (pairs[0]?.[1] ?? 0);
  if (best.send.length === 2 && best.bring.length === 2 && best.send.reduce((sum, g) => sum + size(g), 0) === total) {
    const [x, y] = leftToRight(state, best.send);
    const [a, b] = best.bring;
    return {
      line: { key: copyKey('hint.same-sum'), params: { x: size(x!), y: size(y!), n: total, a: size(a!), b: size(b!) } },
      focus: { objects: [x!.id, y!.id, a!.id, b!.id], template: false },
    };
  }
  // What lights up is exactly what the line names.
  const [send] = best.send;
  if (best.send.length === 1 && best.bring.length === 1) {
    return { line: { key: copyKey('hint.swap.pair'), params: { a: size(send!), b: size(best.bring[0]!) } }, focus: { objects: [send!.id, best.bring[0]!.id], template: false } };
  }
  // One to send back, or more (three partners on the mat, as a quantity stop
  // does): name one; asked again, help names the next. Naming nothing here left
  // "find two partners" with three on the mat, and a child adding a fourth.
  return { line: { key: copyKey('hint.send'), params: { a: size(send!) } }, focus: { objects: [send!.id], template: false } };
}

// Two other partners joined that make the stop's total (5 + 2 on a 3 + 4
// stop, 3 + 1 on a 2 + 2 stop): the same-sum help line, naming the two to
// find, with all four lit. Null when the mat is anything else.
function sameSum(session: LevelSession): Guidance | null {
  const q = session.puzzle.question;
  const state = matOf(session);
  const bench = benchPartners(state);
  if (q.kind === 'quantity' || q.kind === 'quantity_shape' || q.kind === 'split' || bench.length !== 2 || !areTouching(state, bench[0]!, bench[1]!)) {
    return null;
  }
  const plan = pairPlan(state, q.kind === 'addition_exact' ? [q.operands] : q.allowed);
  return plan !== null && plan.line.key === copyKey('hint.same-sum') ? plan : null;
}

// Whether asked-for help (level 2) has something to name: a mistake, and
// building states where naming is the help (Phase 19): one way made on a stop
// asked two ways, the other half not there yet on a "who's missing?" stop
// (whose card title no longer says how many are missing), and two other
// partners that make the total too (Phase 20).
// The opening of a "send the extra away" stop asks too (Phase 21): it is too
// many, and the help climbs to which one to send back.
// A split's and a take-away's openings and building states ask too (Phase
// 22): the help climbs from the task to the move (pull the last block away;
// send 2 home, 3 stay; bring the 4 back, send the 2).
export function asksForHelp(session: LevelSession, f: AnswerFeedback = feedbackFor(session)): boolean {
  const takeAwayIsland = session.puzzle.question.kind === 'split' || session.whole.takeAway !== undefined;
  // A Shape Island picture (Phase 23b): its opening, its shadow's cards, and
  // whenever blocks are missing (Phase 28: "3 more to go" asked for help and
  // nothing lit up).
  const shadowAsks = session.shadow !== null && f.tone !== 'success' && (f.tone === 'start' || blocksMissing(session) > 0 || [copyKey('feedback.shadow.out'), copyKey('feedback.change')].includes(f.title.key));
  return (
    shadowAsks ||
    f.tone === 'adjust' ||
    onlyOnMat(session) ||
    onlyPreset(session) ||
    (f.tone === 'building' && (takeAwayIsland || sameWayAgain(session) || session.whole.given !== undefined || session.whole.onMat !== undefined || f.title.key === copyKey('feedback.same-sum')))
  );
}

// The whole help on a split (Phase 22): the last block to pull away; past a
// split made, the block whose move makes a new one; a pile too many: push the
// smallest back; blocks in the tray: how many to bring back.
function splitPlan(session: LevelSession): Guidance | null {
  const q = session.puzzle.question;
  const { verdict } = session;
  const state = session.history.state;
  if (q.kind !== 'split') {
    return null;
  }
  const move = demoMove(session);
  const mover = move?.type === 'move' ? [move.unitId as string] : [];
  if (onlyPreset(session)) {
    return session.used.length > 0
      ? { line: { key: copyKey('hint.split.another'), params: {} }, focus: { objects: mover, template: false } }
      : { line: { key: copyKey('hint.pull.right'), params: {} }, focus: { objects: mover, template: false } };
  }
  if (verdict.reason === 'split-used') {
    return { line: { key: copyKey('hint.split.another'), params: {} }, focus: { objects: [], template: false } };
  }
  if (verdict.reason === 'count-mismatch') {
    return { line: { key: copyKey('hint.bring.back'), params: { k: q.total - verdict.benchCount } }, focus: { objects: state.tray.flatMap((t) => (t.unitId === null ? [] : [t.unitId])), template: false } };
  }
  const smallest = clusters(state).reduce((a, b) => (b.unitIds.length < a.unitIds.length ? b : a));
  return { line: { key: copyKey('hint.split.two'), params: {} }, focus: { objects: [...smallest.unitIds], template: false } };
}

// The whole help on a take-away (Phase 22): of single blocks, how many to send
// and how many stay (lighting the blocks to send, from the right), or how many
// to bring back (lighting them in the tray); from partners, partnerTakeAwayLine.
function takeAwayPlan(session: LevelSession): Guidance | null {
  const away = takeAwayAt(session);
  if (away === null) {
    return null;
  }
  if (session.whole.onMat !== undefined) {
    return partnerTakeAwayLine(session);
  }
  const state = session.history.state;
  const left = away.start - away.take;
  const count = state.bench.size;
  if (count > left) {
    const k = count - left;
    const fromRight = [...state.bench.entries()].sort(([, a], [, b]) => b.x - a.x || b.y - a.y).map(([u]) => u as string);
    return { line: { key: copyKey('hint.send.home.left'), params: { k, r: left } }, focus: { objects: fromRight.slice(0, k), template: false } };
  }
  if (count < left) {
    const k = left - count;
    const inTray = state.tray.flatMap((t) => (t.unitId === null ? [] : [t.unitId as string]));
    return { line: { key: copyKey('hint.bring.back'), params: { k } }, focus: { objects: inTray.slice(-k), template: false } };
  }
  return null;
}

// The way made stands on its own and nothing else is on the mat: make the
// next one beside it, lighting the two to bring (Phase 20, play review Q1: "it
// is 7 too, find 5 and 2" led the child to stack them on the first way). With
// no room beside it, the help sends the first way back as before.
function besidePlan(session: LevelSession): Guidance | null {
  const q = session.puzzle.question;
  if (q.kind !== 'sum_composition' || matOf(session).bench.size > 0 || !roomBeside(session)) {
    return null;
  }
  const state = session.history.state;
  const tray = trayPartners(state);
  for (const [a, b] of q.allowed) {
    const first = tray.find((g) => size(g) === a);
    const second = tray.find((g) => g !== first && size(g) === b);
    if (first !== undefined && second !== undefined) {
      return { line: { key: copyKey('hint.beside'), params: { n: q.sum } }, focus: { objects: [first.id, second.id], template: false } };
    }
  }
  return null;
}

// What to say and light up. Level 1 is the line said on its own (hintFor) with
// the pointers that give nothing away. Level 2 is help the child asked for (the
// card, the help button): it names the partner to send back or bring and
// lights it up; with nothing to name it stays at level 1. Building towards the
// answer, an empty bench and a right answer are never corrected.
export function guidanceFor(session: LevelSession, level: 1 | 2): Guidance {
  const { puzzle, verdict } = session;
  const q = puzzle.question;
  const f = feedbackFor(session);
  const first: Guidance = { line: f.detail, focus: lookHere(session) };
  if (level === 1 || !asksForHelp(session, f)) {
    return first;
  }
  const state = matOf(session);
  const aside = sameWayAgain(session) && state.bench.size === 0;
  // A shape from partners plans towards partners that can make the picture.
  const accepts = q.kind === 'quantity_shape' ? (shapes: ReadonlyArray<ReadonlyArray<Cell>>, loose: number) => covers(shapes, loose, q) : undefined;
  const plan =
    q.kind === 'split'
      ? splitPlan(session)
      : session.whole.takeAway !== undefined
        ? takeAwayPlan(session)
        : q.kind === 'quantity' || q.kind === 'quantity_shape'
      ? verdict.reason === 'count-mismatch' || (verdict.reason === 'shape-mismatch' && !shapeInReach(session))
        ? quantityPlan(state, q.target, accepts)
        : null
      : verdict.reason === 'not-merged'
        ? null
        : q.kind === 'sum_composition' && aside
          ? (besidePlan(session) ?? pairPlan(session.history.state, q.allowed))
          : pairPlan(state, q.kind === 'addition_exact' ? [q.operands] : q.allowed);
  return plan === null ? first : { line: plan.line, focus: { objects: plan.focus.objects, template: first.focus.template } };
}

// How many times asking for help on the same answer it takes to hear all of
// it (Phase 20, play review Q3: the first ask gave the whole answer away).
// Each ask climbs a rung: the card's own line, lighting what it is about (and
// numbering the blocks on the mat one by one when the count is off); then only
// what to send back; then everything (send this back, bring that). A change
// to the answer starts again at the bottom. 1 is the old help: everything on
// the first ask.
export const HELP_LADDER_STEPS: number = 3;

export type HelpRung = 'look' | 'send' | 'full';
const RUNGS: ReadonlyArray<HelpRung> = ['look', 'send', 'full'];

// The rung the `asks`-th ask reaches, on a ladder of `steps` rungs (the top ones).
export function rungOf(asks: number, steps: number = HELP_LADDER_STEPS): HelpRung {
  const ladder = RUNGS.slice(RUNGS.length - Math.min(Math.max(Math.trunc(steps), 1), RUNGS.length));
  return ladder[Math.min(Math.max(Math.trunc(asks), 1), ladder.length) - 1]!;
}

export interface AskedHelp extends Guidance {
  // Number the blocks on the mat one by one (with the counting sound, no words):
  // the first ask when the count is off.
  readonly countUp: boolean;
  // Shape Island (Phase 23b): the shadow comes to help now (its spec's ask),
  // and the "like this" hand shows the piece the line names.
  readonly reveal?: boolean;
  readonly demo?: boolean;
}

// Blocks still missing on the mat for the picture (under 0: too many).
function blocksMissing(session: LevelSession): number {
  const q = session.puzzle.question;
  return q.kind === 'quantity_shape' ? q.target - session.verdict.benchCount : 0;
}

// The help ladder at a Shape Island picture (PRD §4.2.5). On the empty mat:
// with no shadow yet, "build it like the little picture" (the picture lit),
// then, on the ask the spec names, "here comes the shadow"; with the shadow,
// "put partners in the shadow" (the shadow and the picture lit), then "put the
// 3 in the shadow" (the 3 and its cells lit), then that again with the hand.
// Part filled: "this bit is missing" (the empty cells lit), then "put the 1
// here", then with the hand. A piece in the way: the empty cells, then "move
// the 4 into the shadow" (it and where it goes lit), or "send the 2 back" (it
// lit). Every ask lights something, and what it names can be done and leads on
// (shadow-help.test.ts walks the mats). Null where the shadow has nothing to
// say: the stop's own ladder goes on.
function shadowHelp(session: LevelSession, asks: number): AskedHelp | null {
  const { whole, shadow, verdict } = session;
  if (shadow === null || whole.shadow === undefined || whole.picture === undefined || verdict.matched) {
    return null;
  }
  const n = Math.max(1, Math.trunc(asks));
  const line = (name: string, params: Readonly<Record<string, number>> = {}): Line => ({ key: copyKey(name), params });
  const help = (l: Line, focus: AnswerFocus, more: { readonly reveal?: boolean; readonly demo?: boolean } = {}): AskedHelp => ({ line: l, focus, countUp: false, ...more });
  // The step by name: what to send back; what to move, and where; what to
  // bring, and where (from the top rung with the hand, which carries a piece
  // from the tray only).
  const named = (): AskedHelp | null => {
    const step = shadowStep(session);
    if (step === null) {
      return null;
    }
    if (step.kind === 'send') {
      return help(line('hint.send', { a: step.n }), { objects: [step.id], template: false });
    }
    // ("Into the shadow" only of a piece that is not in it: one on the wrong cells goes "here".)
    const isOut = shadowMat(session)!.out.some((p) => p.id === step.id);
    const key = isOut ? 'hint.shadow.in' : session.history.state.bench.size === 0 ? 'hint.shadow.piece' : 'hint.shadow.put';
    return help(line(key, { a: step.cells.length }), { objects: [step.id], template: false, cells: step.cells }, { demo: step.kind === 'bring' && n >= HELP_LADDER_STEPS });
  };
  const due = whole.shadow === 'always' ? 0 : whole.shadow.onHelp;
  if (matOf(session).bench.size === 0) {
    // (The ask that brings it says so, also once it has come: the card shows it.)
    const view = shadowView(session);
    if (n === due || (view === null && n > due)) {
      return help(line('hint.shadow.reveal'), view === null ? { objects: [], template: false } : { objects: [], template: false, cells: view.cells }, { reveal: true });
    }
    if (view === null) {
      return help(line(`hint.picture.look.${whole.picture}`), { objects: [], template: true });
    }
    return n === 1 ? help(line('hint.shadow.start'), { objects: [], template: true, cells: view.cells }) : named();
  }
  // Too many, or joined up from partners that cannot make the picture: their
  // own help. (Such partners still apart it would have pushed together.)
  const missing = blocksMissing(session);
  const isWrongSet = missing === 0 && !shapeInReach(session);
  if (missing < 0 || (isWrongSet && verdict.reason === 'shape-mismatch')) {
    return null;
  }
  if (!shadow.shown) {
    // Not called yet, and something on the mat (Phase 28, review pedagogy-1:
    // the shadow came only on an empty mat, so one piece put down shut it out):
    // the little picture, then the shadow with what it has to say of the mat.
    if (n < due) {
      return feedbackFor(session).tone === 'adjust' && !isWrongSet ? null : help(line(`hint.picture.look.${whole.picture}`), { objects: [], template: true });
    }
    const drawn = shadowHelp(revealShadow(session), n);
    return drawn === null ? null : { ...drawn, reveal: true };
  }
  const f = feedbackFor(session);
  const mat = shadowMat(session)!;
  const step = shadowStep(session);
  if (n > 1 || step === null) {
    return named();
  }
  // The right count outside the shadow (it may well be the picture, all but
  // one move): the little picture first, the stop's own bottom rung.
  if (missing === 0 && !isWrongSet && mat.inside === 0) {
    return null;
  }
  // What is empty; "move it into the shadow" when that is what comes next.
  const says = step.kind === 'send' || isWrongSet ? line('hint.shadow.here') : mat.inside === 0 ? line('hint.shadow.move') : f.detail;
  return help(says, { objects: [], template: false, cells: mat.gap });
}

// The hand's move at a picture with its shadow drawn: the next piece into the
// shadow (shadowNext), from the tray to its place, or a single block moved
// into it; undefined when there is none (the stop's own first move then).
export function shadowDemo(session: LevelSession): Command | undefined {
  if (session.shadow?.shown !== true) {
    return undefined;
  }
  const next = shadowNext(session);
  const state = session.history.state;
  if (next === null) {
    return undefined;
  }
  const group = state.groups.get(next.id as GroupId);
  if (group !== undefined) {
    return group.unitIds.some((u) => state.bench.has(u)) ? undefined : { type: 'takeGroup', groupId: group.id, origin: next.origin };
  }
  return state.bench.has(next.id as UnitId) ? { type: 'move', unitId: next.id as UnitId, to: next.origin } : { type: 'take', unitId: next.id as UnitId, to: next.origin };
}

// The middle rung: of a whole correction, only the part that sends back.
function sendOnly(full: Guidance): Guidance | null {
  const { key, params } = full.line;
  const [first] = full.focus.objects;
  if (first !== undefined && (key === copyKey('hint.swap.pair') || key === copyKey('hint.same-sum'))) {
    return { line: { key: copyKey('hint.send'), params: { a: key === copyKey('hint.same-sum') ? params.x! : params.a! } }, focus: { objects: [first], template: full.focus.template } };
  }
  if (key === copyKey('hint.stuck.named')) {
    return { line: { key: copyKey('hint.stuck.block'), params: {} }, focus: { objects: full.focus.objects.slice(0, -1), template: full.focus.template } };
  }
  // Take-away Island (Phase 22, design §5.5): "send 2 home" before "send 2
  // home, 3 stay"; "bring the 4 back" before "bring the 4 back, send the 2";
  // "pull one block away" before "pull the last block away".
  if (key === copyKey('hint.send.home.left')) {
    return { line: { key: copyKey('hint.send.home'), params: { k: params.k! } }, focus: full.focus };
  }
  if (key === copyKey('hint.call.back') && first !== undefined) {
    return { line: { key: copyKey('hint.call.back.one'), params: { a: params.a! } }, focus: { objects: [first], template: full.focus.template } };
  }
  if (key === copyKey('hint.pull.right')) {
    return { line: { key: copyKey('hint.pull'), params: {} }, focus: full.focus };
  }
  return null;
}

// Help the child asked for, the `asks`-th time on this answer (see HELP_LADDER_STEPS).
export function helpAt(session: LevelSession, asks: number, steps: number = HELP_LADDER_STEPS): AskedHelp {
  const inShadow = shadowHelp(session, asks);
  if (inShadow !== null) {
    return inShadow;
  }
  const f = feedbackFor(session);
  if (!asksForHelp(session, f)) {
    return { ...guidanceFor(session, 1), countUp: false };
  }
  const rung = rungOf(asks, steps);
  if (rung === 'full') {
    return { ...guidanceFor(session, 2), countUp: false };
  }
  if (rung === 'send') {
    const full = guidanceFor(session, 2);
    return { ...(sendOnly(full) ?? full), countUp: false };
  }
  // The bottom rung lights what the line is about, never the answer: what
  // stands apart, the two to join, else the partners on the mat.
  const look = guidanceFor(session, 1);
  // (Past a way made that stands aside, the count is not what is off.)
  // (Past a way made that stands aside, the count is not what is off; on a
  // take-away from partners the partners light up instead, Phase 22.)
  const count = session.verdict.reason === 'count-mismatch' && !sameWayAgain(session) && !(session.whole.takeAway !== undefined && session.whole.onMat !== undefined);
  const objects = look.focus.objects.length > 0 || count ? look.focus.objects : benchPartners(session.history.state).map((g) => g.id);
  return { line: look.line, focus: { objects, template: look.focus.template }, countUp: count && session.history.state.bench.size > 0 };
}

// A big number on an empty mat (the 17 boss, Phase 20 Q3): after the task,
// "bring the biggest partner first", with the biggest one in the tray lit.
// Null where there is no partner to carry.
export function biggestFirst(session: LevelSession): Guidance | null {
  const q = session.puzzle.question;
  const state = session.history.state;
  if (q.kind !== 'quantity' || state.bench.size > 0) {
    return null;
  }
  const biggest = trayPartners(state).reduce<Group | null>((best, g) => (best === null || size(g) > size(best) ? g : best), null);
  return biggest === null ? null : { line: { key: copyKey('hint.biggest'), params: {} }, focus: { objects: [biggest.id], template: false } };
}

// The card the child sees. A right answer shows what comes next (the badge
// already shows what was built); asked-for help shows the line it said
// (`asked`, the help ladder's; else the whole help).
export function cardFor(session: LevelSession, helpLevel: 0 | 1 | 2, hasNext: boolean, asked?: Line): AnswerFeedback {
  const f = feedbackFor(session);
  if (f.tone === 'success') {
    return { ...f, detail: { key: copyKey(hasNext ? 'feedback.next' : 'feedback.done'), params: {} } };
  }
  if (helpLevel === 2 && asksForHelp(session, f)) {
    return { ...f, detail: asked ?? guidanceFor(session, 2).line };
  }
  return f;
}
