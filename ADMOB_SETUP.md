# Google AdMob & Android Release Setup

This app already includes **`@capacitor-community/admob`** wired with Banner, Interstitial, Rewarded Video, and UMP GDPR Consent.

By default, `VITE_ADMOB_TESTING=true` so every ad uses **Google's official Test Ad Unit IDs**. Never run real AdMob ads while developing or testing on your own devices.

---

## 1. Create Your Google AdMob Account & Ad Units

1. Sign in at https://admob.google.com/
2. Go to **Apps -> Add app** (Android / iOS) and copy your **App ID** (looks like `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`).
3. Inside your app in AdMob, create 3 Ad Units and copy their **Ad Unit IDs** (`ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ`):
   - **Banner** (Adaptive Banner at bottom)
   - **Interstitial** (Shown between every 3rd level/round with a 90s cooldown)
   - **Rewarded** (Grants Coins, Hints, Undos, and Block Blast Revives)
4. (Recommended for EU/UK users) In AdMob Console -> **Privacy & messaging**, create a **GDPR** consent message. The app already calls `AdMob.requestConsentInfo()` and `AdMob.showConsentForm()`.

---

## 2. Configure Your Real IDs

### A. Android Manifest App ID
Open `android/app/src/main/AndroidManifest.xml` and replace the test `APPLICATION_ID` value with your real AdMob **App ID**:

```xml
<meta-data
    android:name="com.google.android.gms.ads.APPLICATION_ID"
    android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY" />
```

### B. Ad Unit IDs (`.env`)
Copy `.env.example` to `.env` and fill in your production IDs:

```env
VITE_ADMOB_TESTING=false

VITE_ADMOB_ANDROID_BANNER_ID=ca-app-pub-XXXXXXXXXXXXXXXX/1111111111
VITE_ADMOB_ANDROID_INTERSTITIAL_ID=ca-app-pub-XXXXXXXXXXXXXXXX/2222222222
VITE_ADMOB_ANDROID_REWARDED_ID=ca-app-pub-XXXXXXXXXXXXXXXX/3333333333
```

---

## 3. Build & Publish to Google Play

### Option A: Cloud Build via GitHub Actions (No Android Studio Needed)
A ready-to-run workflow is already included at `.github/workflows/android-build.yml`.
1. Push this project to a GitHub repository (`main` branch).
2. For production ads, in your GitHub repo go to **Settings -> Secrets and variables -> Actions**:
   - **Variables:** set `VITE_ADMOB_TESTING` to `false`
   - **Secrets (AdMob):** set `ADMOB_ANDROID_APP_ID`, `VITE_ADMOB_ANDROID_BANNER_ID`, `VITE_ADMOB_ANDROID_INTERSTITIAL_ID`, and `VITE_ADMOB_ANDROID_REWARDED_ID`
   - **Secrets (Play Store Signing):** generate a release keystore once (`keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`), base64-encode it, and save `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`
3. Open the **Actions** tab on GitHub, select **Build Android APK & AAB**, and download:
   - `puzzle-arcade-debug-apk` (`app-debug.apk` to test directly on your Android phone)
   - `puzzle-arcade-release-aab` (`app-release.aab` — automatically signed if keystore secrets are set!)

### Privacy Policy
A Play Store & AdMob compliant Privacy Policy is included at `public/privacy-policy.html` (available at `/privacy-policy.html` when hosted on GitHub Pages, Vercel, or Netlify).

### Option B: Local Build with Android Studio
1. Install **Android Studio** (includes Android SDK & Gradle).
2. Build the web bundle and sync Android:
   ```bash
   npm run cap:android
   ```
3. In Android Studio:
   - Test on a physical phone or emulator first (with `VITE_ADMOB_TESTING=true`).
   - Switch `VITE_ADMOB_TESTING=false`, run `npm run cap:sync`, then use **Build -> Generate Signed Bundle / APK -> Android App Bundle (.aab)**.
4. Upload the `.aab` to **Google Play Console**, link your Play Store listing in AdMob, and submit your **app-ads.txt** if hosting a developer website.
