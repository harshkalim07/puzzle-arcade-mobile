import { feedback } from './feedback';

export type WebPortalKind = 'none' | 'crazygames' | 'poki';

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks?: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (err: unknown) => void;
      },
    ) => void;
  };
}

interface PokiSDKGlobal {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDK };
    PokiSDK?: PokiSDKGlobal;
  }
}

export function detectWebPortal(): WebPortalKind {
  if (typeof window === 'undefined') return 'none';
  if (window.CrazyGames?.SDK) return 'crazygames';
  if (window.PokiSDK) return 'poki';
  const envPortal = import.meta.env.VITE_WEB_PORTAL;
  if (envPortal === 'crazygames' || envPortal === 'poki') return envPortal;
  return 'none';
}

export async function initWebPortalSDK(): Promise<WebPortalKind> {
  const kind = detectWebPortal();
  try {
    if (kind === 'crazygames' && window.CrazyGames?.SDK?.init) {
      await window.CrazyGames.SDK.init();
    } else if (kind === 'poki' && window.PokiSDK?.init) {
      await window.PokiSDK.init();
      window.PokiSDK.gameLoadingFinished?.();
    }
  } catch {
    // Portal SDK not active or blocked locally
  }
  return kind;
}

export function notifyPortalGameplayStart(): void {
  if (typeof window === 'undefined') return;
  try {
    window.CrazyGames?.SDK?.game?.gameplayStart?.();
    window.PokiSDK?.gameplayStart?.();
  } catch {
    // Ignore outside portals
  }
}

export function notifyPortalGameplayStop(): void {
  if (typeof window === 'undefined') return;
  try {
    window.CrazyGames?.SDK?.game?.gameplayStop?.();
    window.PokiSDK?.gameplayStop?.();
  } catch {
    // Ignore outside portals
  }
}

export async function requestPortalRewardedAd(): Promise<boolean | null> {
  if (typeof window === 'undefined') return null;

  if (window.CrazyGames?.SDK?.ad?.requestAd) {
    const requestAd = window.CrazyGames.SDK.ad.requestAd;
    return new Promise<boolean>((resolve) => {
      requestAd('rewarded', {
        adStarted: () => feedback.setAdMuted(true),
        adFinished: () => {
          feedback.setAdMuted(false);
          resolve(true);
        },
        adError: () => {
          feedback.setAdMuted(false);
          resolve(false);
        },
      });
    });
  }

  if (window.PokiSDK?.rewardedBreak) {
    try {
      feedback.setAdMuted(true);
      const ok = await window.PokiSDK.rewardedBreak();
      feedback.setAdMuted(false);
      return ok;
    } catch {
      feedback.setAdMuted(false);
      return false;
    }
  }

  return null;
}

export async function requestPortalInterstitial(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (window.CrazyGames?.SDK?.ad?.requestAd) {
    const requestAd = window.CrazyGames.SDK.ad.requestAd;
    return new Promise<boolean>((resolve) => {
      requestAd('midgame', {
        adStarted: () => feedback.setAdMuted(true),
        adFinished: () => {
          feedback.setAdMuted(false);
          resolve(true);
        },
        adError: () => {
          feedback.setAdMuted(false);
          resolve(false);
        },
      });
    });
  }

  if (window.PokiSDK?.commercialBreak) {
    try {
      feedback.setAdMuted(true);
      await window.PokiSDK.commercialBreak();
      feedback.setAdMuted(false);
      return true;
    } catch {
      feedback.setAdMuted(false);
      return false;
    }
  }

  return false;
}

export function notifyPortalHappyTime(): void {
  if (typeof window === 'undefined') return;
  try {
    window.CrazyGames?.SDK?.game?.happytime?.();
  } catch {
    // Ignore outside CrazyGames
  }
}
