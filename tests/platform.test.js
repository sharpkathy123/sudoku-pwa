// tests/platform.test.js
// Static checks for the platform rules, which run in a browser and cannot be
// exercised under Node. They fail if a later change drops the mechanism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('R6: The service worker always fetches fresh files online and caches every file the page loads (code check)', () => {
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

test('R6: The page shows when the loaded copy was published (code check)', () => {
  assert.match(read('index.html'), /id="buildInfo"/);
  assert.match(read('src/app.js'), /document\.lastModified/);
});

test('R7: Layout honours every safe-area inset and keeps clear of window controls (code check)', () => {
  const css = read('styles.css');
  for (const side of ['top', 'right', 'bottom', 'left']) {
    assert.match(css, new RegExp('env\\(safe-area-inset-' + side + '\\)'), 'missing safe-area-inset-' + side);
  }
  // The header is the only thing at the top: it must start right of the
  // window buttons (about 28 to 70 points in) whenever the app is in a window.
  const zone = css.match(/\.is-windowed\s*\{[^}]*--window-controls-zone:\s*(\d+)px/);
  assert.ok(zone && Number(zone[1]) >= 76, 'window-button zone must be at least 76px wide');
  const topBar = css.slice(css.indexOf('.top-bar {'), css.indexOf('}', css.indexOf('.top-bar {')));
  assert.match(topBar, /padding-left: var\(--window-controls-zone/, 'the header must start right of the window buttons');
  assert.match(read('src/app.js'), /classList\.toggle\('is-windowed'/);
});

test('R6: The app has real icon files for every platform (code check)', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'Android needs 192 and 512 icons');
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('data:'), 'icons must be real files');
    assert.ok(existsSync(new URL('../' + icon.src, import.meta.url)), icon.src + ' is missing');
  }
  assert.match(read('index.html'), /rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/);
  assert.match(read('icons/icon.svg'), /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});

test('R7: New and Reset ask before discarding progress (code check)', () => {
  const app = read('src/app.js');
  for (const id of ['newGameBtn', 'resetBtn']) {
    const handler = app.slice(app.indexOf("el('" + id + "')"), app.indexOf("el('" + id + "')") + 400);
    assert.match(handler, /openConfirm\(/, id + ' must ask first');
  }
});

test('R7: Buttons are at least 44 points tall and zoom is allowed (code check)', () => {
  const css = read('styles.css');
  const rule = css.slice(css.indexOf('select, button'), css.indexOf('}', css.indexOf('select, button')));
  assert.match(rule, /min-height: 44px/);
  const viewport = read('index.html').match(/name="viewport" content="([^"]+)"/)[1];
  assert.doesNotMatch(viewport, /user-scalable=no|maximum-scale=1/, 'pinch-to-zoom must stay allowed');
});

test('R7: Pausing hides the board (code check)', () => {
  assert.match(read('src/app.js'), /classList\.toggle\('is-hidden', state\.status === 'paused'\)/);
  assert.match(read('styles.css'), /\.sudoku-grid\.is-hidden > \*\s*\{\s*visibility: hidden;/);
});

test('R7: Every theme keeps text contrast at 4.5 to 1 or more (code check)', () => {
  const css = read('styles.css');
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const theme of ['light', 'dark', 'high-contrast']) {
    const block = css.slice(css.indexOf('[data-theme="' + theme + '"]'));
    const body = block.slice(0, block.indexOf('}'));
    const v = (name) => body.match(new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6})'))[1];
    for (const fg of ['text', 'text-muted', 'given-color', 'entry-color']) {
      for (const bg of ['bg', 'surface']) {
        const ratio = contrast(v(fg), v(bg));
        assert.ok(ratio >= 4.5, theme + ': --' + fg + ' on --' + bg + ' is ' + ratio.toFixed(2) + ':1');
      }
    }
  }
});
