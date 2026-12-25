import app from '../../app.json';
import vercel from '../../vercel.json';

// What the site's settings promise (tech-1, tech-2). The sources used here have
// only `:name`, `/:name*`, `:name(pattern)` and `(pattern)`, which Vercel turns into plain
// groups with every other character as it is, start to end, case and all.
function matches(source: string, path: string): boolean {
  const body = source.replace(/\/:[A-Za-z]+\*/g, '(?:/[^/]+)*').replace(/:[A-Za-z]+(?=\()/g, '').replace(/:[A-Za-z]+/g, '([^/]+?)');
  return new RegExp(`^${body}$`).test(path);
}
const rewriteOf = (path: string) => vercel.rewrites.find((r) => matches(r.source, path))?.destination ?? null;
const cacheOf = (path: string) => vercel.headers.filter((h) => matches(h.source, path)).flatMap((h) => h.headers.filter((x) => x.key === 'Cache-Control').map((x) => x.value));

describe('hosting (tech-1, tech-2)', () => {
  test('the web build is one script: a page opened later never has to fetch its own', () => {
    const router = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-router');
    expect(router).toEqual(['expo-router', { asyncRoutes: { web: false } }]);
  });

  test('a script or picture that is gone is not answered with the home page', () => {
    for (const path of ['/_expo/static/js/web/parent-0000beef.js', '/_expo/static/css/x.css', '/assets/nope.png', '/assets/images/nope.0a1b.png']) {
      expect(rewriteOf(path)).toBeNull();
    }
  });

  test('rewrites: screen addresses go to their page file, the rest to the home file (an unknown one then shows Unmatched Route)', () => {
    expect(['/play/ch1-n1', '/island/ch1', '/album', '/sandbox', '/challenge', '/piano'].map(rewriteOf)).toEqual(['/play/[nodeId].html', '/island/[chapterId].html', '/album.html', '/sandbox.html', '/challenge.html', '/piano.html']);
    for (const path of ['/', '/parent', '/nope', '/a/b/c', '/%E9%9A%8F%E4%BE%BF', '/play/ch1-n1/x', '/_expo', '/assets', '/assetsx/y']) {
      expect(rewriteOf(path)).toBe('/');
    }
  });

  test('exactly one cache rule for any path; scripts are kept a day, so a missing one is not remembered for a year', () => {
    expect(cacheOf('/_expo/static/js/web/entry-1.js')).toEqual(['public, max-age=86400']);
    for (const path of ['/', '/play/ch1-n1', '/assets/x.png', '/manifest.json', '/_expo/other']) {
      expect(cacheOf(path)).toEqual(['no-cache']);
    }
  });
});
