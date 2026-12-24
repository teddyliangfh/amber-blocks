// Whether the page is on screen (Phase 25b review, real-device risk 5): a tab
// switched away, the app switcher, a locked phone. Music Island pauses its
// clocks while it is not, as it does under the menu: Android throttles the
// timers of a hidden page to about one a second, so the notes handed to the
// audio clock would bunch up, and help's clock would run on while nobody
// looks. Native (no document) and a document that does not say are on screen.
// Everything is injectable for tests; nothing throws.

interface DocLike {
  readonly visibilityState?: string;
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
}

function doc(): DocLike | null {
  const g = globalThis as { document?: DocLike };
  return g.document ?? null;
}

export function isPageVisible(d: DocLike | null = doc()): boolean {
  return d === null || d.visibilityState === undefined || d.visibilityState === 'visible';
}

// Calls `cb` when the page goes out of sight or comes back; the return stops it.
export function onVisibilityChange(cb: () => void, d: DocLike | null = doc()): () => void {
  if (d === null || d.addEventListener === undefined) {
    return () => undefined;
  }
  d.addEventListener('visibilitychange', cb);
  return () => d.removeEventListener?.('visibilitychange', cb);
}
