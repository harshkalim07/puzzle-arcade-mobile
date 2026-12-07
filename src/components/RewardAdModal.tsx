import React, { useEffect, useState } from 'react';
import { PlayCircle, ShieldCheck, X } from 'lucide-react';
import type { RewardedAdRequest } from '../services/admob';

interface RewardAdModalProps {
  request: RewardedAdRequest | null;
  onComplete: (rewarded: boolean) => void;
}

export const RewardAdModal: React.FC<RewardAdModalProps> = ({ request, onComplete }) => {
  const [secondsLeft, setSecondsLeft] = useState(3);

  useEffect(() => {
    if (!request) return;
    setSecondsLeft(3);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [request]);

  if (!request) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Rewarded Ad Preview">
      <div className="ad-sim-card">
        <div className="ad-sim-header">
          <span className="ad-badge">
            <ShieldCheck size={14} /> AdMob Rewarded Preview
          </span>
          <button
            className="icon-btn"
            onClick={() => onComplete(false)}
            title="Close ad early (no reward)"
          >
            <X size={18} />
          </button>
        </div>

        <div className="ad-sim-body">
          <div className="ad-sim-visual">
            <PlayCircle size={48} className="pulse-icon" />
            <p className="ad-sim-title">Google AdMob Video Slot</p>
            <p className="ad-sim-sub">
              On Android/iOS, this triggers <code>AdMob.showRewardVideoAd()</code>.
            </p>
            <div className="ad-sim-reward-pill">Reward: {request.rewardLabel}</div>
          </div>
        </div>

        <div className="ad-sim-footer">
          {secondsLeft > 0 ? (
            <button className="btn-secondary full-width" disabled>
              Reward unlocks in {secondsLeft}s...
            </button>
          ) : (
            <button className="btn-primary full-width" onClick={() => onComplete(true)}>
              Claim {request.rewardLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
