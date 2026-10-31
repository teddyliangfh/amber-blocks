// Landscape for the piano (Phase 25-0, PRD §4.1 #1, §6.5, review #5). iOS
// Safari cannot lock the screen's orientation at all, so the turn-the-phone
// card is the real answer everywhere; on Android, a touch on that card asks for
// fullscreen and then a landscape lock, and any refusal is quiet (the card just
// stays). Leaving the piano gives both back: the map is a portrait page.
// Everything is injectable for tests; nothing throws.

import { exitFullscreen, isFullscreen, isIOS, requestFullscreen } from './fullscreen';

interface OrientationLike {
  lock?: (o: string) => Promise<void>;
  unlock?: () => void;
}

interface ScreenLike {
  orientation?: OrientationLike;
}

type DocLike = Parameters<typeof requestFullscreen>[0];
type NavLike = Parameters<typeof isIOS>[0];

function screenOf(): ScreenLike | null {
  return (globalThis as { screen?: ScreenLike }).screen ?? null;
}

function docOf(): DocLike {
  return (globalThis as { document?: NonNullable<DocLike> }).document ?? null;
}

function navOf(): NavLike {
  return (globalThis as { navigator?: NonNullable<NavLike> }).navigator ?? null;
}

// Wider than tall: the piano; otherwise the card.
export function isLandscape(win: { readonly width: number; readonly height: number }): boolean {
  return win.width > win.height;
}

// Whether this module put the page into fullscreen (release only undoes its own).
let ownFullscreen = false;
// Bumped by every release(): a lock still awaiting when the piano is left
// finds it changed and undoes itself (review S5), so the map is never left
// locked in landscape.
let epoch = 0;

// Out of a fullscreen this module asked for (and only that one).
async function exitOwn(d: DocLike): Promise<void> {
  if (ownFullscreen) {
    ownFullscreen = false;
    if (isFullscreen(d)) {
      await exitFullscreen(d);
    }
  }
}

// Call from inside a touch: fullscreen first (Chrome locks only a fullscreen
// page), then the lock. True only when the lock took; iOS is always false.
// Any failure leaves nothing behind: a lock refused after fullscreen was
// granted exits that fullscreen again (review S6).
export async function tryLockLandscape(d: DocLike = docOf(), s: ScreenLike | null = screenOf(), n: NavLike = navOf()): Promise<boolean> {
  const lock = s?.orientation?.lock;
  if (isIOS(n) || lock === undefined) {
    return false;
  }
  const mine = epoch;
  const left = () => epoch !== mine;
  try {
    if (!isFullscreen(d)) {
      if (!(await requestFullscreen(d))) {
        return false;
      }
      ownFullscreen = true;
      if (left()) {
        // Left while fullscreen was on its way: give it back.
        await exitOwn(d);
        return false;
      }
    }
    await lock.call(s!.orientation, 'landscape');
    if (left()) {
      await release(d, s);
      return false;
    }
    return true;
  } catch {
    // exitFullscreen never throws (fullscreen.ts).
    await exitOwn(d);
    return false;
  }
}

// Leaving the piano: the lock off, and out of a fullscreen this module asked
// for; a lock still on its way undoes itself when it lands.
export async function release(d: DocLike = docOf(), s: ScreenLike | null = screenOf()): Promise<void> {
  epoch += 1;
  try {
    s?.orientation?.unlock?.call(s.orientation);
  } catch {
    // Not locked, or not allowed: nothing to undo.
  }
  await exitOwn(d);
}
