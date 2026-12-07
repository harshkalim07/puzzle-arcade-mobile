import { Capacitor } from '@capacitor/core';

/**
 * Official Google AdMob Test Ad Unit IDs.
 * Used automatically whenever VITE_ADMOB_TESTING !== "false".
 */
export const GOOGLE_TEST_AD_UNITS = {
  android: {
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
  },
} as const;

/**
 * Real Google AdMob Ad Unit IDs for Puzzle Arcade Hub (Android).
 */
export const PRODUCTION_ANDROID_AD_UNITS = {
  banner: 'ca-app-pub-7109249094178324/9485018364',
  interstitial: 'ca-app-pub-7109249094178324/7321889455',
  rewarded: 'ca-app-pub-7109249094178324/5354201662',
} as const;

export const ADMOB_POLICY = {
  /** Minimum seconds between automatic interstitial ads */
  interstitialCooldownSeconds: 90,
  /** Show interstitial only after at least this many rounds/levels */
  roundsBetweenInterstitials: 3,
  /** Coins granted when watching a rewarded ad from the hub */
  rewardedCoinGrant: 50,
} as const;

export function isAdMobTestingMode(): boolean {
  return import.meta.env.VITE_ADMOB_TESTING !== 'false';
}

export function getAdUnitIds(): {
  banner: string;
  interstitial: string;
  rewarded: string;
  testing: boolean;
} {
  const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  const testing = isAdMobTestingMode();

  if (testing) {
    return {
      ...GOOGLE_TEST_AD_UNITS[platform],
      testing: true,
    };
  }

  if (platform === 'ios') {
    return {
      banner: import.meta.env.VITE_ADMOB_IOS_BANNER_ID || GOOGLE_TEST_AD_UNITS.ios.banner,
      interstitial:
        import.meta.env.VITE_ADMOB_IOS_INTERSTITIAL_ID || GOOGLE_TEST_AD_UNITS.ios.interstitial,
      rewarded: import.meta.env.VITE_ADMOB_IOS_REWARDED_ID || GOOGLE_TEST_AD_UNITS.ios.rewarded,
      testing: false,
    };
  }

  return {
    banner: import.meta.env.VITE_ADMOB_ANDROID_BANNER_ID || PRODUCTION_ANDROID_AD_UNITS.banner,
    interstitial:
      import.meta.env.VITE_ADMOB_ANDROID_INTERSTITIAL_ID ||
      PRODUCTION_ANDROID_AD_UNITS.interstitial,
    rewarded:
      import.meta.env.VITE_ADMOB_ANDROID_REWARDED_ID || PRODUCTION_ANDROID_AD_UNITS.rewarded,
    testing: false,
  };
}
