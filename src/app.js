// src/app.js
import { DIGITS, createInitialGameState } from './schemas.js';
import {
  getRow,
  getCol,
  getPeers,
  generatePuzzle,
  getEffectiveBoard,
  getNextHumanHint,
  getCoachStep,
  COACH_ROUTINE,
  TECHNIQUES
} from './engine.js';
import {
  applyMove,
  undoMove,
  redoMove,
  serializeState,
  hydrateState,
  hasProgressToLose,
  unitHasCellsWithoutNotes
} from './state.js';

const STORAGE_KEY = 'sudoku_studio_active_v1';
const THEME_KEY = 'sudoku_studio_theme_v1'; // index.html reads it before the first paint
const COACH_KEY = 'sudoku_studio_coach_v1';
const THEMES = ['light', 'dark', 'high-contrast'];

let state = null;
// null when nothing is selected. A game starts that way, so the first tap on
// any square selects it rather than deselecting a square chosen for you (R7).
let selectedCell = null;
let notesMode = false;
// Numbers lit up from their buttons (R4). One alone is also ready to place;
// with several, tapping a square only selects it.
let litDigits = [];
const readyDigit = () => (litDigits.length === 1 ? litDigits[0] : null);
let activeHint = null;
let hintTier = 1;
let coachOn = false;
let lastTick = Date.now();
let saveTimer = null;
let pendingConfirmAction = null;

const el = (id) => document.getElementById(id);

function saveNow() {
  clearTimeout(saveTimer);
  if (state) localStorage.setItem(STORAGE_KEY, serializeState(state));
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 150);
}

function formatTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return mins + ':' + secs;
}

// R7: the clock keeps one width as it ticks, so the top bar never shifts. When
// it gains a digit (100:00), the bar is fitted again.
function showTime() {
  const text = formatTime(state.elapsedMs);
  const clock = el('timerDisplay');
  const longer = clock.textContent.length !== text.length;
  clock.textContent = text;
  clock.style.width = text.length + 'ch';
  if (longer) fitControls();
}

function startNewGame(difficulty) {
  const diff = difficulty || el('difficultySelect').value || 'medium';
  const puzzle = generatePuzzle(diff);
  state = createInitialGameState({
    puzzleId: puzzle.puzzleId,
    difficulty: diff,
    givens: puzzle.givens,
    solution: puzzle.solution
  });
  activeHint = null;
  hintTier = 1;
  litDigits = [];
  selectedCell = null;
  lastTick = Date.now();
  el('difficultySelect').value = diff;
  scheduleSave();
  render();
}

function resetCurrentGame() {
  if (!state) return;
  state = createInitialGameState({
    puzzleId: state.puzzleId,
    difficulty: state.difficulty,
    givens: state.givens,
    solution: state.solution
  });
  activeHint = null;
  hintTier = 1;
  litDigits = [];
  selectedCell = null;
  lastTick = Date.now();
  scheduleSave();
  render();
}

// How many of a number are still to be placed. A finished number (0 left) can
// be highlighted but never placed.
function remainingOf(digit) {
  const board = getEffectiveBoard(state);
  return Math.max(0, 9 - board.filter((v, i) => v === digit && state.solution[i] === digit).length);
}

function renderGrid() {
  const grid = el('sudokuGrid');
  grid.innerHTML = '';
  const board = getEffectiveBoard(state);
  // What to highlight: the numbers held together, or else the number in the
  // selected square, or else the number button that is on (R4).
  const selectedVal = selectedCell === null ? 0 : board[selectedCell];
  const lit = litDigits.length > 1 || selectedVal === 0 ? litDigits : [selectedVal];
  const peers = selectedCell === null ? new Set() : getPeers(selectedCell);
  const hintCells = activeHint && hintTier >= 3 ? new Set(activeHint.targetCells) : new Set();

  for (let i = 0; i < 81; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('tabindex', i === (selectedCell ?? 0) ? '0' : '-1');
    cell.dataset.index = String(i);
    cell.dataset.row = String(getRow(i));
    cell.dataset.col = String(getCol(i));

    const val = board[i];
    const isGiven = state.givens[i] !== 0;
    const isError = !isGiven && val !== 0 && val !== state.solution[i];

    if (peers.has(i)) cell.classList.add('is-peer');
    if (lit.includes(val)) cell.classList.add('is-match');
    if (i === selectedCell) cell.classList.add('is-selected');
    if (hintCells.has(i)) cell.classList.add('is-hint');
    if (isError) cell.classList.add('is-error');

    if (val !== 0) {
      cell.classList.add(isGiven ? 'is-given' : 'is-entry');
      cell.textContent = String(val);
      cell.setAttribute('aria-label', 'Row ' + (getRow(i) + 1) + ' Col ' + (getCol(i) + 1) + ', ' + val);
    } else if (state.pencilMarks[i].length > 0) {
      const notesBox = document.createElement('div');
      notesBox.className = 'notes-grid';
      for (const d of DIGITS) {
        const span = document.createElement('span');
        span.className = 'note-digit';
        span.textContent = state.pencilMarks[i].includes(d) ? String(d) : '';
        // The highlighted number shows in the notes too (R4).
        if (lit.includes(d) && state.pencilMarks[i].includes(d)) span.classList.add('is-match');
        notesBox.appendChild(span);
      }
      cell.appendChild(notesBox);
      cell.setAttribute('aria-label', 'Row ' + (getRow(i) + 1) + ' Col ' + (getCol(i) + 1) + ', Notes ' + state.pencilMarks[i].join(' '));
    } else {
      cell.setAttribute('aria-label', 'Row ' + (getRow(i) + 1) + ' Col ' + (getCol(i) + 1) + ', Empty');
    }

    cell.addEventListener('click', () => handleCellTap(i));
    grid.appendChild(cell);
  }
}

function renderNumberPad() {
  const pad = el('numberPad');
  pad.innerHTML = '';

  for (const d of DIGITS) {
    const remaining = remainingOf(d);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'num-btn';
    if (litDigits.includes(d)) btn.classList.add('is-locked');
    if (remaining === 0) btn.classList.add('is-complete');

    const digitSpan = document.createElement('span');
    digitSpan.textContent = String(d);
    const remSpan = document.createElement('span');
    remSpan.className = 'num-rem';
    remSpan.textContent = String(remaining);

    btn.appendChild(digitSpan);
    btn.appendChild(remSpan);
    btn.addEventListener('click', () => {
      // With a square ready to fill, a finished number's button does nothing.
      if (remaining === 0 && selectedCell !== null && !isSettled(selectedCell) && readyDigit() !== d) return;
      handleDigitInput(d);
    });
    btn.addEventListener('pointerdown', (e) => startHold(d, e));
    btn.addEventListener('pointerleave', cancelHold);
    pad.appendChild(btn);
  }
}
// Text is set only when it changes, so screen readers don't repeat it on every tap.
function setText(id, text) {
  if (el(id).textContent !== text) el(id).textContent = text;
}

// The next hint for the board as it is now, worked out once per change.
let coachHint = null;
let coachHintFor = null;
function currentCoachHint() {
  if (coachHintFor !== state) {
    coachHint = getNextHumanHint(state);
    coachHintFor = state;
  }
  return coachHint;
}

// R3: with the Coach on, the step to try now shows whenever no hint is open.
function renderCoach(hint) {
  const step = getCoachStep(hint);
  setText('hintBadge', step ? step.title : 'Coach');
  setText('hintTierLabel', step ? 'Coach: step ' + step.number + ' of ' + step.total : '');
  setText('hintText', step
    ? step.look
    : hint.category === 'error'
      ? 'Something needs fixing. Tap Hint to see what.'
      : 'None of these steps will work right now. Tap Hint for help.');
}

function renderHintDrawer() {
  const card = el('hintCard');
  const coach = !activeHint && coachOn && state.status !== 'won' ? currentCoachHint() : null;
  card.classList.toggle('hidden', !activeHint && !coach);
  card.classList.toggle('is-coach', Boolean(coach));
  el('coachStepsBtn').classList.toggle('hidden', !coach);
  el('coachHintBtn').classList.toggle('hidden', !coach);
  el('closeHintBtn').classList.toggle('hidden', Boolean(coach));
  el('hintActions').classList.toggle('hidden', Boolean(coach));
  if (coach) renderCoach(coach);
  if (!activeHint) return;

  setText('hintBadge', activeHint.title);
  setText('hintTierLabel', 'Tier ' + hintTier + ' of 4');

  const tierText = hintTier === 1
    ? activeHint.tiers.tier1
    : hintTier === 2
      ? activeHint.tiers.tier2
      : activeHint.tiers.tier3;
  setText('hintText', tierText);

  el('nextTierBtn').classList.toggle('hidden', hintTier >= 3);
  el('applyHintBtn').classList.toggle('hidden', hintTier < 3);
  el('applyHintBtn').textContent = activeHint.tiers.tier4Label;

  // R7: offer Fill Unit Notes only when it would add notes somewhere.
  const showFillNotes = hintTier >= 2 && activeHint.requiresNotes && activeHint.targetUnit &&
    unitHasCellsWithoutNotes(state, activeHint.targetUnit);
  el('fillNotesBtn').classList.toggle('hidden', !showFillNotes);
}

// The Coach's whole order, with the step to try now marked.
function openSteps() {
  const list = el('stepsList');
  const now = getCoachStep(currentCoachHint());
  list.innerHTML = '';
  let number = 1;
  for (const { heading, steps } of COACH_ROUTINE) {
    const title = document.createElement('h4');
    title.textContent = heading;
    const items = document.createElement('ol');
    items.start = number;
    for (const technique of steps) {
      const item = document.createElement('li');
      item.textContent = TECHNIQUES[technique].title;
      if (now && now.technique === technique) {
        item.setAttribute('aria-current', 'step');
        item.textContent += ' (try this now)';
      }
      items.appendChild(item);
      number += 1;
    }
    list.append(title, items);
  }
  el('stepsModal').classList.remove('hidden');
  const current = list.querySelector('[aria-current]');
  if (current) current.scrollIntoView({ block: 'nearest' });
  el('stepsCloseBtn').focus();
}

function closeSteps() {
  el('stepsModal').classList.add('hidden');
  el('coachStepsBtn').focus();
}

// R7: when room is short, everything shrinks together. The board already takes
// whatever room the controls leave, so this finds the largest size for the
// controls at which the board has shrunk no more than they have.
const MIN_UI_SCALE = 0.7;
let fittedFor = '';

// How styles.css has arranged things for this window: 'stack', 'columns' or 'side'.
function layout() {
  return getComputedStyle(document.documentElement).getPropertyValue('--layout').trim();
}

// R7: every button shares one text size: the largest at which the top bar takes
// one row, or two on a phone or beside the board. The tools match it unless their words don't fit.
const MIN_BAR_TEXT = 11;
const MIN_TOOL_TEXT = 10;
function fitTopBar(scale) {
  const bar = document.querySelector('.top-bar');
  const rows = layout() === 'side' || document.documentElement.clientWidth < 520 ? 2 : 1;
  for (let size = Math.max(MIN_BAR_TEXT, Math.round(14 * scale)); size >= MIN_BAR_TEXT; size--) {
    document.documentElement.style.setProperty('--button-text', size + 'px');
    if (bar.offsetHeight < (rows + 0.6) * 44 * scale) return;
  }
}

// How big the board is, how big it could be with nothing else in its way, and
// whether everything else has room.
function measureFit() {
  const kind = layout();
  const board = el('sudokuGrid').offsetWidth;
  const space = document.querySelector('.board-space');
  const area = document.querySelector('.play-area');
  const panel = document.querySelector('.controls-panel');
  const tools = document.querySelector('.tools');
  if (kind === 'side') return { board, full: board, fits: panel.scrollHeight <= panel.clientHeight };
  if (kind === 'columns') {
    return { board, full: Math.min(space.clientWidth, area.clientHeight), fits: tools.offsetHeight <= space.clientHeight };
  }
  return { board, full: Math.min(space.clientWidth, area.clientHeight), fits: panel.offsetHeight <= area.clientHeight };
}

// R7: the board comes first. Buttons and text shrink to make room for it, but
// not where that would hardly help, and the board never shrinks more than they do.
function fitScale() {
  const root = document.documentElement.style;
  const least = MIN_UI_SCALE * 100;
  const use = (percent) => {
    root.setProperty('--ui-scale', String(percent / 100));
    fitTopBar(percent / 100);
  };
  root.removeProperty('--column');
  root.removeProperty('--hint-text');
  let best = null;
  for (let percent = 100; percent >= least; percent -= 2) {
    use(percent);
    const { board, full, fits } = measureFit();
    if (!fits || board < full * percent / 100 - 1) continue;
    const score = board / full + 0.3 * percent / 100;
    if (!best || score > best.score) best = { percent, score };
    if (board >= full - 1) break;
  }
  use(best ? best.percent : least);
  if (best || layout() !== 'side') return;
  // Even the smallest text is too tall for its column, so the column widens.
  const biggest = measureFit().board;
  for (let column = 280; column <= 440 && !measureFit().fits; column += 20) {
    const before = root.getPropertyValue('--column');
    root.setProperty('--column', column + 'px');
    if (measureFit().board < biggest * 0.7) {
      root.setProperty('--column', before);
      break;
    }
    fitTopBar(MIN_UI_SCALE);
  }
  // A very short window: the hint's text scrolls rather than run off the screen.
  const panel = document.querySelector('.controls-panel');
  const over = panel.scrollHeight - panel.clientHeight;
  if (over > 0) root.setProperty('--hint-text', Math.max(32, el('hintText').offsetHeight - over) + 'px');
}

function fitControls(force = false) {
  // Only the window, the hint card and the words in the top bar change how much room there is.
  const now = [document.documentElement.clientWidth, document.documentElement.clientHeight, el('hintCard').className, el('hintCard').textContent,
    el('nextTierBtn').className, el('fillNotesBtn').className, el('levelLabel').textContent,
    el('mistakeDisplay').textContent, el('timerDisplay').textContent.length].join('|');
  if (!force && now === fittedFor) return;
  fittedFor = now;
  document.documentElement.style.setProperty('--tool-text', MIN_TOOL_TEXT + 'px');
  fitScale();
  fitToolText();
}

function fitToolText() {
  const root = document.documentElement.style;
  const most = 44 * parseFloat(root.getPropertyValue('--ui-scale')) + 1;
  const tools = [...document.querySelectorAll('.tool-btn')];
  for (let size = parseFloat(root.getPropertyValue('--button-text')); size >= MIN_TOOL_TEXT; size--) {
    root.setProperty('--tool-text', size + 'px');
    if (tools.every((b) => b.scrollWidth <= b.clientWidth && b.offsetHeight <= most)) return;
  }
}

function render() {
  if (!state) return;
  // R7: Deselect is offered only when something is selected.
  el('deselectBtn').disabled = selectedCell === null && litDigits.length === 0;
  // A lit number, or a square ready to fill, brings up a tip in the line that shows the app's date.
  const filling = willFillSquare();
  setText('numberTip', filling
    ? (notesMode ? 'Tapping a number notes it in the selected square.' : 'Tapping a number fills the selected square.')
    : litDigits.length > 1
      ? 'With several numbers lit, tapping a square won\'t fill it.'
      : 'Press and hold another number to highlight both.');
  const tip = filling || litDigits.length > 0;
  el('numberTip').classList.toggle('hidden', !tip);
  el('buildInfo').classList.toggle('hidden', tip);
  el('numberPad').classList.toggle('is-filling', filling);
  el('levelLabel').textContent = el('difficultySelect').querySelector('[value="' + state.difficulty + '"]').textContent;
  el('coachBtn').setAttribute('aria-pressed', String(coachOn));
  el('coachBadge').textContent = coachOn ? 'ON' : 'OFF';
  el('mistakeDisplay').textContent = 'Mistakes: ' + state.mistakeCount;
  showTime();
  el('notesBtn').setAttribute('aria-pressed', String(notesMode));
  el('notesBadge').textContent = notesMode ? 'ON' : 'OFF';

  el('pauseOverlay').classList.toggle('hidden', state.status !== 'paused');
  // R7: pausing hides the numbers themselves, not just covers them.
  el('sudokuGrid').classList.toggle('is-hidden', state.status === 'paused');
  el('pauseStats').textContent = 'Time: ' + formatTime(state.elapsedMs) + ' | Mistakes: ' + state.mistakeCount;

  el('winOverlay').classList.toggle('hidden', state.status !== 'won');
  el('winStats').textContent = 'Solved in ' + formatTime(state.elapsedMs) + ' with ' + state.mistakeCount + ' mistakes and ' + state.hintCount + ' hints.';

  renderGrid();
  renderNumberPad();
  renderHintDrawer();
  fitControls();
}

// R7: every change to the board or notes goes through here. An open hint
// describes the board as it was, so any change closes it (unless the hint
// itself asked for the change), and nothing stale stays on screen.
function commit(nextState, { keepHint = false } = {}) {
  const changed = nextState !== state;
  state = nextState;
  if (changed && !keepHint) {
    activeHint = null;
    hintTier = 1;
  }
  scheduleSave();
  render();
}

// A square whose number can't change by typing: a clue, or a correct entry.
function isSettled(index) {
  return state.givens[index] !== 0 || state.userEntries[index] === state.solution[index];
}

// Whether tapping a number would put it (or a note) in the selected square.
function willFillSquare() {
  if (state.status !== 'playing' || selectedCell === null || isSettled(selectedCell)) return false;
  return !notesMode || state.userEntries[selectedCell] === 0;
}

function handleCellTap(index) {
  // Tapping the selected square again deselects it and clears its highlights (R7).
  const digit = readyDigit();
  const placing = digit !== null && remainingOf(digit) > 0;
  if (index === selectedCell && !placing) {
    selectedCell = null;
    render();
    return;
  }
  // A square filled from a lit number isn't left selected, so tapping another
  // number switches to it instead of going into that square (R7).
  const before = state;
  if (placing && !isSettled(index)) applyDigitToCell(index, digit);
  selectedCell = state === before ? index : null;
  render();
}

function handleDigitInput(digit) {
  if (state.status !== 'playing') return;
  if (readyDigit() === digit) {
    litDigits = [];
    render();
    return;
  }
  if (selectedCell === null || isSettled(selectedCell)) {
    // The same number again is a double tap, not a switch.
    if (selectedCell !== null && state.givens[selectedCell] === 0 && state.userEntries[selectedCell] === digit) return;
    selectedCell = null;
    litDigits = [digit];
    render();
    return;
  }
  applyDigitToCell(selectedCell, digit);
}

// Adds a number to the ones lit up, or takes it away. It never places anything.
function toggleLitDigit(digit) {
  if (state.status !== 'playing') return;
  // Start from the number already highlighted by the selected square, if any.
  const shown = selectedCell === null ? 0 : getEffectiveBoard(state)[selectedCell];
  const from = litDigits.length === 0 && shown !== 0 && shown !== digit ? [shown] : litDigits;
  litDigits = from.includes(digit) ? from.filter((d) => d !== digit) : [...from, digit];
  render();
}

// Press and hold a number button to add it. Letting go early, sliding off or
// scrolling cancels the hold, and a finished hold doesn't count as a tap too.
const HOLD_MS = 450;
let holdTimer = null;
let holdDone = false;
function startHold(digit, e) {
  cancelHold();
  holdDone = false;
  if (e.button !== 0) return;
  holdTimer = setTimeout(() => {
    holdDone = true;
    toggleLitDigit(digit);
  }, HOLD_MS);
}
function cancelHold() {
  clearTimeout(holdTimer);
}

function applyDigitToCell(index, digit) {
  const action = notesMode
    ? { type: 'TOGGLE_NOTE', index, digit }
    : { type: 'SET_DIGIT', index, digit };
  commit(applyMove(state, action));
}

function openConfirm(title, message, onConfirm) {
  el('confirmTitle').textContent = title;
  el('confirmMessage').textContent = message;
  pendingConfirmAction = onConfirm;
  el('confirmModal').classList.remove('hidden');
}

function closeConfirm() {
  pendingConfirmAction = null;
  el('confirmModal').classList.add('hidden');
  // If the player kept their game, the menu goes back to that game's level.
  if (state) el('difficultySelect').value = state.difficulty;
}

function setPaused(paused) {
  if (!state || state.status === 'won') return;
  state.status = paused ? 'paused' : 'playing';
  lastTick = Date.now();
  scheduleSave();
  render();
}

function bindEvents() {
  // R7: ask before discarding only when there is unfinished progress to lose.
  const confirmIfProgress = (title, message, action) => {
    if (hasProgressToLose(state)) openConfirm(title, message, action);
    else action();
  };

  const askForNewGame = () => {
    confirmIfProgress('Start New Game?', 'Your current board progress will be replaced.', () => {
      startNewGame(el('difficultySelect').value);
    });
  };
  el('newGameBtn').addEventListener('click', askForNewGame);
  // Choosing a level does just what New does.
  el('difficultySelect').addEventListener('change', askForNewGame);

  const pad = el('numberPad');
  for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, cancelHold);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  // The click that ends a hold is not a tap. A keyboard press (detail 0) always counts.
  pad.addEventListener('click', (e) => {
    if (holdDone && e.detail !== 0) e.stopPropagation();
    holdDone = false;
  }, true);

  el('deselectBtn').addEventListener('click', () => {
    selectedCell = null;
    litDigits = [];
    render();
  });

  el('resetBtn').addEventListener('click', () => {
    confirmIfProgress('Reset Board?', 'All entries and notes on this puzzle will be cleared.', () => {
      resetCurrentGame();
    });
  });

  el('confirmCancelBtn').addEventListener('click', closeConfirm);
  el('confirmOkBtn').addEventListener('click', () => {
    if (pendingConfirmAction) pendingConfirmAction();
    closeConfirm();
  });

  el('undoBtn').addEventListener('click', () => {
    commit(undoMove(state));
  });

  el('redoBtn').addEventListener('click', () => {
    commit(redoMove(state));
  });

  el('eraseBtn').addEventListener('click', () => {
    if (selectedCell === null) return;
    commit(applyMove(state, { type: 'ERASE', index: selectedCell }));
  });

  el('notesBtn').addEventListener('click', () => {
    notesMode = !notesMode;
    render();
  });

  const openHint = () => {
    if (state.status !== 'playing') return;
    activeHint = getNextHumanHint(state);
    hintTier = 1;
    state.maxHintTierUsed = Math.max(state.maxHintTierUsed, 1);
    render();
  };
  el('hintBtn').addEventListener('click', openHint);
  el('coachHintBtn').addEventListener('click', openHint);

  el('nextTierBtn').addEventListener('click', () => {
    if (!activeHint) return;
    hintTier = Math.min(3, hintTier + 1);
    state.maxHintTierUsed = Math.max(state.maxHintTierUsed, hintTier);
    render();
  });
  el('autoNotesBtn').addEventListener('click', () => {
    if (state.status !== 'playing') return;
    commit(applyMove(state, { type: 'AUTO_FILL_NOTES', scope: 'board' }));
  });

  el('clearNotesBtn').addEventListener('click', () => {
    if (state.status !== 'playing') return;
    commit(applyMove(state, { type: 'CLEAR_ALL_NOTES' }));
  });

  el('fillNotesBtn').addEventListener('click', () => {
    if (!activeHint || !activeHint.targetUnit) return;
    // The hint asked for these notes, so it stays open.
    commit(applyMove(state, {
      type: 'FILL_UNIT_NOTES',
      unitType: activeHint.targetUnit.type,
      unitIndex: activeHint.targetUnit.index
    }), { keepHint: true });
  });

  el('applyHintBtn').addEventListener('click', () => {
    if (!activeHint) return;
    commit(applyMove(state, { type: 'APPLY_HINT', hint: activeHint }));
  });

  el('coachBtn').addEventListener('click', () => {
    coachOn = !coachOn;
    localStorage.setItem(COACH_KEY, coachOn ? 'on' : 'off');
    render();
  });
  el('coachStepsBtn').addEventListener('click', openSteps);
  el('stepsCloseBtn').addEventListener('click', closeSteps);

  el('closeHintBtn').addEventListener('click', () => {
    activeHint = null;
    render();
  });

  el('pauseBtn').addEventListener('click', () => setPaused(true));
  el('resumeBtn').addEventListener('click', () => setPaused(false));
  el('winNewGameBtn').addEventListener('click', () => startNewGame(el('difficultySelect').value));

  el('themeBtn').addEventListener('click', () => {
    const current = document.documentElement.dataset.theme || 'light';
    const nextTheme = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem(THEME_KEY, nextTheme);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state && state.status === 'playing') {
      setPaused(true);
    }
    if (document.hidden) saveNow();
  });
  // R5: the last move and the time since it are kept however the page is left.
  window.addEventListener('pagehide', saveNow);

  document.addEventListener('keydown', (e) => {
    if (!el('stepsModal').classList.contains('hidden')) {
      // The list covers the board, so keys must not change what is under it.
      if (e.key === 'Escape') closeSteps();
      return;
    }
    if (!state || state.status !== 'playing') return;
    const shiftedDigit = e.shiftKey && !e.metaKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code);
    if (shiftedDigit && !(e.key >= '1' && e.key <= '9')) {
      toggleLitDigit(Number(e.code.slice(5))); // Shift does what press and hold does
    } else if (e.key >= '1' && e.key <= '9') {
      handleDigitInput(Number(e.key));
    } else if (e.key === 'Escape') {
      selectedCell = null;
      render();
    } else if (selectedCell === null && e.key.startsWith('Arrow')) {
      selectedCell = 0;
      render();
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      if (selectedCell === null) return;
      commit(applyMove(state, { type: 'ERASE', index: selectedCell }));
    } else if (e.key === 'n' || e.key === 'N') {
      notesMode = !notesMode;
      render();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      commit(e.shiftKey ? redoMove(state) : undoMove(state));
    } else if (e.key === 'ArrowUp' && selectedCell >= 9) {
      selectedCell -= 9;
      render();
    } else if (e.key === 'ArrowDown' && selectedCell < 72) {
      selectedCell += 9;
      render();
    } else if (e.key === 'ArrowLeft' && selectedCell % 9 > 0) {
      selectedCell -= 1;
      render();
    } else if (e.key === 'ArrowRight' && selectedCell % 9 < 8) {
      selectedCell += 1;
      render();
    }
  });

  setInterval(() => {
    if (state && state.status === 'playing' && !document.hidden) {
      const now = Date.now();
      state.elapsedMs += now - lastTick;
      lastTick = now;
      showTime();
    } else {
      lastTick = Date.now();
    }
  }, 500);
}

function init() {
  coachOn = localStorage.getItem(COACH_KEY) === 'on';

  bindEvents();

  const restored = hydrateState(localStorage.getItem(STORAGE_KEY));
  if (restored && restored.status !== 'won') {
    state = restored;
    if (state.status === 'paused') state.status = 'playing';
    el('difficultySelect').value = state.difficulty;
    lastTick = Date.now();
    render();
  } else {
    startNewGame('medium');
  }

  showBuildStamp();
  watchWindowedMode();
  // R5: only now does the screen show this game and not the page's starting values.
  document.body.classList.add('is-ready');

  if ('serviceWorker' in navigator) {
    // When a new version's service worker takes over, reload once so the page
    // shows the new version straight away (R6).
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // An installed app can stay open for days; check for a new version
      // whenever it comes back to the front.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}

// R6: show when the loaded copy of the app was published, so the
// player can tell whether they have the latest version.
function showBuildStamp() {
  const stamp = el('buildInfo');
  const published = new Date(document.lastModified);
  if (!stamp || Number.isNaN(published.getTime())) return;
  stamp.textContent = 'App updated ' + published.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });
}

// R7: when the installed app runs in a resizable window (iPad Split
// View, Slide Over, Stage Manager), the system draws its window controls over
// the top of the window and blurs what is under them. The app then starts
// below that strip.
function watchWindowedMode() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const update = () => {
    // Full screen means the app is as wide as the screen in either orientation.
    const w = window.innerWidth;
    const fullWidth = Math.abs(w - window.screen.width) <= 2 || Math.abs(w - window.screen.height) <= 2;
    const windowed = standalone && !fullWidth;
    document.documentElement.classList.toggle('is-windowed', windowed);
    // The strip changes how much room there is, so size things after it is known.
    fitControls(true);
  };
  update();
  window.addEventListener('resize', update);
  // A phone can report a turn before it has finished turning, so things are sized
  // when the room for them really changes, not only when the browser says so.
  // Safari may update the screen's size a moment later still, so look once more.
  let settle = null;
  new ResizeObserver(() => {
    update();
    clearTimeout(settle);
    settle = setTimeout(update, 150);
  }).observe(document.querySelector('.app-shell'));
}

init();
