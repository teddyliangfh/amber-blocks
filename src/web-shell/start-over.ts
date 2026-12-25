// The way out of the app's recovery page (tech-1): load the game again from the
// map, not from the page that broke. Only when the site answers: reloading
// offline would swap Amber for the browser's own error page, with no button a
// child could use. Then, and on native, the page is drawn again in place; all
// the code is there already (one script, app.json asyncRoutes). Everything is
// injectable for tests; nothing throws.

export const ANSWER_MS = 3000;

interface Site {
  readonly reach: () => Promise<boolean>;
  readonly load: () => void;
}

function site(): Site | null {
  const g = globalThis as { document?: unknown; location?: { replace?: (url: string) => void }; fetch?: typeof fetch };
  const { location } = g;
  // On native Expo installs a location too, whose replace() throws: only a document means a page.
  if (g.document === undefined || location?.replace === undefined || g.fetch === undefined) {
    return null;
  }
  return {
    reach: () => g.fetch!('/', { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok),
    load: () => location.replace!('/'),
  };
}

export async function startOver(retry: () => void, s: Site | null = site()): Promise<void> {
  if (s === null) {
    retry();
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((done) => {
    timer = setTimeout(() => done(false), ANSWER_MS);
  });
  const there = await Promise.race([s.reach().catch(() => false), late]);
  clearTimeout(timer);
  if (there) {
    s.load();
  } else {
    retry();
  }
}
