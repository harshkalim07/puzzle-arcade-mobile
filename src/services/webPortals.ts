import { feedback } from './feedback';

export type WebPortalKind = 'none' | 'crazygames' | 'poki';

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  environment?: string;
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
    ) => Promise<void> | void;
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

let initPromise: Promise<WebPortalKind> | null = null;
let lastPortalAdError: string | null = null;

export function getLastPortalAdError(): string | null {
  return lastPortalAdError;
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
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const kind = detectWebPortal();
    try {
      if (kind === 'crazygames' && window.CrazyGames?.SDK?.init) {
        await window.CrazyGames.SDK.init();
      } else if (kind === 'poki' && window.PokiSDK?.init) {
        await window.PokiSDK.init();
        window.PokiSDK.gameLoadingFinished?.();
      }
    } catch {
      // Portal SDK not active or disabled in preview
    }
    return kind;
  })();

  return initPromise;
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
  lastPortalAdError = null;
  await initWebPortalSDK();

  if (window.CrazyGames?.SDK?.ad?.requestAd) {
    const requestAd = window.CrazyGames.SDK.ad.requestAd;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean, errMsg?: string) => {
        if (settled) return;
        settled = true;
        feedback.setAdMuted(false);
        if (errMsg) lastPortalAdError = errMsg;
        resolve(ok);
      };

      try {
        const maybePromise = requestAd('rewarded', {
          adStarted: () => feedback.setAdMuted(true),
          adFinished: () => finish(true),
          adError: (err) => {
            const msg =
              err && typeof err === 'object' && 'code' in err
                ? String((err as { code?: unknown }).code)
                : 'adUnavailable';
            finish(false, msg);
          },
        });
        if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
          (maybePromise as Promise<void>).catch((err) => {
            finish(false, err instanceof Error ? err.message : 'adError');
          });
        }
      } catch (err) {
        finish(false, err instanceof Error ? err.message : 'adError');
      }
    });
  }

  if (window.PokiSDK?.rewardedBreak) {
    try {
      feedback.setAdMuted(true);
      const ok = await window.PokiSDK.rewardedBreak();
      feedback.setAdMuted(false);
      if (!ok) lastPortalAdError = 'adSkipped';
      return ok;
    } catch {
      feedback.setAdMuted(false);
      lastPortalAdError = 'adError';
      return false;
    }
  }

  return null;
}

export async function requestPortalInterstitial(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  await initWebPortalSDK();

  if (window.CrazyGames?.SDK?.ad?.requestAd) {
    const requestAd = window.CrazyGames.SDK.ad.requestAd;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        feedback.setAdMuted(false);
        resolve(ok);
      };

      try {
        const maybePromise = requestAd('midgame', {
          adStarted: () => feedback.setAdMuted(true),
          adFinished: () => finish(true),
          adError: () => finish(false),
        });
        if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
          (maybePromise as Promise<void>).catch(() => finish(false));
        }
      } catch {
        finish(false);
      }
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
