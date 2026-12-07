import React, { useRef, useState } from 'react';
import { Flag, Lightbulb, Pickaxe, RotateCcw, ShieldCheck, Tv } from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';

interface MinesweeperGameProps {
  coins: number;
  wins: number;
  onSpendCoins: (amount: number) => boolean;
  onWin: (rewardCoins: number) => void;
  onNotify: (msg: string) => void;
}

interface MineCell {
  isMine: boolean;
  revealed: boolean;
  flagged: boolean;
  exploded: boolean;
  adjacent: number;
}

type BoardMode = 'quick' | 'classic';

const HINT_COST = 20;
const REVIVE_COST = 30;

const MODE_CONFIG: Record<BoardMode, { size: number; mines: number; reward: number }> = {
  quick: { size: 8, mines: 10, reward: 25 },
  classic: { size: 9, mines: 14, reward: 35 },
};

const NUM_COLORS: Record<number, string> = {
  1: '#38bdf8',
  2: '#34d399',
  3: '#fb7185',
  4: '#a78bfa',
  5: '#fbbf24',
  6: '#2dd4bf',
  7: '#f472b6',
  8: '#e2e8f0',
};

function createBlankBoard(size: number): MineCell[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({
      isMine: false,
      revealed: false,
      flagged: false,
      exploded: false,
      adjacent: 0,
    })),
  );
}

function populateMines(
  size: number,
  mineCount: number,
  safeR: number,
  safeC: number,
): MineCell[][] {
  const board = createBlankBoard(size);
  const candidates: [number, number][] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      candidates.push([r, c]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let i = 0; i < Math.min(mineCount, candidates.length); i++) {
    const [mr, mc] = candidates[i];
    board[mr][mc].isMine = true;
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c].isMine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc].isMine) {
            count++;
          }
        }
      }
      board[r][c].adjacent = count;
    }
  }
  return board;
}

function floodReveal(board: MineCell[][], startR: number, startC: number): MineCell[][] {
  const size = board.length;
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  const queue: [number, number][] = [[startR, startC]];

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const cell = next[r][c];
    if (cell.revealed || cell.flagged || cell.isMine) continue;
    cell.revealed = true;
    if (cell.adjacent === 0) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && !next[nr][nc].revealed) {
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
  return next;
}

export const MinesweeperGame: React.FC<MinesweeperGameProps> = ({
  coins,
  wins,
  onSpendCoins,
  onWin,
  onNotify,
}) => {
  const [mode, setMode] = useState<BoardMode>('quick');
  const cfg = MODE_CONFIG[mode];

  const [board, setBoard] = useState<MineCell[][]>(() => createBlankBoard(cfg.size));
  const [initialized, setInitialized] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [explodedCoord, setExplodedCoord] = useState<[number, number] | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);

  const resetBoard = (nextMode: BoardMode = mode) => {
    const nextCfg = MODE_CONFIG[nextMode];
    setMode(nextMode);
    setBoard(createBlankBoard(nextCfg.size));
    setInitialized(false);
    setStatus('playing');
    setExplodedCoord(null);
  };

  const checkWin = (nextBoard: MineCell[][]): boolean => {
    for (let r = 0; r < nextBoard.length; r++) {
      for (let c = 0; c < nextBoard.length; c++) {
        if (!nextBoard[r][c].isMine && !nextBoard[r][c].revealed) {
          return false;
        }
      }
    }
    return true;
  };

  const toggleFlag = (r: number, c: number) => {
    if (status !== 'playing' || !initialized) return;
    if (board[r][c].revealed) return;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    next[r][c].flagged = !next[r][c].flagged;
    setBoard(next);
    feedback.sound('tap');
    void feedback.haptic('light');
  };

  const revealCell = (r: number, c: number) => {
    if (status !== 'playing') return;
    if (flagMode) {
      toggleFlag(r, c);
      return;
    }

    let working = board;
    if (!initialized) {
      working = populateMines(cfg.size, cfg.mines, r, c);
      setInitialized(true);
    }

    const target = working[r][c];
    if (target.revealed || target.flagged) return;

    if (target.isMine) {
      const lostBoard = working.map((row) => row.map((cell) => ({ ...cell })));
      lostBoard[r][c].exploded = true;
      lostBoard[r][c].revealed = true;
      setBoard(lostBoard);
      setExplodedCoord([r, c]);
      setStatus('lost');
      feedback.sound('error');
      void feedback.haptic('error');
      return;
    }

    const next = floodReveal(working, r, c);
    setBoard(next);

    if (checkWin(next)) {
      setStatus('won');
      feedback.sound('win');
      void feedback.haptic('success');
      onWin(cfg.reward);
      void adMobService.trackRoundAndMaybeShowInterstitial();
    } else {
      feedback.sound('tap');
    }
  };

  const defuseAndRevive = () => {
    if (!explodedCoord) return;
    const [er, ec] = explodedCoord;
    const next = board.map((row) => row.map((cell) => ({ ...cell })));
    next[er][ec].exploded = false;
    next[er][ec].revealed = false;
    next[er][ec].flagged = true;
    setBoard(next);
    setExplodedCoord(null);
    setStatus('playing');
    feedback.sound('connect');
    onNotify('Mine defused & flagged!');
  };

  const handleAdRevive = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'minesweeper_revive',
      rewardLabel: 'Defuse Mine & Continue',
    });
    if (rewarded) {
      defuseAndRevive();
    }
  };

  const handleCoinRevive = () => {
    if (onSpendCoins(REVIVE_COST)) {
      defuseAndRevive();
    } else {
      onNotify(`Need ${REVIVE_COST} coins or watch an ad!`);
    }
  };

  const applySafeHint = () => {
    if (status !== 'playing') return;
    if (!initialized) {
      revealCell(Math.floor(cfg.size / 2), Math.floor(cfg.size / 2));
      return;
    }
    for (let r = 0; r < cfg.size; r++) {
      for (let c = 0; c < cfg.size; c++) {
        if (!board[r][c].isMine && !board[r][c].revealed) {
          const next = floodReveal(board, r, c);
          setBoard(next);
          feedback.sound('connect');
          if (checkWin(next)) {
            setStatus('won');
            feedback.sound('win');
            onWin(cfg.reward);
            void adMobService.trackRoundAndMaybeShowInterstitial();
          }
          return;
        }
      }
    }
  };

  const handleCoinHint = () => {
    if (onSpendCoins(HINT_COST)) {
      applySafeHint();
    } else {
      onNotify(`Need ${HINT_COST} coins — or watch an ad for a safe hint!`);
    }
  };

  const handleAdHint = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'minesweeper_hint',
      rewardLabel: 'Reveal Safe Tile',
    });
    if (rewarded) {
      applySafeHint();
    }
  };

  const flagCount = board.flat().filter((c) => c.flagged).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="game-toolbar">
        <div style={{ display: 'flex', gap: 6 }}>
          {(['quick', 'classic'] as BoardMode[]).map((m) => (
            <button
              key={m}
              className={mode === m ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '7px 11px', fontSize: '0.75rem', textTransform: 'capitalize' }}
              onClick={() => resetBoard(m)}
            >
              {m === 'quick' ? '8x8' : '9x9'}
            </button>
          ))}
        </div>

        <div className="score-boxes">
          <div className="score-box">
            <small>Mines</small>
            <strong>{Math.max(0, cfg.mines - flagCount)}</strong>
          </div>
          <div className="score-box">
            <small>Wins</small>
            <strong>{wins}</strong>
          </div>
          <button
            className="icon-btn"
            onClick={() => {
              resetBoard(mode);
              void adMobService.trackRoundAndMaybeShowInterstitial();
            }}
            aria-label="Restart minesweeper"
          >
            <RotateCcw size={17} />
          </button>
        </div>
      </div>

      <div
        className="mine-grid"
        style={{ gridTemplateColumns: `repeat(${cfg.size}, 1fr)` }}
      >
        {board.map((row, r) =>
          row.map((cell, c) => {
            const cls = [
              'mine-cell',
              cell.revealed ? 'revealed' : 'hidden',
              cell.exploded ? 'exploded' : '',
              cell.flagged && !cell.revealed ? 'flagged' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={`${r}-${c}`}
                className={cls}
                style={
                  cell.revealed && !cell.isMine && cell.adjacent > 0
                    ? { color: NUM_COLORS[cell.adjacent] || '#f8fafc' }
                    : undefined
                }
                onPointerDown={() => {
                  longPressFired.current = false;
                  longPressTimer.current = window.setTimeout(() => {
                    longPressFired.current = true;
                    toggleFlag(r, c);
                  }, 360);
                }}
                onPointerUp={() => {
                  if (longPressTimer.current) {
                    window.clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onPointerLeave={() => {
                  if (longPressTimer.current) {
                    window.clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  toggleFlag(r, c);
                }}
                onClick={() => {
                  if (longPressFired.current) return;
                  revealCell(r, c);
                }}
              >
                {cell.revealed
                  ? cell.isMine
                    ? '💣'
                    : cell.adjacent > 0
                      ? cell.adjacent
                      : ''
                  : cell.flagged
                    ? '🚩'
                    : ''}
              </button>
            );
          }),
        )}
      </div>

      <div className="action-row">
        <button
          className={flagMode ? 'btn-primary' : 'btn-secondary'}
          onClick={() => {
            setFlagMode((v) => !v);
            feedback.sound('tap');
          }}
        >
          {flagMode ? <Flag size={16} /> : <Pickaxe size={16} />}
          {flagMode ? 'Flag Mode ON' : 'Dig Mode'}
        </button>
        <button
          className="btn-secondary"
          disabled={status !== 'playing' || coins < HINT_COST}
          onClick={handleCoinHint}
        >
          <Lightbulb size={16} /> Safe ({HINT_COST})
        </button>
        <button
          className="btn-reward"
          disabled={status !== 'playing'}
          onClick={handleAdHint}
        >
          <Tv size={16} /> Free Safe
        </button>
      </div>

      <p style={{ margin: 0, textAlign: 'center', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
        Tap to dig, or long-press / toggle Flag Mode to mark mines. First tap is always safe!
      </p>

      {status === 'lost' && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>Boom! Hit a Mine</h3>
            <p>Defuse that mine and keep your board going!</p>
            <button className="btn-reward full-width" onClick={handleAdRevive}>
              <Tv size={16} /> Watch Ad to Defuse & Continue
            </button>
            <button
              className="btn-secondary full-width"
              disabled={coins < REVIVE_COST}
              onClick={handleCoinRevive}
            >
              <ShieldCheck size={16} /> Defuse ({REVIVE_COST} Coins)
            </button>
            <button
              className="btn-primary full-width"
              onClick={() => {
                resetBoard(mode);
                void adMobService.trackRoundAndMaybeShowInterstitial();
              }}
            >
              New Board
            </button>
          </div>
        </div>
      )}

      {status === 'won' && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>Field Cleared!</h3>
            <p>All safe tiles uncovered. Earned +{cfg.reward} Coins!</p>
            <button className="btn-primary full-width" onClick={() => resetBoard(mode)}>
              Play Next Board
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
