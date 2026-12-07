# Zero-Cost (\$0) Launch Guide

You can publish and monetize **Puzzle Arcade Hub** without paying the \$25 Google Play Console fee upfront.

---

## 1. Free Live Web Link + Privacy Policy URL (GitHub Pages)
1. Open your GitHub repo **Settings -> Pages**.
2. Under **Build and deployment -> Source**, select **GitHub Actions**.
3. Re-run (or push to) `main`. Once **Deploy Web Demo & Portal Bundles** finishes:
   - Playable Game URL: `https://harshkalim07.github.io/puzzle-arcade-mobile/`
   - Live Privacy Policy URL: `https://harshkalim07.github.io/puzzle-arcade-mobile/privacy-policy.html`

Use that Privacy Policy URL when submitting to Amazon Appstore and Google AdMob!

---

## 2. Free Web Game Portals (Traffic Provided for You)
Every push to `main` builds ready-to-upload portal bundles in the **Actions** tab under **Deploy Web Demo & Portal Bundles**:

### A. CrazyGames (Revenue Share, \$0 fee)
1. Download the **`crazygames-web-bundle`** artifact (includes CrazyGames SDK v3 wired into Rewarded Hints/Revives & Interstitials).
2. Create a developer account at https://developer.crazygames.com/ and upload the `.zip`.

### B. Poki (Revenue Share, \$0 fee)
1. Download the **`poki-web-bundle`** artifact (includes Poki SDK v2 wired into `rewardedBreak()` & `commercialBreak()`).
2. Submit your game at https://developers.poki.com/.

### C. itch.io (Free HTML5 + Android APK Hosting)
1. Download **`itch-io-web-bundle`** (for playable browser embed) and **`puzzle-arcade-debug-apk`** (for Android download).
2. Create a free creator page at https://itch.io/game/new and enable donations / Pay What You Want.

---

## 3. Free Android Store: Amazon Appstore (\$0 Developer Fee)
1. Sign up free at https://developer.amazon.com/apps-and-games.
2. Create your free **Google AdMob** account & 3 Ad Units (see `ADMOB_SETUP.md`) and set your GitHub Secrets (`ADMOB_ANDROID_APP_ID`, `VITE_ADMOB_*`, `VITE_ADMOB_TESTING=false`) plus release keystore secrets (`ANDROID_KEYSTORE_*`).
3. Download **`puzzle-arcade-release-aab`** (or signed APK) from GitHub Actions and submit it to Amazon Appstore using your GitHub Pages Privacy Policy URL.
4. Once live on Amazon Appstore, link the store listing inside your **Google AdMob** dashboard.
