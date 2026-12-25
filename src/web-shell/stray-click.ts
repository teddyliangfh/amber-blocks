// The click left over from the finger that opened a screen (Phase 29, D-211).
// The parents' gear opens the area while it is still held; where the browser
// sends a click when the finger lifts, it lands on whatever has come up under
// it, and could move where she starts. So the first click is swallowed, unless
// a new touch comes first: that one is meant. A key's or a script's click (it
// counts 0) passes. Everything is injectable for tests; nothing throws.

interface ClickLike {
  readonly detail: number;
  stopPropagation: () => void;
  preventDefault: () => void;
}

interface DocLike {
  addEventListener?: (type: string, cb: (e: ClickLike) => void, capture: boolean) => void;
  removeEventListener?: (type: string, cb: (e: ClickLike) => void, capture: boolean) => void;
}

function doc(): DocLike | null {
  const g = globalThis as { document?: DocLike };
  return g.document ?? null;
}

// Call as the screen comes up; the return stops it.
export function swallowStrayClick(d: DocLike | null = doc()): () => void {
  if (d === null || d.addEventListener === undefined) {
    return () => undefined;
  }
  const stop = () => {
    d.removeEventListener?.('click', onClick, true);
    d.removeEventListener?.('pointerdown', stop, true);
  };
  const onClick = (e: ClickLike) => {
    if (e.detail === 0) {
      return;
    }
    stop();
    e.stopPropagation();
    e.preventDefault();
  };
  // Capturing: before any button on the page hears of it.
  d.addEventListener('click', onClick, true);
  d.addEventListener('pointerdown', stop, true);
  return stop;
}
