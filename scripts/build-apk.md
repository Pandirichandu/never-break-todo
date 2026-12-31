# Building the Android APK for Never Break

Users can install **Never Break** in two ways:

1. **Instant App Install (PWA — Recommended, No Build Needed)**
   - Open the hosted app URL in **Chrome / Edge** on Android or Desktop.
   - Tap **"Install App"** inside the app (or Browser menu → *Add to Home screen / Install app*).
   - On **iPhone / iPad (Safari)**: tap **Share → Add to Home Screen**.

2. **Standalone Android `.apk` (Using Capacitor)**
   This project already includes `capacitor.config.json` ready for Android packaging.

   > **Important:** Because Never Break is a multi-user app with a live backend (`server/index.js`), deploy the backend to a public HTTPS URL (e.g., Render, Railway, Fly.io, or your VPS) first. Then point the Capacitor app to that URL so all users sync their own login & data across phone and browser.

   ### Steps
   ```bash
   # 1. Install Capacitor CLI & Android platform
   npm install @capacitor/core @capacitor/cli @capacitor/android

   # 2. (Optional) Set your live backend URL in capacitor.config.json:
   #    "server": { "url": "https://your-never-break-domain.com", "cleartext": false }
   #    Or set localStorage/API_BASE inside the app config for bundled mode.

   # 3. Create the Android project
   npx cap add android
   npx cap sync android

   # 4. Open in Android Studio to build the APK
   npx cap open android
   # In Android Studio: Build → Build Bundle(s) / APK(s) → Build APK(s)
   ```

   ### Hosting the Direct `.apk` Download Button
   Once Android Studio outputs `app-debug.apk` (or your signed `app-release.apk`):
   1. Copy the file to:
      ```
      public/downloads/never-break.apk
      ```
   2. Restart the server. The **"Download Android APK"** button in the app automatically detects `public/downloads/never-break.apk` and serves it as a direct one-tap download!
