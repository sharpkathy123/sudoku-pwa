// tests/platform.test.js
// Static checks for the platform rules, which run in a browser and cannot be
// exercised under Node. They fail if a later change drops the mechanism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('REQ-ONLINE-12: service worker bypasses the HTTP cache, stores only good responses, and the page reloads on a new version', () => {
  const sw = read('sw.js');
  const app = read('src/app.js');
  assert.match(sw, /fetch\(request, \{ cache: 'no-store' \}\)/, 'network fetches must bypass the HTTP cache');
  assert.match(sw, /networkResponse\.ok/, 'only successful responses may be cached');
  assert.doesNotMatch(sw, /cache\.addAll\(/, 'addAll uses the HTTP cache and can precache stale files');
  assert.match(app, /controllerchange/, 'page must reload when a new version takes over');
  // Every file the page loads must be precached for offline play.
  const html = read('index.html');
  for (const ref of [...html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map((m) => m[1])) {
    assert.ok(sw.includes("'./" + ref + "'"), ref + ' is loaded by the page but not precached');
  }
});

test('REQ-UI-14: the page shows when the loaded copy was published', () => {
  assert.match(read('index.html'), /id="buildInfo"/);
  assert.match(read('src/app.js'), /document\.lastModified/);
});

test('REQ-UI-15: layout honours every safe-area inset and keeps clear of window controls', () => {
  const css = read('styles.css');
  for (const side of ['top', 'right', 'bottom', 'left']) {
    assert.match(css, new RegExp('env\\(safe-area-inset-' + side + '\\)'), 'missing safe-area-inset-' + side);
  }
  assert.match(css, /\.is-windowed \.app-shell/);
  assert.match(read('src/app.js'), /classList\.toggle\('is-windowed'/);
});
