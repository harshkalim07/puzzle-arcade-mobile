import React, { useMemo, useState } from 'react';
import { Eraser, Lightbulb, RotateCcw, Tv } from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';

interface MiniSudokuGameProps {
  coins: number;
  wins: number;
  onSpendCoins: (amount: number) => boolean;
  onWin: (rewardCoins: number) => void;
  onNotify: (msg: string) => void;
}

type Difficulty = 'easy' | 'medium' | 'hard';

const HINT_COST = 20;

const BASE_6X6: number[][] = [
  [1, 2, 3, 4, 5, 6],
  [4, 5, 6, 1, 2, 3],
  [2, 3, 1, 5, 6, 4],
  [5, 6, 4, 2, 3, 1],
  [3, 1, 2, 6, 4, 5],
  [6, 4, 5, 3, 1, 2],
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generate6x6Puzzle(difficulty: Difficulty): {
  puzzle: number[][];
  solution: number[][];
  givens: boolean[][];
} {
  const digits = shuffle([1, 2, 3, 4, 5, 6]);
  let board = BASE_6X6.map((row) => row.map((v) => digits[v - 1]));

  // Swap rows within each 2-row band (0-1, 2-3, 4-5)
  for (let band = 0; band < 3; band++) {
    if (Math.random() < 0.5) {
      const r1 = band * 2;
      const r2 = band * 2 + 1;
      [board[r1], board[r2]] = [board[r2], board[r1]];
    }
  }

  // Permute the 3 bands
  const bandOrder = shuffle([0, 1, 2]);
  board = bandOrder.flatMap((b) => [board[b * 2], board[b * 2 + 1]]);

  // Swap columns within each 3-col stack (0-2, 3-5)
  const stack0 = shuffle([0, 1, 2]);
  const stack1 = shuffle([3, 4, 5]);
  const colOrder = Math.random() < 0.5 ? [...stack0, ...stack1] : [...stack1, ...stack0];
  const solution = board.map((row) => colOrder.map((c) => row[c]));

  const removeCount = difficulty === 'easy' ? 14 : difficulty === 'medium' ? 19 : 23;
  const coords = shuffle(
    Array.from({ length: 36 }, (_, idx) => [Math.floor(idx / 6), idx % 6] as [number, number]),
  );

  const puzzle = solution.map((row) => [...row]);
  const givens = Array.from({ length: 6 }, () => Array<boolean>(6).fill(true));
  for (let i = 0; i < removeCount; i++) {
    const [r, c] = coords[i];
    puzzle[r][c] = 0;
    givens[r][c] = false;
  }

  return { puzzle, solution, givens };
}

export const MiniSudokuGame: React.FC<MiniSudokuGameProps> = ({
  coins,
  wins,
  onSpendCoins,
  onWin,
  onNotify,
}) => {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [state, setState] = useState(() => generate6x6Puzzle('easy'));
  const [board, setBoard] = useState<number[][]>(() => state.puzzle.map((r) => [...r]));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [won, setWon] = useState(false);

  const startNewPuzzle = (diff: Difficulty) => {
    const fresh = generate6x6Puzzle(diff);
    setDifficulty(diff);
    setState(fresh);
    setBoard(fresh.puzzle.map((r) => [...r]));
    setSelected(null);
    setWon(false);
  };

  const conflicts = useMemo(() => {
    const bad = new Set<string>();
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const val = board[r][c];
        if (val === 0) continue;
        for (let k = 0; k < 6; k++) {
          if (k !== c && board[r][k] === val) bad.add(`${r},${c}`);
          if (k !== r && board[k][c] === val) bad.add(`${r},${c}`);
        }
        const boxR = Math.floor(r / 2) * 2;
        const boxC = Math.floor(c / 3) * 3;
        for (let rr = boxR; rr < boxR + 2; rr++) {
          for (let cc = boxC; cc < boxC + 3; cc++) {
            if ((rr !== r || cc !== c) && board[rr][cc] === val) {
              bad.add(`${r},${c}`);
            }
          }
        }
      }
    }
    return bad;
  }, [board]);

  const checkSolved = (nextBoard: number[][]) => {
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if (nextBoard[r][c] !== state.solution[r][c]) return;
      }
    }
    setWon(true);
    feedback.sound('win');
    void feedback.haptic('success');
    const reward = difficulty === 'easy' ? 20 : difficulty === 'medium' ? 30 : 40;
    onWin(reward);
    void adMobService.trackRoundAndMaybeShowInterstitial();
  };

  const setCellValue = (val: number) => {
    if (won || !selected) return;
    const [r, c] = selected;
    if (state.givens[r][c]) return;
    const next = board.map((row) => [...row]);
    next[r][c] = val;
    setBoard(next);
    feedback.sound('tap');
    checkSolved(next);
  };

  const revealHint = () => {
    if (won) return;
    let target: [number, number] | null = null;
    if (selected && !state.givens[selected[0]][selected[1]] && board[selected[0]][selected[1]] !== state.solution[selected[0]][selected[1]]) {
      target = selected;
    } else {
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (board[r][c] !== state.solution[r][c]) {
            target = [r, c];
            break;
          }
        }
        if (target) break;
      }
    }
    if (!target) return;
    const [r, c] = target;
    const next = board.map((row) => [...row]);
    next[r][c] = state.solution[r][c];
    setBoard(next);
    setSelected(target);
    feedback.sound('connect');
    checkSolved(next);
  };

  const handleCoinHint = () => {
    if (onSpendCoins(HINT_COST)) {
      revealHint();
    } else {
      onNotify(`Need ${HINT_COST} coins — or watch an ad for a free cell hint!`);
    }
  };

  const handleAdHint = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'sudoku_hint',
      rewardLabel: 'Reveal 1 Correct Cell',
    });
    if (rewarded) {
      revealHint();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="game-toolbar">
        <div style={{ display: 'flex', gap: 6 }}>
          {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              className={difficulty === d ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '7px 11px', fontSize: '0.75rem', textTransform: 'capitalize' }}
              onClick={() => startNewPuzzle(d)}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="score-boxes">
          <div className="score-box">
            <small>Wins</small>
            <strong>{wins}</strong>
          </div>
          <button
            className="icon-btn"
            onClick={() => startNewPuzzle(difficulty)}
            aria-label="New puzzle"
          >
            <RotateCcw size={17} />
          </button>
        </div>
      </div>

      <div className="sudoku-grid">
        {board.map((row, r) =>
          row.map((val, c) => {
            const isGiven = state.givens[r][c];
            const isSelected = selected?.[0] === r && selected?.[1] === c;
            const selectedVal = selected ? board[selected[0]][selected[1]] : 0;
            const isSameNum = selectedVal > 0 && val === selectedVal && !isSelected;
            const isPeer =
              selected !== null &&
              !isSelected &&
              (selected[0] === r ||
                selected[1] === c ||
                (Math.floor(selected[0] / 2) === Math.floor(r / 2) &&
                  Math.floor(selected[1] / 3) === Math.floor(c / 3)));
            const isConflict = conflicts.has(`${r},${c}`);
            const cls = [
              'sudoku-cell',
              c === 2 ? 'box-right' : '',
              r === 1 || r === 3 ? 'box-bottom' : '',
              isPeer ? 'peer' : '',
              isSameNum ? 'same-num' : '',
              isGiven ? 'given' : 'user-val',
              isSelected ? 'selected' : '',
              isConflict ? 'conflict' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div
                key={`${r}-${c}`}
                className={cls}
                onClick={() => {
                  setSelected([r, c]);
                  feedback.sound('tap');
                }}
              >
                {val > 0 ? val : ''}
              </div>
            );
          }),
        )}
      </div>

      <div className="numpad-6">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} className="numpad-btn" onClick={() => setCellValue(n)}>
            {n}
          </button>
        ))}
        <button className="numpad-btn" onClick={() => setCellValue(0)} aria-label="Erase cell">
          <Eraser size={18} />
        </button>
      </div>

      <div className="action-row">
        <button
          className="btn-secondary"
          disabled={won || coins < HINT_COST}
          onClick={handleCoinHint}
        >
          <Lightbulb size={16} /> Hint ({HINT_COST})
        </button>
        <button className="btn-reward" disabled={won} onClick={handleAdHint}>
          <Tv size={16} /> Free Hint (Ad)
        </button>
      </div>

      {won && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>Sudoku Solved!</h3>
            <p>Great logic! You earned coins for solving this {difficulty} board.</p>
            <button
              className="btn-primary full-width"
              onClick={() => startNewPuzzle(difficulty)}
            >
              Play Next Puzzle
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
