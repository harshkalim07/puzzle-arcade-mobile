import React from 'react';
import { ArrowLeft, Coins, Gamepad2, Plus, Volume2, VolumeX } from 'lucide-react';

interface TopBarProps {
  title: string;
  subtitle?: string;
  coins: number;
  soundEnabled: boolean;
  showBack?: boolean;
  onBack?: () => void;
  onToggleSound: () => void;
  onWatchAdForCoins: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  subtitle,
  coins,
  soundEnabled,
  showBack = false,
  onBack,
  onToggleSound,
  onWatchAdForCoins,
}) => {
  return (
    <header className="top-bar">
      <div className="top-bar-left">
        {showBack && onBack ? (
          <button className="icon-btn" onClick={onBack} aria-label="Back to hub">
            <ArrowLeft size={20} />
          </button>
        ) : (
          <div className="brand-mark" aria-hidden="true">
            <Gamepad2 size={20} />
          </div>
        )}
        <div>
          <h1 className="top-title">{title}</h1>
          {subtitle ? <p className="top-subtitle">{subtitle}</p> : null}
        </div>
      </div>

      <div className="top-bar-right">
        <button
          className="coin-pill"
          onClick={onWatchAdForCoins}
          title="Watch Ad for +50 Coins"
        >
          <Coins size={16} className="coin-icon" />
          <span>{coins}</span>
          <span className="coin-plus">
            <Plus size={12} strokeWidth={3} />
          </span>
        </button>

        <button
          className="icon-btn"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
        >
          {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </div>
    </header>
  );
};
