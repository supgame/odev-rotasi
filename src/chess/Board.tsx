import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Chess, Color, Square } from 'chess.js';
import { Piece } from './Piece';
import { BOARD_INDICES, nextSquare, squareAt, squarePosition, squareUnderPointer } from './boardKeys';
import './board.css';

type BoardProps = {
  game: Chess;
  flipped: boolean;
  selected: Square | null;
  last: { from: Square; to: Square } | null;
  hint: { from: Square; to?: Square } | null;
  disabled: boolean;
  entrySquare?: Square;
  objectiveId?: string;
  onSquare: (square: Square) => void;
  onDragMove: (from: Square, to: Square) => void;
  onClearSelection?: () => void;
};

type PointerStart = { id: number; from: Square; x: number; y: number; moved: boolean };
type Drag = { from: Square; to: Square | null; x: number; y: number };

const NAMES = { p: 'piyon', n: 'at', b: 'fil', r: 'kale', q: 'vezir', k: 'şah' };
const COLORS = { w: 'Beyaz', b: 'Siyah' };

export function Board({ game, flipped, selected, last, hint, disabled, entrySquare, objectiveId, onSquare, onDragMove, onClearSelection }: BoardProps) {
  const instructionsId = useId();
  const [focused, setFocused] = useState<Square | null>(null);
  const focusSquare = focused ?? entrySquare ?? 'e2';
  const [drag, setDrag] = useState<Drag | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const cells = useRef<Partial<Record<Square, HTMLButtonElement>>>({});
  const pointer = useRef<PointerStart | null>(null);
  const skipClick = useRef(false);
  const turn = game.turn();
  const activeDrag = disabled ? null : drag;
  const activeSquare = activeDrag?.from ?? selected;
  const targets = useMemo(() => {
    if (!activeSquare) return new Map<Square, boolean>();
    return new Map(
      game.moves({ square: activeSquare, verbose: true }).map(move => [
        move.to, move.isCapture() || move.isEnPassant(),
      ]),
    );
  }, [game, activeSquare]);
  const checkedSquare = game.isCheck() ? game.findPiece({ type: 'k', color: turn })[0] : undefined;
  const dragPiece = activeDrag ? game.get(activeDrag.from) : undefined;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && activeSquare && !disabled && onClearSelection) {
      event.preventDefault();
      event.stopPropagation();
      if (pointer.current?.moved) skipClick.current = true;
      pointer.current = null;
      setDrag(null);
      onClearSelection();
      return;
    }

    const next = nextSquare(focusSquare, event.key, flipped);
    if (!next) return;
    event.preventDefault();
    cells.current[next]?.focus();
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, square: Square, color?: Color) {
    skipClick.current = false;
    if (disabled || event.button !== 0 || event.pointerType === 'touch' || color !== turn) return;
    pointer.current = { from: square, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerSquare(event: PointerEvent) {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    return { x, y, to: squareUnderPointer(x, y, flipped) };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId || disabled) return;
    if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
    start.moved = true;
    const position = pointerSquare(event);
    if (position) setDrag({ from: start.from, ...position });
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    pointer.current = null;
    setDrag(null);
    if (!start.moved) return;
    skipClick.current = true;
    const target = pointerSquare(event)?.to;
    if (target && target !== start.from && !disabled) onDragMove(start.from, target);
  }

  function cancelDrag(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    skipClick.current = pointer.current.moved;
    pointer.current = null;
    setDrag(null);
  }

  return (
    <div className="or-chess-board-frame" data-dragging={!!activeDrag}>
      <div className="or-chess-board-ranks" aria-hidden="true">
        {BOARD_INDICES.map(row => <span key={row}>{squareAt(row, 0, flipped)[1]}</span>)}
      </div>
      <div className="or-chess-board-files" aria-hidden="true">
        {BOARD_INDICES.map(column => <span key={column}>{squareAt(0, column, flipped)[0]}</span>)}
      </div>
      <div
        className="or-chess-board-grid"
        ref={gridRef}
        role="grid"
        aria-label={`Satranç tahtası, ${flipped ? 'siyah' : 'beyaz'} taşlar altta`}
        aria-describedby={objectiveId ? objectiveId + ' ' + instructionsId : instructionsId}
        onKeyDown={onKeyDown}
        onBlur={event => {
          if (entrySquare && !event.currentTarget.contains(event.relatedTarget)) setFocused(null);
        }}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
        onContextMenu={event => event.preventDefault()}
      >
        {BOARD_INDICES.map(row => (
          <div className="or-chess-board-row" role="row" key={row}>
            {BOARD_INDICES.map(column => {
              const square = squareAt(row, column, flipped);
              const piece = game.get(square);
              const isTarget = targets.has(square);
              const isCapture = targets.get(square);
              const isSelected = activeSquare === square;
              const isChecked = checkedSquare === square;
              const isLast = last?.from === square || last?.to === square;
              const isHint = hint?.from === square ? 'from' : hint?.to === square ? 'to' : undefined;
              const isHeld = activeDrag?.from === square;
              const label = [
                square,
                piece ? `${COLORS[piece.color]} ${NAMES[piece.type]}` : 'boş',
                isChecked && 'şah altında',
                isTarget && (isCapture ? 'taş alınabilir' : 'gidilebilir'),
                isLast && 'son hamle',
                isHint && (isHint === 'from' ? 'ipucundaki taş' : 'ipucundaki hedef'),
              ].filter(Boolean).join(', ');
              let motion: CSSProperties | undefined;
              if (piece && last?.to === square && !isHeld) {
                const origin = squarePosition(last.from, flipped);
                motion = {
                  '--or-chess-motion-x': `${(origin.column - column) * 100}%`,
                  '--or-chess-motion-y': `${(origin.row - row) * 100}%`,
                } as CSSProperties;
              }

              return (
                <button
                  className="or-chess-board-square"
                  key={square}
                  type="button"
                  role="gridcell"
                  tabIndex={focusSquare === square ? 0 : -1}
                  aria-label={label}
                  aria-selected={isSelected}
                  aria-disabled={disabled || undefined}
                  ref={element => {
                    if (element) cells.current[square] = element;
                    else delete cells.current[square];
                  }}
                  data-square={square}
                  data-tone={(row + column) % 2 ? 'dark' : 'light'}
                  data-own={piece?.color === turn && !disabled}
                  data-last={isLast}
                  data-check={isChecked}
                  data-hint={isHint}
                  data-drop={activeDrag?.to === square && isTarget}
                  onFocus={() => setFocused(square)}
                  onPointerDown={event => startDrag(event, square, piece?.color)}
                  onClick={event => {
                    if (event.detail && skipClick.current) {
                      skipClick.current = false;
                      return;
                    }
                    if (!disabled) onSquare(square);
                  }}
                >
                  {isTarget && <span className="or-chess-board-target" data-capture={isCapture} aria-hidden="true" />}
                  {piece && !isHeld && (
                    <span className="or-chess-board-stone" data-motion={!!motion} style={motion}>
                      <Piece type={piece.type} color={piece.color} />
                    </span>
                  )}
                  {isHint && <span className="or-chess-board-hint" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        ))}
        {dragPiece && activeDrag && (
          <span className="or-chess-board-ghost" style={{ left: `${activeDrag.x * 100}%`, top: `${activeDrag.y * 100}%` }}>
            <Piece type={dragPiece.type} color={dragPiece.color} />
          </span>
        )}
      </div>
      <span id={instructionsId} className="or-chess-board-sr">
        Ok tuşlarıyla kareler arasında dolaş. Enter veya Boşluk ile bir kareyi seç.
        {onClearSelection && ' Escape ile seçimi kaldır.'}
      </span>
    </div>
  );
}
