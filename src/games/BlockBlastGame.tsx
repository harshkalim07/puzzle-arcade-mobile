import React, { useMemo, useState } from 'react';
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

const GRID_SIZE = 8;
const REVIVE_COST = 40;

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
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const selectedPiece = selectedIdx !== null ? tray[selectedIdx] : null;

  const previewSet = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!selectedPiece || !hoverCell) return map;
    const [hr, hc] = hoverCell;
    const ok = canPlace(board, selectedPiece, hr, hc);
    selectedPiece.cells.forEach(([dr, dc]) => {
      const r = hr + dr;
      const c = hc + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        map.set(`${r},${c}`, ok);
      }
    });
    return map;
  }, [board, hoverCell, selectedPiece]);

  const placeAt = (r: number, c: number) => {
    if (gameOver || selectedIdx === null) return;
    const piece = tray[selectedIdx];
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

    fullRows.forEach((rowIdx) => {
      for (let col = 0; col < GRID_SIZE; col++) nextBoard[rowIdx][col] = null;
    });
    fullCols.forEach((colIdx) => {
      for (let row = 0; row < GRID_SIZE; row++) nextBoard[row][colIdx] = null;
    });

    const linesCleared = fullRows.length + fullCols.length;
    const gained = piece.cells.length * 10 + (linesCleared > 0 ? linesCleared * linesCleared * 60 : 0);
    const nextScore = score + gained;

    if (linesCleared > 0) {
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

    let nextTray = tray.map((item, idx) => (idx === selectedIdx ? null : item));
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
    // Clear center 4x4 area & refresh tray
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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

        <button className="icon-btn" onClick={restartRun} aria-label="New game">
          <RotateCcw size={17} />
        </button>
      </div>

      <div
        className="blast-board"
        onMouseLeave={() => setHoverCell(null)}
      >
        {board.map((row, r) =>
          row.map((cellColor, c) => {
            const key = `${r},${c}`;
            const preview = previewSet.get(key);
            const cls =
              preview === true
                ? 'blast-cell preview-ok'
                : preview === false
                  ? 'blast-cell preview-bad'
                  : cellColor
                    ? 'blast-cell filled'
                    : 'blast-cell';
            return (
              <div
                key={key}
                className={cls}
                style={cellColor ? { background: cellColor } : undefined}
                onMouseEnter={() => setHoverCell([r, c])}
                onClick={() => placeAt(r, c)}
              />
            );
          }),
        )}
      </div>

      <div className="piece-tray">
        {tray.map((piece, idx) => {
          if (!piece) {
            return <div key={idx} className="piece-slot used" />;
          }
          const maxR = Math.max(...piece.cells.map(([r]) => r)) + 1;
          const maxC = Math.max(...piece.cells.map(([, c]) => c)) + 1;
          const occupied = new Set(piece.cells.map(([r, c]) => `${r},${c}`));
          return (
            <button
              key={piece.id}
              className={`piece-slot ${selectedIdx === idx ? 'selected' : ''}`}
              onClick={() => {
                setSelectedIdx(idx);
                feedback.sound('tap');
              }}
            >
              <div
                className="mini-piece-grid"
                style={{ gridTemplateColumns: `repeat(${maxC}, 14px)` }}
              >
                {Array.from({ length: maxR * maxC }, (_, i) => {
                  const pr = Math.floor(i / maxC);
                  const pc = i % maxC;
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

      <p style={{ margin: 0, textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        Select a block below, then tap a cell on the 8x8 grid to place it. Clear rows or columns!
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
