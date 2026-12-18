(function (root, factory) {
  'use strict';

  var api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.MinesweeperGame = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DIFFICULTIES = Object.freeze({
    beginner: Object.freeze({ key: 'beginner', label: '初级', rows: 9, cols: 9, mines: 10 }),
    intermediate: Object.freeze({ key: 'intermediate', label: '中级', rows: 16, cols: 16, mines: 40 }),
    expert: Object.freeze({ key: 'expert', label: '高级', rows: 16, cols: 30, mines: 99 })
  });

  var NEIGHBOR_OFFSETS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1]
  ];

  function getDifficulty(key) {
    return Object.prototype.hasOwnProperty.call(DIFFICULTIES, key)
      ? DIFFICULTIES[key]
      : DIFFICULTIES.beginner;
  }

  function createGame(difficultyKey) {
    var config = getDifficulty(difficultyKey);
    var cells = [];
    var total = config.rows * config.cols;

    for (var i = 0; i < total; i += 1) {
      cells.push({ mine: false, adjacent: 0, state: 'hidden' });
    }

    return {
      difficulty: config.key,
      rows: config.rows,
      cols: config.cols,
      mines: config.mines,
      cells: cells,
      status: 'ready',
      flags: 0,
      revealed: 0,
      minesPlaced: false,
      explodedIndex: null
    };
  }

  function getNeighbors(game, index) {
    var row = Math.floor(index / game.cols);
    var col = index % game.cols;
    var result = [];

    for (var i = 0; i < NEIGHBOR_OFFSETS.length; i += 1) {
      var r = row + NEIGHBOR_OFFSETS[i][0];
      var c = col + NEIGHBOR_OFFSETS[i][1];
      if (r >= 0 && r < game.rows && c >= 0 && c < game.cols) {
        result.push(r * game.cols + c);
      }
    }

    return result;
  }

  function placeMines(game, safeIndex, rng) {
    var random = typeof rng === 'function' ? rng : Math.random;
    var safe = new Set([safeIndex].concat(getNeighbors(game, safeIndex)));
    var candidates = [];

    for (var i = 0; i < game.cells.length; i += 1) {
      if (!safe.has(i)) {
        candidates.push(i);
      }
    }

    // Fall back to protecting only the clicked cell if a custom board is too dense.
    if (candidates.length < game.mines) {
      candidates = [];
      for (var j = 0; j < game.cells.length; j += 1) {
        if (j !== safeIndex) {
          candidates.push(j);
        }
      }
    }

    if (candidates.length < game.mines) {
      throw new RangeError('Too many mines for this board');
    }

    for (var k = 0; k < game.mines; k += 1) {
      var remaining = candidates.length - k;
      var offset = Math.min(remaining - 1, Math.floor(random() * remaining));
      var pick = k + offset;
      var swap = candidates[k];
      candidates[k] = candidates[pick];
      candidates[pick] = swap;
      game.cells[candidates[k]].mine = true;
    }

    for (var m = 0; m < game.cells.length; m += 1) {
      if (!game.cells[m].mine) {
        continue;
      }
      var neighbors = getNeighbors(game, m);
      for (var n = 0; n < neighbors.length; n += 1) {
        game.cells[neighbors[n]].adjacent += 1;
      }
    }

    game.minesPlaced = true;
  }

  function pushHiddenNeighbors(game, index, stack, visited) {
    var neighbors = getNeighbors(game, index);
    for (var i = 0; i < neighbors.length; i += 1) {
      var neighborIndex = neighbors[i];
      var neighbor = game.cells[neighborIndex];
      if (neighbor.state === 'hidden' && !neighbor.mine && !visited.has(neighborIndex)) {
        stack.push(neighborIndex);
      }
    }
  }

  function floodReveal(game, startIndex) {
    var stack = [startIndex];
    var visited = new Set();
    var opened = 0;

    while (stack.length > 0) {
      var index = stack.pop();
      if (visited.has(index)) {
        continue;
      }
      visited.add(index);

      var cell = game.cells[index];
      if (cell.state !== 'hidden' || cell.mine) {
        continue;
      }

      cell.state = 'revealed';
      game.revealed += 1;
      opened += 1;

      if (cell.adjacent === 0) {
        pushHiddenNeighbors(game, index, stack, visited);
      }
    }

    return opened;
  }

  function checkWin(game) {
    var safeCells = game.rows * game.cols - game.mines;
    if (game.revealed !== safeCells) {
      return false;
    }

    game.status = 'won';
    for (var i = 0; i < game.cells.length; i += 1) {
      var cell = game.cells[i];
      if (cell.mine && cell.state === 'hidden') {
        cell.state = 'flagged';
        game.flags += 1;
      }
    }
    return true;
  }

  function revealCell(game, index, rng) {
    var cell = game.cells[index];
    var unchanged = { changed: false, opened: 0, result: game.status };

    if (!cell || game.status === 'won' || game.status === 'lost' || cell.state !== 'hidden') {
      return unchanged;
    }

    if (game.status === 'ready') {
      placeMines(game, index, rng);
      game.status = 'playing';
    }

    if (cell.mine) {
      cell.state = 'revealed';
      game.explodedIndex = index;
      game.status = 'lost';

      for (var i = 0; i < game.cells.length; i += 1) {
        var other = game.cells[i];
        if (other.mine && other.state === 'hidden') {
          other.state = 'revealed';
        }
      }

      return { changed: true, opened: 0, result: 'lost' };
    }

    var opened = floodReveal(game, index);
    checkWin(game);

    return { changed: opened > 0, opened: opened, result: game.status };
  }

  function toggleFlag(game, index) {
    var cell = game.cells[index];
    if (!cell || game.status === 'won' || game.status === 'lost' || cell.state === 'revealed') {
      return { changed: false, flagged: false, flags: game.flags };
    }

    if (cell.state === 'flagged') {
      cell.state = 'hidden';
      game.flags -= 1;
      return { changed: true, flagged: false, flags: game.flags };
    }

    cell.state = 'flagged';
    game.flags += 1;
    return { changed: true, flagged: true, flags: game.flags };
  }

  function chordCell(game, index, rng) {
    var cell = game.cells[index];
    var unchanged = { changed: false, opened: 0, result: game.status };

    if (!cell || game.status !== 'playing' || cell.state !== 'revealed' || cell.adjacent <= 0) {
      return unchanged;
    }

    var neighbors = getNeighbors(game, index);
    var flagged = 0;
    var targets = [];

    for (var i = 0; i < neighbors.length; i += 1) {
      var neighbor = game.cells[neighbors[i]];
      if (neighbor.state === 'flagged') {
        flagged += 1;
      } else if (neighbor.state === 'hidden') {
        targets.push(neighbors[i]);
      }
    }

    if (flagged !== cell.adjacent || targets.length === 0) {
      return unchanged;
    }

    var changed = false;
    var opened = 0;
    for (var j = 0; j < targets.length; j += 1) {
      var result = revealCell(game, targets[j], rng);
      if (result.changed) {
        changed = true;
        opened += result.opened;
      }
      if (game.status !== 'playing') {
        break;
      }
    }

    return { changed: changed, opened: opened, result: game.status };
  }

  return {
    DIFFICULTIES: DIFFICULTIES,
    createGame: createGame,
    getNeighbors: getNeighbors,
    revealCell: revealCell,
    toggleFlag: toggleFlag,
    chordCell: chordCell
  };
});
