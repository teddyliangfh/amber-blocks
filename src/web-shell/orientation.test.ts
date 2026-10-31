import { isLandscape, release, tryLockLandscape } from './orientation';

function fakeDoc(refuse = false) {
  const d = {
    fullscreenEnabled: true,
    fullscreenElement: null as unknown,
    exited: 0,
    documentElement: {
      requestFullscreen: async () => {
        if (refuse) {
          throw new Error('no');
        }
        d.fullscreenElement = {};
      },
    },
    exitFullscreen: async () => {
      d.exited += 1;
      d.fullscreenElement = null;
    },
  };
  return d;
}

function fakeScreen(refuse = false) {
  const log: string[] = [];
  return {
    log,
    screen: {
      orientation: {
        lock: async (o: string) => {
          if (refuse) {
            throw new Error('NotSupportedError');
          }
          log.push(`lock ${o}`);
        },
        unlock: () => {
          log.push('unlock');
        },
      },
    },
  };
}

const android = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/149' };
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' };

describe('orientation (Phase 25-0)', () => {
  test('landscape is wider than tall; a square is portrait', () => {
    expect(isLandscape({ width: 667, height: 331 })).toBe(true);
    expect(isLandscape({ width: 375, height: 812 })).toBe(false);
    expect(isLandscape({ width: 500, height: 500 })).toBe(false);
  });

  test('Android: fullscreen, then the landscape lock; leaving unlocks and exits the fullscreen it entered', async () => {
    const d = fakeDoc();
    const s = fakeScreen();
    expect(await tryLockLandscape(d, s.screen, android)).toBe(true);
    expect(d.fullscreenElement).not.toBeNull();
    expect(s.log).toEqual(['lock landscape']);
    await release(d, s.screen);
    expect(s.log).toEqual(['lock landscape', 'unlock']);
    expect(d.exited).toBe(1);
    // A second release has nothing of its own to exit.
    await release(d, s.screen);
    expect(d.exited).toBe(1);
  });

  test('a page already fullscreen (the parents turned it on) stays fullscreen when the piano is left', async () => {
    const d = fakeDoc();
    d.fullscreenElement = {};
    const s = fakeScreen();
    expect(await tryLockLandscape(d, s.screen, android)).toBe(true);
    await release(d, s.screen);
    expect(d.exited).toBe(0);
    expect(d.fullscreenElement).not.toBeNull();
  });

  test('iOS never locks; refusals are quiet: no fullscreen, no lock, no API, no document', async () => {
    const s = fakeScreen();
    expect(await tryLockLandscape(fakeDoc(), s.screen, iphone)).toBe(false);
    expect(s.log).toEqual([]);
    expect(await tryLockLandscape(fakeDoc(true), fakeScreen().screen, android)).toBe(false);
    // S6: a lock refused after fullscreen was granted leaves no fullscreen behind, at once.
    const refusedLock = fakeDoc();
    expect(await tryLockLandscape(refusedLock, fakeScreen(true).screen, android)).toBe(false);
    expect(refusedLock.exited).toBe(1);
    expect(refusedLock.fullscreenElement).toBeNull();
    await release(refusedLock, fakeScreen(true).screen);
    expect(refusedLock.exited).toBe(1);
    // A fullscreen the parents turned on stays, even when the lock is refused.
    const parents = fakeDoc();
    parents.fullscreenElement = {};
    expect(await tryLockLandscape(parents, fakeScreen(true).screen, android)).toBe(false);
    expect(parents.exited).toBe(0);
    expect(await tryLockLandscape(fakeDoc(), {}, android)).toBe(false);
    expect(await tryLockLandscape(fakeDoc(), null, android)).toBe(false);
    expect(await tryLockLandscape(null, fakeScreen().screen, android)).toBe(false);
    const throwing = { orientation: { unlock: () => { throw new Error('no'); } } };
    await expect(release(fakeDoc(), throwing)).resolves.toBeUndefined();
    await expect(release(null, null)).resolves.toBeUndefined();
    // The globals: none in this test environment, so false and nothing thrown.
    expect(await tryLockLandscape()).toBe(false);
    await expect(release()).resolves.toBeUndefined();
  });

  test('S5: leaving while fullscreen or the lock is still on its way: it undoes itself when it lands, the map is never left locked', async () => {
    // Fullscreen pending when the piano is left.
    const d = fakeDoc();
    let grant: () => void = () => undefined;
    d.documentElement.requestFullscreen = () =>
      new Promise<void>((resolve) => {
        grant = () => {
          d.fullscreenElement = {};
          resolve();
        };
      });
    const s = fakeScreen();
    const pending = tryLockLandscape(d, s.screen, android);
    await release(d, s.screen);
    grant();
    expect(await pending).toBe(false);
    expect(s.log).toEqual(['unlock']);
    expect(d.fullscreenElement).toBeNull();
    expect(d.exited).toBe(1);
    // The lock pending when the piano is left: unlocked again once it lands.
    const d2 = fakeDoc();
    const log: string[] = [];
    let landed: () => void = () => undefined;
    const screen2 = {
      orientation: {
        lock: (o: string) =>
          new Promise<void>((resolve) => {
            landed = () => {
              log.push(`lock ${o}`);
              resolve();
            };
          }),
        unlock: () => void log.push('unlock'),
      },
    };
    const second = tryLockLandscape(d2, screen2, android);
    for (let i = 0; i < 4; i += 1) {
      await Promise.resolve();
    }
    await release(d2, screen2);
    landed();
    expect(await second).toBe(false);
    expect(log).toEqual(['unlock', 'lock landscape', 'unlock']);
    expect(d2.fullscreenElement).toBeNull();
    // Not left: the next try locks as before.
    const d3 = fakeDoc();
    const s3 = fakeScreen();
    expect(await tryLockLandscape(d3, s3.screen, android)).toBe(true);
    await release(d3, s3.screen);
  });
});
