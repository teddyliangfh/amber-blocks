import { isPageVisible, onVisibilityChange } from './visibility';

describe('page visibility (Phase 25b review)', () => {
  test('visible only when the document says so; no document, or one that does not say, counts as on screen', () => {
    expect(isPageVisible({ visibilityState: 'visible' })).toBe(true);
    expect(isPageVisible({ visibilityState: 'hidden' })).toBe(false);
    expect(isPageVisible({ visibilityState: 'prerender' })).toBe(false);
    expect(isPageVisible({})).toBe(true);
    expect(isPageVisible(null)).toBe(true);
  });

  test('listens to visibilitychange until taken down; without a document (or its events) it is a no-op', () => {
    const listeners = new Set<() => void>();
    const d = { addEventListener: (_t: string, cb: () => void) => void listeners.add(cb), removeEventListener: (_t: string, cb: () => void) => void listeners.delete(cb) };
    let calls = 0;
    const off = onVisibilityChange(() => (calls += 1), d);
    listeners.forEach((l) => l());
    expect(calls).toBe(1);
    off();
    expect(listeners.size).toBe(0);
    expect(() => onVisibilityChange(() => undefined, null)()).not.toThrow();
    expect(() => onVisibilityChange(() => undefined, {})()).not.toThrow();
    expect(() => onVisibilityChange(() => undefined, { addEventListener: () => undefined })()).not.toThrow();
  });
});
