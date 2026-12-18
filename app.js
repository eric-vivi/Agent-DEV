(function () {
  'use strict';

  var Game = window.MinesweeperGame;
  if (!Game) {
    throw new Error('Minesweeper game engine failed to load.');
  }

  var DIFFICULTIES = Game.DIFFICULTIES;
  var createGame = Game.createGame;
  var revealCell = Game.revealCell;
  var toggleFlag = Game.toggleFlag;
  var chordCell = Game.chordCell;

  var BEST_TIMES_KEY = 'minesweeper.bestTimes.v1';
  var THEME_KEY = 'minesweeper.theme.v1';
  var DEFAULT_DIFFICULTY = 'beginner';
  var LONG_PRESS_MS = 420;
  var SUPPRESS_CLICK_MS = 700;

  var ICONS = {
    flag: '<svg class="tile-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M7 21V4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' +
      '<path d="M8 5.7c3.2-1.8 5.6 1.3 9.7 0V13c-4.1 1.3-6.5-1.8-9.7 0V5.7Z" fill="currentColor"/>' +
      '<path d="M4.5 21h6.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' +
      '</svg>',
    mine: '<svg class="tile-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<g stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M12 2.2v19.6M2.2 12h19.6M5.1 5.1l13.8 13.8M18.9 5.1 5.1 18.9"/>' +
      '</g>' +
      '<circle cx="12" cy="12" r="5.4" fill="currentColor"/>' +
      '<circle cx="10.25" cy="10.25" r="1.35" fill="var(--tile-revealed)"/>' +
      '</svg>'
  };

  var FACES = {
    ready: '<svg class="face-icon" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
      '<circle cx="18" cy="18" r="13" stroke="currentColor" stroke-width="2.2"/>' +
      '<circle cx="13" cy="15" r="1.8" fill="currentColor"/>' +
      '<circle cx="23" cy="15" r="1.8" fill="currentColor"/>' +
      '<path d="M12.2 21.8c1.5 2.2 3.4 3.3 5.8 3.3s4.3-1.1 5.8-3.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>',
    playing: '<svg class="face-icon" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
      '<circle cx="18" cy="18" r="13" stroke="currentColor" stroke-width="2.2"/>' +
      '<circle cx="13" cy="15" r="1.8" fill="currentColor"/>' +
      '<circle cx="23" cy="15" r="1.8" fill="currentColor"/>' +
      '<path d="M12.5 22.2c1.5 2 3.3 3 5.5 3s4-1 5.5-3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>',
    won: '<svg class="face-icon" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
      '<circle cx="18" cy="18" r="13" stroke="currentColor" stroke-width="2.2"/>' +
      '<path d="M8.8 13.8h18.4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<rect x="9.6" y="14.5" width="7" height="4.4" rx="2.2" fill="currentColor"/>' +
      '<rect x="19.4" y="14.5" width="7" height="4.4" rx="2.2" fill="currentColor"/>' +
      '<path d="M12 22.2c1.6 2.3 3.6 3.5 6 3.5s4.4-1.2 6-3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>',
    lost: '<svg class="face-icon" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
      '<circle cx="18" cy="18" r="13" stroke="currentColor" stroke-width="2.2"/>' +
      '<path d="m11.4 13.4 3.8 3.8m0-3.8-3.8 3.8M20.8 13.4l3.8 3.8m0-3.8-3.8 3.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M12.4 25.3c1.6-2.3 3.4-3.5 5.6-3.5s4 1.2 5.6 3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>'
  };

  var els = {
    board: document.getElementById('board'),
    boardShell: document.getElementById('boardShell'),
    scrollHint: document.getElementById('scrollHint'),
    themeToggle: document.getElementById('themeToggle'),
    difficultyButtons: Array.prototype.slice.call(document.querySelectorAll('.difficulty-button')),
    mineValue: document.getElementById('mineValue'),
    mineCount: document.getElementById('mineCount'),
    timer: document.getElementById('timer'),
    resetButton: document.getElementById('resetButton'),
    statusMessage: document.getElementById('statusMessage'),
    statusText: document.getElementById('statusText'),
    bestTime: document.getElementById('bestTime')
  };

  var difficultyKey = DEFAULT_DIFFICULTY;
  var game = createGame(difficultyKey);
  var tiles = [];
  var bestTimes = loadBestTimes();

  var timerId = null;
  var startedAt = 0;
  var elapsed = 0;
  var displayedSeconds = -1;

  var currentFocusIndex = 0;
  var lastStatusKey = null;
  var newRecord = false;

  var lastPointerType = 'mouse';
  var longPressState = null;
  var lastLongPressAt = 0;
  var suppressClickUntil = 0;
  var resizeFrame = 0;

  function loadBestTimes() {
    var result = {};
    try {
      var raw = window.localStorage.getItem(BEST_TIMES_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      Object.keys(DIFFICULTIES).forEach(function (key) {
        if (!Object.prototype.hasOwnProperty.call(parsed, key)) {
          return;
        }
        var value = Number(parsed[key]);
        if (Number.isFinite(value) && value >= 0) {
          result[key] = Math.floor(value);
        }
      });
    } catch (error) {
      result = {};
    }
    return result;
  }

  function persistBestTimes() {
    try {
      window.localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(bestTimes));
    } catch (error) {
      // Storage can be unavailable in private browsing; the game still works without records.
    }
  }

  function formatTimer(seconds) {
    var safe = Math.max(0, Math.min(999, Math.floor(seconds)));
    return String(safe).padStart(3, '0');
  }

  function formatBestTime(seconds) {
    if (seconds === undefined) {
      return '--';
    }
    var minutes = Math.floor(seconds / 60);
    var rest = seconds % 60;
    if (minutes > 0) {
      return minutes + ' 分 ' + String(rest).padStart(2, '0') + ' 秒';
    }
    return seconds + ' 秒';
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;

    if (els.themeToggle) {
      var label = next === 'dark' ? '切换到浅色模式' : '切换到深色模式';
      els.themeToggle.setAttribute('aria-label', label);
      els.themeToggle.setAttribute('title', label);
      els.themeToggle.setAttribute('aria-pressed', next === 'dark' ? 'true' : 'false');
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', next === 'dark' ? '#0b1220' : '#eef3f9');
    }
  }

  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      // Ignore storage failures.
    }
  }

  function statusCopy() {
    if (game.status === 'playing') {
      return { key: 'playing', text: '游戏进行中', face: 'playing', status: 'playing' };
    }
    if (game.status === 'won') {
      return {
        key: 'won:' + elapsed + ':' + newRecord,
        text: newRecord ? '新纪录！用时 ' + elapsed + ' 秒' : '扫雷成功！用时 ' + elapsed + ' 秒',
        face: 'won',
        status: 'won'
      };
    }
    if (game.status === 'lost') {
      return { key: 'lost', text: '踩到地雷了，再试一次', face: 'lost', status: 'lost' };
    }
    return { key: 'ready', text: '准备开始', face: 'ready', status: 'ready' };
  }

  function updateStatus() {
    var copy = statusCopy();
    if (copy.key === lastStatusKey) {
      return;
    }
    lastStatusKey = copy.key;
    els.statusMessage.dataset.status = copy.status;
    els.statusText.textContent = copy.text;
    els.resetButton.dataset.status = copy.status;
    els.resetButton.innerHTML = FACES[copy.face];
  }

  function updateTimerDisplay(force) {
    if (!force && elapsed === displayedSeconds) {
      return;
    }
    displayedSeconds = elapsed;
    els.timer.textContent = formatTimer(elapsed);
  }

  function updateBestTimeDisplay() {
    els.bestTime.textContent = formatBestTime(bestTimes[difficultyKey]);
  }

  function updateHud() {
    var remaining = game.mines - game.flags;
    if (remaining < 0) {
      els.mineCount.textContent = '-' + String(Math.min(99, -remaining)).padStart(2, '0');
    } else {
      els.mineCount.textContent = String(Math.min(999, remaining)).padStart(3, '0');
    }
    els.mineValue.classList.toggle('is-negative', remaining < 0);
  }

  function cellLabel(cell, index) {
    var row = Math.floor(index / game.cols) + 1;
    var col = (index % game.cols) + 1;
    var base = '第 ' + row + ' 行第 ' + col + ' 列';

    if (cell.state === 'flagged') {
      if (game.status === 'won' && cell.mine) {
        return base + '，已插旗的地雷';
      }
      if (game.status === 'lost' && !cell.mine) {
        return base + '，插错的旗子';
      }
      return base + '，已插旗';
    }

    if (cell.state === 'hidden') {
      return base + '，未翻开';
    }

    if (cell.mine) {
      return game.explodedIndex === index ? base + '，触发的地雷' : base + '，地雷';
    }
    if (cell.adjacent > 0) {
      return base + '，周围有 ' + cell.adjacent + ' 个地雷';
    }
    return base + '，空白';
  }

  function renderBoard(animate) {
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    for (var index = 0; index < tiles.length; index += 1) {
      var tile = tiles[index];
      var cell = game.cells[index];
      var previousState = tile.dataset.state || 'new';
      var classes = ['tile', 'tile--' + cell.state];
      var content = '';

      if (cell.state === 'revealed') {
        if (cell.mine) {
          classes.push('tile--mine');
          if (game.explodedIndex === index) {
            classes.push('tile--exploded');
          }
          content = ICONS.mine;
        } else if (cell.adjacent > 0) {
          classes.push('tile--n' + cell.adjacent);
          content = String(cell.adjacent);
        } else {
          classes.push('tile--blank');
        }
      } else if (cell.state === 'flagged') {
        if (game.status === 'lost' && !cell.mine) {
          classes.push('tile--wrong');
        }
        content = ICONS.flag;
      }

      tile.className = classes.join(' ');
      if (tile._content !== content) {
        tile.innerHTML = content;
        tile._content = content;
      }
      tile.dataset.state = cell.state;
      tile.setAttribute('aria-label', cellLabel(cell, index));
      tile.tabIndex = index === currentFocusIndex ? 0 : -1;

      if (
        animate &&
        !reducedMotion &&
        typeof tile.animate === 'function' &&
        previousState !== 'revealed' &&
        cell.state === 'revealed'
      ) {
        tile.animate(
          [
            { transform: 'scale(0.82)', opacity: 0.35 },
            { transform: 'scale(1)', opacity: 1 }
          ],
          { duration: 160, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
        );
      }
    }
  }

  function render(options) {
    var animate = Boolean(options && options.animate);
    els.board.classList.toggle('is-finished', game.status === 'won' || game.status === 'lost');
    els.board.dataset.status = game.status;
    renderBoard(animate);
    updateHud();
    updateStatus();
  }

  function fitBoard() {
    if (!game || !els.boardShell) {
      return;
    }

    var shellStyle = window.getComputedStyle(els.boardShell);
    var horizontalPadding = (parseFloat(shellStyle.paddingLeft) || 0) + (parseFloat(shellStyle.paddingRight) || 0);
    var available = Math.max(0, els.boardShell.clientWidth - horizontalPadding);
    var compact = window.innerWidth <= 900;
    var isWide = game.cols > 16;
    var isMedium = game.cols > 9 && game.cols <= 16;

    var gap;
    if (isWide) {
      gap = compact ? 2 : 4;
    } else if (isMedium && compact) {
      gap = 2;
    } else {
      gap = compact ? 3 : 4;
    }

    var ideal;
    if (game.cols <= 9) {
      ideal = compact ? 36 : 38;
    } else if (game.cols <= 16) {
      ideal = compact ? 30 : 34;
    } else {
      ideal = 30;
    }

    var minCell;
    if (game.cols <= 9) {
      minCell = 26;
    } else if (game.cols <= 16) {
      minCell = 16;
    } else {
      minCell = compact ? 16 : 20;
    }

    var size = Math.floor((available - gap * (game.cols - 1)) / game.cols);
    size = Math.max(minCell, Math.min(ideal, size));

    els.board.style.setProperty('--cell-size', size + 'px');
    els.board.style.setProperty('--cell-gap', gap + 'px');

    var scrollable = els.board.scrollWidth > els.boardShell.clientWidth + 1;
    els.scrollHint.hidden = !scrollable;
    els.boardShell.classList.toggle('is-scrollable', scrollable);
  }

  function scheduleFit() {
    if (resizeFrame) {
      window.cancelAnimationFrame(resizeFrame);
    }
    resizeFrame = window.requestAnimationFrame(function () {
      resizeFrame = 0;
      fitBoard();
    });
  }

  function buildBoard() {
    var config = DIFFICULTIES[game.difficulty];
    els.board.innerHTML = '';
    tiles = [];
    els.board.style.setProperty('--cols', String(game.cols));
    els.board.setAttribute('aria-rowcount', String(game.rows));
    els.board.setAttribute('aria-colcount', String(game.cols));
    els.board.setAttribute('aria-label', '扫雷棋盘，' + config.label + '难度，' + game.rows + ' 行 ' + game.cols + ' 列');

    var fragment = document.createDocumentFragment();
    for (var row = 0; row < game.rows; row += 1) {
      var rowElement = document.createElement('div');
      rowElement.className = 'board-row';
      rowElement.setAttribute('role', 'row');
      rowElement.setAttribute('aria-rowindex', String(row + 1));

      for (var col = 0; col < game.cols; col += 1) {
        var index = row * game.cols + col;
        var tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'tile tile--hidden';
        tile.setAttribute('role', 'gridcell');
        tile.setAttribute('aria-colindex', String(col + 1));
        tile.dataset.index = String(index);
        tile.tabIndex = index === currentFocusIndex ? 0 : -1;
        tiles.push(tile);
        rowElement.appendChild(tile);
      }

      fragment.appendChild(rowElement);
    }
    els.board.appendChild(fragment);
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    startedAt = Date.now();
    elapsed = 0;
    updateTimerDisplay(true);
    timerId = window.setInterval(function () {
      elapsed = Math.floor((Date.now() - startedAt) / 1000);
      updateTimerDisplay(false);
    }, 250);
  }

  function syncAfterStateChange() {
    if (game.status === 'playing') {
      if (timerId === null) {
        startTimer();
      }
      return;
    }

    if (timerId !== null) {
      elapsed = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      stopTimer();
      updateTimerDisplay(true);
    }

    if (game.status === 'won') {
      newRecord = false;
      var previousBest = bestTimes[difficultyKey];
      if (previousBest === undefined || elapsed < previousBest) {
        bestTimes[difficultyKey] = elapsed;
        newRecord = true;
        persistBestTimes();
      }
      updateBestTimeDisplay();
    }
  }

  function startNewGame() {
    stopTimer();
    startedAt = 0;
    elapsed = 0;
    displayedSeconds = -1;
    newRecord = false;
    currentFocusIndex = 0;
    game = createGame(difficultyKey);

    buildBoard();
    fitBoard();
    updateTimerDisplay(true);
    updateBestTimeDisplay();
    render({ animate: false });
  }

  function setDifficulty(key, force) {
    if (!Object.prototype.hasOwnProperty.call(DIFFICULTIES, key)) {
      return;
    }
    if (!force && key === difficultyKey) {
      return;
    }
    difficultyKey = key;
    els.difficultyButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.difficulty === difficultyKey ? 'true' : 'false');
    });
    startNewGame();
  }

  function updateRovingTabIndex() {
    for (var i = 0; i < tiles.length; i += 1) {
      tiles[i].tabIndex = i === currentFocusIndex ? 0 : -1;
    }
  }

  function moveFocus(index) {
    if (index < 0 || index >= tiles.length) {
      return;
    }
    currentFocusIndex = index;
    updateRovingTabIndex();
    tiles[index].focus();
  }

  function revealAt(index) {
    var cell = game.cells[index];
    if (!cell) {
      return;
    }

    currentFocusIndex = index;
    updateRovingTabIndex();

    var result;
    if (cell.state === 'revealed') {
      if (cell.adjacent <= 0) {
        return;
      }
      result = chordCell(game, index);
    } else {
      result = revealCell(game, index);
    }

    if (!result.changed) {
      return;
    }

    syncAfterStateChange();
    render({ animate: true });
  }

  function toggleFlagAt(index) {
    var result = toggleFlag(game, index);
    if (!result.changed) {
      return;
    }
    render({ animate: false });
  }

  function clearLongPress() {
    if (longPressState !== null) {
      window.clearTimeout(longPressState.timerId);
      longPressState = null;
    }
  }

  function tileFromEvent(event) {
    if (!event.target || typeof event.target.closest !== 'function') {
      return null;
    }
    var tile = event.target.closest('.tile');
    if (!tile || !els.board.contains(tile)) {
      return null;
    }
    return tile;
  }

  function indexFromTile(tile) {
    return Number(tile.dataset.index);
  }

  els.board.addEventListener('click', function (event) {
    if (performance.now() < suppressClickUntil) {
      return;
    }
    var tile = tileFromEvent(event);
    if (!tile) {
      return;
    }
    revealAt(indexFromTile(tile));
  });

  els.board.addEventListener('contextmenu', function (event) {
    event.preventDefault();
    var tile = tileFromEvent(event);
    if (!tile) {
      return;
    }

    var index = indexFromTile(tile);

    if (lastPointerType !== 'mouse') {
      var now = performance.now();
      if (now - lastLongPressAt < SUPPRESS_CLICK_MS) {
        return;
      }
      clearLongPress();
      lastLongPressAt = now;
      suppressClickUntil = now + SUPPRESS_CLICK_MS;
      toggleFlagAt(index);
      return;
    }

    toggleFlagAt(index);
  });

  els.board.addEventListener('pointerdown', function (event) {
    lastPointerType = event.pointerType || 'mouse';
    if (lastPointerType === 'mouse') {
      return;
    }

    var tile = tileFromEvent(event);
    if (!tile) {
      return;
    }

    clearLongPress();
    var index = indexFromTile(tile);
    var pointerId = event.pointerId;
    var state = {
      index: index,
      pointerId: pointerId,
      x: event.clientX,
      y: event.clientY,
      timerId: window.setTimeout(function () {
        if (!longPressState || longPressState.pointerId !== pointerId) {
          return;
        }
        longPressState = null;
        lastLongPressAt = performance.now();
        suppressClickUntil = lastLongPressAt + SUPPRESS_CLICK_MS;
        toggleFlagAt(index);
        if (navigator.vibrate) {
          try {
            navigator.vibrate(10);
          } catch (error) {
            // Vibration is optional.
          }
        }
      }, LONG_PRESS_MS)
    };
    longPressState = state;
  });

  els.board.addEventListener('pointermove', function (event) {
    if (!longPressState || event.pointerId !== longPressState.pointerId) {
      return;
    }
    var distance = Math.hypot(event.clientX - longPressState.x, event.clientY - longPressState.y);
    if (distance > 10) {
      clearLongPress();
    }
  });

  els.board.addEventListener('pointerup', clearLongPress);
  els.board.addEventListener('pointercancel', clearLongPress);
  els.board.addEventListener('pointerleave', clearLongPress);

  els.board.addEventListener('keydown', function (event) {
    var tile = tileFromEvent(event);
    if (!tile) {
      return;
    }

    var index = indexFromTile(tile);
    var row = Math.floor(index / game.cols);
    var col = index % game.cols;

    if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      toggleFlagAt(index);
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && event.shiftKey) {
      event.preventDefault();
      toggleFlagAt(index);
      return;
    }

    var nextIndex = null;
    if (event.key === 'ArrowLeft') {
      nextIndex = row * game.cols + Math.max(0, col - 1);
    } else if (event.key === 'ArrowRight') {
      nextIndex = row * game.cols + Math.min(game.cols - 1, col + 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(0, row - 1) * game.cols + col;
    } else if (event.key === 'ArrowDown') {
      nextIndex = Math.min(game.rows - 1, row + 1) * game.cols + col;
    } else if (event.key === 'Home') {
      nextIndex = row * game.cols;
    } else if (event.key === 'End') {
      nextIndex = row * game.cols + game.cols - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      moveFocus(nextIndex);
    }
  });

  els.board.addEventListener('focusin', function (event) {
    var tile = tileFromEvent(event);
    if (!tile) {
      return;
    }
    var index = indexFromTile(tile);
    if (currentFocusIndex !== index) {
      currentFocusIndex = index;
      updateRovingTabIndex();
    }
  });

  els.resetButton.addEventListener('click', function () {
    startNewGame();
  });

  els.difficultyButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      setDifficulty(button.dataset.difficulty, false);
    });
  });

  els.themeToggle.addEventListener('click', toggleTheme);

  window.addEventListener('resize', scheduleFit);
  window.addEventListener('orientationchange', scheduleFit);

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && timerId !== null) {
      elapsed = Math.floor((Date.now() - startedAt) / 1000);
      updateTimerDisplay(false);
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    var resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(els.boardShell);
  }

  applyTheme(currentTheme());
  setDifficulty(DEFAULT_DIFFICULTY, true);
})();
