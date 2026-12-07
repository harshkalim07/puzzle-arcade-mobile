import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  MaxAdContentRating,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import { ADMOB_POLICY, getAdUnitIds } from '../config/admobConfig';
import {
  detectWebPortal,
  getLastPortalAdError,
  initWebPortalSDK,
  requestPortalInterstitial,
  requestPortalRewardedAd,
  type WebPortalKind,
} from './webPortals';

export interface RewardedAdRequest {
  placement: string;
  rewardLabel: string;
}

export interface AdStatusSnapshot {
  isNative: boolean;
  portal: WebPortalKind;
  initialized: boolean;
  testingMode: boolean;
  bannerVisible: boolean;
  rewardedReady: boolean;
  interstitialReady: boolean;
  consentStatus: string;
  lastEvent: string;
}

type WebSimulatorHandler = (req: RewardedAdRequest) => Promise<boolean>;

class AdMobManager {
  private initialized = false;
  private portal: WebPortalKind = 'none';
  private bannerVisible = false;
  private rewardedReady = false;
  private interstitialReady = false;
  private consentStatus = 'NOT_CHECKED';
  private lastEvent = 'Idle';
  private lastInterstitialTimestamp = 0;
  private completedRoundsSinceAd = 0;
  private webSimulatorHandler: WebSimulatorHandler | null = null;
  private onAdUnavailableHandler: ((msg: string) => void) | null = null;
  private statusListeners = new Set<(status: AdStatusSnapshot) => void>();

  public isNativePlatform(): boolean {
    return Capacitor.isNativePlatform();
  }

  public registerWebSimulator(handler: WebSimulatorHandler | null): void {
    this.webSimulatorHandler = handler;
  }

  public registerAdUnavailableHandler(handler: ((msg: string) => void) | null): void {
    this.onAdUnavailableHandler = handler;
  }

  public subscribe(listener: (status: AdStatusSnapshot) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public getStatus(): AdStatusSnapshot {
    return {
      isNative: this.isNativePlatform(),
      portal: this.portal,
      initialized: this.initialized,
      testingMode: getAdUnitIds().testing,
      bannerVisible: this.bannerVisible,
      rewardedReady: this.rewardedReady,
      interstitialReady: this.interstitialReady,
      consentStatus: this.consentStatus,
      lastEvent: this.lastEvent,
    };
  }

  private emitStatus(lastEvent?: string): void {
    if (lastEvent) {
      this.lastEvent = lastEvent;
    }
    const snapshot = this.getStatus();
    this.statusListeners.forEach((fn) => fn(snapshot));
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;

    const units = getAdUnitIds();
    if (!this.isNativePlatform()) {
      this.portal = await initWebPortalSDK();
      this.initialized = true;
      this.rewardedReady = true;
      this.interstitialReady = true;
      this.consentStatus = this.portal !== 'none' ? `PORTAL_${this.portal.toUpperCase()}` : 'WEB_PREVIEW';
      this.emitStatus(
        this.portal !== 'none'
          ? `Portal SDK active (${this.portal})`
          : 'Web preview mode (native AdMob activates on Android/iOS)',
      );
      return;
    }

    try {
      await AdMob.initialize({
        initializeForTesting: units.testing,
        maxAdContentRating: MaxAdContentRating.General,
      });

      await this.handleUserConsent();
      this.attachEventListeners();

      this.initialized = true;
      this.emitStatus('AdMob SDK initialized');

      await Promise.allSettled([
        this.showBanner(),
        this.preloadRewarded(),
        this.preloadInterstitial(),
      ]);
    } catch (err) {
      this.emitStatus(`AdMob init failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async handleUserConsent(): Promise<void> {
    try {
      const info = await AdMob.requestConsentInfo();
      this.consentStatus = info.status;
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        const updated = await AdMob.showConsentForm();
        this.consentStatus = updated.status;
      }
    } catch {
      this.consentStatus = 'CONSENT_SKIPPED';
    }
  }

  public async openPrivacyOptions(): Promise<void> {
    if (!this.isNativePlatform()) return;
    try {
      await AdMob.showPrivacyOptionsForm();
      this.emitStatus('Privacy options updated');
    } catch {
      // No privacy form required in current region
    }
  }

  private attachEventListeners(): void {
    void AdMob.addListener(RewardAdPluginEvents.Loaded, () => {
      this.rewardedReady = true;
      this.emitStatus('Rewarded ad ready');
    });

    void AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (err) => {
      this.rewardedReady = false;
      this.emitStatus(`Rewarded load failed (${err.code})`);
    });

    void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
      this.rewardedReady = false;
      this.emitStatus('Rewarded ad dismissed');
      void this.preloadRewarded();
    });

    void AdMob.addListener(InterstitialAdPluginEvents.Loaded, () => {
      this.interstitialReady = true;
      this.emitStatus('Interstitial ad ready');
    });

    void AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, (err) => {
      this.interstitialReady = false;
      this.emitStatus(`Interstitial load failed (${err.code})`);
    });

    void AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
      this.interstitialReady = false;
      this.emitStatus('Interstitial ad dismissed');
      void this.preloadInterstitial();
    });
  }

  public async showBanner(): Promise<void> {
    if (!this.isNativePlatform()) {
      this.bannerVisible = true;
      this.emitStatus('Banner slot active (web preview)');
      return;
    }

    const units = getAdUnitIds();
    try {
      await AdMob.showBanner({
        adId: units.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: units.testing,
      });
      this.bannerVisible = true;
      this.emitStatus('Banner displayed');
    } catch (err) {
      this.emitStatus(`Banner error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async hideBanner(): Promise<void> {
    this.bannerVisible = false;
    if (!this.isNativePlatform()) {
      this.emitStatus('Banner hidden');
      return;
    }
    try {
      await AdMob.hideBanner();
      this.emitStatus('Banner hidden');
    } catch {
      // Ignore if banner was not shown
    }
  }

  public async preloadRewarded(): Promise<void> {
    if (!this.isNativePlatform()) {
      this.rewardedReady = true;
      return;
    }
    const units = getAdUnitIds();
    try {
      await AdMob.prepareRewardVideoAd({
        adId: units.rewarded,
        isTesting: units.testing,
      });
      this.rewardedReady = true;
    } catch {
      this.rewardedReady = false;
    }
  }

  public async preloadInterstitial(): Promise<void> {
    if (!this.isNativePlatform()) {
      this.interstitialReady = true;
      return;
    }
    const units = getAdUnitIds();
    try {
      await AdMob.prepareInterstitial({
        adId: units.interstitial,
        isTesting: units.testing,
      });
      this.interstitialReady = true;
    } catch {
      this.interstitialReady = false;
    }
  }

  /**
   * Triggers a real Rewarded Video Ad on mobile, or opens the in-app web
   * simulator modal when previewing in a desktop/mobile browser.
   */
  public async showRewardedAd(req: RewardedAdRequest): Promise<boolean> {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!this.isNativePlatform()) {
      const portalResult = await requestPortalRewardedAd();
      if (portalResult !== null) {
        const errCode = getLastPortalAdError();
        this.emitStatus(
          portalResult
            ? `Portal rewarded (${req.placement})`
            : `Ad unavailable (${errCode || 'skipped'})`,
        );
        if (!portalResult && this.onAdUnavailableHandler) {
          this.onAdUnavailableHandler(
            errCode === 'adsDisabled'
              ? 'Ads are disabled in Basic Launch — use your Coins!'
              : 'Ad unavailable right now — try again or use Coins!',
          );
        }
        return portalResult;
      }

      if (this.webSimulatorHandler) {
        const rewarded = await this.webSimulatorHandler(req);
        this.emitStatus(
          rewarded
            ? `Web preview reward granted (${req.placement})`
            : `Web preview ad skipped (${req.placement})`,
        );
        return rewarded;
      }
      return false;
    }

    try {
      if (!this.rewardedReady) {
        await this.preloadRewarded();
      }
      const reward = await AdMob.showRewardVideoAd();
      this.rewardedReady = false;
      void this.preloadRewarded();
      const granted = Boolean(reward && reward.amount >= 0);
      this.emitStatus(granted ? `Rewarded (${req.placement})` : 'Reward closed without grant');
      return granted;
    } catch (err) {
      this.rewardedReady = false;
      void this.preloadRewarded();
      this.emitStatus(`Rewarded failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /**
   * Records a completed round/level and shows an Interstitial Ad when both
   * round-count and cooldown thresholds are satisfied.
   */
  public async trackRoundAndMaybeShowInterstitial(): Promise<boolean> {
    this.completedRoundsSinceAd += 1;
    const now = Date.now();
    const elapsedSeconds = (now - this.lastInterstitialTimestamp) / 1000;

    if (
      this.completedRoundsSinceAd < ADMOB_POLICY.roundsBetweenInterstitials ||
      elapsedSeconds < ADMOB_POLICY.interstitialCooldownSeconds
    ) {
      return false;
    }

    this.completedRoundsSinceAd = 0;
    this.lastInterstitialTimestamp = now;

    if (!this.isNativePlatform()) {
      const shown = await requestPortalInterstitial();
      this.emitStatus(
        shown
          ? `Portal interstitial shown (${detectWebPortal()})`
          : 'Interstitial cooldown triggered (native/portal)',
      );
      return shown;
    }

    try {
      if (!this.interstitialReady) {
        await this.preloadInterstitial();
      }
      await AdMob.showInterstitial();
      this.interstitialReady = false;
      void this.preloadInterstitial();
      this.emitStatus('Interstitial shown');
      return true;
    } catch {
      this.interstitialReady = false;
      void this.preloadInterstitial();
      return false;
    }
  }
}

export const adMobService = new AdMobManager();
