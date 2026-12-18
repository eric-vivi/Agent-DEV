'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DIFFICULTIES,
  createGame,
  getNeighbors,
  revealCell,
  toggleFlag,
  chordCell
} = require('../game.js');

function seededRandom(seed) {
  let state = seed >>> 0;
  return function () {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function countMines(game) {
  return game.cells.filter((cell) => cell.mine).length;
}

function assertAdjacency(game) {
  for (let index = 0; index < game.cells.length; index += 1) {
    const expected = getNeighbors(game, index).filter((n) => game.cells[n].mine).length;
    assert.equal(game.cells[index].adjacent, expected, `adjacent count at ${index}`);
  }
}

test('difficulty presets match the classic board sizes', () => {
  assert.deepEqual(
    Object.values(DIFFICULTIES).map(({ key, rows, cols, mines }) => ({ key, rows, cols, mines })),
    [
      { key: 'beginner', rows: 9, cols: 9, mines: 10 },
      { key: 'intermediate', rows: 16, cols: 16, mines: 40 },
      { key: 'expert', rows: 16, cols: 30, mines: 99 }
    ]
  );
});

test('createGame starts ready with hidden cells and no mines placed', () => {
  const game = createGame('beginner');

  assert.equal(game.status, 'ready');
  assert.equal(game.rows, 9);
  assert.equal(game.cols, 9);
  assert.equal(game.mines, 10);
  assert.equal(game.flags, 0);
  assert.equal(game.revealed, 0);
  assert.equal(game.minesPlaced, false);
  assert.equal(game.cells.length, 81);
  assert.ok(game.cells.every((cell) => cell.state === 'hidden' && !cell.mine && cell.adjacent === 0));
});

test('getNeighbors returns the correct edge and interior neighbors', () => {
  const game = createGame('beginner');

  assert.deepEqual(getNeighbors(game, 0), [1, 9, 10]);
  assert.equal(getNeighbors(game, 4).length, 5);
  assert.equal(getNeighbors(game, 40).length, 8);
  assert.equal(getNeighbors(game, 80).length, 3);
});

test('first click is safe for every beginner cell and keeps its neighborhood clear', () => {
  for (let index = 0; index < 81; index += 1) {
    const game = createGame('beginner');
    const result = revealCell(game, index, seededRandom(index + 1));

    assert.equal(result.result, 'playing');
    assert.equal(game.status, 'playing');
    assert.equal(game.minesPlaced, true);
    assert.equal(game.cells[index].mine, false, `clicked cell ${index} must be safe`);
    assert.equal(game.cells[index].state, 'revealed');
    assert.equal(game.cells[index].adjacent, 0);
    assert.equal(countMines(game), 10);

    for (const neighborIndex of getNeighbors(game, index)) {
      const neighbor = game.cells[neighborIndex];
      assert.equal(neighbor.mine, false, `neighbor ${neighborIndex} of ${index} must be safe`);
      assert.equal(neighbor.state, 'revealed');
    }

    assert.ok(result.opened > 1);
    assertAdjacency(game);
  }
});

test('first click works for intermediate and expert boards', () => {
  for (const key of ['intermediate', 'expert']) {
    const game = createGame(key);
    const start = Math.floor(game.cells.length / 2);
    const result = revealCell(game, start, seededRandom(42));

    assert.equal(result.result, 'playing');
    assert.equal(countMines(game), game.mines);
    assert.equal(game.cells[start].mine, false);
    assert.equal(game.cells[start].adjacent, 0);
    assert.equal(game.cells[start].state, 'revealed');
    assert.ok(result.opened > 1);
    assertAdjacency(game);
  }
});

test('flags can be toggled and flagged cells cannot be revealed', () => {
  const game = createGame('beginner');
  revealCell(game, 40, seededRandom(7));

  const hiddenSafe = game.cells.findIndex((cell) => !cell.mine && cell.state === 'hidden');
  const flagged = toggleFlag(game, hiddenSafe);

  assert.equal(flagged.changed, true);
  assert.equal(flagged.flagged, true);
  assert.equal(game.cells[hiddenSafe].state, 'flagged');
  assert.equal(game.flags, 1);

  const blocked = revealCell(game, hiddenSafe);
  assert.equal(blocked.changed, false);
  assert.equal(game.cells[hiddenSafe].state, 'flagged');

  const unflagged = toggleFlag(game, hiddenSafe);
  assert.equal(unflagged.changed, true);
  assert.equal(unflagged.flagged, false);
  assert.equal(game.cells[hiddenSafe].state, 'hidden');
  assert.equal(game.flags, 0);

  const alreadyRevealed = toggleFlag(game, 40);
  assert.equal(alreadyRevealed.changed, false);
  assert.equal(game.flags, 0);
});

test('revealing a mine loses the game, exposes mines and leaves wrong flags marked', () => {
  const game = createGame('beginner');
  revealCell(game, 40, seededRandom(11));

  const mineIndex = game.cells.findIndex((cell) => cell.mine);
  const wrongSafe = game.cells.findIndex((cell) => !cell.mine && cell.state === 'hidden');
  toggleFlag(game, wrongSafe);

  const result = revealCell(game, mineIndex);

  assert.equal(result.changed, true);
  assert.equal(result.result, 'lost');
  assert.equal(game.status, 'lost');
  assert.equal(game.explodedIndex, mineIndex);
  assert.equal(game.cells[mineIndex].state, 'revealed');
  assert.equal(game.cells[wrongSafe].state, 'flagged');
  assert.equal(game.cells[wrongSafe].mine, false);

  for (const cell of game.cells) {
    if (cell.mine) {
      assert.equal(cell.state, 'revealed');
    }
  }

  assert.equal(revealCell(game, wrongSafe).changed, false);
  assert.equal(toggleFlag(game, mineIndex).changed, false);
});

test('revealing all safe cells wins and auto-flags every mine', () => {
  const game = createGame('beginner');
  revealCell(game, 40, seededRandom(23));

  for (let index = 0; index < game.cells.length; index += 1) {
    const cell = game.cells[index];
    if (!cell.mine && cell.state === 'hidden') {
      revealCell(game, index);
    }
  }

  assert.equal(game.status, 'won');
  assert.equal(game.revealed, 81 - 10);
  assert.equal(game.flags, 10);
  assert.equal(countMines(game), 10);

  for (const cell of game.cells) {
    if (cell.mine) {
      assert.equal(cell.state, 'flagged');
    } else {
      assert.equal(cell.state, 'revealed');
    }
  }

  assert.equal(revealCell(game, 0).changed, false);
  assert.equal(toggleFlag(game, 0).changed, false);
});

test('chord reveals hidden neighbors only when adjacent flags match the number', () => {
  const game = createGame('beginner');
  // Center cell 40 has exactly two adjacent mines at 30 and 31.
  game.status = 'playing';
  game.minesPlaced = true;
  game.cells[30].mine = true;
  game.cells[31].mine = true;
  game.cells[40].adjacent = 2;
  game.cells[40].state = 'revealed';
  for (const neighborIndex of [32, 39, 41, 48, 49, 50]) {
    game.cells[neighborIndex].adjacent = 1;
  }
  game.revealed = 1;

  toggleFlag(game, 31);
  const notEnoughFlags = chordCell(game, 40);
  assert.equal(notEnoughFlags.changed, false);
  assert.equal(game.cells[30].state, 'hidden');

  toggleFlag(game, 30);
  const chorded = chordCell(game, 40);

  assert.equal(chorded.changed, true);
  assert.equal(chorded.opened, 6);
  assert.equal(game.status, 'playing');
  for (const neighborIndex of [32, 39, 41, 48, 49, 50]) {
    assert.equal(game.cells[neighborIndex].state, 'revealed');
  }
  assert.equal(game.cells[30].state, 'flagged');
  assert.equal(game.cells[31].state, 'flagged');
});

test('chord does nothing on hidden cells or zero-adjacent cells', () => {
  const game = createGame('beginner');
  revealCell(game, 40, seededRandom(3));

  assert.equal(chordCell(game, 0).changed, false);
  assert.equal(chordCell(game, 40).changed, false);
});

test('an incorrect chord can detonate a mine', () => {
  const game = createGame('beginner');
  game.status = 'playing';
  game.minesPlaced = true;
  game.cells[30].mine = true;
  game.cells[31].mine = true;
  game.cells[40].adjacent = 2;
  game.cells[40].state = 'revealed';
  game.revealed = 1;

  // Two safe cells are flagged instead of the two actual mines.
  toggleFlag(game, 39);
  toggleFlag(game, 41);

  const result = chordCell(game, 40);
  assert.equal(result.changed, true);
  assert.equal(result.result, 'lost');
  assert.equal(game.status, 'lost');
  assert.equal(game.cells[30].state, 'revealed');
  assert.equal(game.cells[39].state, 'flagged');
  assert.equal(game.cells[41].state, 'flagged');
});
