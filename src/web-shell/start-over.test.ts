import { ANSWER_MS, startOver } from './start-over';

describe('starting over from the recovery page (tech-1)', () => {
  const site = (reach: () => Promise<boolean>) => ({ reach, load: jest.fn() });

  test('the site answers: the game loads again from the map', async () => {
    const s = site(() => Promise.resolve(true));
    const retry = jest.fn();
    await startOver(retry, s);
    expect(s.load).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
  });

  test('offline, or the site is in trouble: no reload into the browser\'s error page, the page is drawn again', async () => {
    for (const reach of [() => Promise.reject(new Error('offline')), () => Promise.resolve(false)]) {
      const s = site(reach);
      const retry = jest.fn();
      await startOver(retry, s);
      expect(s.load).not.toHaveBeenCalled();
      expect(retry).toHaveBeenCalledTimes(1);
    }
  });

  test('a network that never answers is waited for only so long', async () => {
    jest.useFakeTimers();
    try {
      const s = site(() => new Promise(() => undefined));
      const retry = jest.fn();
      const done = startOver(retry, s);
      await jest.advanceTimersByTimeAsync(ANSWER_MS - 1);
      expect(retry).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await done;
      expect(retry).toHaveBeenCalledTimes(1);
      expect(s.load).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test('without a page (native) the app is drawn again', async () => {
    const retry = jest.fn();
    await startOver(retry, null);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test('native: the address Expo installs there has a replace() that throws, so it is not a page', async () => {
    const g = globalThis as { location?: unknown; fetch?: unknown };
    const before = { location: g.location, fetch: g.fetch };
    const replace = jest.fn(() => {
      throw new Error('NotSupportedError');
    });
    const retry = jest.fn();
    try {
      g.location = { replace };
      g.fetch = () => Promise.resolve({ ok: true });
      await startOver(retry);
    } finally {
      Object.assign(g, before);
    }
    expect(replace).not.toHaveBeenCalled();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
