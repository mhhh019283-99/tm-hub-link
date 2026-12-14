# TM HUB Link — Store Publishing Guide (what is possible from here)

## Reality / المهم
- This project is a **PWA** (web app). The code and hosting can be free.
- **Apple App Store publishing is NOT free** and cannot be completed from this environment.
  - Apple requires an Apple Developer Program account (Apple fee, paid to Apple).
  - Apple requires macOS + Xcode + signing certificates/profiles + App Store Connect upload.
  - Apple review can reject a simple web-wrapper app; app must provide real value and work well.
- **Google Play publishing** also requires a Google Play developer account (Google fee) and a signed Android package (AAB). I cannot create accounts or upload.
- I cannot sign/upload/submit from this machine/session. I also cannot guarantee store approval.

## What is already prepared in this project
- PWA manifest: `manifest.webmanifest` (name, icons, standalone, RTL).
- Service worker/offline support: `sw.js`.
- Green TM HUB icons: `logo.svg`, `icons/icon-192.png`, `icons/icon-512.png`.
- Privacy policy page: `privacy.html` (link also in Settings).
- Security headers/CSP in `server.js` (for hosted version).
- Same-origin APIs for map tiles/POI/geocode (reduces CORS issues when hosted).

## Free option (recommended now, no store fee)
### iPhone / iPad (Safari)
1. Open the app URL in Safari.
2. Tap Share.
3. Tap **Add to Home Screen**.
4. Open it from the home icon.

### Android (Chrome)
1. Open the app URL in Chrome.
2. Tap menu.
3. Tap **Install app** / **Add to Home screen**.

This gives an app-like experience for free.

## If you want Apple App Store (requires your Apple account + Mac)
1. Host the PWA on HTTPS (free options exist, but domain/hosting choices are yours).
2. Use PWABuilder (https://www.pwabuilder.com/) to generate an iOS package from the PWA URL.
3. On a Mac with Xcode:
   - Open the generated project.
   - Set Bundle ID (e.g. `com.tmmarketing.tmlink`), version, icons, signing team.
   - Configure camera/location usage descriptions in `Info.plist` (only permissions you actually use).
   - Test on real iPhone.
4. In App Store Connect (your Apple Developer account):
   - Create app record, upload screenshots, description, privacy policy URL (`/privacy.html`), support URL.
   - Upload build via Xcode/Transporter.
   - Submit for review.

## If you want Google Play (requires your Google account)
1. Host PWA on HTTPS.
2. Use PWABuilder to generate Android package (TWA) or use Trusted Web Activity / Bubblewrap.
3. Create a signing key (keep it safe).
4. Upload signed AAB to Google Play Console.
5. Add Digital Asset Links (`/.well-known/assetlinks.json`) on your domain with your app fingerprint.

## Store listing text (draft)
- **Name:** TM HUB · Link
- **Short subtitle:** كاميرا، خريطة أوفلاين، موسيقى
- **Description (AR):** TM HUB Link يجمع الكاميرا والخريطة والأغاني في واجهة واحدة سهلة. يدعم حفظ الخرائط للاستخدام بدون إنترنت، تشغيل ملفات الصوت المحلية، وتشغيل يوتيوب عبر المشغل الرسمي داخل التطبيق.
- **Description (EN):** TM HUB Link combines camera, offline map, local music, and official YouTube playback in one simple dashboard.
- **Keywords:** map, offline map, music player, camera, dashboard, TM HUB
- **Privacy policy URL:** `https://YOUR-DOMAIN/privacy.html`
- **Support URL:** `https://YOUR-DOMAIN/`

## Important notes
- Do not claim "Google Maps" (this app uses OpenStreetMap/Esri tiles).
- Do not claim YouTube downloading/ad-blocking.
- Real GPS/speed requires device permission and real movement.
- Apple/Google may require app-specific functionality beyond a thin website wrapper.
