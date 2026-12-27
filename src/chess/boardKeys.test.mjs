import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD_INDICES, nextSquare, squareAt, squarePosition, squareUnderPointer } from './boardKeys.ts';

test('tahtanın iki yönünde de bütün kareler doğru sırada', () => {
  for (const flipped of [false, true]) {
    const squares = BOARD_INDICES.flatMap(row => BOARD_INDICES.map(column => {
      const square = squareAt(row, column, flipped);
      assert.deepEqual(squarePosition(square, flipped), { row, column });
      return square;
    }));
    assert.equal(new Set(squares).size, 64);
    assert.equal(squares[0], flipped ? 'h1' : 'a8');
    assert.equal(squares.at(-1), flipped ? 'a8' : 'h1');
  }
});

test('ok tuşları görsel yöne uyar ve kenarda kalır', () => {
  assert.equal(nextSquare('e2', 'ArrowUp', false), 'e3');
  assert.equal(nextSquare('e2', 'ArrowUp', true), 'e1');
  assert.equal(nextSquare('d4', 'ArrowLeft', false), 'c4');
  assert.equal(nextSquare('d4', 'ArrowLeft', true), 'e4');
  assert.equal(nextSquare('a8', 'ArrowUp', false), 'a8');
  assert.equal(nextSquare('a8', 'ArrowDown', true), 'a8');
  assert.equal(nextSquare('d3', 'Home', true), 'h3');
  assert.equal(nextSquare('d3', 'End', true), 'a3');
  assert.equal(nextSquare('e2', 'Enter', false), null);
});

test('sürükleme görsel kareyi bulur ve tahta dışını reddeder', () => {
  assert.equal(squareUnderPointer(0, 0, false), 'a8');
  assert.equal(squareUnderPointer(.999, .999, false), 'h1');
  assert.equal(squareUnderPointer(.5, .125, false), 'e7');
  assert.equal(squareUnderPointer(.5, .125, true), 'd2');
  assert.equal(squareUnderPointer(-.001, 0, false), null);
  assert.equal(squareUnderPointer(0, 1, false), null);
});
