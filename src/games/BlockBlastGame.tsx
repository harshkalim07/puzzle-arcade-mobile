import React, { useMemo, useRef, useState } from 'react';
import { Bomb, RotateCcw, Tv } from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';

interface BlockBlastGameProps {
  coins: number;
  bestScore: number;
  onSpendCoins: (amount: number) => boolean;
  onUpdateBest: (score: number) => void;
  onEarnCoins: (amount: number) => void;
  onNotify: (msg: string) => void;
}

interface PieceShape {
  id: string;
  cells: [number, number][];
  color: string;
}

interface DragState {
  trayIdx: number;
  piece: PieceShape;
  clientX: number;
  clientY: number;
  isTouch: boolean;
}

const GRID_SIZE = 8;
const REVIVE_COST = 40;
const TOUCH_DRAG_LIFT_PX = 64;

const PIECE_POOL: Omit<PieceShape, 'id'>[] = [
  { cells: [[0, 0]], color: '#22d3ee' },
  { cells: [[0, 0], [0, 1]], color: '#3b82f6' },
  { cells: [[0, 0], [1, 0]], color: '#3b82f6' },
  { cells: [[0, 0], [0, 1], [0, 2]], color: '#10b981' },
  { cells: [[0, 0], [1, 0], [2, 0]], color: '#10b981' },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: '#f59e0b' },
  { cells: [[0, 0], [1, 0], [1, 1]], color: '#a855f7' },
  { cells: [[0, 1], [1, 0], [1, 1]], color: '#ec4899' },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], color: '#06b6d4' },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], color: '#06b6d4' },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], color: '#f43f5e' },
  {
    cells: [
      [0, 0], [0, 1], [0, 2],
      [1, 0], [1, 1], [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
    color: '#fb923c',
  },
];

function createEmptyBoard(): (string | null)[][] {
  return Array.from({ length: GRID_SIZE }, () => Array<string | null>(GRID_SIZE).fill(null));
}

function randomTray(): (PieceShape | null)[] {
  return Array.from({ length: 3 }, (_, idx) => {
    const pick = PIECE_POOL[Math.floor(Math.random() * PIECE_POOL.length)];
    return {
      ...pick,
      id: `${Date.now()}-${idx}-${Math.random()}`,
    };
  });
}

function canPlace(
  board: (string | null)[][],
  piece: PieceShape,
  baseR: number,
  baseC: number,
): boolean {
  return piece.cells.every(([dr, dc]) => {
    const r = baseR + dr;
    const c = baseC + dc;
    return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE && board[r][c] === null;
  });
}

function hasAnyMove(board: (string | null)[][], tray: (PieceShape | null)[]): boolean {
  const remaining = tray.filter((p): p is PieceShape => p !== null);
  if (remaining.length === 0) return true;
  for (const piece of remaining) {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlace(board, piece, r, c)) return true;
      }
    }
  }
  return false;
}

function getPieceDims(piece: PieceShape): { rows: number; cols: number } {
  return {
    rows: Math.max(...piece.cells.map(([r]) => r)) + 1,
    cols: Math.max(...piece.cells.map(([, c]) => c)) + 1,
  };
}

export const BlockBlastGame: React.FC<BlockBlastGameProps> = ({
  coins,
  bestScore,
  onSpendCoins,
  onUpdateBest,
  onEarnCoins,
  onNotify,
}) => {
  const [board, setBoard] = useState<(string | null)[][]>(() => createEmptyBoard());
  const [tray, setTray] = useState<(PieceShape | null)[]>(() => randomTray());
  const [selectedIdx, setSelectedIdx] = useState<number | null>(0);
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [flashingCells, setFlashingCells] = useState<Set<string>>(() => new Set());
  const [comboText, setComboText] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragMovedRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const activePiece = dragState ? dragState.piece : selectedIdx !== null ? tray[selectedIdx] : null;

  const getBoardAnchorFromPointer = (
    clientX: number,
    clientY: number,
    piece: PieceShape,
    isTouch: boolean,
  ): [number, number] | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const liftedY = isTouch ? clientY - TOUCH_DRAG_LIFT_PX : clientY;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      liftedY < rect.top ||
      liftedY > rect.bottom
    ) {
      return null;
    }
    const cellW = rect.width / GRID_SIZE;
    const cellH = rect.height / GRID_SIZE;
    const { rows, cols } = getPieceDims(piece);
    const centerC = (clientX - rect.left) / cellW;
    const centerR = (liftedY - rect.top) / cellH;
    const anchorR = Math.round(centerR - rows / 2);
    const anchorC = Math.round(centerC - cols / 2);
    return [anchorR, anchorC];
  };

  const previewAnchor = dragState
    ? getBoardAnchorFromPointer(dragState.clientX, dragState.clientY, dragState.piece, dragState.isTouch)
    : hoverCell;

  const previewSet = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!activePiece || !previewAnchor) return map;
    const [hr, hc] = previewAnchor;
    const ok = canPlace(board, activePiece, hr, hc);
    activePiece.cells.forEach(([dr, dc]) => {
      const r = hr + dr;
      const c = hc + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        map.set(`${r},${c}`, ok);
      }
    });
    return map;
  }, [activePiece, board, previewAnchor]);

  const placePieceAt = (pieceIdx: number, r: number, c: number) => {
    if (gameOver) return;
    const piece = tray[pieceIdx];
    if (!piece || !canPlace(board, piece, r, c)) {
      feedback.sound('error');
      void feedback.haptic('error');
      return;
    }

    const nextBoard = board.map((row) => [...row]);
    piece.cells.forEach(([dr, dc]) => {
      nextBoard[r + dr][c + dc] = piece.color;
    });

    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let i = 0; i < GRID_SIZE; i++) {
      if (nextBoard[i].every((cell) => cell !== null)) fullRows.push(i);
      if (nextBoard.every((row) => row[i] !== null)) fullCols.push(i);
    }

    const clearedSet = new Set<string>();
    fullRows.forEach((rowIdx) => {
      for (let col = 0; col < GRID_SIZE; col++) {
        clearedSet.add(`${rowIdx},${col}`);
        nextBoard[rowIdx][col] = null;
      }
    });
    fullCols.forEach((colIdx) => {
      for (let row = 0; row < GRID_SIZE; row++) {
        clearedSet.add(`${row},${colIdx}`);
        nextBoard[row][colIdx] = null;
      }
    });

    const linesCleared = fullRows.length + fullCols.length;
    const gained = piece.cells.length * 10 + (linesCleared > 0 ? linesCleared * linesCleared * 60 : 0);
    const nextScore = score + gained;

    if (linesCleared > 0) {
      setFlashingCells(clearedSet);
      setComboText(linesCleared >= 2 ? `COMBO x${linesCleared}! +${gained}` : `+${gained}`);
      window.setTimeout(() => {
        setFlashingCells(new Set());
        setComboText(null);
      }, 450);

      feedback.sound('clear');
      void feedback.haptic('success');
      if (linesCleared >= 2) {
        onEarnCoins(linesCleared * 5);
        onNotify(`Combo x${linesCleared}! +${linesCleared * 5} Coins`);
      }
    } else {
      feedback.sound('tap');
      void feedback.haptic('light');
    }

    let nextTray = tray.map((item, idx) => (idx === pieceIdx ? null : item));
    if (nextTray.every((item) => item === null)) {
      nextTray = randomTray();
    }

    const nextSelected = nextTray.findIndex((item) => item !== null);
    setBoard(nextBoard);
    setTray(nextTray);
    setSelectedIdx(nextSelected >= 0 ? nextSelected : null);
    setHoverCell(null);
    setScore(nextScore);
    if (nextScore > bestScore) {
      onUpdateBest(nextScore);
    }

    if (!hasAnyMove(nextBoard, nextTray)) {
      setGameOver(true);
      feedback.sound('error');
    }
  };

  const triggerReviveBlast = () => {
    const nextBoard = board.map((row) => [...row]);
    for (let r = 2; r <= 5; r++) {
      for (let c = 2; c <= 5; c++) {
        nextBoard[r][c] = null;
      }
    }
    const freshTray = randomTray();
    setBoard(nextBoard);
    setTray(freshTray);
    setSelectedIdx(0);
    setGameOver(false);
    feedback.sound('clear');
    onNotify('Center 4x4 blasted clear!');
  };

  const handleAdRevive = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'blockblast_revive',
      rewardLabel: 'Blast 4x4 & Continue',
    });
    if (rewarded) {
      triggerReviveBlast();
    }
  };

  const handleCoinRevive = () => {
    if (onSpendCoins(REVIVE_COST)) {
      triggerReviveBlast();
    } else {
      onNotify(`Need ${REVIVE_COST} coins or watch an ad to continue!`);
    }
  };

  const restartRun = () => {
    setBoard(createEmptyBoard());
    setTray(randomTray());
    setSelectedIdx(0);
    setScore(0);
    setGameOver(false);
    void adMobService.trackRoundAndMaybeShowInterstitial();
  };

  const dragDims = dragState ? getPieceDims(dragState.piece) : null;
  const dragOccupied = dragState
    ? new Set(dragState.piece.cells.map(([r, c]) => `${r},${c}`))
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, position: 'relative' }}>
      <div className="game-toolbar">
        <div className="score-boxes">
          <div className="score-box">
            <small>Score</small>
            <strong>{score}</strong>
          </div>
          <div className="score-box">
            <small>Best</small>
            <strong>{Math.max(score, bestScore)}</strong>
          </div>
        </div>

        {comboText ? <span className="combo-pill">{comboText}</span> : null}

        <button className="icon-btn" onClick={restartRun} aria-label="New game">
          <RotateCcw size={17} />
        </button>
      </div>

      <div
        ref={boardRef}
        className="blast-board"
        onMouseLeave={() => setHoverCell(null)}
      >
        {board.map((row, r) =>
          row.map((cellColor, c) => {
            const key = `${r},${c}`;
            const preview = previewSet.get(key);
            const isFlashing = flashingCells.has(key);
            const cls = [
              'blast-cell',
              cellColor ? 'filled' : '',
              preview === true ? 'preview-ok' : '',
              preview === false ? 'preview-bad' : '',
              isFlashing ? 'flash-clear' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div
                key={key}
                className={cls}
                style={cellColor ? { background: cellColor } : undefined}
                onMouseEnter={() => setHoverCell([r, c])}
                onClick={() => {
                  if (selectedIdx !== null) placePieceAt(selectedIdx, r, c);
                }}
              />
            );
          }),
        )}
      </div>

      <div className="piece-tray" style={{ touchAction: 'none' }}>
        {tray.map((piece, idx) => {
          if (!piece) {
            return <div key={idx} className="piece-slot used" />;
          }
          const { rows, cols } = getPieceDims(piece);
          const occupied = new Set(piece.cells.map(([r, c]) => `${r},${c}`));
          const isBeingDragged = dragState?.trayIdx === idx;
          return (
            <button
              key={piece.id}
              className={`piece-slot ${selectedIdx === idx ? 'selected' : ''}`}
              style={{ opacity: isBeingDragged ? 0.25 : 1, touchAction: 'none' }}
              onPointerDown={(e) => {
                if (gameOver) return;
                (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                dragStartRef.current = { x: e.clientX, y: e.clientY };
                dragMovedRef.current = false;
                setSelectedIdx(idx);
                setDragState({
                  trayIdx: idx,
                  piece,
                  clientX: e.clientX,
                  clientY: e.clientY,
                  isTouch: e.pointerType === 'touch',
                });
                feedback.sound('tap');
              }}
              onPointerMove={(e) => {
                if (!dragState || dragState.trayIdx !== idx) return;
                if (dragStartRef.current) {
                  const dist = Math.hypot(
                    e.clientX - dragStartRef.current.x,
                    e.clientY - dragStartRef.current.y,
                  );
                  if (dist > 8) dragMovedRef.current = true;
                }
                setDragState((prev) =>
                  prev
                    ? {
                        ...prev,
                        clientX: e.clientX,
                        clientY: e.clientY,
                      }
                    : null,
                );
              }}
              onPointerUp={(e) => {
                if (!dragState || dragState.trayIdx !== idx) return;
                const currentDrag = dragState;
                setDragState(null);
                if (dragMovedRef.current) {
                  const target = getBoardAnchorFromPointer(
                    e.clientX,
                    e.clientY,
                    currentDrag.piece,
                    currentDrag.isTouch,
                  );
                  if (target) {
                    placePieceAt(idx, target[0], target[1]);
                  }
                }
              }}
              onPointerCancel={() => setDragState(null)}
            >
              <div
                className="mini-piece-grid"
                style={{ gridTemplateColumns: `repeat(${cols}, 14px)` }}
              >
                {Array.from({ length: rows * cols }, (_, i) => {
                  const pr = Math.floor(i / cols);
                  const pc = i % cols;
                  const on = occupied.has(`${pr},${pc}`);
                  return (
                    <span
                      key={i}
                      className="mini-piece-cell"
                      style={{ background: on ? piece.color : 'transparent' }}
                    />
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {dragState && dragDims && dragOccupied && dragMovedRef.current && (
        <div
          className="floating-drag-piece"
          style={{
            left: dragState.clientX,
            top: dragState.isTouch ? dragState.clientY - TOUCH_DRAG_LIFT_PX : dragState.clientY,
          }}
        >
          <div
            className="mini-piece-grid"
            style={{ gridTemplateColumns: `repeat(${dragDims.cols}, 28px)`, gap: 4 }}
          >
            {Array.from({ length: dragDims.rows * dragDims.cols }, (_, i) => {
              const pr = Math.floor(i / dragDims.cols);
              const pc = i % dragDims.cols;
              const on = dragOccupied.has(`${pr},${pc}`);
              return (
                <span
                  key={i}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 6,
                    background: on ? dragState.piece.color : 'transparent',
                    boxShadow: on
                      ? 'inset 0 2px 0 rgba(255,255,255,0.35), 0 6px 14px rgba(0,0,0,0.45)'
                      : 'none',
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      <p style={{ margin: 0, textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        Drag blocks onto the grid (or tap a block then tap a cell). Clear rows & columns!
      </p>

      {gameOver && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>No Moves Left!</h3>
            <p>Final Score: {score}. Blast the center 4x4 to keep your streak alive!</p>
            <button className="btn-reward full-width" onClick={handleAdRevive}>
              <Tv size={16} /> Watch Ad to Blast & Continue
            </button>
            <button
              className="btn-secondary full-width"
              disabled={coins < REVIVE_COST}
              onClick={handleCoinRevive}
            >
              <Bomb size={16} /> Blast ({REVIVE_COST} Coins)
            </button>
            <button className="btn-primary full-width" onClick={restartRun}>
              Play Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
