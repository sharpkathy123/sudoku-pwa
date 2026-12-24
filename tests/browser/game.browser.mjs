// tests/browser/game.browser.mjs
// Real-browser checks for the screen and platform rules (R6, R7). They run on
// GitHub (.github/workflows/browser-tests.yml) against the game served locally:
//   GAME_URL=http://localhost:8080/ node --test tests/browser/*.browser.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const GAME_URL = process.env.GAME_URL || 'http://localhost:8080/';
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  iPad: { viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1280, height: 800 } }
};

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openGame(options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(GAME_URL);
  await page.waitForFunction(() => document.querySelectorAll('#sudokuGrid > *').length === 81);
  return { context, page, errors };
}

test('R6: In a real browser, the game loads with no errors and shows when it was updated (browser check)', async () => {
  const { context, page, errors } = await openGame();
  await page.waitForFunction(() => document.getElementById('buildInfo').textContent.startsWith('App updated'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('R6: In a real browser, the game works offline after the first visit (browser check)', async () => {
  const { context, page } = await openGame();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#sudokuGrid > *').length === 81);
  await context.close();
});

test('R7: In a real browser, the game fits phone, iPad and desktop screens without scrolling, overlaps or small buttons (browser check)', async () => {
  for (const [name, options] of Object.entries(SIZES)) {
    const { context, page } = await openGame(options);
    const report = await page.evaluate(() => {
      const fits = document.documentElement.scrollHeight <= window.innerHeight + 1;
      const shown = [...document.querySelectorAll('button, select, a.btn-subtle')]
        .filter((el) => el.offsetParent !== null && !el.closest('.hidden'))
        .map((el) => ({ label: el.id || el.textContent.trim(), box: el.getBoundingClientRect() }));
      const offScreen = shown.filter(({ box }) => box.left < 0 || box.top < 0 ||
        box.right > window.innerWidth + 1 || box.bottom > window.innerHeight + 1).map((b) => b.label);
      const small = shown.filter(({ box }) => box.height < 43.5).map((b) => b.label + ' ' + Math.round(box.height));
      const overlaps = [];
      for (let i = 0; i < shown.length; i++) {
        for (let j = i + 1; j < shown.length; j++) {
          const a = shown[i].box, b = shown[j].box;
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w > 1 && h > 1) overlaps.push(shown[i].label + ' / ' + shown[j].label);
        }
      }
      return { fits, offScreen, small, overlaps };
    });
    assert.ok(report.fits, name + ': the page scrolls');
    assert.deepEqual(report.offScreen, [], name + ': buttons off screen');
    assert.deepEqual(report.small, [], name + ': buttons shorter than 44 points');
    assert.deepEqual(report.overlaps, [], name + ': buttons overlap');
    await context.close();
  }
});

test('R7: In a real browser, pausing hides the numbers and New asks first only when there is progress (browser check)', async () => {
  const { context, page } = await openGame(SIZES.iPad);
  await page.click('#pauseBtn');
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll('#sudokuGrid > *')].every((cell) => getComputedStyle(cell).visibility === 'hidden'));
  assert.ok(hidden, 'numbers must be hidden while paused');
  await page.click('#resumeBtn');
  // With nothing entered yet, New starts straight away.
  await page.click('#newGameBtn');
  assert.ok(!(await page.isVisible('#confirmModal')), 'New must not ask when there is nothing to lose');
  // After an entry, New asks first.
  await page.click('#sudokuGrid > .cell:not(.is-given)');
  await page.keyboard.press('1');
  await page.click('#newGameBtn');
  assert.ok(await page.isVisible('#confirmModal'), 'New must ask before discarding progress');
  await page.click('#confirmCancelBtn');
  await context.close();
});

test('R7: In a real browser, an iPad window keeps the top strip clear (browser check)', async () => {
  // An installed app in a window narrower than the screen (iPad Stage Manager).
  const context = await browser.newContext({
    viewport: { width: 700, height: 900 }, screen: { width: 820, height: 1180 }, hasTouch: true
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  const page = await context.newPage();
  await page.goto(GAME_URL);
  await page.waitForFunction(() => document.documentElement.classList.contains('is-windowed'));
  const headerTop = await page.evaluate(() => document.querySelector('.top-bar').getBoundingClientRect().top);
  assert.ok(headerTop >= 48, 'header starts ' + headerTop + 'px down, inside the window strip');
  await context.close();
});

test('R7: In a real browser, a hint closes as soon as the board or notes change (browser check)', async () => {
  const { context, page } = await openGame(SIZES.iPad);
  await page.click('#hintBtn');
  assert.ok(await page.isVisible('#hintCard'), 'the hint opens');
  await page.click('#autoNotesBtn');
  assert.ok(!(await page.isVisible('#hintCard')), 'the hint must close once the notes change');
  await context.close();
});
