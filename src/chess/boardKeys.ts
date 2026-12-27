import type { Square } from 'chess.js';

const FILES = 'abcdefgh';
const SIDE = 8;
export const BOARD_INDICES = Array.from({ length: SIDE }, (_, index) => index);

export function squareAt(row: number, column: number, flipped: boolean): Square {
  const file = FILES[flipped ? SIDE - 1 - column : column];
  const rank = flipped ? row + 1 : SIDE - row;
  return `${file}${rank}` as Square;
}

export function squarePosition(square: Square, flipped: boolean) {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return {
    row: flipped ? rank - 1 : SIDE - rank,
    column: flipped ? SIDE - 1 - file : file,
  };
}

export function nextSquare(square: Square, key: string, flipped: boolean): Square | null {
  let { row, column } = squarePosition(square, flipped);
  switch (key) {
    case 'ArrowUp': row--; break;
    case 'ArrowDown': row++; break;
    case 'ArrowLeft': column--; break;
    case 'ArrowRight': column++; break;
    case 'Home': column = 0; break;
    case 'End': column = SIDE - 1; break;
    default: return null;
  }
  const clamp = (index: number) => Math.max(0, Math.min(SIDE - 1, index));
  return squareAt(clamp(row), clamp(column), flipped);
}

export function squareUnderPointer(x: number, y: number, flipped: boolean): Square | null {
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
  return squareAt(Math.floor(y * SIDE), Math.floor(x * SIDE), flipped);
}
