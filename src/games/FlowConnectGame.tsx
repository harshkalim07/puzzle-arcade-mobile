import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb, RotateCcw, Tv } from 'lucide-react';
import { adMobService } from '../services/admob';
import { feedback } from '../services/feedback';
import { getFlowLevel, type CellCoord, type FlowLevel } from './flowLevels';

interface FlowConnectGameProps {
  coins: number;
  unlockedLevel: number;
  onSpendCoins: (amount: number) => boolean;
  onWinLevel: (levelNumber: number, rewardCoins: number) => void;
  onNotify: (msg: string) => void;
}

const HINT_COST = 20;

function sameCoord(a: CellCoord, b: CellCoord): boolean {
  return a.r === b.r && a.c === b.c;
}

function isAdjacent(a: CellCoord, b: CellCoord): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

export const FlowConnectGame: React.FC<FlowConnectGameProps> = ({
  coins,
  unlockedLevel,
  onSpendCoins,
  onWinLevel,
  onNotify,
}) => {
  const [levelNumber, setLevelNumber] = useState(unlockedLevel);
  const level: FlowLevel = useMemo(() => getFlowLevel(levelNumber), [levelNumber]);

  const [paths, setPaths] = useState<Record<number, CellCoord[]>>({});
  const [activeColor, setActiveColor] = useState<number | null>(null);
  const [won, setWon] = useState(false);
  const boardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPaths({});
    setActiveColor(null);
    setWon(false);
  }, [levelNumber]);

  const endpointMap = useMemo(() => {
    const map = new Map<string, number>();
    level.pairs.forEach((pair) => {
      map.set(`${pair.start.r},${pair.start.c}`, pair.colorIndex);
      map.set(`${pair.end.r},${pair.end.c}`, pair.colorIndex);
    });
    return map;
  }, [level]);

  const cellOwnerMap = useMemo(() => {
    const map = new Map<string, number>();
    Object.entries(paths).forEach(([colorStr, list]) => {
      const colorIdx = Number(colorStr);
      list.forEach((cell) => {
        map.set(`${cell.r},${cell.c}`, colorIdx);
      });
    });
    return map;
  }, [paths]);

  const isPairComplete = useCallback(
    (colorIdx: number, pathList: CellCoord[] | undefined): boolean => {
      if (!pathList || pathList.length < 2) return false;
      const pair = level.pairs.find((p) => p.colorIndex === colorIdx);
      if (!pair) return false;
      const first = pathList[0];
      const last = pathList[pathList.length - 1];
      return (
        (sameCoord(first, pair.start) && sameCoord(last, pair.end)) ||
        (sameCoord(first, pair.end) && sameCoord(last, pair.start))
      );
    },
    [level],
  );

  const checkWin = useCallback(
    (nextPaths: Record<number, CellCoord[]>) => {
      const allComplete = level.pairs.every((p) => isPairComplete(p.colorIndex, nextPaths[p.colorIndex]));
      if (!allComplete) return;

      const covered = new Set<string>();
      Object.values(nextPaths).forEach((list) => {
        list.forEach((c) => covered.add(`${c.r},${c.c}`));
      });

      if (covered.size === level.size * level.size && !won) {
        setWon(true);
        feedback.sound('win');
        void feedback.haptic('success');
        onWinLevel(levelNumber, 15);
        void adMobService.trackRoundAndMaybeShowInterstitial();
      }
    },
    [isPairComplete, level, levelNumber, onWinLevel, won],
  );

  const getCellFromPointer = (clientX: number, clientY: number): CellCoord | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const c = Math.floor(((clientX - rect.left) / rect.width) * level.size);
    const r = Math.floor(((clientY - rect.top) / rect.height) * level.size);
    if (r < 0 || r >= level.size || c < 0 || c >= level.size) return null;
    return { r, c };
  };

  const startPathAt = (cell: CellCoord) => {
    if (won) return;
    const key = `${cell.r},${cell.c}`;
    const endpointColor = endpointMap.get(key);
    if (endpointColor !== undefined) {
      setActiveColor(endpointColor);
      setPaths((prev) => ({ ...prev, [endpointColor]: [cell] }));
      feedback.sound('tap');
      void feedback.haptic('light');
      return;
    }

    const existingOwner = cellOwnerMap.get(key);
    if (existingOwner !== undefined) {
      setActiveColor(existingOwner);
      setPaths((prev) => {
        const list = prev[existingOwner] || [];
        const idx = list.findIndex((item) => sameCoord(item, cell));
        return {
          ...prev,
          [existingOwner]: idx >= 0 ? list.slice(0, idx + 1) : list,
        };
      });
      feedback.sound('tap');
    }
  };

  const extendPathTo = (cell: CellCoord) => {
    if (activeColor === null || won) return;
    const key = `${cell.r},${cell.c}`;

    // Cannot enter another color's endpoint
    const endpointColor = endpointMap.get(key);
    if (endpointColor !== undefined && endpointColor !== activeColor) {
      return;
    }

    setPaths((prev) => {
      const current = prev[activeColor] || [];
      if (current.length === 0) return prev;
      const last = current[current.length - 1];
      if (sameCoord(last, cell)) return prev;

      // Backtracking on own path
      const existingIdx = current.findIndex((item) => sameCoord(item, cell));
      if (existingIdx >= 0) {
        const trimmed = current.slice(0, existingIdx + 1);
        return { ...prev, [activeColor]: trimmed };
      }

      if (!isAdjacent(last, cell)) return prev;

      // Stop extending if current path already reached the target endpoint
      if (current.length > 1 && endpointMap.get(`${last.r},${last.c}`) === activeColor) {
        return prev;
      }

      // Cut through any other color's pipe at this cell
      const next: Record<number, CellCoord[]> = { ...prev };
      Object.keys(next).forEach((kStr) => {
        const k = Number(kStr);
        if (k === activeColor) return;
        const other = next[k];
        const cutIdx = other.findIndex((item) => sameCoord(item, cell));
        if (cutIdx >= 0) {
          next[k] = other.slice(0, cutIdx);
        }
      });

      const updated = [...current, cell];
      next[activeColor] = updated;

      if (isPairComplete(activeColor, updated)) {
        feedback.sound('connect');
        void feedback.haptic('medium');
      }

      checkWin(next);
      return next;
    });
  };

  const applyHint = () => {
    const unsolved = level.pairs.find((p) => !isPairComplete(p.colorIndex, paths[p.colorIndex]));
    if (!unsolved) return;

    const next: Record<number, CellCoord[]> = { ...paths };
    // Clear overlapping cells on other paths
    Object.keys(next).forEach((kStr) => {
      const k = Number(kStr);
      if (k === unsolved.colorIndex) return;
      const cutIdx = next[k].findIndex((c) =>
        unsolved.solution.some((sc) => sameCoord(sc, c)),
      );
      if (cutIdx >= 0) {
        next[k] = next[k].slice(0, cutIdx);
      }
    });
    next[unsolved.colorIndex] = [...unsolved.solution];
    setPaths(next);
    feedback.sound('connect');
    checkWin(next);
  };

  const handleCoinHint = () => {
    if (won) return;
    if (onSpendCoins(HINT_COST)) {
      applyHint();
    } else {
      onNotify(`Need ${HINT_COST} coins — watch an ad for a free hint!`);
    }
  };

  const handleAdHint = async () => {
    if (won) return;
    const rewarded = await adMobService.showRewardedAd({
      placement: 'flow_hint',
      rewardLabel: '1 Solved Pipe Hint',
    });
    if (rewarded) {
      applyHint();
    }
  };

  const connectedCount = level.pairs.filter((p) =>
    isPairComplete(p.colorIndex, paths[p.colorIndex]),
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="game-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="icon-btn"
            disabled={levelNumber <= 1}
            onClick={() => setLevelNumber((n) => Math.max(1, n - 1))}
            aria-label="Previous level"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="score-box">
            <small>Level</small>
            <strong>{levelNumber}</strong>
          </div>
          <button
            className="icon-btn"
            disabled={levelNumber >= unlockedLevel}
            onClick={() => setLevelNumber((n) => Math.min(unlockedLevel, n + 1))}
            aria-label="Next unlocked level"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="score-boxes">
          <div className="score-box">
            <small>Flows</small>
            <strong>
              {connectedCount}/{level.pairs.length}
            </strong>
          </div>
          <button
            className="icon-btn"
            onClick={() => {
              setPaths({});
              setWon(false);
              feedback.sound('tap');
            }}
            aria-label="Reset board"
          >
            <RotateCcw size={17} />
          </button>
        </div>
      </div>

      <div
        ref={boardRef}
        className="flow-board"
        style={{ gridTemplateColumns: `repeat(${level.size}, 1fr)` }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          const cell = getCellFromPointer(e.clientX, e.clientY);
          if (cell) startPathAt(cell);
        }}
        onPointerMove={(e) => {
          if (activeColor === null) return;
          const cell = getCellFromPointer(e.clientX, e.clientY);
          if (cell) extendPathTo(cell);
        }}
        onPointerUp={() => setActiveColor(null)}
        onPointerCancel={() => setActiveColor(null)}
      >
        {Array.from({ length: level.size * level.size }, (_, idx) => {
          const r = Math.floor(idx / level.size);
          const c = idx % level.size;
          const coord = { r, c };
          const key = `${r},${c}`;
          const endpointColorIdx = endpointMap.get(key);
          const ownerIdx = cellOwnerMap.get(key);

          const activePair =
            ownerIdx !== undefined
              ? level.pairs.find((p) => p.colorIndex === ownerIdx)
              : endpointColorIdx !== undefined
                ? level.pairs.find((p) => p.colorIndex === endpointColorIdx)
                : undefined;

          const path = ownerIdx !== undefined ? paths[ownerIdx] || [] : [];
          const pathPos = path.findIndex((p) => sameCoord(p, coord));
          const neighbors: { up: boolean; down: boolean; left: boolean; right: boolean } = {
            up: false,
            down: false,
            left: false,
            right: false,
          };

          if (pathPos >= 0) {
            const adj = [path[pathPos - 1], path[pathPos + 1]].filter(Boolean);
            adj.forEach((n) => {
              if (n.r === r - 1 && n.c === c) neighbors.up = true;
              if (n.r === r + 1 && n.c === c) neighbors.down = true;
              if (n.r === r && n.c === c - 1) neighbors.left = true;
              if (n.r === r && n.c === c + 1) neighbors.right = true;
            });
          }

          const pipeColor = activePair?.color || '#22d3ee';

          return (
            <div key={key} className="flow-cell">
              {neighbors.up && (
                <span className="flow-arm up" style={{ background: pipeColor }} />
              )}
              {neighbors.down && (
                <span className="flow-arm down" style={{ background: pipeColor }} />
              )}
              {neighbors.left && (
                <span className="flow-arm left" style={{ background: pipeColor }} />
              )}
              {neighbors.right && (
                <span className="flow-arm right" style={{ background: pipeColor }} />
              )}
              {pathPos >= 0 && endpointColorIdx === undefined && (
                <span className="flow-pipe-center" style={{ background: pipeColor }} />
              )}
              {endpointColorIdx !== undefined && (
                <span
                  className="flow-dot"
                  style={{ background: pipeColor, color: pipeColor }}
                />
              )}
            </div>
          );
        })}
      </div>

      <p style={{ margin: 0, textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
        Connect matching dots and fill every square on the board.
      </p>

      <div className="action-row">
        <button
          className="btn-secondary"
          disabled={won || coins < HINT_COST}
          onClick={handleCoinHint}
        >
          <Lightbulb size={16} /> Hint ({HINT_COST} Coins)
        </button>
        <button className="btn-reward" disabled={won} onClick={handleAdHint}>
          <Tv size={16} /> Free Hint (Ad)
        </button>
      </div>

      {won && (
        <div className="modal-backdrop">
          <div className="win-card">
            <h3>Level {levelNumber} Cleared!</h3>
            <p>All flows connected cleanly. Earned +15 Coins.</p>
            <button
              className="btn-primary full-width"
              onClick={() => setLevelNumber((n) => n + 1)}
            >
              Next Level ({levelNumber + 1})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
