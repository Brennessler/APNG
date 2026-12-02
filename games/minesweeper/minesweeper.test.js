const assert = require('node:assert/strict');
const test = require('node:test');
const Minesweeper = require('./minesweeper-core.js');

test('intermediate board has 20 mines and preserves first-click safety', () => {
    const game = Minesweeper.createGame('intermediate');
    assert.deepEqual([game.rows, game.cols, game.totalMines], [12, 12, 20]);

    Minesweeper.reveal(game, 5, 5);
    assert.equal(game.status, 'playing');
    assert.equal(game.minesPlaced, true);
    assert.equal(game.board.flat().filter(cell => cell.mine).length, 20);
    for (let r = 4; r <= 6; r++) {
        for (let c = 4; c <= 6; c++) assert.equal(game.board[r][c].mine, false);
    }

    for (let r = 0; r < game.rows; r++) {
        for (let c = 0; c < game.cols; c++) {
            const count = Minesweeper.neighbors(game, r, c)
                .filter(([nr, nc]) => game.board[nr][nc].mine).length;
            assert.equal(game.board[r][c].count, count);
        }
    }
});

test('flagging toggles the counter and cannot flag revealed or finished cells', () => {
    const game = Minesweeper.createGame('intermediate');
    assert.equal(Minesweeper.toggleFlag(game, 0, 0), true);
    assert.equal(game.flagCount, 1);
    assert.equal(Minesweeper.toggleFlag(game, 0, 0), false);
    assert.equal(game.flagCount, 0);

    game.board[0][0].revealed = true;
    assert.equal(Minesweeper.toggleFlag(game, 0, 0), false);
    assert.equal(game.flagCount, 0);

    game.status = 'won';
    assert.equal(Minesweeper.toggleFlag(game, 0, 1), false);
    assert.equal(game.flagCount, 0);
});

test('empty areas flood-fill and winning still requires every safe cell', () => {
    const game = Minesweeper.createGame('intermediate');
    Minesweeper.placeMines(game, 0, 0, () => 0);
    const opened = Minesweeper.reveal(game, 11, 11);
    assert.ok(opened.length > 1);
    assert.ok(opened.every(([r, c]) => !game.board[r][c].mine));

    for (let r = 0; r < game.rows; r++) {
        for (let c = 0; c < game.cols; c++) {
            if (!game.board[r][c].mine) Minesweeper.reveal(game, r, c);
        }
    }
    assert.equal(game.status, 'won');
    assert.equal(game.revealedCount, game.rows * game.cols - game.totalMines);
});

test('a mine ends the game and reveals every mine', () => {
    const game = Minesweeper.createGame('intermediate');
    Minesweeper.placeMines(game, 5, 5, () => 0.5);
    const [mineRow, mineCol] = game.board.flatMap((row, r) =>
        row.map((cell, c) => cell.mine ? [r, c] : null)
    ).find(Boolean);

    Minesweeper.reveal(game, mineRow, mineCol);
    assert.equal(game.status, 'lost');
    assert.equal(game.board[mineRow][mineCol].exploded, true);
    assert.ok(game.board.flat().filter(cell => cell.mine).every(cell => cell.revealed));
});
