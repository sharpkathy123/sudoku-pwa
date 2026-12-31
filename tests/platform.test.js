// tests/platform.test.js
// Static checks for the platform rules, which run in a browser and cannot be
// exercised under Node. They fail if a later change drops the mechanism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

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
  const pageFiles = [...html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map((m) => m[1]);
  const appFiles = readdirSync(new URL('../src/', import.meta.url)).map((f) => 'src/' + f);
  for (const ref of [...pageFiles, ...appFiles]) {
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
    assert.match(css, new RegExp('env\\(safe-area-inset-' + side + '[,)]'), 'missing safe-area-inset-' + side);
  }
  // In a window, iPadOS draws its buttons and a blur over the top of the
  // window (down to about 64 points) without reporting it as a safe area, so
  // the whole app must start below that strip.
  const band = css.match(/\.is-windowed\s*\{[^}]*--window-chrome-band:\s*(\d+)px/);
  assert.ok(band && Number(band[1]) >= 44, 'window chrome band must be at least 44px tall');
  const shell = css.slice(css.indexOf('.app-shell {'), css.indexOf('}', css.indexOf('.app-shell {')));
  assert.match(shell, /env\(safe-area-inset-top, 0px\) \+ var\(--window-chrome-band/, 'the app must start below the window chrome');
  assert.doesNotMatch(css, /--window-controls-zone/, 'no sideways gap: the app sits below the window chrome instead');
  assert.match(read('src/app.js'), /classList\.toggle\('is-windowed'/);
});

test('R6: The app has real icon files for every platform (code check)', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'Android needs 192 and 512 icons');
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('data:'), 'icons must be real files');
    assert.ok(existsSync(new URL('../' + icon.src, import.meta.url)), icon.src + ' is missing');
    if (icon.type === 'image/png') {
      const png = readFileSync(new URL('../' + icon.src, import.meta.url));
      assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes, icon.src + ' must be the size it says');
    }
  }
  assert.match(read('index.html'), /rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/);
  // The same name goes under the icon on every kind of device.
  const appleTitle = (read('index.html').match(/name="apple-mobile-web-app-title" content="([^"]+)"/) || [])[1];
  assert.deepEqual([manifest.name, manifest.short_name], [appleTitle, appleTitle]);
  // And it is the only name the game goes by.
  assert.ok(read('index.html').includes('<title>' + appleTitle + '</title>'), 'the browser tab');
  for (const doc of ['README.md', 'REQUIREMENTS.md', 'CLAUDE.md']) assert.match(read(doc).split('\n')[0], new RegExp(appleTitle), doc);
  // Numbers are drawn as shapes, so the icon never depends on a device's fonts.
  assert.doesNotMatch(read('icons/icon.svg'), /<text/);
  assert.match(read('icons/icon.svg'), /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});

test('R7: New and Reset ask before discarding progress (code check)', () => {
  const app = read('src/app.js');
  assert.match(app, /if \(hasProgressToLose\(state\)\) openConfirm\(/);
  assert.match(app, /const askForNewGame = \(\) => \{\s*confirmIfProgress\(/, 'a new game must ask first when there is progress to lose');
  assert.match(app, /el\('newGameBtn'\)\.addEventListener\('click', askForNewGame\)/);
  assert.match(app, /el\('difficultySelect'\)\.addEventListener\('change', askForNewGame\)/);
  const reset = app.slice(app.indexOf("el('resetBtn')"), app.indexOf("el('resetBtn')") + 400);
  assert.match(reset, /confirmIfProgress\(/, 'Reset must ask first when there is progress to lose');
});

test('R7: Buttons are at least 44 points tall at full size and zoom is allowed (code check)', () => {
  const css = read('styles.css');
  const rule = css.slice(css.indexOf('select, button'), css.indexOf('}', css.indexOf('select, button')));
  assert.match(rule, /min-height: calc\(44px \* var\(--ui-scale\)\)/);
  assert.match(css, /--ui-scale: 1;/, 'full size is the normal size');
  assert.match(read('src/app.js'), /const MIN_UI_SCALE = 0\.7;/, 'buttons never shrink below 70%, about 31 points');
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
    // A note holding the highlighted number: --text on --cell-match (R4).
    const noteRatio = contrast(v('text'), v('cell-match'));
    assert.ok(noteRatio >= 4.5, theme + ': a highlighted note is ' + noteRatio.toFixed(2) + ':1');
  }
});

test('R7: Every board change closes a hint that no longer applies (code check)', () => {
  // All changes go through commit(), which closes the open hint; no handler
  // may change the board around it and leave a stale hint on screen.
  const app = read('src/app.js');
  assert.doesNotMatch(app, /state = (applyMove|undoMove|redoMove)\(/, 'board changes must go through commit()');
  const commit = app.slice(app.indexOf('function commit('), app.indexOf('function handleCellTap('));
  assert.match(commit, /activeHint = null/);
  assert.match(app, /unitHasCellsWithoutNotes\(state, activeHint\.targetUnit\)/, 'Fill Unit Notes only when it adds notes');
});
