import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Sparkles,
  Tv,
  Undo2,
} from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';

interface Merge2048GameProps {
  coins: number;
  bestScore: number;
  onSpendCoins: (amount: number) => boolean;
  onUpdateStats: (score: number, maxTile: number) => void;
  onEarnCoins: (amount: number) => void;
  onNotify: (msg: string) => void;
}

type Direction = 'up' | 'down' | 'left' | 'right';
type Grid = number[][];

const UNDO_COST = 15;
const CLEAR_LOW_COST = 30;

const TILE_STYLES: Record<number, { bg: string; fg: string }> = {
  0: { bg: '#182238', fg: 'transparent' },
  2: { bg: '#334155', fg: '#f8fafc' },
  4: { bg: '#475569', fg: '#f8fafc' },
  8: { bg: '#ea580c', fg: '#fff7ed' },
  16: { bg: '#d97706', fg: '#fffbeb' },
  32: { bg: '#e11d48', fg: '#fff1f2' },
  64: { bg: '#dc2626', fg: '#fef2f2' },
  128: { bg: '#0891b2', fg: '#ecfeff' },
  256: { bg: '#0284c7', fg: '#f0f9ff' },
  512: { bg: '#4f46e5', fg: '#eef2ff' },
  1024: { bg: '#7c3aed', fg: '#f5f3ff' },
  2048: { bg: '#10b981', fg: '#022c22' },
};

function spawnRandomTile(grid: Grid): Grid {
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const copy = grid.map((row) => [...row]);
  copy[r][c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function createInitialGrid(): Grid {
  const empty: Grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  return spawnRandomTile(spawnRandomTile(empty));
}

function slideLineLeft(line: number[]): { result: number[]; gained: number; merged: boolean } {
  const nonZero = line.filter((v) => v !== 0);
  const result: number[] = [];
  let gained = 0;
  let merged = false;

  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      result.push(val);
      gained += val;
      merged = true;
      i++;
    } else {
      result.push(nonZero[i]);
    }
  }
  while (result.length < 4) result.push(0);
  return { result, gained, merged };
}

function moveGrid(grid: Grid, dir: Direction): { next: Grid; moved: boolean; gained: number; merged: boolean } {
  const next: Grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  let moved = false;
  let gained = 0;
  let anyMerged = false;

  for (let i = 0; i < 4; i++) {
    let line: number[];
    if (dir === 'left') {
      line = [...grid[i]];
    } else if (dir === 'right') {
      line = [...grid[i]].reverse();
    } else if (dir === 'up') {
      line = [grid[0][i], grid[1][i], grid[2][i], grid[3][i]];
    } else {
      line = [grid[3][i], grid[2][i], grid[1][i], grid[0][i]];
    }

    const res = slideLineLeft(line);
    gained += res.gained;
    if (res.merged) anyMerged = true;

    const finalLine = dir === 'right' || dir === 'down' ? [...res.result].reverse() : res.result;

    for (let j = 0; j < 4; j++) {
      if (dir === 'left' || dir === 'right') {
        next[i][j] = finalLine[j];
        if (next[i][j] !== grid[i][j]) moved = true;
      } else {
        next[j][i] = finalLine[j];
        if (next[j][i] !== grid[j][i]) moved = true;
      }
    }
  }

  return { next, moved, gained, merged: anyMerged };
}

function canAnyMove(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < 4 && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < 4 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

export const Merge2048Game: React.FC<Merge2048GameProps> = ({
  coins,
  bestScore,
  onSpendCoins,
  onUpdateStats,
  onEarnCoins,
  onNotify,
}) => {
  const [grid, setGrid] = useState<Grid>(() => createInitialGrid());
  const [history, setHistory] = useState<{ grid: Grid; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [won2048, setWon2048] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const performMove = useCallback(
    (dir: Direction) => {
      if (gameOver || (won2048 && !keepPlaying)) return;
      const { next, moved, gained, merged } = moveGrid(grid, dir);
      if (!moved) return;

      setHistory({ grid: grid.map((r) => [...r]), score });
      const withTile = spawnRandomTile(next);
      const nextScore = score + gained;

      let maxTile = 0;
      withTile.forEach((row) =>
        row.forEach((v) => {
          if (v > maxTile) maxTile = v;
        }),
      );

      setGrid(withTile);
      setScore(nextScore);
      onUpdateStats(nextScore, maxTile);

      if (merged) {
        feedback.sound('merge');
        void feedback.haptic('light');
      } else {
        feedback.sound('tap');
      }

      if (!won2048 && maxTile >= 2048) {
        setWon2048(true);
        feedback.sound('win');
        onEarnCoins(50);
        onNotify('Reached 2048! +50 Coins');
      } else if (!canAnyMove(withTile)) {
        setGameOver(true);
        feedback.sound('error');
      }
    },
    [gameOver, grid, keepPlaying, onEarnCoins, onNotify, onUpdateStats, score, won2048],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        performMove('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        performMove('right');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        performMove('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        performMove('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [performMove]);

  const handleUndo = () => {
    if (!history) return;
    if (onSpendCoins(UNDO_COST)) {
      setGrid(history.grid);
      setScore(history.score);
      setHistory(null);
      setGameOver(false);
      feedback.sound('tap');
    } else {
      onNotify(`Need ${UNDO_COST} coins to Undo!`);
    }
  };

  const clearLowestTiles = () => {
    const nonZero = grid.flat().filter((v) => v > 0);
    if (nonZero.length === 0) return;
    const minVal = Math.min(...nonZero);
    const next = grid.map((row) => row.map((v) => (v === minVal ? 0 : v)));
    setGrid(next);
    setGameOver(false);
    feedback.sound('clear');
    onNotify(`Cleared all ${minVal} tiles!`);
  };

  const handleClearLowCoins = () => {
    if (onSpendCoins(CLEAR_LOW_COST)) {
      clearLowestTiles();
    } else {
      onNotify(`Need ${CLEAR_LOW_COST} coins or watch an ad!`);
    }
  };

  const handleAdBooster = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: '2048_clear_lowest',
      rewardLabel: 'Clear Lowest Tiles',
    });
    if (rewarded) {
      clearLowestTiles();
    }
  };

  const resetGame = () => {
    setGrid(createInitialGrid());
    setHistory(null);
    setScore(0);
    setWon2048(false);
    setKeepPlaying(false);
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

        <button className="icon-btn" onClick={resetGame} aria-label="Restart 2048">
          <RotateCcw size={17} />
        </button>
      </div>

      <div
        className="grid-2048"
        onPointerDown={(e) => {
          touchStart.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!touchStart.current) return;
          const dx = e.clientX - touchStart.current.x;
          const dy = e.clientY - touchStart.current.y;
          touchStart.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            performMove(dx > 0 ? 'right' : 'left');
          } else {
            performMove(dy > 0 ? 'down' : 'up');
          }
        }}
      >
        {grid.flat().map((val, idx) => {
          const style = TILE_STYLES[val] || { bg: '#059669', fg: '#ffffff' };
          return (
            <div
              key={idx}
              className="tile-2048"
              style={{
                background: style.bg,
                color: style.fg,
                fontSize: val >= 1024 ? '1.05rem' : '1.35rem',
              }}
            >
              {val > 0 ? val : ''}
            </div>
          );
        })}
      </div>

      <div className="dpad-row">
        <button className="btn-secondary" onClick={() => performMove('left')} aria-label="Move left">
          <ArrowLeft size={18} />
        </button>
        <button className="btn-secondary" onClick={() => performMove('up')} aria-label="Move up">
          <ArrowUp size={18} />
        </button>
        <button className="btn-secondary" onClick={() => performMove('down')} aria-label="Move down">
          <ArrowDown size={18} />
        </button>
        <button className="btn-secondary" onClick={() => performMove('right')} aria-label="Move right">
          <ArrowRight size={18} />
        </button>
      </div>

      <div className="action-row">
        <button
          className="btn-secondary"
          disabled={!history || coins < UNDO_COST}
          onClick={handleUndo}
        >
          <Undo2 size={16} /> Undo ({UNDO_COST})
        </button>
        <button
          className="btn-secondary"
          disabled={coins < CLEAR_LOW_COST}
          onClick={handleClearLowCoins}
        >
          <Sparkles size={16} /> Clear Low ({CLEAR_LOW_COST})
        </button>
        <button className="btn-reward" onClick={handleAdBooster}>
          <Tv size={16} /> Free Clear
        </button>
      </div>

      {won2048 && !keepPlaying && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>2048 Achieved!</h3>
            <p>You reached 2048 and earned +50 Coins!</p>
            <button
              className="btn-primary full-width"
              onClick={() => setKeepPlaying(true)}
            >
              Keep Playing
            </button>
            <button className="btn-secondary full-width" onClick={resetGame}>
              New Game
            </button>
          </div>
        </div>
      )}

      {gameOver && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>Board Full!</h3>
            <p>Score: {score}. Clear the lowest tiles with an ad to keep merging!</p>
            <button className="btn-reward full-width" onClick={handleAdBooster}>
              <Tv size={16} /> Watch Ad to Clear & Continue
            </button>
            <button className="btn-primary full-width" onClick={resetGame}>
              New Game
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
