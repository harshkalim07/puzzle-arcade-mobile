export type GameId = 'flow' | 'blockblast' | 'merge2048' | 'sudoku' | 'minesweeper' | 'wordguess';

export interface PlayerProgress {
  coins: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  lastDailyClaim: string | null;
  dailyStreak: number;
  flowUnlockedLevel: number;
  blockBlastBest: number;
  merge2048Best: number;
  merge2048MaxTile: number;
  sudokuWins: number;
  minesweeperWins: number;
  wordWins: number;
  totalSolved: number;
}

const STORAGE_KEY = 'puzzle_arcade_hub_v1';

const DEFAULT_PROGRESS: PlayerProgress = {
  coins: 100,
  soundEnabled: true,
  hapticsEnabled: true,
  lastDailyClaim: null,
  dailyStreak: 0,
  flowUnlockedLevel: 1,
  blockBlastBest: 0,
  merge2048Best: 0,
  merge2048MaxTile: 0,
  sudokuWins: 0,
  minesweeperWins: 0,
  wordWins: 0,
  totalSolved: 0,
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return { ...DEFAULT_PROGRESS, ...parsed };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
