import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Gift, Shield, Tv } from 'lucide-react';
import { RewardAdModal } from './components/RewardAdModal';
import { TopBar } from './components/TopBar';
import { ADMOB_POLICY } from './config/admobConfig';
import { BlockBlastGame } from './games/BlockBlastGame';
import { FlowConnectGame } from './games/FlowConnectGame';
import { Merge2048Game } from './games/Merge2048Game';
import { MinesweeperGame } from './games/MinesweeperGame';
import { MiniSudokuGame } from './games/MiniSudokuGame';
import { WordGuessGame } from './games/WordGuessGame';
import { adMobService, type AdStatusSnapshot, type RewardedAdRequest } from './services/admob';
import { feedback } from './services/feedback';
import {
  notifyPortalGameplayStart,
  notifyPortalGameplayStop,
  notifyPortalHappyTime,
} from './services/webPortals';
import {
  getTodayKey,
  getYesterdayKey,
  loadProgress,
  saveProgress,
  type GameId,
  type PlayerProgress,
} from './services/storage';

const GAME_META: Record<
  GameId,
  {
    title: string;
    subtitle: string;
    desc: string;
    badge: string;
    accent: string;
    previewBg: string;
  }
> = {
  flow: {
    title: 'Color Flow',
    subtitle: 'Connect matching pipes',
    desc: 'Draw glowing paths to pair dots & fill every tile.',
    badge: 'Levels',
    accent: '#22d3ee',
    previewBg: 'linear-gradient(135deg, rgba(34,211,238,0.22), rgba(59,130,246,0.14))',
  },
  blockblast: {
    title: 'Block Blast',
    subtitle: '8x8 line clearer',
    desc: 'Drag blocks, blast lines & chain huge combos.',
    badge: 'Arcade',
    accent: '#fbbf24',
    previewBg: 'linear-gradient(135deg, rgba(251,191,36,0.24), rgba(249,115,22,0.14))',
  },
  merge2048: {
    title: '2048 Merge',
    subtitle: 'Swipe number puzzle',
    desc: 'Slide matching numbers to unlock the 2048 tile.',
    badge: 'Classic',
    accent: '#c084fc',
    previewBg: 'linear-gradient(135deg, rgba(168,85,247,0.25), rgba(99,102,241,0.15))',
  },
  sudoku: {
    title: 'Mini Sudoku',
    subtitle: '6x6 logic grid',
    desc: 'Quick brain-training puzzles across 3 tiers.',
    badge: 'Logic',
    accent: '#34d399',
    previewBg: 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(6,182,212,0.14))',
  },
  minesweeper: {
    title: 'Minesweeper',
    subtitle: 'Sweep & flag mines',
    desc: 'Uncover safe tiles and flag hidden bombs.',
    badge: 'Tactical',
    accent: '#fb7185',
    previewBg: 'linear-gradient(135deg, rgba(244,63,94,0.24), rgba(251,146,60,0.14))',
  },
  wordguess: {
    title: 'Word Guess',
    subtitle: '5-letter deduction',
    desc: 'Crack the hidden 5-letter word in 6 tries.',
    badge: 'Word',
    accent: '#60a5fa',
    previewBg: 'linear-gradient(135deg, rgba(59,130,246,0.24), rgba(16,185,129,0.14))',
  },
};

export const App: React.FC = () => {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [adStatus, setAdStatus] = useState<AdStatusSnapshot>(() => adMobService.getStatus());
  const [toast, setToast] = useState<string | null>(null);
  const [pendingWebAd, setPendingWebAd] = useState<RewardedAdRequest | null>(null);
  const webAdResolver = useRef<((rewarded: boolean) => void) | null>(null);
  const toastTimer = useRef<number | null>(null);

  const coinsRef = useRef(progress.coins);
  coinsRef.current = progress.coins;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    saveProgress(progress);
    feedback.configure(progress.soundEnabled, progress.hapticsEnabled);
  }, [progress]);

  useEffect(() => {
    const unsub = adMobService.subscribe(setAdStatus);
    adMobService.registerWebSimulator(
      (req) =>
        new Promise<boolean>((resolve) => {
          webAdResolver.current = resolve;
          setPendingWebAd(req);
        }),
    );
    adMobService.registerAdUnavailableHandler(notify);
    void adMobService.initialize();

    return () => {
      unsub();
      adMobService.registerWebSimulator(null);
      adMobService.registerAdUnavailableHandler(null);
    };
  }, [notify]);

  const earnCoins = useCallback((amount: number) => {
    setProgress((prev) => ({ ...prev, coins: prev.coins + amount }));
    feedback.sound('coin');
  }, []);

  const spendCoins = useCallback((amount: number): boolean => {
    if (coinsRef.current < amount) return false;
    coinsRef.current -= amount;
    setProgress((prev) => {
      if (prev.coins < amount) return prev;
      return { ...prev, coins: prev.coins - amount };
    });
    return true;
  }, []);

  const handleWatchAdForCoins = async () => {
    const rewarded = await adMobService.showRewardedAd({
      placement: 'topbar_coins',
      rewardLabel: `+${ADMOB_POLICY.rewardedCoinGrant} Coins`,
    });
    if (rewarded) {
      earnCoins(ADMOB_POLICY.rewardedCoinGrant);
      notify(`Earned +${ADMOB_POLICY.rewardedCoinGrant} Coins!`);
    }
  };

  const todayKey = getTodayKey();
  const dailyClaimed = progress.lastDailyClaim === todayKey;

  const claimDailyBonus = async (doubleWithAd: boolean) => {
    if (dailyClaimed) return;
    if (doubleWithAd) {
      const ok = await adMobService.showRewardedAd({
        placement: 'daily_double',
        rewardLabel: '2x Daily Bonus (+60 Coins)',
      });
      if (!ok) return;
    }

    const baseCoins = 30;
    const bonus = doubleWithAd ? baseCoins * 2 : baseCoins;
    const yesterday = getYesterdayKey();

    setProgress((prev) => ({
      ...prev,
      coins: prev.coins + bonus,
      lastDailyClaim: todayKey,
      dailyStreak: prev.lastDailyClaim === yesterday ? prev.dailyStreak + 1 : 1,
    }));
    feedback.sound('coin');
    notify(`Daily Bonus claimed: +${bonus} Coins!`);
  };

  const renderCardPreview = (id: GameId) => {
    switch (id) {
      case 'flow':
        return (
          <div className="mini-art-grid-3">
            <span className="mini-art-cell" style={{ background: '#ef4444', borderRadius: '50%' }} />
            <span className="mini-art-cell" style={{ background: 'rgba(239,68,68,0.45)' }} />
            <span className="mini-art-cell" style={{ background: '#ef4444', borderRadius: '50%' }} />
            <span className="mini-art-cell" style={{ background: '#3b82f6', borderRadius: '50%' }} />
            <span className="mini-art-cell" style={{ background: 'rgba(59,130,246,0.45)' }} />
            <span className="mini-art-cell" style={{ background: '#10b981', borderRadius: '50%' }} />
            <span className="mini-art-cell" style={{ background: 'rgba(16,185,129,0.2)' }} />
            <span className="mini-art-cell" style={{ background: '#3b82f6', borderRadius: '50%' }} />
            <span className="mini-art-cell" style={{ background: 'rgba(16,185,129,0.45)' }} />
          </div>
        );
      case 'blockblast':
        return (
          <div className="mini-art-grid-3">
            <span className="mini-art-cell" style={{ background: '#f59e0b' }} />
            <span className="mini-art-cell" style={{ background: '#f59e0b' }} />
            <span className="mini-art-cell" style={{ background: 'rgba(255,255,255,0.08)' }} />
            <span className="mini-art-cell" style={{ background: '#22d3ee' }} />
            <span className="mini-art-cell" style={{ background: '#f59e0b' }} />
            <span className="mini-art-cell" style={{ background: '#ec4899' }} />
            <span className="mini-art-cell" style={{ background: '#22d3ee' }} />
            <span className="mini-art-cell" style={{ background: '#22d3ee' }} />
            <span className="mini-art-cell" style={{ background: '#ec4899' }} />
          </div>
        );
      case 'merge2048':
        return (
          <div className="mini-art-2048">
            <span style={{ background: '#ea580c', color: '#fff' }}>8</span>
            <span style={{ background: '#0891b2', color: '#fff' }}>16</span>
            <span style={{ background: '#4f46e5', color: '#fff' }}>64</span>
            <span style={{ background: '#10b981', color: '#022c22' }}>2K</span>
          </div>
        );
      case 'sudoku':
        return (
          <div className="mini-art-2048">
            <span style={{ background: '#1e293b', color: '#e2e8f0' }}>4</span>
            <span style={{ background: '#1e293b', color: '#38bdf8' }}>1</span>
            <span style={{ background: '#1e293b', color: '#34d399' }}>6</span>
            <span style={{ background: '#1e293b', color: '#e2e8f0' }}>2</span>
          </div>
        );
      case 'minesweeper':
        return (
          <div className="mini-art-2048">
            <span style={{ background: '#1e293b', color: '#38bdf8' }}>1</span>
            <span style={{ background: '#3b2e4a', color: '#fb7185' }}>🚩</span>
            <span style={{ background: '#1e293b', color: '#34d399' }}>2</span>
            <span style={{ background: '#3b1c2a', color: '#fff' }}>💣</span>
          </div>
        );
      case 'wordguess':
        return (
          <div className="mini-art-2048">
            <span style={{ background: '#10b981', color: '#022c22' }}>P</span>
            <span style={{ background: '#f59e0b', color: '#1c1002' }}>L</span>
            <span style={{ background: '#334155', color: '#cbd5e1' }}>A</span>
            <span style={{ background: '#10b981', color: '#022c22' }}>Y</span>
          </div>
        );
    }
  };

  const currentMeta = activeGame ? GAME_META[activeGame] : null;

  return (
    <div className={`app-shell ${adStatus.isNative ? 'has-banner' : ''}`}>
      <TopBar
        title={currentMeta ? currentMeta.title : 'Puzzle Arcade'}
        subtitle={currentMeta ? currentMeta.subtitle : '6 Games • Offline Ready'}
        coins={progress.coins}
        soundEnabled={progress.soundEnabled}
        showBack={activeGame !== null}
        onBack={() => {
          setActiveGame(null);
          notifyPortalGameplayStop();
          feedback.sound('tap');
        }}
        onToggleSound={() =>
          setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
        onWatchAdForCoins={handleWatchAdForCoins}
      />

      {toast && <div className="toast-banner">{toast}</div>}

      <main className="main-content">
        {activeGame === null ? (
          <>
            <section className="hero-daily-card">
              <div>
                <span className="hero-eyebrow">
                  <Flame size={12} />
                  {progress.dailyStreak > 0 ? `${progress.dailyStreak} Day Streak` : 'Daily Chest'}
                </span>
                <h2>
                  <Gift size={17} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                  {dailyClaimed ? 'Bonus Claimed!' : 'Daily Coin Bonus'}
                </h2>
                <p>
                  {dailyClaimed
                    ? 'Come back tomorrow to grow your streak.'
                    : 'Grab +30 free Coins or double it to +60 with an ad.'}
                </p>
              </div>
              {!dailyClaimed ? (
                <div className="daily-actions">
                  <button
                    className="btn-primary"
                    style={{ padding: '8px 12px' }}
                    onClick={() => void claimDailyBonus(false)}
                  >
                    +30
                  </button>
                  <button
                    className="btn-reward"
                    style={{ padding: '7px 10px', fontSize: '0.76rem' }}
                    onClick={() => void claimDailyBonus(true)}
                  >
                    <Tv size={13} /> 2x (+60)
                  </button>
                </div>
              ) : (
                <span className="status-pill live">Claimed</span>
              )}
            </section>

            <section className="stats-strip">
              <div className="stat-chip">
                <div className="stat-value">{progress.flowUnlockedLevel}</div>
                <div className="stat-label">Flow Level</div>
              </div>
              <div className="stat-chip">
                <div className="stat-value">{progress.blockBlastBest}</div>
                <div className="stat-label">Blast Best</div>
              </div>
              <div className="stat-chip">
                <div className="stat-value">{progress.totalSolved}</div>
                <div className="stat-label">Puzzles Won</div>
              </div>
            </section>

            <div className="section-heading">
              <h2>Choose a Game</h2>
              <span>6 Modes</span>
            </div>

            <section className="games-grid">
              {(Object.keys(GAME_META) as GameId[]).map((id) => {
                const meta = GAME_META[id];
                const statText =
                  id === 'flow'
                    ? `Lv. ${progress.flowUnlockedLevel}`
                    : id === 'blockblast'
                      ? `Best ${progress.blockBlastBest}`
                      : id === 'merge2048'
                        ? `Best ${progress.merge2048Best}`
                        : id === 'sudoku'
                          ? `Wins ${progress.sudokuWins}`
                          : id === 'minesweeper'
                            ? `Wins ${progress.minesweeperWins}`
                            : `Wins ${progress.wordWins}`;

                return (
                  <button
                    key={id}
                    className="game-card"
                    onClick={() => {
                      setActiveGame(id);
                      notifyPortalGameplayStart();
                      feedback.sound('tap');
                    }}
                  >
                    <div className="game-card-top">
                      <div className="game-preview-box" style={{ background: meta.previewBg }}>
                        {renderCardPreview(id)}
                      </div>
                      <span
                        className="game-badge"
                        style={{
                          color: meta.accent,
                          background: 'rgba(255,255,255,0.06)',
                        }}
                      >
                        {meta.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="game-card-title">{meta.title}</h3>
                      <p className="game-card-desc">{meta.desc}</p>
                    </div>

                    <div className="game-card-footer">
                      <span className="game-stat-text">{statText}</span>
                      <span className="play-chip" style={{ background: meta.accent }}>
                        Play
                      </span>
                    </div>
                  </button>
                );
              })}
            </section>

            <footer className="hub-footer-strip">
              <span>
                AdMob: {adStatus.isNative ? 'Native SDK' : 'Web Preview'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`status-pill ${adStatus.testingMode ? 'test' : 'live'}`}>
                  {adStatus.testingMode ? 'TEST ADS' : 'LIVE ADS'}
                </span>
                {adStatus.isNative && (
                  <button
                    className="btn-secondary"
                    style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                    onClick={() => void adMobService.openPrivacyOptions()}
                  >
                    <Shield size={12} /> Privacy
                  </button>
                )}
              </div>
            </footer>
          </>
        ) : activeGame === 'flow' ? (
          <FlowConnectGame
            coins={progress.coins}
            unlockedLevel={progress.flowUnlockedLevel}
            onSpendCoins={spendCoins}
            onWinLevel={(lvl, reward) => {
              notifyPortalHappyTime();
              setProgress((prev) => ({
                ...prev,
                coins: prev.coins + reward,
                flowUnlockedLevel: Math.max(prev.flowUnlockedLevel, lvl + 1),
                totalSolved: prev.totalSolved + 1,
              }));
            }}
            onNotify={notify}
          />
        ) : activeGame === 'blockblast' ? (
          <BlockBlastGame
            coins={progress.coins}
            bestScore={progress.blockBlastBest}
            onSpendCoins={spendCoins}
            onUpdateBest={(score) =>
              setProgress((prev) => ({
                ...prev,
                blockBlastBest: Math.max(prev.blockBlastBest, score),
              }))
            }
            onEarnCoins={earnCoins}
            onNotify={notify}
          />
        ) : activeGame === 'merge2048' ? (
          <Merge2048Game
            coins={progress.coins}
            bestScore={progress.merge2048Best}
            onSpendCoins={spendCoins}
            onUpdateStats={(score, maxTile) =>
              setProgress((prev) => ({
                ...prev,
                merge2048Best: Math.max(prev.merge2048Best, score),
                merge2048MaxTile: Math.max(prev.merge2048MaxTile, maxTile),
              }))
            }
            onEarnCoins={earnCoins}
            onNotify={notify}
          />
        ) : activeGame === 'sudoku' ? (
          <MiniSudokuGame
            coins={progress.coins}
            wins={progress.sudokuWins}
            onSpendCoins={spendCoins}
            onWin={(reward) => {
              setProgress((prev) => ({
                ...prev,
                coins: prev.coins + reward,
                sudokuWins: prev.sudokuWins + 1,
                totalSolved: prev.totalSolved + 1,
              }));
            }}
            onNotify={notify}
          />
        ) : activeGame === 'minesweeper' ? (
          <MinesweeperGame
            coins={progress.coins}
            wins={progress.minesweeperWins}
            onSpendCoins={spendCoins}
            onWin={(reward) => {
              setProgress((prev) => ({
                ...prev,
                coins: prev.coins + reward,
                minesweeperWins: prev.minesweeperWins + 1,
                totalSolved: prev.totalSolved + 1,
              }));
            }}
            onNotify={notify}
          />
        ) : (
          <WordGuessGame
            coins={progress.coins}
            wins={progress.wordWins}
            onSpendCoins={spendCoins}
            onWin={(reward) => {
              setProgress((prev) => ({
                ...prev,
                coins: prev.coins + reward,
                wordWins: prev.wordWins + 1,
                totalSolved: prev.totalSolved + 1,
              }));
            }}
            onNotify={notify}
          />
        )}
      </main>

      {adStatus.isNative && (
        <footer className="banner-slot">Google AdMob Adaptive Banner Active</footer>
      )}

      <RewardAdModal
        request={pendingWebAd}
        onComplete={(rewarded) => {
          setPendingWebAd(null);
          const resolver = webAdResolver.current;
          webAdResolver.current = null;
          if (resolver) resolver(rewarded);
        }}
      />
    </div>
  );
};

export default App;
