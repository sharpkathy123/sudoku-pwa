// tests/browser/game.browser.mjs
// Real-browser checks for the screen and platform rules (R5, R6, R7). Every
// check runs in Chromium (Chrome, Edge, Android) and WebKit (the engine of
// Safari on iPhone, iPad and Mac). They run on GitHub
// (.github/workflows/browser-tests.yml) against the game served locally:
//   GAME_URL=http://localhost:8080/ node --test tests/browser/*.browser.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const GAME_URL = process.env.GAME_URL || 'http://localhost:8080/';
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  iPad: { viewport: { width: 820, height: 1180 }, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1280, height: 800 } }
};

const ENGINES = { Chromium: chromium, WebKit: webkit };
const browsers = {};
let browser; // the engine the current loop step is using
before(async () => {
  for (const [name, engine] of Object.entries(ENGINES)) browsers[name] = await engine.launch();
});
after(async () => {
  for (const b of Object.values(browsers)) await b.close();
});

// Runs a check once in each engine, naming the engine if it fails.
async function inEveryEngine(check) {
  for (const [name, b] of Object.entries(browsers)) {
    browser = b;
    try {
      await check(name);
    } catch (e) {
      e.message = name + ': ' + e.message;
      throw e;
    }
  }
}

async function openGame(options = {}) {
  // WebKit has no isMobile emulation; the viewport and touch settings still apply.
  // standalone: open as an app installed on the Home Screen.
  const { standalone, ...contextOptions } = options;
  const { isMobile, ...rest } = contextOptions;
  const context = await browser.newContext(browser === browsers.WebKit ? rest : contextOptions);
  if (standalone) await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  // An iPhone can report a turn before it has finished turning. With window.noResize
  // set, the game gets no report at all. This must come before the game's own listener.
  await context.addInitScript(() => window.addEventListener('resize', (e) => { if (window.noResize) e.stopImmediatePropagation(); }, true));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(GAME_URL);
  await page.waitForFunction(() => document.querySelectorAll('#sudokuGrid > *').length === 81);
  return { context, page, errors };
}

test('R6: In a real browser, the game loads with no errors and shows when it was updated (browser check)', async () => inEveryEngine(async () => {
  const { context, page, errors } = await openGame();
  await page.waitForFunction(() => document.getElementById('buildInfo').textContent.startsWith('App updated'));
  assert.deepEqual(errors, []);
  await context.close();
}));

test('R6: In a real browser, the game works offline after the first visit (browser check)', async () => inEveryEngine(async () => {
  const { context, page } = await openGame();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#sudokuGrid > *').length === 81);
  await context.close();
}));

// Every size the game must fit, including small and short app windows on an
// iPad (Stage Manager), which have the window strip at the top as well.
const FIT_SIZES = {
  ...SIZES,
  // Small enough, with a hint open, that notes at Safari's smallest text size once outgrew their squares.
  'smallest phone': { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'small phone': { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'phone inside another app': { viewport: { width: 390, height: 660 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  'squarish window': { viewport: { width: 580, height: 580 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'large squarish window': { viewport: { width: 900, height: 1000 }, hasTouch: true },
  'quarter iPad window': { viewport: { width: 666, height: 486 }, screen: { width: 1180, height: 820 }, hasTouch: true, standalone: true },
  'narrow iPad window': { viewport: { width: 400, height: 700 }, screen: { width: 1180, height: 820 }, hasTouch: true, standalone: true },
  'phone on its side': { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  'short phone on its side': { viewport: { width: 667, height: 331 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  'short wide window': { viewport: { width: 1000, height: 560 }, screen: { width: 1366, height: 1024 }, hasTouch: true, standalone: true }
};

// The longest text a hint can show.
const LONGEST = "Along that chain of pairs, the squares take turns: one is 5, the next is not. The squares at row 1, column 2 and row 7, column 8 take opposite turns, so one of them is 5. The square at row 1, column 8 shares a row, column or box with both, so it can't be 5. Remove 5 from it. This is called Coloring, or a simple color chain.";

test('R7: In a real browser, the game fits phone, iPad, desktop and small window sizes, with a hint open or closed, without scrolling, overlaps or small buttons (browser check)', async () => inEveryEngine(async () => {
  for (const [name, options] of Object.entries(FIT_SIZES)) {
    const { context, page } = await openGame(options);
    await page.click('#autoNotesBtn');
    await page.addStyleTag({ content: '.note-digit { font-size: max(9px, min(max(clamp(0.55rem, 1.5vw, 0.78rem), 2.2cqi), 2.7cqi)) !important; }' });
    for (const state of ['hint closed', 'hint open', 'longest hint', 'Coach open', 'Coach list open', 'closed again', 'turned']) {
      if (state === 'hint open') {
        await page.click('#hintBtn');
        await page.waitForSelector('#hintCard:not(.hidden)');
      }
      if (state === 'longest hint') {
        await page.click('#nextTierBtn');
        await page.click('#nextTierBtn');
        await page.evaluate((text) => {
          document.getElementById('hintText').textContent = text;
          window.dispatchEvent(new Event('resize'));
        }, LONGEST);
      }
      if (state === 'closed again') await page.click('#coachBtn');
      if (state === 'turned') {
        await page.click('#coachBtn');
        const { width, height } = options.viewport;
        await page.evaluate(() => { window.noResize = true; });
        await page.setViewportSize({ width: height, height: width });
        await page.waitForTimeout(200);
        // Measuring again must change nothing: the game had already noticed the turn.
        const [noticed, measured] = await page.evaluate(() => {
          const sizes = () => document.documentElement.style.cssText + ' board ' + document.getElementById('sudokuGrid').offsetWidth;
          const before = sizes();
          window.noResize = false;
          window.dispatchEvent(new Event('resize'));
          return [before, sizes()];
        });
        assert.equal(noticed, measured, name + ': the game must fit again after a turn');
      }
      if (state === 'Coach open') {
        await page.click('#closeHintBtn');
        await page.click('#coachBtn');
        await page.waitForSelector('#coachStepsBtn:not(.hidden)');
      }
      if (state === 'Coach list open') {
        await page.click('#coachStepsBtn');
        const list = await page.evaluate(() => {
          const box = document.querySelector('.steps-box').getBoundingClientRect();
          const close = document.getElementById('stepsCloseBtn').getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, close: close.height, height: window.innerHeight, seen: close.bottom <= box.bottom };
        });
        assert.ok(list.top >= 0 && list.bottom <= list.height && list.seen && list.close >= 43.5,
          name + ': the Coach list must fit the window with its Close button in reach');
        await page.click('#stepsCloseBtn');
        continue;
      }
      const where = name + ', ' + state;
      const report = await page.evaluate(() => {
        const fits = document.documentElement.scrollHeight <= window.innerHeight + 1;
        const shown = [...document.querySelectorAll('button, select, a.btn-subtle')]
          .filter((el) => el.offsetParent !== null && !el.closest('.hidden'))
          .map((el) => ({ label: el.id || el.textContent.trim(), box: el.getBoundingClientRect() }));
        const board = document.getElementById('sudokuGrid').getBoundingClientRect();
        const offScreen = [...shown, { label: 'board', box: board }].filter(({ box }) => box.left < 0 || box.top < 0 ||
          box.right > window.innerWidth + 1 || box.bottom > window.innerHeight + 1).map((b) => b.label);
        const small = shown.filter(({ box }) => box.height < 30).map((b) => b.label + ' ' + Math.round(b.box.height));
        // Every square stays inside the board, and nothing else sits on the board.
        const spill = [...document.querySelectorAll('#sudokuGrid .cell')].filter((c) => {
          const b = c.getBoundingClientRect();
          return b.left < board.left - 1 || b.top < board.top - 1 || b.right > board.right + 1 || b.bottom > board.bottom + 1;
        }).length;
        const items = [...shown, { label: 'board', box: board }];
        const overlaps = [];
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) {
            const a = items[i].box, b = items[j].box;
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 1 && h > 1) overlaps.push(items[i].label + ' / ' + items[j].label);
          }
        }
        // How far the board and the buttons have shrunk from full size.
        const layout = getComputedStyle(document.documentElement).getPropertyValue('--layout').trim();
        const space = document.querySelector('.board-space');
        const area = document.querySelector('.play-area');
        const pad = getComputedStyle(document.querySelector('.app-shell'));
        const room = { width: window.innerWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight),
          height: window.innerHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) };
        // As big as the window allows: its full width when stacked, its full height with everything beside it.
        const full = layout === 'side' ? Math.min(room.height, room.width - 314)
          : Math.min(space.clientWidth, area.clientHeight);
        // The board always fills the space it is given, up to one edge or the other.
        const fills = board.width >= Math.min(space.clientWidth, space.clientHeight) - 1.5;
        // Every button shares one text size and weight. The tools may be smaller, but only if the next size up wouldn't fit.
        const seen = (e) => e.offsetParent !== null;
        const styles = new Set([...document.querySelectorAll('.top-bar button, .top-bar a, .top-bar .metric, .top-bar #levelLabel, .top-bar .notes-badge, .hint-card button')].filter(seen)
          .map((e) => getComputedStyle(e).fontSize + ' ' + getComputedStyle(e).fontWeight));
        const barRows = new Set([...document.querySelectorAll('.top-bar button, .top-bar a')].map((e) => Math.round(e.getBoundingClientRect().top))).size;
        // The top bar must not move as the clock ticks, whatever its digits.
        const clock = document.getElementById('timerDisplay');
        const time = clock.textContent;
        const places = new Set(['11:11', '00:00', '08:48', '47:17'].map((t) => {
          clock.textContent = t;
          return [...document.querySelectorAll('.top-bar button, .top-bar a')].map((e) => {
            const b = e.getBoundingClientRect();
            return b.left.toFixed(1) + ',' + b.top.toFixed(1);
          }).join(' ');
        }));
        clock.textContent = time;
        const root = document.documentElement.style;
        const buttons = [...document.querySelectorAll('.tool-btn')];
        const toolText = parseFloat(root.getPropertyValue('--tool-text'));
        const spills = () => buttons.some((b) => b.scrollWidth > b.clientWidth || b.offsetHeight > 44 * parseFloat(root.getPropertyValue('--ui-scale')) + 1);
        // At the smallest text, a device with very wide letters may still run to the edge.
        const toolsSpill = toolText > 10 && spills();
        let toolsTooSmall = false;
        if (toolText < parseFloat(root.getPropertyValue('--button-text'))) {
          root.setProperty('--tool-text', toolText + 1 + 'px');
          toolsTooSmall = !spills();
          root.setProperty('--tool-text', toolText + 'px');
        }
        const hintCard = document.getElementById('hintCard');
        const hintWidth = hintCard.offsetWidth === 0 || Math.abs(hintCard.offsetWidth - (layout === 'columns' ? area.clientWidth : hintCard.parentElement.clientWidth)) <= 1;
        // The hint card holds text, so it counts for overlaps too.
        const card = document.getElementById('hintCard').getBoundingClientRect();
        const covered = card.height > 0 && [board, ...[...document.querySelectorAll('.tool-btn, .num-btn')].map((e) => e.getBoundingClientRect())]
          .some((b) => Math.min(b.right, card.right) - Math.max(b.left, card.left) > 1 && Math.min(b.bottom, card.bottom) - Math.max(b.top, card.top) > 1);
        // Notes stay inside their squares, even at the 9px Safari never goes below.
        const cutNotes = [...document.querySelectorAll('#sudokuGrid .note-digit')].filter((n) => {
          if (!n.textContent) return false;
          const range = document.createRange();
          range.selectNodeContents(n);
          const t = range.getBoundingClientRect(), c = n.closest('.cell').getBoundingClientRect();
          const middle = (t.top + t.bottom) / 2, half = parseFloat(getComputedStyle(n).fontSize) * 0.36; // a digit's height
          return middle - half < c.top - 0.5 || middle + half > c.bottom + 0.5 || t.left < c.left - 0.5 || t.right > c.right + 0.5;
        }).length;
        const shrunk = { board: board.width / full, button: document.getElementById('eraseBtn').getBoundingClientRect().height / 44 };
        const inside = document.getElementById('buildInfo').getBoundingClientRect().bottom <= window.innerHeight + 1;
        return { fits, offScreen, small, spill, overlaps, shrunk, inside, layout, fills, styles: [...styles], clockMoves: places.size > 1, toolsSpill, toolsTooSmall, hintWidth, barRows, covered, cutNotes };
      });
      assert.ok(report.fits, where + ': the page scrolls');
      assert.deepEqual(report.offScreen, [], where + ': off screen');
      assert.deepEqual(report.small, [], where + ': buttons shorter than 30 points');
      assert.equal(report.spill, 0, where + ': squares spill out of the board');
      assert.deepEqual(report.overlaps, [], where + ': overlaps');
      assert.ok(!report.covered, where + ': the hint covers the board or a button');
      assert.equal(report.cutNotes, 0, where + ': notes are cut off');
      assert.equal(report.styles.length, 1, where + ': buttons mix text styles: ' + report.styles);
      assert.ok(!report.clockMoves, where + ': the top bar moves as the clock ticks');
      assert.ok(!report.toolsSpill, where + ': a tool\'s word does not fit its button');
      assert.ok(!report.toolsTooSmall, where + ': the tools\' text could match the other buttons better');
      assert.ok(report.hintWidth, where + ': the hint must use the full width');
      const size = page.viewportSize();
      const shape = size.width / size.height;
      assert.equal(report.layout, size.width < 520 || shape < 0.8 ? 'stack' : shape < 1.3 ? 'columns' : 'side', where + ': the layout for this shape');
      assert.ok(report.fills, where + ': the board leaves room unused');
      if (state === 'hint closed') assert.ok(report.shrunk.board >= 0.97, where + ': the board could be bigger: ' + JSON.stringify(report.shrunk));
      // Only where a device's letters are so wide that even the smallest text won't fit may it take another row.
      const mostRows = report.layout === 'side' || size.width < 520 ? 2 : 1;
      assert.ok(report.barRows <= mostRows || report.styles[0].startsWith('11px'), where + ': the top bar takes ' + report.barRows + ' rows at ' + report.styles);
      assert.ok(report.inside, where + ': the controls run past the bottom');
      // Everything shrinks together until the buttons reach their smallest size; even then the board stays usable.
      const { board, button } = report.shrunk;
      if (button > 0.72) assert.ok(board >= button - 0.03, where + ': the board shrank more than the buttons: ' + JSON.stringify(report.shrunk));
      else assert.ok(board >= 0.5, where + ': the board is too small: ' + JSON.stringify(report.shrunk));
    }
    await context.close();
  }
}));

test('R7: In a real browser, the number buttons are as wide as the screen allows (browser check)', async () => inEveryEngine(async () => {
  const sizes = { ...SIZES, 'iPad window': { viewport: { width: 700, height: 900 }, hasTouch: true }, 'squarish window': FIT_SIZES['squarish window'] };
  for (const [name, options] of Object.entries(sizes)) {
    const { context, page } = await openGame(options);
    const m = await page.evaluate(() => {
      const area = document.querySelector('.play-area');
      const pad = document.getElementById('numberPad').getBoundingClientRect();
      const panel = document.querySelector('.controls-panel').getBoundingClientRect();
      const column = getComputedStyle(area).display === 'grid' && document.querySelector('.tools').getBoundingClientRect().width;
      return { column, beside: getComputedStyle(document.documentElement).getPropertyValue('--layout').trim() === 'side', pad: pad.width, area: area.clientWidth, panel: panel.width };
    });
    // Below the board the buttons span the whole width; beside it they fill their column.
    const room = m.column || (m.beside ? m.panel : m.area);
    assert.ok(Math.abs(m.pad - room) <= 1, name + ': the number buttons are ' + Math.round(m.pad) + ' wide, but ' + Math.round(room) + ' is free');
    await context.close();
  }
}));

test('R4: In a real browser, tapping a number, on the board or on its button, or holding several, highlights them in the notes too (browser check)', async () => inEveryEngine(async () => {
  const { context, page } = await openGame(SIZES.iPad);
  await page.click('#autoNotesBtn');
  await page.click('#sudokuGrid .cell.is-given');
  const m = await page.evaluate(() => {
    const digit = document.querySelector('#sudokuGrid .cell.is-selected').textContent.trim();
    const notes = [...document.querySelectorAll('#sudokuGrid .note-digit')].filter((n) => n.textContent);
    return {
      digit,
      matching: notes.filter((n) => n.textContent === digit).length,
      unlit: notes.filter((n) => n.textContent === digit && !n.classList.contains('is-match')).length,
      wronglyLit: notes.filter((n) => n.textContent !== digit && n.classList.contains('is-match')).length
    };
  });
  assert.ok(m.matching > 0, 'no note holds a ' + m.digit + ' to check');
  assert.equal(m.unlit, 0, 'notes holding the tapped ' + m.digit + ' must be highlighted');
  assert.equal(m.wronglyLit, 0, 'only notes holding the tapped ' + m.digit + ' are highlighted');
  await context.close();
  {
    const { context, page, errors } = await openGame(SIZES.phone);
    const look = (digit) => page.evaluate((d) => {
      const all = [...document.querySelectorAll('#sudokuGrid .cell.is-given, #sudokuGrid .cell.is-entry, #sudokuGrid .note-digit')].filter((e) => e.textContent.trim());
      const lit = all.filter((e) => e.classList.contains('is-match'));
      return { all: all.filter((e) => e.textContent.trim() === d).length, lit: lit.length, wrong: lit.filter((e) => e.textContent.trim() !== d).length };
    }, digit);
    const check = async (digit, why) => {
      const m = await look(digit);
      assert.ok(m.all > 0 && m.lit === m.all && m.wrong === 0, why + ': ' + JSON.stringify(m));
    };
    await page.click('#autoNotesBtn');
    const button = page.locator('#numberPad .num-btn:not(.is-complete)').first();
    const digit = (await button.locator('span').first().textContent()).trim();
    await button.click();
    await check(digit, 'every ' + digit + ' lights up');
    await button.click();
    assert.equal((await look(digit)).lit, 0, 'tapping the button again clears it');
    // Press and hold adds a number; holding it again takes it away.
    const hold = async (d) => {
      const box = await page.locator('#numberPad .num-btn').nth(d - 1).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.mouse.up();
    };
    const litNow = () => page.evaluate(() => {
      const all = [...document.querySelectorAll('#sudokuGrid .cell.is-given, #sudokuGrid .cell.is-entry, #sudokuGrid .note-digit')].filter((e) => e.textContent.trim());
      const lit = new Set(all.filter((e) => e.classList.contains('is-match')).map((e) => e.textContent.trim()));
      const missed = all.some((e) => lit.has(e.textContent.trim()) && !e.classList.contains('is-match'));
      return [...lit].sort().join('') + (missed ? ' but not everywhere' : '');
    });
    const labels = () => page.evaluate(() => [...document.querySelectorAll('#sudokuGrid > .cell')].map((c) => c.getAttribute('aria-label')).join());
    const [a, b, c] = await page.evaluate(() => [...document.querySelectorAll('#numberPad .num-btn:not(.is-complete)')].slice(0, 3).map((n) => Number(n.firstChild.textContent)));
    const tap = (d) => page.locator('#numberPad .num-btn').nth(d - 1).click();
    await tap(a);
    assert.match(await page.textContent('#numberTip'), /^Press and hold/, 'the tip shows how to add one');
    await hold(b);
    assert.equal(await litNow(), '' + a + b, 'holding adds a second number');
    await hold(c);
    assert.equal(await litNow(), '' + a + b + c, 'and a third');
    await hold(b);
    assert.equal(await litNow(), '' + a + c, 'holding it again takes it away');
    const untouched = await labels();
    await page.locator('#sudokuGrid > .cell:not(.is-given)').first().click();
    assert.equal(await labels(), untouched, 'with several lit, tapping a square places nothing');
    assert.equal(await litNow(), '' + a + c, 'and they stay lit');
    await hold(b);
    assert.equal(await labels(), untouched, 'holding never places, even with a square selected');
    await page.click('#deselectBtn');
    assert.equal(await litNow(), '', 'Deselect clears them all');
    await tap(a);
    await hold(b);
    await tap(c);
    assert.equal(await litNow(), '' + c, 'a tap goes back to just that number');
    await page.keyboard.press('Shift+Digit' + a);
    assert.equal(await litNow(), [a, c].sort().join(''), 'Shift with a number key adds it too');
    await page.click('#deselectBtn');
    assert.ok(!(await page.isVisible('#numberTip')) && await page.isVisible('#buildInfo'), 'the tip goes away');
    // Play on hints until a number is finished, then tap that number.
    const done = page.locator('#numberPad .num-btn.is-complete').first();
    for (let i = 0; i < 300 && !(await done.count()); i++) {
      await page.click('#hintBtn');
      await page.click('#nextTierBtn');
      await page.click('#nextTierBtn');
      await page.click('#applyHintBtn');
    }
    const finished = (await done.locator('span').first().textContent()).trim();
    await done.click();
    await check(finished, 'a finished ' + finished + ' lights up');
    const empty = page.locator('#sudokuGrid > .cell:not(.is-given):not(.is-entry)').first();
    const before = await empty.getAttribute('aria-label');
    await empty.click();
    assert.equal(await empty.getAttribute('aria-label'), before, 'a finished number is not placed');
    await page.click('#deselectBtn');
    await empty.click();
    await done.click();
    assert.equal(await empty.getAttribute('aria-label'), before, 'nor placed in a square already selected');
    assert.deepEqual(errors, []);
    await context.close();
  }
}));

test('R7: In a real browser, tapping the selected square again, pressing Escape or tapping Deselect clears the selection, and switching numbers never needs it (browser check)', async () => inEveryEngine(async () => {
  const { context, page, errors } = await openGame(SIZES.iPad);
  const highlights = () => page.evaluate(() => document.querySelectorAll('#sudokuGrid .is-selected, #sudokuGrid .is-peer, #sudokuGrid .is-match').length);
  const square = '#sudokuGrid .cell.is-given';
  assert.equal(await highlights(), 0, 'a game starts with no square selected');
  await page.click(square);
  assert.ok(await highlights() > 0, 'tapping a square selects and highlights it');
  await page.click(square);
  assert.equal(await highlights(), 0, 'tapping the selected square again clears every highlight');
  await page.click(square);
  assert.ok(await highlights() > 0, 'tapping it once more selects it again');
  await page.keyboard.press('Escape');
  assert.equal(await highlights(), 0, 'Escape clears every highlight');
  // With nothing selected, number, erase and arrow keys still work without errors.
  await page.click('#numberPad .num-btn:not(.is-complete)');
  await page.click('#eraseBtn');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowRight');
  assert.ok(await highlights() > 0, 'an arrow key selects a square again');
  assert.deepEqual(errors, []);
  await context.close();
  {
    const { context, page, errors } = await openGame(SIZES.phone);
    const lit = () => page.evaluate(() => document.querySelectorAll('#sudokuGrid .is-selected, #sudokuGrid .is-peer, #sudokuGrid .is-match, .num-btn.is-locked').length);
    assert.ok(await page.isDisabled('#deselectBtn'), 'nothing is selected at the start');
    for (const pick of ['#sudokuGrid .cell.is-given', '#numberPad .num-btn:not(.is-complete)']) {
      await page.click(pick);
      assert.ok(await lit() > 0, pick + ' is selected');
      await page.click('#deselectBtn');
      assert.equal(await lit(), 0, 'Deselect clears ' + pick);
      assert.ok(await page.isDisabled('#deselectBtn'));
    }
    // A square and a number together.
    await page.click('#sudokuGrid .cell.is-given');
    await page.click('#numberPad .num-btn:not(.is-complete)');
    await page.click('#deselectBtn');
    assert.equal(await lit(), 0, 'Deselect clears both at once');
    assert.deepEqual(errors, []);
    await context.close();
  }
  {
    // Switching numbers: nothing goes in by surprise.
    const { context, page, errors } = await openGame(SIZES.phone);
    const { solution, empties } = await page.waitForFunction(() => {
      const saved = JSON.parse(localStorage.getItem('sudoku_studio_active_v1'));
      return saved && { solution: saved.solution, empties: saved.givens.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0) };
    }).then((h) => h.jsonValue());
    const square = (i) => page.locator('#sudokuGrid > .cell').nth(i);
    const pad = (d) => page.locator('#numberPad .num-btn').nth(d - 1);
    const now = () => page.evaluate(() => ({
      lit: [...document.querySelectorAll('.num-btn.is-locked')].map((b) => Number(b.firstChild.textContent)),
      selected: document.querySelectorAll('.cell.is-selected').length,
      outlined: document.getElementById('numberPad').classList.contains('is-filling'),
      tip: document.getElementById('numberTip').textContent,
      mistakes: document.getElementById('mistakeDisplay').textContent
    }));
    const first = empties[0];
    const next = empties.find((i) => solution[i] !== solution[first]);
    // A third number: tapping the one already lit would turn it off instead.
    const other = [1, 2, 3].find((d) => d !== solution[first] && d !== solution[next]);
    // Pick a number, fill a square, pick another number: it switches.
    await pad(solution[first]).click();
    await square(first).click();
    assert.equal((await square(first).textContent()).trim(), String(solution[first]));
    let m = await now();
    assert.ok(m.selected === 0 && !m.outlined, 'the filled square is not left selected');
    await pad(solution[next]).click();
    m = await now();
    assert.deepEqual(m.lit, [solution[next]], 'the next number is picked');
    assert.equal(m.mistakes, 'Mistakes: 0');
    // From a clue or a correct entry, a number switches too.
    await square(first).click();
    assert.ok(!(await now()).outlined, 'a correct square is not ready to fill');
    await pad(other).click();
    m = await now();
    assert.deepEqual([m.lit, m.selected], [[other], 0]);
    await page.click('#deselectBtn');
    // Square first, then number: outlined, with a tip, and it still fills.
    await square(next).click();
    m = await now();
    assert.ok(m.outlined && m.tip === 'Tapping a number fills the selected square.', 'the cue shows: ' + JSON.stringify(m));
    await page.click('#notesBtn');
    assert.equal((await now()).tip, 'Tapping a number notes it in the selected square.');
    await page.click('#notesBtn');
    await pad(solution[next]).click();
    assert.equal((await square(next).textContent()).trim(), String(solution[next]));
    await pad(solution[next]).click();
    assert.deepEqual((await now()).lit, [], 'a double tap does not pick the number');
    assert.deepEqual(errors, []);
    await context.close();
  }
}));

test('R7: In a real browser, pausing hides the numbers, and New or choosing a level asks first only when there is progress (browser check)', async () => inEveryEngine(async () => {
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
  {
    const { context, page, errors } = await openGame(SIZES.phone);
    const clues = () => page.evaluate(() => [...document.querySelectorAll('#sudokuGrid > .cell')].map((c) => c.classList.contains('is-given') ? c.textContent : '.').join(''));
    const level = () => page.inputValue('#difficultySelect');
    const first = await clues();
    await page.selectOption('#difficultySelect', 'easy');
    assert.ok(!(await page.isVisible('#confirmModal')), 'no question when there is nothing to lose');
    const second = await clues();
    assert.notEqual(second, first, 'choosing a level starts a new game');
    assert.equal(await level(), 'easy');
    await page.click('#sudokuGrid > .cell:not(.is-given)');
    await page.keyboard.press('1');
    await page.selectOption('#difficultySelect', 'expert');
    assert.ok(await page.isVisible('#confirmModal'), 'it asks before discarding progress');
    await page.click('#confirmCancelBtn');
    assert.equal(await clues(), second, 'Cancel keeps the game');
    assert.equal(await level(), 'easy', 'and the menu shows the level being played');
    await page.selectOption('#difficultySelect', 'expert');
    await page.click('#confirmOkBtn');
    assert.notEqual(await clues(), second, 'Confirm starts the new game');
    assert.equal(await level(), 'expert');
    assert.deepEqual(errors, []);
    await context.close();
  }
}));

test('R7: In a real browser, an iPad window keeps the top strip clear (browser check)', async () => inEveryEngine(async () => {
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
}));

test('R7: In a real browser, a hint closes as soon as the board or notes change (browser check)', async () => inEveryEngine(async () => {
  const { context, page } = await openGame(SIZES.iPad);
  await page.click('#hintBtn');
  assert.ok(await page.isVisible('#hintCard'), 'the hint opens');
  await page.click('#autoNotesBtn');
  assert.ok(!(await page.isVisible('#hintCard')), 'the hint must close once the notes change');
  await context.close();
}));

test('R3: In a real browser, the Coach is off until turned on, then always shows the current step when no hint is open (browser check)', async () => inEveryEngine(async () => {
  const { context, page, errors } = await openGame(SIZES.phone);
  const label = () => page.textContent('#hintTierLabel');
  const text = () => page.textContent('#hintText');
  const FIX = 'Something needs fixing. Tap Hint to see what.';
  assert.ok(!(await page.isVisible('#hintCard')), 'the Coach is off to begin with');
  await page.click('#coachBtn');
  assert.match(await label(), /^Coach: step \d+ of 16$/, 'the step shows without tapping Hint');
  assert.equal(await page.locator('.cell.is-hint').count(), 0, 'the Coach must not mark any square');
  // The Coach's own Hint button, at the end of its text, opens the same hint.
  await page.click('#coachHintBtn');
  assert.equal(await label(), 'Tier 1 of 4');
  assert.ok(!(await page.isVisible('#coachHintBtn')), 'it goes away while the hint is open');
  await page.click('#closeHintBtn');
  // Hint goes straight to the normal hint; closing it brings the Coach back.
  await page.click('#hintBtn');
  assert.equal(await label(), 'Tier 1 of 4');
  assert.ok(!(await page.isVisible('#coachStepsBtn')), 'an open hint replaces the Coach');
  await page.click('#closeHintBtn');
  assert.match(await label(), /^Coach: step/, 'closing the hint brings the Coach back');
  // The list.
  await page.click('#coachStepsBtn');
  assert.equal(await page.locator('#stepsList li').count(), 16);
  assert.equal(await page.locator('#stepsList li[aria-current]').count(), 1, 'the step to try now is marked');
  const before = await page.innerHTML('#sudokuGrid');
  await page.keyboard.press('5');
  assert.equal(await page.innerHTML('#sudokuGrid'), before, 'keys must not reach the board under the list');
  await page.keyboard.press('Escape');
  assert.ok(!(await page.isVisible('#stepsModal')), 'Escape closes the list');
  // It stays on after a reload, still without tapping Hint.
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#sudokuGrid > *').length === 81);
  assert.match(await label(), /^Coach: step/, 'the Coach stays on after a reload');
  // A wrong number, then a wrong note: the Coach says so at once, and clears once undone.
  await page.locator('#sudokuGrid > .cell:not(.is-given)').first().click();
  for (const key of ['1', '2']) {
    await page.keyboard.press(key);
    if (await page.locator('.cell.is-error').count()) break;
    await page.keyboard.press('Backspace'); // that one was right, so it can't be replaced, only erased
  }
  assert.equal(await text(), FIX, 'a wrong number');
  await page.click('#hintBtn');
  assert.equal(await page.textContent('#hintBadge'), 'Mistake to fix');
  await page.click('#closeHintBtn');
  await page.keyboard.press('Backspace');
  assert.match(await label(), /^Coach: step/, 'the Coach moves on once the mistake is gone');
  await page.click('#notesBtn');
  const notes = [];
  for (const key of ['1', '2']) { // one of these leaves the answer out
    await page.keyboard.press(key);
    notes.push(await text());
    await page.keyboard.press(key);
  }
  assert.ok(notes.includes(FIX), 'a note that leaves out the answer');
  assert.match(await label(), /^Coach: step/);
  // Play to the end on hints: the Coach keeps up with every move and closes on a win.
  for (let i = 0; i < 300 && !(await page.isVisible('#winOverlay')); i++) {
    const step = await page.textContent('#hintBadge');
    await page.click('#hintBtn');
    assert.equal(await page.textContent('#hintBadge'), step, 'the Coach and the hint must agree');
    await page.click('#nextTierBtn');
    await page.click('#nextTierBtn');
    await page.click('#applyHintBtn');
  }
  assert.ok(await page.isVisible('#winOverlay'), 'the game finishes');
  assert.ok(!(await page.isVisible('#hintCard')), 'nothing to coach once solved');
  await page.click('#winNewGameBtn');
  assert.match(await label(), /^Coach: step/, 'a new game starts with the Coach showing');
  await page.click('#coachBtn');
  assert.ok(!(await page.isVisible('#hintCard')), 'turning the Coach off hides it');
  assert.deepEqual(errors, []);
  await context.close();
}));

test('R5: In a real browser, the level, mistakes, time and Coach on screen always match the game, also after a reload (browser check)', async () => inEveryEngine(async () => {
  const { context, page, errors } = await openGame(SIZES.phone);
  // What the screen says, next to what the saved game says.
  const matches = async (where) => {
    await page.waitForTimeout(400); // the game saves shortly after a change
    const { shown, saved } = await page.evaluate(() => {
      const text = (id) => document.getElementById(id).textContent.trim();
      const game = JSON.parse(localStorage.getItem('sudoku_studio_active_v1'));
      return {
        shown: { level: text('levelLabel').toLowerCase(), menu: document.getElementById('difficultySelect').value,
          mistakes: text('mistakeDisplay'), coach: text('coachBadge') },
        saved: { level: game.difficulty, menu: game.difficulty, mistakes: 'Mistakes: ' + game.mistakeCount,
          coach: localStorage.getItem('sudoku_studio_coach_v1') === 'on' ? 'ON' : 'OFF' }
      };
    });
    assert.deepEqual(shown, saved, where);
    return shown;
  };
  await page.click('#coachBtn');
  for (const level of ['easy', 'hard', 'expert', 'medium', 'hard']) {
    await page.selectOption('#difficultySelect', level);
    assert.equal((await matches('after choosing ' + level)).level, level);
  }
  // One wrong number, then a reload whose script comes late.
  const { square, wrong } = await page.evaluate(() => {
    const game = JSON.parse(localStorage.getItem('sudoku_studio_active_v1'));
    const i = game.givens.indexOf(0);
    return { square: i, wrong: game.solution[i] % 9 + 1 };
  });
  await page.locator('#sudokuGrid > .cell').nth(square).click();
  await page.keyboard.press(String(wrong));
  await page.waitForFunction(() => document.getElementById('timerDisplay').textContent !== '00:00', null, { timeout: 5000 });
  assert.equal((await matches('after a mistake')).mistakes, 'Mistakes: 1');
  await page.click('#themeBtn');
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(theme, 'light', 'a theme other than the starting one is chosen');
  // Note what can be seen on every frame, from the very first.
  await page.addInitScript(() => {
    window.seen = [];
    // The page is read but the game's own script hasn't run: the earliest it can be drawn.
    document.addEventListener('readystatechange', () => { window.firstTheme ??= document.documentElement.dataset.theme; });
    const look = () => {
      const bar = document.querySelector('.top-bar');
      if (bar && getComputedStyle(bar).visibility === 'visible' && document.styleSheets.length) {
        window.seen.push(['levelLabel', 'mistakeDisplay', 'coachBadge'].map((id) => document.getElementById(id)?.textContent.trim()).join(', ')
          + (document.getElementById('timerDisplay')?.textContent === '00:00' ? ', 00:00' : ''));
      }
      requestAnimationFrame(look);
    };
    look();
  });
  // The last move comes right before leaving, too soon for the usual save.
  await page.evaluate(() => { document.getElementById('eraseBtn').click(); location.reload(); });
  await page.waitForFunction(() => window.seen && document.querySelectorAll('#sudokuGrid > *').length === 81);
  await matches('after a reload');
  assert.equal((await page.locator('#sudokuGrid > .cell').nth(square).textContent()).trim(), '', 'the last move is kept');
  assert.deepEqual(await page.evaluate(() => [...new Set(window.seen)]), ['Hard, Mistakes: 1, ON'], 'nothing else shows first');
  assert.equal(await page.evaluate(() => window.firstTheme), theme, 'no other theme flashes first');
  assert.deepEqual(errors, []);
  await context.close();
}));

test('R5: In a real browser, the timer counts only while the game is in view (browser check)', async () => inEveryEngine(async () => {
  const { context, page } = await openGame(SIZES.desktop);
  await page.waitForFunction(() => document.getElementById('timerDisplay').textContent !== '00:00', null, { timeout: 5000 });
  // Switching away (another tab or app) pauses the game and the timer.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.ok(await page.isVisible('#pauseOverlay'), 'switching away must pause the game');
  const pausedAt = await page.textContent('#timerDisplay');
  await page.waitForTimeout(1600);
  assert.equal(await page.textContent('#timerDisplay'), pausedAt, 'the timer must not count while away');
  await context.close();
}));

test('R7: In a real browser, the keyboard can play the game (browser check)', async () => inEveryEngine(async () => {
  const { context, page } = await openGame(SIZES.desktop);
  const empty = await page.evaluate(() =>
    [...document.querySelectorAll('#sudokuGrid > .cell')].findIndex((c) => !c.classList.contains('is-given')));
  await page.click('#sudokuGrid > .cell:nth-child(' + (empty + 1) + ')');
  const cell = () => page.locator('#sudokuGrid > .cell').nth(empty);
  await page.keyboard.press('5');
  assert.equal((await cell().textContent()).trim(), '5', 'a digit key places the number');
  await page.keyboard.press('Backspace');
  assert.equal((await cell().textContent()).trim(), '', 'Backspace erases it');
  await page.keyboard.press('n');
  assert.equal((await page.textContent('#notesBadge')).trim(), 'ON', 'N turns notes on');
  await page.keyboard.press('3');
  assert.match(await cell().getAttribute('aria-label'), /Notes 3/, 'a digit key adds a note');
  await page.keyboard.press('Control+z');
  assert.doesNotMatch(await cell().getAttribute('aria-label'), /Notes 3/, 'Ctrl+Z undoes it');
  await page.keyboard.press('ArrowRight');
  const selected = await page.evaluate(() =>
    [...document.querySelectorAll('#sudokuGrid > .cell')].findIndex((c) => c.classList.contains('is-selected')));
  assert.equal(selected, empty % 9 < 8 ? empty + 1 : empty, 'arrow keys move the selection');
  await context.close();
}));
